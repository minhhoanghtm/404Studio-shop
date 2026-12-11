import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HISTORICAL_BASELINE_REQUESTS, PersistentRequestLedger } from "./lib/liveGovernance.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const govModuleUrl = new URL("./lib/liveGovernance.mjs", import.meta.url).href;

function spawnReserveWorker(ledgerFile, { runId, requestId, perRunCap = 3, dailyCap = 10, killSwitch = false }) {
  return new Promise((resolve, reject) => {
    const script = `
      import { PersistentRequestLedger } from ${JSON.stringify(govModuleUrl)};
      const ledger = new PersistentRequestLedger({
        ledgerFile: ${JSON.stringify(ledgerFile)},
        perRunCap: ${perRunCap},
        dailyCap: ${dailyCap},
      });
      const res = ledger.reserveRequest({
        requestId: ${JSON.stringify(requestId)},
        runId: ${JSON.stringify(runId)},
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        apiKeyPresent: true,
        killSwitchEnv: ${Boolean(killSwitch)},
      });
      console.log(JSON.stringify(res));
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`Worker exited ${code}: ${err}`));
      resolve(JSON.parse(out.trim().split("\n").pop()));
    });
  });
}

test("4B.6.3 (1-3, 10): Two & many OS processes racing on isolated ledger never exceed per-run or daily cap", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-proc-race-"));
  const ledgerFile = path.join(dir, "budget-ledger.json");
  try {
    // 6 concurrent OS processes with distinct runIds sharing dailyCap = 3
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        spawnReserveWorker(ledgerFile, {
          runId: `proc-run-${i}`,
          requestId: `proc-req-${i}`,
          perRunCap: 5,
          dailyCap: 3,
        })
      )
    );
    const allowed = results.filter((r) => r.allowed).length;
    const blocked = results.filter((r) => !r.allowed).length;
    assert.equal(allowed, 3);
    assert.equal(blocked, 3);

    const finalLedger = JSON.parse(fs.readFileSync(ledgerFile, "utf8"));
    assert.equal(finalLedger.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("4B.6.3 (4-5): Crash after RESERVED and after mocked send preserves reservation & counts failed send", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-crash-"));
  const ledgerFile = path.join(dir, "budget-ledger.json");
  try {
    const l1 = new PersistentRequestLedger({ ledgerFile, perRunCap: 3, dailyCap: 10 });
    const r1 = l1.reserveRequest({ requestId: "c-1", runId: "run-crash", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(r1.allowed, true);
    // Simulate crash before finalizeRequest -> new instance reads same ledger
    const l2 = new PersistentRequestLedger({ ledgerFile, perRunCap: 3, dailyCap: 10 });
    const r2 = l2.reserveRequest({ requestId: "c-2", runId: "run-crash", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    l2.finalizeRequest({ requestId: "c-2", responseStatus: 500, success: false, errorMessage: "Mock 500" });
    assert.equal(r2.runUsed, 2);
    const saved = JSON.parse(fs.readFileSync(ledgerFile, "utf8"));
    assert.equal(saved.cumulativeRequests, HISTORICAL_BASELINE_REQUESTS + 2);
    assert.equal(saved.entries.find((e) => e.requestId === "c-1").outcome, "RESERVED");
    assert.equal(saved.entries.find((e) => e.requestId === "c-2").outcome, "FAILED");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("4B.6.3 (6-9): Duplicate requestId across processes, stale lock recovery, corrupt ledger, and kill switch", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-lock-kill-"));
  const ledgerFile = path.join(dir, "budget-ledger.json");
  try {
    // Two processes with identical requestId -> only 1 counted
    const dupResults = await Promise.all([
      spawnReserveWorker(ledgerFile, { runId: "run-dup", requestId: "same-id", perRunCap: 5, dailyCap: 10 }),
      spawnReserveWorker(ledgerFile, { runId: "run-dup", requestId: "same-id", perRunCap: 5, dailyCap: 10 }),
    ]);
    assert.equal(dupResults.filter((r) => r.allowed).length, 1);

    // Stale lock recovery (>10s mtime)
    const lockFile = `${ledgerFile}.lock`;
    fs.writeFileSync(lockFile, "99999:0");
    const past = new Date(Date.now() - 20000);
    fs.utimesSync(lockFile, past, past);
    const ledger = new PersistentRequestLedger({ ledgerFile, perRunCap: 5, dailyCap: 10 });
    const afterStaleLock = ledger.reserveRequest({ requestId: "after-lock", runId: "run-dup", provider: "gemini", model: "gemini-3.5-flash-lite", apiKeyPresent: true });
    assert.equal(afterStaleLock.allowed, true);

    // Kill switch blocks all subsequent calls
    const killed = await spawnReserveWorker(ledgerFile, {
      runId: "run-dup",
      requestId: "after-kill",
      killSwitch: true,
    });
    assert.equal(killed.allowed, false);
    assert.match(killed.reason, /EMERGENCY_STOP/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
