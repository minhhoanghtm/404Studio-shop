#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildQaReport, renderQaReportMarkdown, resolveUniqueReportPaths } from "./lib/qaReportBuilder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const qaDocsDir = path.join(rootDir, "docs", "qa");
const reportsDir = path.join(qaDocsDir, "reports");

function readJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function getGitSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: rootDir, encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const qualityGate = readJson(path.join(qaDocsDir, "latest-quality-gate.json"));
const fixtureReplay = readJson(path.join(qaDocsDir, "ai-fixture-replay-report.json"));
const historicalReplay = readJson(path.join(qaDocsDir, "ai-eval-report.json"));
const suitesOverride = process.env.QA_SUITES_JSON ? JSON.parse(process.env.QA_SUITES_JSON) : null;

const expectedArtifacts = ["latest-quality-gate.json", "ai-fixture-replay-report.json"];
const presentArtifacts = expectedArtifacts.filter((name) => fs.existsSync(path.join(qaDocsDir, name)));

const suites = suitesOverride || [
  ...(qualityGate
    ? Object.entries(qualityGate.jobSummary || {}).map(([job, info]) => ({
        suiteId: job,
        suiteName: job,
        testCategory: job.includes("frontend")
          ? "frontend"
          : job.includes("ai-service")
            ? "ai-service"
            : job.includes("security")
              ? "security"
              : job === "e2e"
                ? "e2e"
                : job.includes("atomicity") || job.includes("qa-offline")
                  ? "integration"
                  : "backend",
        total: 1,
        passed: info.status === "PASS" ? 1 : 0,
        failed: info.status === "FAIL" ? 1 : 0,
        blocked: info.status === "BLOCKED" ? 1 : 0,
        skipped: info.status === "SKIPPED" ? 1 : 0,
        notApplicable: info.status === "NOT_APPLICABLE" ? 1 : 0,
        status: info.status,
      }))
    : []),
  ...(fixtureReplay
    ? [
        {
          suiteId: "ai-deterministic-fixture-replay",
          suiteName: "AI Deterministic Fixture Replay",
          testCategory: "integration",
          total: fixtureReplay.totalFixtures || 0,
          passed: fixtureReplay.passedFixtures || 0,
          failed: fixtureReplay.failedFixtures || 0,
          blocked: fixtureReplay.overallStatus === "BLOCKED" ? 1 : 0,
          skipped: fixtureReplay.staleFixtures || 0,
          notApplicable: 0,
          status: fixtureReplay.overallStatus || "BLOCKED",
        },
      ]
    : []),
];

const historyPath = path.join(reportsDir, "history.json");
const history = readJson(historyPath) || { runs: [] };
const previousRun = history.runs.length > 0 ? history.runs[history.runs.length - 1] : null;

const rawRunId = process.env.QA_RUN_ID || process.env.GITHUB_RUN_ID || `local-${Date.now()}`;
const { resolvedRunId, jsonPath, mdPath } = resolveUniqueReportPaths(reportsDir, rawRunId);

const report = buildQaReport({
  metadata: {
    runId: resolvedRunId,
    workflowName: process.env.GITHUB_WORKFLOW || "CI Quality Gates & Security",
    workflowRunId: process.env.GITHUB_RUN_ID || resolvedRunId,
    branch: process.env.GITHUB_REF_NAME || "qa/automated-test-suite",
    commitSha: getGitSha(),
    timestamp: new Date().toISOString(),
    triggerType: process.env.GITHUB_EVENT_NAME || "local",
    environment: process.env.CI ? "github-actions-isolated" : "local-qa",
  },
  suites,
  qualityGate,
  fixtureReplay,
  historicalReplay,
  expectedArtifacts,
  presentArtifacts,
  previousReport: previousRun,
});

fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
fs.writeFileSync(mdPath, renderQaReportMarkdown(report), "utf8");

const allHistoricalFailIds = new Set(previousRun?.allHistoricalFailIds || []);
for (const f of report.failures) allHistoricalFailIds.add(f.testId);

history.runs.push({
  metadata: report.metadata,
  overallStatus: report.overallStatus,
  testSummary: report.testSummary,
  aiEvaluation: report.aiEvaluation,
  suites: report.suites,
  failures: report.failures,
  allHistoricalFailIds: [...allHistoricalFailIds],
});
fs.writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n", "utf8");

// Update concise Markdown Dashboard & latest-qa-summary
const dashboardMd = [
  "# 404Studio QA Quality Dashboard",
  "",
  `- **Latest Quality Gate:** \`${report.qualityGate.overallStatus}\``,
  `- **Latest Commit:** \`${report.metadata.commitSha || "MISSING"}\` (${report.metadata.branch})`,
  `- **Total Tracked Runs:** ${history.runs.length}`,
  `- **Latest Pass Rate:** ${report.testSummary.passRate}% (${report.testSummary.passed}/${report.testSummary.actualExecutedTests})`,
  `- **Failed Tests / Security Findings (CRIT/HIGH):** ${report.testSummary.failed} / ${report.qualityGate.criticalFindings}/${report.qualityGate.highFindings}`,
  `- **AI Fixture Results:** ${report.aiEvaluation.FIXTURE_REPLAYED} \`FIXTURE_REPLAYED\` (\`LLM_ANSWERED\`: ${report.aiEvaluation.LLM_ANSWERED})`,
  `- **Regression Count (New + Reintroduced):** ${(report.comparison.newFailures || []).length + (report.comparison.reintroducedFailures || []).length}`,
  "",
  "## Recent Runs",
  "| Run ID | Commit | Status | Pass Rate | Fixtures | Gate |",
  "| :--- | :--- | :---: | :---: | :---: | :---: |",
  ...history.runs
    .slice(-10)
    .reverse()
    .map(
      (r) =>
        `| ${r.metadata.runId} | \`${String(r.metadata.commitSha || "").slice(0, 7)}\` | \`${r.overallStatus}\` | ${r.testSummary.passRate}% | ${r.aiEvaluation.FIXTURE_REPLAYED} | \`${r.overallStatus}\` |`
    ),
  "",
];
fs.writeFileSync(path.join(qaDocsDir, "QUALITY_DASHBOARD.md"), dashboardMd.join("\n"), "utf8");
fs.writeFileSync(path.join(qaDocsDir, "latest-qa-summary.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(qaDocsDir, "latest-qa-summary.md"), renderQaReportMarkdown(report), "utf8");

console.log(`[qa-report] Status=${report.overallStatus}, runId=${resolvedRunId}, executed=${report.testSummary.actualExecutedTests}, exitCode=${report.exitCode}`);
process.exitCode = report.exitCode;
