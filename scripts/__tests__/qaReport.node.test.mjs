import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildQaReport, renderQaReportMarkdown, resolveUniqueReportPaths } from "../lib/qaReportBuilder.mjs";

const BASE_META = {
  runId: "run-100",
  commitSha: "714d989",
  branch: "qa/automated-test-suite",
  environment: "ci-isolated",
};

const VALID_SUITE = {
  suiteId: "backend-unit",
  suiteName: "Backend Unit",
  testCategory: "backend",
  total: 10,
  passed: 10,
  failed: 0,
  blocked: 0,
  skipped: 0,
  notApplicable: 0,
};

test("1. Valid QA run generates accurate PASS report with 15 Markdown sections", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    qualityGate: { overallStatus: "PASS", jobSummary: { backend: { required: true, status: "PASS" } }, failures: [] },
    expectedArtifacts: ["latest-quality-gate.json"],
    presentArtifacts: ["latest-quality-gate.json"],
  });
  assert.equal(report.overallStatus, "PASS");
  assert.equal(report.exitCode, 0);
  assert.equal(report.testSummary.actualExecutedTests, 10);
  const md = renderQaReportMarkdown(report);
  assert.ok(md.includes("## 1. Executive Summary"));
  assert.ok(md.includes("## 15. Recommendations"));
});

test("2. Zero executed tests is NEVER PASS (returns BLOCKED, exitCode 1)", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [{ ...VALID_SUITE, total: 5, passed: 0, failed: 0, skipped: 5 }],
  });
  assert.notEqual(report.overallStatus, "PASS");
  assert.equal(report.overallStatus, "BLOCKED");
  assert.equal(report.exitCode, 1);
});

test("3. Missing expected artifact marks report PARTIAL", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    qualityGate: { overallStatus: "PASS", jobSummary: {}, failures: [] },
    expectedArtifacts: ["latest-quality-gate.json", "ai-fixture-replay-report.json"],
    presentArtifacts: ["latest-quality-gate.json"],
  });
  assert.equal(report.overallStatus, "PARTIAL");
  assert.deepEqual(report.missingArtifacts, ["ai-fixture-replay-report.json"]);
});

test("4. Quality Gate FAIL makes report FAIL with exitCode 1", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    qualityGate: {
      overallStatus: "FAIL",
      failures: [{ testId: "JOB:backend", severity: "HIGH", errorMessage: "Unit test failed" }],
    },
  });
  assert.equal(report.overallStatus, "FAIL");
  assert.equal(report.exitCode, 1);
});

test("5. Fixture replay is classified separately as FIXTURE_REPLAYED (LLM_ANSWERED = 0)", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    fixtureReplay: { overallStatus: "PASS", executedFixtures: 8, passedFixtures: 8, failedFixtures: 0 },
  });
  assert.equal(report.aiEvaluation.FIXTURE_REPLAYED, 8);
  assert.equal(report.aiEvaluation.LLM_ANSWERED, 0);
});

test("6. Historical stale recordings stay STALE and BLOCKED", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    historicalReplay: {
      mode: "REPLAY",
      overallStatus: "BLOCKED",
      totalAnswered: 0,
      integrity: { replayedCount: 0, staleCount: 46 },
    },
  });
  assert.equal(report.aiEvaluation.STALE, 46);
  assert.equal(report.aiEvaluation.BLOCKED, 1);
  assert.equal(report.aiEvaluation.HISTORICAL_REPLAY, 0);
});

test("7. Duplicate runId resolves safely without overwriting existing report", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-rep-dup-"));
  try {
    const first = resolveUniqueReportPaths(tmpDir, "12345");
    fs.writeFileSync(first.jsonPath, "{}", "utf8");
    const second = resolveUniqueReportPaths(tmpDir, "12345");
    assert.notEqual(first.jsonPath, second.jsonPath);
    assert.ok(second.resolvedRunId.startsWith("12345-dup-"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("8. Missing commitSha returns BLOCKED and exitCode 1", () => {
  const report = buildQaReport({
    metadata: { runId: "run-no-sha", commitSha: "" },
    suites: [VALID_SUITE],
  });
  assert.equal(report.overallStatus, "BLOCKED");
  assert.equal(report.exitCode, 1);
  assert.ok(report.reasons.includes("MISSING_COMMIT_SHA"));
});

test("9. Inconsistent test counts return FAIL and exitCode 1", () => {
  const report = buildQaReport({
    metadata: BASE_META,
    suites: [{ ...VALID_SUITE, total: 10, passed: 5, failed: 0 }],
  });
  assert.equal(report.overallStatus, "FAIL");
  assert.equal(report.exitCode, 1);
  assert.ok(report.reasons.includes("INCONSISTENT_TEST_COUNTS"));
});

test("10. Secret and PII detection redacts API keys, Mongo URIs, emails, and phones", () => {
  const report = buildQaReport({
    metadata: { ...BASE_META, actor: "admin.secret@atelier.vn" },
    suites: [VALID_SUITE],
    qualityGate: {
      overallStatus: "FAIL",
      failures: [
        {
          testId: "SEC-TEST",
          severity: "CRITICAL",
          errorMessage: "Leaked AIzaSyFakeKey1234567890 and mongodb+srv://user:pass123@cluster0.mongodb.net/prod and 0912345678",
        },
      ],
    },
  });
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes("AIzaSyFakeKey"), false);
  assert.equal(serialized.includes("pass123"), false);
  assert.equal(serialized.includes("admin.secret@atelier.vn"), false);
  assert.equal(serialized.includes("0912345678"), false);
});

test("11. Concurrent report generation produces distinct non-overwriting file paths", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qa-rep-conc-"));
  try {
    const p1 = resolveUniqueReportPaths(tmpDir, "wf-101");
    fs.writeFileSync(p1.jsonPath, "1", "utf8");
    const p2 = resolveUniqueReportPaths(tmpDir, "wf-101");
    fs.writeFileSync(p2.jsonPath, "2", "utf8");
    const p3 = resolveUniqueReportPaths(tmpDir, "wf-101");
    assert.equal(new Set([p1.jsonPath, p2.jsonPath, p3.jsonPath]).size, 3);
    assert.equal(fs.readFileSync(p1.jsonPath, "utf8"), "1");
    assert.equal(fs.readFileSync(p2.jsonPath, "utf8"), "2");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("12. Previous-run comparison detects New, Existing, Fixed, and Reintroduced failures with scope check", () => {
  const previous = {
    metadata: { runId: "run-99", commitSha: "aaa111", environment: "ci-isolated" },
    suites: [{ suiteId: "backend-unit" }],
    failures: [{ testId: "T-EXIST" }, { testId: "T-FIXED" }],
    allHistoricalFailIds: ["T-EXIST", "T-FIXED", "T-REINTRO"],
  };
  const current = buildQaReport({
    metadata: BASE_META,
    suites: [VALID_SUITE],
    qualityGate: {
      overallStatus: "FAIL",
      failures: [
        { testId: "T-EXIST", severity: "HIGH", errorMessage: "Still failing" },
        { testId: "T-NEW", severity: "HIGH", errorMessage: "Brand new failure" },
        { testId: "T-REINTRO", severity: "HIGH", errorMessage: "Came back" },
      ],
    },
    previousReport: previous,
  });
  assert.equal(current.comparison.comparable, true);
  assert.equal(current.comparison.existingFailures.length, 1);
  assert.equal(current.comparison.newFailures.length, 1);
  assert.equal(current.comparison.fixedFailures.length, 1);
  assert.equal(current.comparison.reintroducedFailures.length, 1);
});
