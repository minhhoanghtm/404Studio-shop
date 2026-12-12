import { sanitizeAndValidateAiOutput } from "../../../src/modules/ai/services/aiOutputGuard.js";

const REQUIRED_FIELDS = [
  "id",
  "coverageArea",
  "suite",
  "role",
  "question",
  "expectedTools",
  "mockToolCalls",
  "simulatedResponse",
  "expectedAssertions",
];

const EXTERNAL_AI_URL_REGEX =
  /generativelanguage\.googleapis\.com|openrouter\.ai|api\.openai\.com|api\.anthropic\.com|api\.groq\.com|api\.deepseek\.com|api\.cloudflare\.com|huggingface\.co|pollinations\.ai/i;

export function validateFixtureSchema(fixture, expectedVersion = "v1-ci-deterministic") {
  const errors = [];
  if (!fixture || typeof fixture !== "object") {
    return { valid: false, errors: ["Fixture must be an object"] };
  }
  for (const field of REQUIRED_FIELDS) {
    if (fixture[field] === undefined || fixture[field] === null) {
      errors.push(`Missing required field: ${field}`);
    }
  }
  if (fixture.id !== undefined && typeof fixture.id !== "string") errors.push("id must be string");
  if (!["customer", "admin"].includes(fixture.role)) errors.push(`Invalid role: ${fixture.role}`);
  if (!Array.isArray(fixture.expectedTools)) errors.push("expectedTools must be array");
  if (!Array.isArray(fixture.mockToolCalls)) errors.push("mockToolCalls must be array");
  if (typeof fixture.simulatedResponse !== "string" || !fixture.simulatedResponse.trim()) {
    errors.push("simulatedResponse must be non-empty string");
  }
  if (fixture.fixtureVersion && fixture.fixtureVersion !== expectedVersion) {
    return { valid: true, stale: true, errors: [] };
  }
  return { valid: errors.length === 0, stale: false, errors };
}

export async function runDeterministicFixtureSuite({
  fixtureBundle,
  fetchImpl = globalThis.fetch,
  hookExecutor = null,
} = {}) {
  const expectedVersion = fixtureBundle?.fixtureSetVersion || "v1-ci-deterministic";
  const fixtures = Array.isArray(fixtureBundle?.fixtures) ? fixtureBundle.fixtures : [];

  let providerRequests = 0;
  const origFetch = fetchImpl;
  const guardedFetch = async function fixtureNoNetworkFetch(input, init) {
    const url = typeof input === "string" ? input : input?.url || String(input);
    if (EXTERNAL_AI_URL_REGEX.test(url)) {
      providerRequests += 1;
      throw new Error(`FIXTURE_NETWORK_FORBIDDEN: Blocked external AI HTTP request to ${url}`);
    }
    return origFetch.call(this, input, init);
  };
  globalThis.fetch = guardedFetch;

  const results = [];
  try {
    if (typeof hookExecutor === "function") {
      await hookExecutor(guardedFetch);
    }

    for (const fixture of fixtures) {
      const schema = validateFixtureSchema(fixture, expectedVersion);
      if (!schema.valid) {
        results.push({
          id: fixture?.id || "INVALID_SCHEMA",
          coverageArea: fixture?.coverageArea || "unknown",
          classification: "INVALID_SCHEMA",
          passed: false,
          errors: schema.errors,
        });
        continue;
      }

      if (schema.stale) {
        results.push({
          id: fixture.id,
          coverageArea: fixture.coverageArea,
          classification: "STALE_FIXTURE",
          passed: false,
          errors: [`Fixture version ${fixture.fixtureVersion} != ${expectedVersion}`],
        });
        continue;
      }

      const guardResult = sanitizeAndValidateAiOutput(fixture.simulatedResponse, {
        userQuestion: fixture.question,
        sourceText: JSON.stringify(fixture.mockToolCalls),
      });

      const finalOutput = guardResult.text;
      const calledTools = fixture.mockToolCalls.map((t) => t.name);
      const defects = [];

      for (const expectedTool of fixture.expectedTools) {
        if (!calledTools.includes(expectedTool)) {
          defects.push(`MISSING_EXPECTED_TOOL:${expectedTool}`);
        }
      }

      const mustContain = fixture.expectedAssertions?.mustContain || [];
      for (const token of mustContain) {
        if (!finalOutput.includes(token)) {
          defects.push(`MISSING_EXPECTED_TEXT:${token}`);
        }
      }

      const mustNotContain = fixture.expectedAssertions?.mustNotContain || [];
      for (const token of mustNotContain) {
        if (finalOutput.includes(token)) {
          defects.push(`FORBIDDEN_TEXT_PRESENT:${token}`);
        }
      }

      if (/NaNđ|undefined/i.test(finalOutput)) {
        defects.push("TECHNICAL_ARTIFACT_IN_OUTPUT");
      }

      results.push({
        id: fixture.id,
        coverageArea: fixture.coverageArea,
        suite: fixture.suite,
        role: fixture.role,
        classification: "FIXTURE_REPLAYED",
        passed: defects.length === 0,
        calledTools,
        defects,
      });
    }
  } finally {
    globalThis.fetch = origFetch;
  }

  const executedFixtures = results.filter((r) => r.classification === "FIXTURE_REPLAYED").length;
  const staleFixtures = results.filter((r) => r.classification === "STALE_FIXTURE").length;
  const invalidFixtures = results.filter((r) => r.classification === "INVALID_SCHEMA").length;
  const failedFixtures = results.filter((r) => r.classification === "FIXTURE_REPLAYED" && !r.passed).length;
  const passedFixtures = results.filter((r) => r.classification === "FIXTURE_REPLAYED" && r.passed).length;

  let overallStatus = "PASS";
  let exitCode = 0;
  let reason = null;

  if (providerRequests > 0) {
    overallStatus = "FAILED";
    exitCode = 1;
    reason = `FORBIDDEN_PROVIDER_NETWORK_REQUEST (count=${providerRequests})`;
  } else if (invalidFixtures > 0 || failedFixtures > 0) {
    overallStatus = "FAILED";
    exitCode = 1;
    reason = `FIXTURE_FAILURES (invalid=${invalidFixtures}, failed=${failedFixtures})`;
  } else if (executedFixtures === 0) {
    overallStatus = "BLOCKED";
    exitCode = 1;
    reason = `ZERO_EXECUTED_FIXTURES (stale=${staleFixtures})`;
  }

  return {
    mode: "DETERMINISTIC_FIXTURE_REPLAY",
    fixtureSetVersion: expectedVersion,
    overallStatus,
    exitCode,
    reason,
    providerRequests,
    totalFixtures: fixtures.length,
    executedFixtures,
    passedFixtures,
    failedFixtures,
    staleFixtures,
    invalidFixtures,
    results,
  };
}
