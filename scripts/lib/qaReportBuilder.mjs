import fs from "node:fs";
import path from "node:path";

const SECRET_AND_PII_PATTERNS = [
  { pattern: /AIza[0-9A-Za-z_-]{10,}/g, replacement: "***REDACTED_API_KEY***" },
  { pattern: /sk-or-v1-[0-9A-Za-z_-]{10,}/g, replacement: "***REDACTED_TOKEN***" },
  { pattern: /ghp_[0-9A-Za-z]{20,}/g, replacement: "***REDACTED_GH_TOKEN***" },
  { pattern: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer ***REDACTED***" },
  { pattern: /mongodb(?:\+srv)?:\/\/[^/\s]+:[^@\s]+@/gi, replacement: "mongodb://***:***@" },
  { pattern: /(password|passWord|secret|apiKey|token)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, replacement: "$1=***REDACTED***" },
  { pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, replacement: "***@***.***" },
  { pattern: /(?:\+84|0)(?:3|5|7|8|9)\d{8}\b/g, replacement: "***REDACTED_PHONE***" },
];

export function redactSensitiveData(input) {
  let out = String(input ?? "");
  for (const { pattern, replacement } of SECRET_AND_PII_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function sanitizeObject(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === "string") return redactSensitiveData(obj);
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  if (typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = sanitizeObject(v);
    }
    return out;
  }
  return obj;
}

export function compareWithPreviousRun(currentReport, previousReport) {
  if (!previousReport) {
    return {
      comparable: false,
      warning: "No previous run in history to compare.",
      newFailures: [],
      existingFailures: [],
      fixedFailures: [],
      reintroducedFailures: [],
      environmentFailures: [],
    };
  }

  const prevEnv = previousReport.metadata?.environment;
  const currEnv = currentReport.metadata?.environment;
  const prevSuites = (previousReport.suites || []).map((s) => s.suiteId).sort().join(",");
  const currSuites = (currentReport.suites || []).map((s) => s.suiteId).sort().join(",");
  const comparable = prevEnv === currEnv && prevSuites === currSuites;
  const warning = comparable
    ? null
    : `Scope/environment difference detected (prevEnv=${prevEnv} vs currEnv=${currEnv}, prevSuites=${prevSuites} vs currSuites=${currSuites}). Comparison is advisory only.`;

  const prevFailIds = new Set((previousReport.failures || []).map((f) => f.testId));
  const historicalEverFailed = new Set(previousReport.allHistoricalFailIds || [...prevFailIds]);

  const currFailures = currentReport.failures || [];
  const currFailIds = new Set(currFailures.map((f) => f.testId));

  const newFailures = [];
  const existingFailures = [];
  const reintroducedFailures = [];
  const environmentFailures = [];

  for (const f of currFailures) {
    if (/ENV|REDIS|MONGO|NETWORK|TIMEOUT/i.test(f.rootCause || f.errorSummary || "")) {
      environmentFailures.push({ ...f, regressionType: "Environment Failure" });
    } else if (prevFailIds.has(f.testId)) {
      existingFailures.push({ ...f, regressionType: "Existing Failure" });
    } else if (historicalEverFailed.has(f.testId)) {
      reintroducedFailures.push({ ...f, regressionType: "Reintroduced Failure" });
    } else {
      newFailures.push({ ...f, regressionType: "New Failure" });
    }
  }

  const fixedFailures = (previousReport.failures || [])
    .filter((f) => !currFailIds.has(f.testId))
    .map((f) => ({
      ...f,
      regressionType: "Fixed Failure",
      note: "Not failing in current run (requires verification before permanent close).",
    }));

  return {
    comparable,
    warning,
    previousRunId: previousReport.metadata?.runId || null,
    previousCommitSha: previousReport.metadata?.commitSha || null,
    newFailures,
    existingFailures,
    fixedFailures,
    reintroducedFailures,
    environmentFailures,
  };
}

export function buildQaReport({
  metadata = {},
  suites = [],
  qualityGate = null,
  fixtureReplay = null,
  historicalReplay = null,
  expectedArtifacts = [],
  presentArtifacts = [],
  previousReport = null,
} = {}) {
  const commitSha = String(metadata.commitSha || "").trim();
  const runId = String(metadata.runId || "").trim() || `local-${Date.now()}`;
  const missingArtifacts = expectedArtifacts.filter((a) => !presentArtifacts.includes(a));

  let totalTests = 0;
  let passed = 0;
  let failed = 0;
  let blocked = 0;
  let skipped = 0;
  let notApplicable = 0;
  let inconsistentCounts = false;

  const normalizedSuites = suites.map((s) => {
    const sTotal = Number(s.total ?? 0);
    const sPassed = Number(s.passed ?? 0);
    const sFailed = Number(s.failed ?? 0);
    const sBlocked = Number(s.blocked ?? 0);
    const sSkipped = Number(s.skipped ?? 0);
    const sNotApplicable = Number(s.notApplicable ?? 0);
    if (sPassed + sFailed + sBlocked + sSkipped + sNotApplicable !== sTotal) {
      inconsistentCounts = true;
    }
    totalTests += sTotal;
    passed += sPassed;
    failed += sFailed;
    blocked += sBlocked;
    skipped += sSkipped;
    notApplicable += sNotApplicable;

    return {
      suiteId: s.suiteId || s.suiteName || "unknown",
      suiteName: s.suiteName || s.suiteId || "Unknown Suite",
      testCategory: s.testCategory || "general",
      total: sTotal,
      passed: sPassed,
      failed: sFailed,
      blocked: sBlocked,
      skipped: sSkipped,
      notApplicable: sNotApplicable,
      duration: Number(s.duration ?? 0),
      exitCode: Number(s.exitCode ?? (sFailed > 0 ? 1 : 0)),
      status: s.status || (sFailed > 0 ? "FAIL" : sBlocked > 0 ? "BLOCKED" : "PASS"),
    };
  });

  const actualExecutedTests = passed + failed;

  const aiEvaluation = {
    LLM_ANSWERED: Number(historicalReplay?.totalAnswered ?? 0),
    FALLBACK_ANSWERED: Number(historicalReplay?.fallbackAnswered ?? 0),
    FIXTURE_REPLAYED: Number(fixtureReplay?.executedFixtures ?? 0),
    PROVIDER_ERROR: Number(historicalReplay?.providerErrors ?? 0),
    HISTORICAL_REPLAY: Number(historicalReplay?.integrity?.replayedCount ?? 0),
    STALE: Number(historicalReplay?.integrity?.staleCount ?? 0),
    BLOCKED: historicalReplay?.overallStatus === "BLOCKED" ? 1 : 0,
  };

  const gateFailures = Array.isArray(qualityGate?.failures) ? qualityGate.failures : [];
  const failures = gateFailures.map((f) => ({
    testId: f.testId || "UNKNOWN",
    suite: f.suite || f.testId || "ci",
    severity: f.severity || "HIGH",
    commitSha: commitSha || "missing",
    workflow: f.workflow || metadata.workflowName || "CI",
    errorSummary: redactSensitiveData(f.errorMessage || f.errorSummary || "Failure"),
    relatedFile: f.relatedFile || "unknown",
    rootCause: redactSensitiveData(f.rootCause || "Under investigation"),
    previousOccurrence: null,
    currentStatus: f.status || "OPEN",
  }));

  for (const s of normalizedSuites) {
    if (s.failed > 0 && !failures.some((f) => f.suite === s.suiteId)) {
      failures.push({
        testId: `SUITE:${s.suiteId}`,
        suite: s.suiteId,
        severity: s.testCategory === "security" ? "CRITICAL" : "HIGH",
        commitSha: commitSha || "missing",
        workflow: metadata.workflowName || "CI",
        errorSummary: `${s.failed} failed test(s) in ${s.suiteName}`,
        relatedFile: s.suiteId,
        rootCause: `Exit code ${s.exitCode}`,
        previousOccurrence: null,
        currentStatus: "OPEN",
      });
    }
  }

  let overallStatus = "PASS";
  let exitCode = 0;
  const reasons = [];

  if (!commitSha) {
    overallStatus = "BLOCKED";
    exitCode = 1;
    reasons.push("MISSING_COMMIT_SHA");
  } else if (inconsistentCounts) {
    overallStatus = "FAIL";
    exitCode = 1;
    reasons.push("INCONSISTENT_TEST_COUNTS");
  } else if (actualExecutedTests === 0) {
    overallStatus = "BLOCKED";
    exitCode = 1;
    reasons.push("ZERO_EXECUTED_TESTS");
  } else if (qualityGate?.overallStatus === "FAIL" || failed > 0 || fixtureReplay?.overallStatus === "FAILED") {
    overallStatus = "FAIL";
    exitCode = 1;
    reasons.push("TEST_OR_GATE_FAILURE");
  } else if (qualityGate?.overallStatus === "BLOCKED" || qualityGate?.overallStatus === "SKIPPED" || blocked > 0) {
    overallStatus = "BLOCKED";
    exitCode = 1;
    reasons.push("BLOCKED_OR_SKIPPED_REQUIRED_GATE");
  } else if (missingArtifacts.length > 0) {
    overallStatus = "PARTIAL";
    exitCode = 0;
    reasons.push(`MISSING_ARTIFACTS:${missingArtifacts.join(",")}`);
  }

  const report = sanitizeObject({
    schemaVersion: "1.0.0",
    overallStatus,
    exitCode,
    reasons,
    metadata: {
      runId,
      workflowName: metadata.workflowName || "CI Quality Gates & Security",
      workflowRunId: metadata.workflowRunId || runId,
      branch: metadata.branch || "qa/automated-test-suite",
      commitSha: commitSha || null,
      baseCommitSha: metadata.baseCommitSha || null,
      timestamp: metadata.timestamp || new Date().toISOString(),
      triggerType: metadata.triggerType || "local",
      actor: metadata.actor ? redactSensitiveData(metadata.actor) : null,
      environment: metadata.environment || "ci-isolated",
      duration: Number(metadata.duration ?? 0),
    },
    testSummary: {
      totalTests,
      passed,
      failed,
      blocked,
      skipped,
      notApplicable,
      actualExecutedTests,
      passRate: actualExecutedTests > 0 ? Math.round((passed / actualExecutedTests) * 100) : 0,
    },
    suites: normalizedSuites,
    qualityGate: qualityGate
      ? {
          overallStatus: qualityGate.overallStatus,
          individualGateStatuses: qualityGate.jobSummary || {},
          criticalFindings: failures.filter((f) => f.severity === "CRITICAL").length,
          highFindings: failures.filter((f) => f.severity === "HIGH").length,
          mediumFindings: failures.filter((f) => f.severity === "MEDIUM").length,
          lowFindings: failures.filter((f) => f.severity === "LOW").length,
          failureRecords: failures,
        }
      : {
          overallStatus: "NOT_APPLICABLE",
          individualGateStatuses: {},
          criticalFindings: 0,
          highFindings: 0,
          mediumFindings: 0,
          lowFindings: 0,
          failureRecords: failures,
        },
    aiEvaluation,
    fixtureReplaySummary: fixtureReplay || null,
    historicalReplaySummary: historicalReplay
      ? {
          mode: historicalReplay.mode,
          overallStatus: historicalReplay.overallStatus,
          stale: aiEvaluation.STALE,
          replayed: aiEvaluation.HISTORICAL_REPLAY,
        }
      : null,
    missingArtifacts,
    failures,
  });

  report.comparison = compareWithPreviousRun(report, previousReport);
  return report;
}

export function renderQaReportMarkdown(report) {
  const m = report.metadata;
  const s = report.testSummary;
  const ai = report.aiEvaluation;
  const cmp = report.comparison || {};

  const byCat = (cat) => report.suites.filter((x) => x.testCategory === cat);
  const fmtSuites = (list) =>
    list.length
      ? list.map((x) => `- **${x.suiteName}** (\`${x.status}\`): ${x.passed}/${x.total} passed, ${x.failed} failed, ${x.duration}ms`).join("\n")
      : "- _None recorded in this run._";

  return [
    `# QA Report — Run \`${m.runId}\``,
    "",
    "## 1. Executive Summary",
    `- **Overall Status:** \`${report.overallStatus}\` (Exit Code: \`${report.exitCode}\`)`,
    `- **Executed Tests:** ${s.actualExecutedTests} / ${s.totalTests} (Pass Rate: ${s.passRate}%)`,
    `- **Reasons:** ${report.reasons.length ? report.reasons.join(", ") : "All checks satisfied"}`,
    "",
    "## 2. Run Metadata",
    `- **Run ID:** \`${m.runId}\` | **Workflow:** ${m.workflowName} (\`${m.workflowRunId}\`)`,
    `- **Branch:** \`${m.branch}\` | **Commit SHA:** \`${m.commitSha || "MISSING"}\``,
    `- **Timestamp:** \`${m.timestamp}\` | **Environment:** \`${m.environment}\` | **Duration:** ${m.duration}ms`,
    "",
    "## 3. Quality Gate Summary",
    `- **Gate Status:** \`${report.qualityGate.overallStatus}\``,
    `- **Findings (CRITICAL/HIGH/MEDIUM/LOW):** ${report.qualityGate.criticalFindings} / ${report.qualityGate.highFindings} / ${report.qualityGate.mediumFindings} / ${report.qualityGate.lowFindings}`,
    "",
    "## 4. Backend Test Results",
    fmtSuites(byCat("backend")),
    "",
    "## 5. Frontend Test Results",
    fmtSuites(byCat("frontend")),
    "",
    "## 6. AI Service Results",
    fmtSuites(byCat("ai-service")),
    "",
    "## 7. Security Results",
    fmtSuites(byCat("security")),
    "",
    "## 8. Integration Test Results",
    fmtSuites(byCat("integration")),
    "",
    "## 9. E2E Results",
    fmtSuites(byCat("e2e")),
    "",
    "## 10. AI Fixture Evaluation",
    `- **FIXTURE_REPLAYED:** ${ai.FIXTURE_REPLAYED} (strictly separated from \`LLM_ANSWERED\`: ${ai.LLM_ANSWERED})`,
    "",
    "## 11. Historical Replay Status",
    `- **HISTORICAL_REPLAY:** ${ai.HISTORICAL_REPLAY} | **STALE:** ${ai.STALE} | **BLOCKED:** ${ai.BLOCKED}`,
    "",
    "## 12. Failed Test Details",
    report.failures.length
      ? report.failures.map((f) => `- [${f.severity}] **${f.testId}** (${f.suite}): ${f.errorSummary} (\`${f.relatedFile}\`)`).join("\n")
      : "- _Zero failures._",
    "",
    "## 13. Regression Findings",
    `- **New Failures:** ${(cmp.newFailures || []).length} | **Existing:** ${(cmp.existingFailures || []).length} | **Fixed:** ${(cmp.fixedFailures || []).length} | **Reintroduced:** ${(cmp.reintroducedFailures || []).length} | **Environment:** ${(cmp.environmentFailures || []).length}`,
    ...(cmp.warning ? [`- **Comparison Warning:** ${cmp.warning}`] : []),
    "",
    "## 14. Comparison with Previous Run",
    `- **Previous Run:** \`${cmp.previousRunId || "N/A"}\` (\`${cmp.previousCommitSha || "N/A"}\`) | **Comparable:** ${Boolean(cmp.comparable)}`,
    "",
    "## 15. Recommendations",
    report.overallStatus === "PASS"
      ? "- Quality Gate and suites passed. Ready for review."
      : "- Resolve all CRITICAL/HIGH failures or missing artifacts before merging.",
    "",
  ].join("\n");
}

export function resolveUniqueReportPaths(reportsDir, runId) {
  fs.mkdirSync(reportsDir, { recursive: true });
  const safeId = String(runId || "run").replace(/[^a-zA-Z0-9._-]/g, "_");
  let candidate = safeId;
  let seq = 1;
  while (
    fs.existsSync(path.join(reportsDir, `qa-report-${candidate}.json`)) ||
    fs.existsSync(path.join(reportsDir, `qa-report-${candidate}.md`))
  ) {
    seq += 1;
    candidate = `${safeId}-dup-${seq}`;
  }
  return {
    resolvedRunId: candidate,
    jsonPath: path.join(reportsDir, `qa-report-${candidate}.json`),
    mdPath: path.join(reportsDir, `qa-report-${candidate}.md`),
  };
}
