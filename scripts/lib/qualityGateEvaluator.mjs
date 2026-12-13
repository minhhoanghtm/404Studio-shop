export const VALID_STATUSES = new Set(["PASS", "FAIL", "BLOCKED", "SKIPPED", "NOT_APPLICABLE"]);
export const VALID_SEVERITIES = new Set(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

export const DEFAULT_REQUIRED_GATES = [
  "security",
  "frontend",
  "backend",
  "backend-qa-offline",
  "backend-atomicity",
  "docker",
  "ai-service",
  "e2e",
  "dev-startup-smoke",
];

/**
 * Maps GitHub Actions `needs.<job>.result` (success, failure, cancelled, skipped)
 * or explicit QA status into the 5 canonical gate statuses.
 */
export function normalizeGateStatus(raw) {
  const val = String(raw || "").trim().toUpperCase();
  if (val === "SUCCESS" || val === "PASS") return "PASS";
  if (val === "FAILURE" || val === "FAIL" || val === "FAILED") return "FAIL";
  if (val === "BLOCKED") return "BLOCKED";
  if (val === "CANCELLED" || val === "SKIPPED") return "SKIPPED";
  if (val === "NOT_APPLICABLE") return "NOT_APPLICABLE";
  return "BLOCKED";
}

export function createFailureRecord({
  testId,
  workflow = "CI Quality Gates & Security",
  commitSha = "unknown",
  errorMessage,
  severity = "HIGH",
  rootCause = "Under investigation",
  relatedFile = "unknown",
  status = "OPEN",
}) {
  const normSeverity = VALID_SEVERITIES.has(String(severity).toUpperCase())
    ? String(severity).toUpperCase()
    : "HIGH";
  return {
    testId: String(testId || "UNKNOWN_TEST"),
    workflow,
    commitSha,
    errorMessage: String(errorMessage || "Gate check failed"),
    severity: normSeverity,
    rootCause,
    relatedFile,
    status,
  };
}

/**
 * Central Quality Gate decision engine.
 * - Required jobs must all be PASS.
 * - Optional jobs may be NOT_APPLICABLE without failing the gate.
 * - Any CRITICAL or HIGH security finding fails the gate.
 * - Reporting failures NEVER distort the gate decision.
 */
export function evaluateCentralQualityGate({
  requiredJobs = {},
  optionalJobs = {},
  securityFindings = [],
  fixtureReplay = null,
  commitSha = "local",
  workflow = "CI Quality Gates & Security",
  reportingStatus = "PASS",
} = {}) {
  const failures = [];
  const jobSummary = {};

  let hasRequiredFail = false;
  let hasRequiredBlocked = false;
  let hasRequiredSkipped = false;

  for (const [jobName, rawResult] of Object.entries(requiredJobs)) {
    const status = normalizeGateStatus(rawResult);
    jobSummary[jobName] = { required: true, status };
    if (status === "FAIL") {
      hasRequiredFail = true;
      failures.push(
        createFailureRecord({
          testId: `JOB:${jobName}`,
          workflow,
          commitSha,
          errorMessage: `Required job '${jobName}' failed`,
          severity: jobName === "security" ? "CRITICAL" : "HIGH",
          rootCause: `Job '${jobName}' exited with status FAIL`,
          relatedFile: ".github/workflows/ci.yml",
        })
      );
    } else if (status === "BLOCKED") {
      hasRequiredBlocked = true;
      failures.push(
        createFailureRecord({
          testId: `JOB:${jobName}`,
          workflow,
          commitSha,
          errorMessage: `Required job '${jobName}' is BLOCKED`,
          severity: "HIGH",
          rootCause: `Missing prerequisite or blocked state in '${jobName}'`,
          relatedFile: ".github/workflows/ci.yml",
        })
      );
    } else if (status === "SKIPPED" || status === "NOT_APPLICABLE") {
      hasRequiredSkipped = true;
      failures.push(
        createFailureRecord({
          testId: `JOB:${jobName}`,
          workflow,
          commitSha,
          errorMessage: `Required job '${jobName}' was ${status} (silent skip forbidden)`,
          severity: "HIGH",
          rootCause: `Required job '${jobName}' did not execute`,
          relatedFile: ".github/workflows/ci.yml",
        })
      );
    }
  }

  for (const [jobName, rawResult] of Object.entries(optionalJobs)) {
    const status = normalizeGateStatus(rawResult);
    jobSummary[jobName] = { required: false, status };
    if (status === "FAIL") {
      failures.push(
        createFailureRecord({
          testId: `OPT_JOB:${jobName}`,
          workflow,
          commitSha,
          errorMessage: `Optional job '${jobName}' failed`,
          severity: "MEDIUM",
          rootCause: `Optional job '${jobName}' exited with FAIL`,
          relatedFile: ".github/workflows/ci.yml",
        })
      );
    }
  }

  for (const finding of securityFindings) {
    const sev = String(finding?.severity || "HIGH").toUpperCase();
    if (sev === "CRITICAL" || sev === "HIGH") {
      hasRequiredFail = true;
      failures.push(
        createFailureRecord({
          testId: finding.testId || "SECURITY_FINDING",
          workflow,
          commitSha,
          errorMessage: finding.errorMessage || "Critical/High security finding",
          severity: sev,
          rootCause: finding.rootCause || "Security gate violation",
          relatedFile: finding.relatedFile || "unknown",
        })
      );
    }
  }

  if (fixtureReplay) {
    const fStatus = normalizeGateStatus(fixtureReplay.overallStatus);
    if (fStatus !== "PASS" || Number(fixtureReplay.providerRequests || 0) > 0) {
      if (fStatus === "BLOCKED") hasRequiredBlocked = true;
      else hasRequiredFail = true;
      failures.push(
        createFailureRecord({
          testId: "AI_FIXTURE_REPLAY",
          workflow,
          commitSha,
          errorMessage: `Deterministic fixture replay status=${fStatus}, providerRequests=${fixtureReplay.providerRequests || 0}`,
          severity: Number(fixtureReplay.providerRequests || 0) > 0 ? "CRITICAL" : "HIGH",
          rootCause: fixtureReplay.reason || "Fixture replay did not pass",
          relatedFile: "backend/tests/ai-eval/fixtures/ci-deterministic-fixtures.json",
        })
      );
    }
  }

  let overallStatus = "PASS";
  let exitCode = 0;

  if (hasRequiredFail) {
    overallStatus = "FAIL";
    exitCode = 1;
  } else if (hasRequiredBlocked) {
    overallStatus = "BLOCKED";
    exitCode = 1;
  } else if (hasRequiredSkipped) {
    overallStatus = "SKIPPED";
    exitCode = 1;
  } else if (Object.keys(requiredJobs).length === 0) {
    overallStatus = "BLOCKED";
    exitCode = 1;
  }

  return {
    gateName: "Quality Gate",
    commitSha,
    workflow,
    overallStatus,
    exitCode,
    jobSummary,
    failures,
    reportingStatusNote: `Reporting status (${normalizeGateStatus(reportingStatus)}) is isolated from gate decision.`,
  };
}
