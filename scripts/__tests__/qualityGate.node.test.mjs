import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateCentralQualityGate } from "../lib/qualityGateEvaluator.mjs";

const ALL_PASS_JOBS = {
  security: "success",
  frontend: "success",
  backend: "success",
  "backend-qa-offline": "success",
  "backend-atomicity": "success",
  docker: "success",
  "ai-service": "success",
  e2e: "success",
  "dev-startup-smoke": "success",
};

test("1. All required jobs PASS -> Quality Gate PASS", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: ALL_PASS_JOBS,
    fixtureReplay: { overallStatus: "PASS", providerRequests: 0 },
  });
  assert.equal(res.overallStatus, "PASS");
  assert.equal(res.exitCode, 0);
  assert.equal(res.failures.length, 0);
});

test("2. Unit test job FAIL -> Quality Gate FAIL", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: { ...ALL_PASS_JOBS, backend: "failure" },
  });
  assert.equal(res.overallStatus, "FAIL");
  assert.equal(res.exitCode, 1);
  assert.ok(res.failures.some((f) => f.testId === "JOB:backend" && f.severity === "HIGH"));
});

test("3. Security CRITICAL finding -> Quality Gate FAIL", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: ALL_PASS_JOBS,
    securityFindings: [
      {
        testId: "SEC-KEY-LEAK",
        severity: "CRITICAL",
        errorMessage: "API key leaked in bundle",
        relatedFile: "frontend/dist/index.js",
      },
    ],
  });
  assert.equal(res.overallStatus, "FAIL");
  assert.equal(res.exitCode, 1);
  assert.ok(res.failures.some((f) => f.severity === "CRITICAL"));
});

test("4. AI Fixture Replay FAIL -> Quality Gate FAIL", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: ALL_PASS_JOBS,
    fixtureReplay: { overallStatus: "FAILED", providerRequests: 0, reason: "FIXTURE_FAILURES" },
  });
  assert.equal(res.overallStatus, "FAIL");
  assert.equal(res.exitCode, 1);
  assert.ok(res.failures.some((f) => f.testId === "AI_FIXTURE_REPLAY"));
});

test("5. Required job SKIPPED -> Quality Gate MUST NOT PASS", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: { ...ALL_PASS_JOBS, e2e: "skipped" },
  });
  assert.notEqual(res.overallStatus, "PASS");
  assert.equal(res.overallStatus, "SKIPPED");
  assert.equal(res.exitCode, 1);
});

test("6. Required job BLOCKED -> Quality Gate MUST NOT PASS", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: { ...ALL_PASS_JOBS, "backend-qa-offline": "BLOCKED" },
  });
  assert.notEqual(res.overallStatus, "PASS");
  assert.equal(res.overallStatus, "BLOCKED");
  assert.equal(res.exitCode, 1);
});

test("7. Optional job NOT_APPLICABLE -> handled per policy without failing Gate", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: ALL_PASS_JOBS,
    optionalJobs: { "k6-nightly": "NOT_APPLICABLE" },
    fixtureReplay: { overallStatus: "PASS", providerRequests: 0 },
  });
  assert.equal(res.overallStatus, "PASS");
  assert.equal(res.exitCode, 0);
  assert.equal(res.jobSummary["k6-nightly"].status, "NOT_APPLICABLE");
});

test("8. Reporting job failure does NOT distort test/gate decision", () => {
  const res = evaluateCentralQualityGate({
    requiredJobs: ALL_PASS_JOBS,
    fixtureReplay: { overallStatus: "PASS", providerRequests: 0 },
    reportingStatus: "FAIL",
  });
  assert.equal(res.overallStatus, "PASS");
  assert.equal(res.exitCode, 0);
  assert.ok(res.reportingStatusNote.includes("isolated"));
});
