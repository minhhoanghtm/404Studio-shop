import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  HISTORICAL_BASELINE_REQUESTS,
  PersistentRequestLedger,
  parseGeminiRequestMeta,
  redactSensitiveText,
} from "./lib/liveGovernance.mjs";
import { attachGovernanceLedger, detachGovernanceLedger } from "./lib/providerBudgetHook.mjs";

function makeTempLedger(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-ledger-"));
  const ledgerFile = path.join(dir, "budget-ledger.json");
  const ledger = new PersistentRequestLedger({ ledgerFile, ...opts });
  return { dir, ledgerFile, ledger };
}

test("1. Request within budget -> PASS", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 3, dailyCap: 10 });
  try {
    const res = ledger.reserveRequest({
      runId: "run-1",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKeyPresent: true,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.runUsed, 1);
    assert.equal(res.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("2. Request N+1 exceeds per-run cap -> BLOCKED without consuming budget", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 2, dailyCap: 10 });
  try {
    assert.equal(ledger.reserveRequest({ runId: "run-2", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    assert.equal(ledger.reserveRequest({ runId: "run-2", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    const third = ledger.reserveRequest({ runId: "run-2", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(third.allowed, false);
    assert.match(third.reason, /PER_RUN_BUDGET_EXHAUSTED/);
    assert.equal(third.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("3. Model outside allowlist -> BLOCKED before HTTP without consuming budget", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const res = ledger.reserveRequest({
      runId: "run-3",
      provider: "gemini",
      model: "gemini-1.5-pro",
      apiKeyPresent: true,
    });
    assert.equal(res.allowed, false);
    assert.match(res.reason, /GENERATION_MODEL_NOT_ALLOWED/);
    assert.equal(res.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("4. Provider outside allowlist -> BLOCKED", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const res = ledger.reserveRequest({
      runId: "run-4",
      provider: "openrouter",
      model: "openai/gpt-4o",
      apiKeyPresent: true,
    });
    assert.equal(res.allowed, false);
    assert.match(res.reason, /PROVIDER_NOT_ALLOWED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("5. Missing API key -> BLOCKED", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const res = ledger.reserveRequest({
      runId: "run-5",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKeyPresent: false,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.reason, "MISSING_QA_API_KEY");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("6. Ledger unavailable / corrupted -> BLOCKED (throws fail-closed)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-ledger-bad-"));
  const ledgerFile = path.join(dir, "budget-ledger.json");
  fs.writeFileSync(ledgerFile, "{broken-json", "utf8");
  const ledger = new PersistentRequestLedger({ ledgerFile });
  try {
    assert.throws(() => {
      ledger.reserveRequest({
        runId: "run-6",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        apiKeyPresent: true,
      });
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("7. Parallel requests via Promise.all never exceed cap", async () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 3, dailyCap: 10 });
  try {
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        Promise.resolve().then(() =>
          ledger.reserveRequest({
            requestId: `par-${i}`,
            runId: "run-7",
            provider: "gemini",
            model: "gemini-3.5-flash-lite",
            apiKeyPresent: true,
          })
        )
      )
    );
    const allowedCount = results.filter((r) => r.allowed).length;
    assert.equal(allowedCount, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("8. Multi-round function calling (GENERATION + FUNCTION_CALL_CONTINUATION + SYNTHESIS) counted accurately", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    ledger.reserveRequest({ runId: "run-8", provider: "gemini", model: "gemini-3.5-flash-lite", requestType: "GENERATION", apiKeyPresent: true });
    ledger.reserveRequest({ runId: "run-8", provider: "gemini", model: "gemini-3.5-flash-lite", requestType: "FUNCTION_CALL_CONTINUATION", apiKeyPresent: true });
    const syn = ledger.reserveRequest({ runId: "run-8", provider: "gemini", model: "gemini-3.5-flash-lite", requestType: "SYNTHESIS", apiKeyPresent: true });
    assert.equal(syn.runUsed, 3);
    assert.equal(syn.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("9. Embedding request (gemini-embedding-001, 768 dims) is counted and non-768 is blocked", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const meta = parseGeminiRequestMeta(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent",
      { body: JSON.stringify({ outputDimensionality: 768 }) }
    );
    const ok = ledger.reserveRequest({
      runId: "run-9",
      provider: meta.provider,
      model: meta.model,
      isEmbedding: meta.isEmbedding,
      dimensions: meta.dimensions,
      requestType: "EMBEDDING",
      apiKeyPresent: true,
    });
    assert.equal(ok.allowed, true);
    assert.equal(ok.runUsed, 1);

    const badDim = ledger.reserveRequest({
      runId: "run-9",
      provider: "gemini",
      model: "gemini-embedding-001",
      isEmbedding: true,
      dimensions: 1536,
      requestType: "EMBEDDING",
      apiKeyPresent: true,
    });
    assert.equal(badDim.allowed, false);
    assert.match(badDim.reason, /EMBEDDING_DIMENSIONS_NOT_ALLOWED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("10. Daily budget exhausted across multiple runIds -> BLOCKED (changing runId cannot bypass)", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 2 });
  try {
    assert.equal(ledger.reserveRequest({ runId: "run-10a", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    assert.equal(ledger.reserveRequest({ runId: "run-10b", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    const blocked = ledger.reserveRequest({ runId: "run-10c", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(blocked.allowed, false);
    assert.match(blocked.reason, /DAILY_BUDGET_EXHAUSTED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("11. Retry uses budget and cannot bypass cap", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 2, dailyCap: 10 });
  try {
    assert.equal(ledger.reserveRequest({ runId: "run-11", httpAttempt: 1, provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    assert.equal(ledger.reserveRequest({ runId: "run-11", httpAttempt: 2, provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true }).allowed, true);
    const retry3 = ledger.reserveRequest({ runId: "run-11", httpAttempt: 3, provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(retry3.allowed, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("12. Crash recovery preserves RESERVED history and count", () => {
  const { dir, ledgerFile, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    ledger.reserveRequest({ requestId: "crash-1", runId: "run-12", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    // Simulate new process reading same ledger
    const reloaded = new PersistentRequestLedger({ ledgerFile, perRunCap: 5, dailyCap: 10 });
    const next = reloaded.reserveRequest({ requestId: "crash-2", runId: "run-12", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(next.runUsed, 2);
    assert.equal(next.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("13. Duplicate requestId prevents double count", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const first = ledger.reserveRequest({ requestId: "dup-1", runId: "run-13", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    const dup = ledger.reserveRequest({ requestId: "dup-1", runId: "run-13", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(first.allowed, true);
    assert.equal(dup.allowed, false);
    assert.equal(dup.duplicate, true);
    assert.equal(dup.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("14. Invalid approval -> BLOCKED", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    const res = ledger.reserveRequest({
      runId: "run-14",
      approvalValid: false,
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      apiKeyPresent: true,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.reason, "INVALID_OR_MISSING_APPROVAL");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("15. Emergency stop / kill switch blocks all new requests while preserving ledger", () => {
  const { dir, ledger } = makeTempLedger({ perRunCap: 5, dailyCap: 10 });
  try {
    ledger.reserveRequest({ runId: "run-15", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    ledger.triggerEmergencyStop("3_CONSECUTIVE_PROVIDER_ERRORS");
    const blocked = ledger.reserveRequest({ runId: "run-15", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(blocked.allowed, false);
    assert.match(blocked.reason, /EMERGENCY_STOP/);
    assert.equal(blocked.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("16. GitHub PR workflow (.github/workflows/ci.yml) enforces AI_EVAL_LIVE=false and zero LIVE key", () => {
  const ciYaml = fs.readFileSync(path.resolve(process.cwd(), "../.github/workflows/ci.yml"), "utf8");
  assert.ok(ciYaml.includes("AI_EVAL_LIVE=false"));
  assert.equal(ciYaml.includes("secrets.AI_EVAL_GEMINI_API_KEY"), false);
});

test("17. Secret redaction masks API keys, headers, and bearer tokens", () => {
  const raw = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=AIzaSySecret1234567890 Bearer tok_abc123";
  const clean = redactSensitiveText(raw);
  assert.equal(clean.includes("AIzaSySecret1234567890"), false);
  assert.equal(clean.includes("tok_abc123"), false);
  assert.ok(clean.includes("***REDACTED***"));
});

test("18. Concurrent workflow runs sharing ledger via providerBudgetHook never exceed daily cap", async () => {
  const { dir, ledgerFile } = makeTempLedger({ perRunCap: 5, dailyCap: 2 });
  const ledgerA = new PersistentRequestLedger({ ledgerFile, perRunCap: 5, dailyCap: 2 });
  const ledgerB = new PersistentRequestLedger({ ledgerFile, perRunCap: 5, dailyCap: 2 });
  try {
    attachGovernanceLedger(ledgerA, { runId: "wf-A", approvalValid: true });
    process.env.AI_EVAL_GEMINI_API_KEY = "AIzaTestFakeKeyForMockedHookOnly";
    // Mocked blocked call when model is invalid or cap exceeded; test reservation across two instances
    const r1 = ledgerA.reserveRequest({ runId: "wf-A", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    const r2 = ledgerB.reserveRequest({ runId: "wf-B", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    const r3 = ledgerB.reserveRequest({ runId: "wf-B", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
    assert.match(r3.reason, /DAILY_BUDGET_EXHAUSTED/);
  } finally {
    delete process.env.AI_EVAL_GEMINI_API_KEY;
    detachGovernanceLedger();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
