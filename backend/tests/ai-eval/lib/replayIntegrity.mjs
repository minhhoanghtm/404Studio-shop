/**
 * Evaluates offline replay integrity so STALE or empty replay runs
 * never silently pass CI.
 */
export function classifyReplayExecution({ isLive = false, suiteResults = [], allowEmptyReplay = false } = {}) {
  let answeredCount = 0;
  let staleCount = 0;
  let skippedCount = 0;
  let capabilityGapCount = 0;
  let providerErrorCount = 0;
  let failedCount = 0;
  let passedCount = 0;

  for (const suite of suiteResults) {
    const cases = Array.isArray(suite.cases) ? suite.cases : [];
    for (const c of cases) {
      if (c.classification === "STALE_OR_UNRECORDED") {
        staleCount += 1;
      } else if (c.classification === "SKIPPED") {
        skippedCount += 1;
      } else if (c.classification === "CAPABILITY_GAP") {
        capabilityGapCount += 1;
      } else if (c.classification === "PROVIDER_ERROR") {
        providerErrorCount += 1;
      } else if (c.classification === "ANSWERED") {
        answeredCount += 1;
        if (c.passed) passedCount += 1;
        else failedCount += 1;
      }
    }
  }

  const replayedCount = answeredCount + capabilityGapCount;

  if (!isLive && replayedCount === 0) {
    return {
      overallStatus: "BLOCKED",
      exitCode: allowEmptyReplay ? 0 : 1,
      reason: `ZERO_VALID_REPLAYS (stale=${staleCount}, skipped=${skippedCount}, providerErrors=${providerErrorCount})`,
      replayedCount,
      answeredCount,
      passedCount,
      failedCount,
      staleCount,
      skippedCount,
      capabilityGapCount,
      providerErrorCount,
    };
  }

  if (failedCount > 0 || providerErrorCount > 0) {
    return {
      overallStatus: "FAILED",
      exitCode: 1,
      reason: `EVAL_FAILURES (failed=${failedCount}, providerErrors=${providerErrorCount})`,
      replayedCount,
      answeredCount,
      passedCount,
      failedCount,
      staleCount,
      skippedCount,
      capabilityGapCount,
      providerErrorCount,
    };
  }

  return {
    overallStatus: "PASS",
    exitCode: 0,
    reason: null,
    replayedCount,
    answeredCount,
    passedCount,
    failedCount,
    staleCount,
    skippedCount,
    capabilityGapCount,
    providerErrorCount,
  };
}
