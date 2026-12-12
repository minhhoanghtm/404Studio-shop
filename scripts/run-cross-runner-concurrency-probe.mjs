#!/usr/bin/env node
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MongoQaLedgerAdapter,
  assertQaSafeMongoUri,
} from "../backend/tests/ai-eval/lib/ledgerStorageAdapter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "../backend");
const require = createRequire(path.join(backendDir, "package.json"));
const mongoose = require("mongoose");

const runnerName = process.env.RUNNER_NAME || "runner-local";
const ledgerId = process.env.CONCURRENCY_LEDGER_ID || "cross_runner_probe_ledger";
const mongoUri = process.env.QA_SHARED_MONGO_URI || process.env.MONGO_CONNECTIONSTRING || "";
const allowHostedQaAtlas = process.env.ALLOW_HOSTED_QA_ATLAS === "true";
const dailyCap = Number(process.env.PROBE_DAILY_CAP || 4);
const perRunCap = Number(process.env.PROBE_PER_RUN_CAP || 2);
const requestsPerRunner = Number(process.env.PROBE_REQUESTS || 3);

if (!mongoUri) {
  console.error("BLOCKED: QA_SHARED_MONGO_URI / MONGO_CONNECTIONSTRING is not configured.");
  process.exit(2);
}
assertQaSafeMongoUri(mongoUri, { allowHostedQaAtlas });

await mongoose.connect(mongoUri);
try {
  const db = mongoose.connection.db;
  const ledger = new MongoQaLedgerAdapter({
    db,
    mongoUri,
    ledgerId,
    perRunCap,
    dailyCap,
    historicalBaseline: 152,
  });
  await ledger.initializeLedger();

  const results = [];
  for (let i = 0; i < requestsPerRunner; i++) {
    const reqId = `${ledgerId}_${runnerName}_req_${i}`;
    const r = await ledger.reserveRequest({
      requestId: reqId,
      runId: `${ledgerId}_${runnerName}`,
      user: runnerName,
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKeyPresent: true,
    });
    if (r.allowed) {
      await ledger.completeRequest({ requestId: reqId, responseStatus: 200, latencyMs: 10 });
    }
    results.push({ reqId, allowed: r.allowed, reason: r.reason || null, cumulative: r.cumulativeRequests });
  }

  const state = await ledger.getBudgetState();
  console.log(
    JSON.stringify({
      runnerName,
      ledgerId,
      providerRequests: 0,
      allowedCount: results.filter((x) => x.allowed).length,
      blockedCount: results.filter((x) => !x.allowed).length,
      state,
      results,
    })
  );
} finally {
  await mongoose.disconnect();
}
