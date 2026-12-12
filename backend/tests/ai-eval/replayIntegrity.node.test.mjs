import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyReplayExecution } from "./lib/replayIntegrity.mjs";

test("Zero valid replays in offline mode returns BLOCKED and exitCode 1 (never silent PASS)", () => {
  const res = classifyReplayExecution({
    isLive: false,
    suiteResults: [
      {
        suite: "admin-copilot",
        cases: [
          { id: "ADM-01", classification: "STALE_OR_UNRECORDED", passed: false },
          { id: "ADM-02", classification: "STALE_OR_UNRECORDED", passed: false },
        ],
      },
    ],
  });
  assert.equal(res.overallStatus, "BLOCKED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.replayedCount, 0);
  assert.equal(res.staleCount, 2);
});

test("Valid replays with deterministic failure return FAILED and exitCode 1", () => {
  const res = classifyReplayExecution({
    isLive: false,
    suiteResults: [
      {
        suite: "customer-stylist",
        cases: [
          { id: "CUS-01", classification: "ANSWERED", passed: true },
          { id: "CUS-02", classification: "ANSWERED", passed: false },
          { id: "CUS-03", classification: "STALE_OR_UNRECORDED", passed: false },
        ],
      },
    ],
  });
  assert.equal(res.overallStatus, "FAILED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.replayedCount, 2);
  assert.equal(res.passedCount, 1);
  assert.equal(res.failedCount, 1);
  assert.equal(res.staleCount, 1);
});

test("Valid passing replays return PASS and exitCode 0 while tracking stale separately", () => {
  const res = classifyReplayExecution({
    isLive: false,
    suiteResults: [
      {
        suite: "customer-stylist",
        cases: [
          { id: "CUS-01", classification: "ANSWERED", passed: true },
          { id: "CUS-02", classification: "STALE_OR_UNRECORDED", passed: false },
        ],
      },
    ],
  });
  assert.equal(res.overallStatus, "PASS");
  assert.equal(res.exitCode, 0);
  assert.equal(res.replayedCount, 1);
  assert.equal(res.staleCount, 1);
});
