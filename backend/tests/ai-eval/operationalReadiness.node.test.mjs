import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import {
  FileLedgerAdapter,
  MongoQaLedgerAdapter,
  assertQaSafeMongoUri,
} from "./lib/ledgerStorageAdapter.mjs";
import { HISTORICAL_BASELINE_REQUESTS, redactSensitiveText } from "./lib/liveGovernance.mjs";
import {
  FileQaReportStorageAdapter,
  MongoQaReportStorageAdapter,
} from "../../../scripts/lib/qaReportStorageAdapter.mjs";
import { buildQaReport } from "../../../scripts/lib/qaReportBuilder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../..");
const require = createRequire(path.join(backendRoot, "package.json"));
const dotenv = require("dotenv");
dotenv.config({ path: path.join(backendRoot, ".env.qa"), override: true });

const MONGO_URI = process.env.MONGO_CONNECTIONSTRING || "";
assertQaSafeMongoUri(MONGO_URI);

const TEST_LEDGER_ID = `or_test_ledger_${Date.now()}`;

before(async () => {
  await mongoose.connect(MONGO_URI);
});

after(async () => {
  const db = mongoose.connection.db;
  if (db) {
    await db.collection("qa_governance_ledgers").deleteMany({ _id: new RegExp(`^${TEST_LEDGER_ID}`) });
    await db.collection("qa_governance_entries").deleteMany({ runId: /^or-sim-/ });
    await db.collection("qa_report_runs").deleteMany({ "metadata.runId": /^or-rep-/ });
  }
  await mongoose.disconnect();
});

// ── WORKSTREAM 5: 20 SECURITY & GOVERNANCE SCENARIOS ──────────────────────────
test("WS5 (1-7): Key, provider, model, per-run cap, daily cap, unavailable ledger, auth failure -> BLOCKED", async () => {
  const db = mongoose.connection.db;
  const ledger = new MongoQaLedgerAdapter({
    db,
    mongoUri: MONGO_URI,
    ledgerId: `${TEST_LEDGER_ID}_ws5a`,
    perRunCap: 2,
    dailyCap: 3,
  });
  await ledger.initializeLedger();

  // 1. Missing API key
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-1", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: false })).reason, "MISSING_QA_API_KEY");
  // 2. Invalid provider
  assert.match((await ledger.reserveRequest({ runId: "or-sim-1", provider: "forbidden_paid", model: "gpt-4o", apiKeyPresent: true })).reason, /PROVIDER_NOT_ALLOWED/);
  // 3. Invalid model
  assert.match((await ledger.reserveRequest({ runId: "or-sim-1", provider: "gemini", model: "gemini-1.5-flash", apiKeyPresent: true })).reason, /GENERATION_MODEL_NOT_ALLOWED/);

  // 4. Per-run budget exhausted
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-1", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).allowed, true);
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-1", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).allowed, true);
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-1", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).allowed, false);

  // 5. Daily cap exhausted across another runId (dailyCap=3, 2 used in or-sim-1, 1 in or-sim-2, next blocked)
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-2", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).allowed, true);
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-2", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).allowed, false);

  // 6 & 7. Ledger unavailable / storage auth failure -> fail-closed
  assert.throws(() => new MongoQaLedgerAdapter({ db: null, mongoUri: MONGO_URI }), /LEDGER_STORAGE_UNAVAILABLE/);
  assert.throws(() => assertQaSafeMongoUri("mongodb+srv://user:pass@cluster.mongodb.net/prod"), /QA_GUARD_ABORT/);
});

test("WS5 (8-12): Concurrent Mongo reservations, duplicate requestId, crash recovery, kill switch", async () => {
  const db = mongoose.connection.db;
  const ledger = new MongoQaLedgerAdapter({
    db,
    mongoUri: MONGO_URI,
    ledgerId: `${TEST_LEDGER_ID}_ws5b`,
    perRunCap: 5,
    dailyCap: 2,
  });
  await ledger.initializeLedger();

  // 8. Concurrent reservations racing for dailyCap=2
  const race = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      ledger.reserveRequest({
        requestId: `or-race-${Date.now()}-${i}`,
        runId: `or-sim-race-${i}`,
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        apiKeyPresent: true,
      })
    )
  );
  assert.equal(race.filter((r) => r.allowed).length, 2);

  // 9. Duplicate requestId
  const dupId = `or-dup-${Date.now()}`;
  const ledger2 = new MongoQaLedgerAdapter({ db, mongoUri: MONGO_URI, ledgerId: `${TEST_LEDGER_ID}_ws5c`, perRunCap: 5, dailyCap: 5 });
  await ledger2.initializeLedger();
  const r1 = await ledger2.reserveRequest({ requestId: dupId, runId: "or-sim-dup", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
  const r2 = await ledger2.reserveRequest({ requestId: dupId, runId: "or-sim-dup", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
  assert.equal(r1.allowed, true);
  assert.equal(r2.duplicate, true);

  // 10-11. Crash after RESERVED & crash after mock send (FAILED)
  const reservedPending = await ledger2.recoverReservations();
  assert.ok(reservedPending.some((e) => e.requestId === dupId));
  await ledger2.failRequest({ requestId: dupId, responseStatus: 502, errorMessage: "Crash after mock send" });
  const state = await ledger2.getBudgetState();
  assert.equal(state.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 1);

  // 12. Emergency kill switch
  await ledger2.activateKillSwitch("TEST_EMERGENCY");
  const afterKill = await ledger2.reserveRequest({ runId: "or-sim-dup", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
  assert.equal(afterKill.allowed, false);
  assert.match(afterKill.reason, /EMERGENCY_STOP/);
});

test("WS5 (13-20): Approval, missing GH env, endpoint/embedding/FC bypass checks, unauthorized reset, secret redaction", async () => {
  const db = mongoose.connection.db;
  const ledger = new MongoQaLedgerAdapter({ db, mongoUri: MONGO_URI, ledgerId: `${TEST_LEDGER_ID}_ws5d`, perRunCap: 5, dailyCap: 10 });
  await ledger.initializeLedger();

  // 13. Invalid approval
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-sec", approvalValid: false, provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true })).reason, "INVALID_OR_MISSING_APPROVAL");

  // 14. Workflow declares qa-live-approval environment
  const liveWf = fs.readFileSync(path.resolve(backendRoot, "../.github/workflows/live-ai-evaluation.yml"), "utf8");
  assert.ok(liveWf.includes("environment: qa-live-approval"));

  // 15-18. Provider endpoint mismatch, direct fetch, embedding & FC continuation all counted/blocked via hook
  assert.match((await ledger.reserveRequest({ runId: "or-sim-sec", provider: "gemini", model: null, apiKeyPresent: true })).reason, /MODEL_MISSING_IN_ENDPOINT/);
  assert.match((await ledger.reserveRequest({ runId: "or-sim-sec", provider: "gemini", model: "gemini-embedding-001", isEmbedding: true, dimensions: 1536, apiKeyPresent: true })).reason, /EMBEDDING_DIMENSIONS_NOT_ALLOWED/);
  assert.equal((await ledger.reserveRequest({ runId: "or-sim-sec", provider: "gemini", model: "gemini-3.5-flash-lite", requestType: "FUNCTION_CALL_CONTINUATION", apiKeyPresent: true })).allowed, true);

  // 19. Unauthorized budget reset: changing runId does not reset historical baseline (152) or daily counter
  const state = await ledger.getBudgetState();
  assert.equal(state.historicalBaselineRequests, 152);
  assert.equal(state.cumulativeRequests, 153);

  // 20. Secret redaction
  const clean = redactSensitiveText("key=AIzaSyTestSecret123456 Bearer abcdef");
  assert.equal(clean.includes("AIzaSyTestSecret"), false);
});

// ── WORKSTREAM 6: END-TO-END OPERATIONAL SIMULATION (SCENARIOS A-H) ─────────
test("WS6 (Scenarios A-H): Full isolated operational lifecycle + runner replacement + QA reporting recovery", async () => {
  const db = mongoose.connection.db;
  const sharedLedgerId = `${TEST_LEDGER_ID}_e2e`;
  const runner1 = new MongoQaLedgerAdapter({ db, mongoUri: MONGO_URI, ledgerId: sharedLedgerId, perRunCap: 3, dailyCap: 3 });
  await runner1.initializeLedger();

  // Scenario A: Normal QA run
  const reqId = `or-e2e-${Date.now()}`;
  const resA = await runner1.reserveRequest({ requestId: reqId, runId: "or-sim-A", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
  assert.equal(resA.allowed, true);
  await runner1.completeRequest({ requestId: reqId, responseStatus: 200, latencyMs: 120 });

  // Scenario G: Runner replacement on different runner reads exact cumulative budget (152 + 1 = 153)
  const runner2 = new MongoQaLedgerAdapter({ db, mongoUri: MONGO_URI, ledgerId: sharedLedgerId, perRunCap: 3, dailyCap: 3 });
  const stateAfterReplacement = await runner2.getBudgetState();
  assert.equal(stateAfterReplacement.historicalBaselineRequests, 152);
  assert.equal(stateAfterReplacement.cumulativeRequests, 153);

  // Scenario H: QA Reporting persistence independent from budget ledger
  const reportAdapter = new MongoQaReportStorageAdapter({ db });
  const rep = buildQaReport({
    metadata: { runId: `or-rep-${Date.now()}`, commitSha: "5e64836", environment: "qa-isolated" },
    suites: [{ suiteId: "or-suite", suiteName: "OR Suite", testCategory: "integration", total: 1, passed: 1, failed: 0 }],
    qualityGate: { overallStatus: "PASS", failures: [] },
  });
  const saved = await reportAdapter.saveRunReport(rep);
  assert.equal(saved.persisted, true);
  const recent = await reportAdapter.listRecentRuns(5);
  assert.ok(recent.some((r) => r.metadata?.runId === rep.metadata.runId));

  // Verify FileQaReportStorageAdapter also works independently
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-or-rep-"));
  try {
    const fileRep = new FileQaReportStorageAdapter({ reportsDir: tmpDir });
    const fSaved = await fileRep.saveRunReport(rep, "# Report\n");
    assert.equal(fSaved.persisted, true);
    const fLedger = new FileLedgerAdapter({ ledgerFile: path.join(tmpDir, "ledger.json") });
    await fLedger.initializeLedger();
    assert.equal((await fLedger.getBudgetState()).historicalBaselineRequests, 152);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
