import { test } from "node:test";
import assert from "node:assert/strict";
import { runDeterministicFixtureSuite } from "./lib/fixtureReplayRunner.mjs";
import { classifyReplayExecution } from "./lib/replayIntegrity.mjs";

const validFixture = {
  id: "FIX-SAMPLE-1",
  coverageArea: "Product price grounding",
  suite: "customer-stylist",
  role: "customer",
  question: "Áo Blazer giá bao nhiêu?",
  expectedTools: ["get_product_price"],
  mockToolCalls: [{ name: "get_product_price", args: {}, result: { price: 1500000 } }],
  simulatedResponse: "Áo Blazer có giá 1.500.000đ.",
  expectedAssertions: { mustContain: ["1.500.000"], mustNotContain: ["NaNđ"] },
};

test("1. Zero fixtures returns BLOCKED and exitCode 1", async () => {
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [] },
  });
  assert.equal(res.overallStatus, "BLOCKED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.executedFixtures, 0);
  assert.equal(res.providerRequests, 0);
});

test("2. All fixtures valid returns PASS, exitCode 0, and FIXTURE_REPLAYED (never LLM_ANSWERED)", async () => {
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [validFixture] },
  });
  assert.equal(res.overallStatus, "PASS");
  assert.equal(res.exitCode, 0);
  assert.equal(res.executedFixtures, 1);
  assert.equal(res.results[0].classification, "FIXTURE_REPLAYED");
  assert.notEqual(res.results[0].classification, "LLM_ANSWERED");
  assert.equal(res.providerRequests, 0);
});

test("3. Fixture assertion mismatch returns FAILED and exitCode 1", async () => {
  const badOutputFixture = {
    ...validFixture,
    id: "FIX-MISMATCH",
    simulatedResponse: "Áo Blazer giá 999.000đ.",
  };
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [badOutputFixture] },
  });
  assert.equal(res.overallStatus, "FAILED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.failedFixtures, 1);
});

test("4. Invalid fixture schema returns FAILED and exitCode 1", async () => {
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [{ id: "BROKEN" }] },
  });
  assert.equal(res.overallStatus, "FAILED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.invalidFixtures, 1);
  assert.equal(res.results[0].classification, "INVALID_SCHEMA");
});

test("5. Stale historical recordings return BLOCKED and exitCode 1", () => {
  const res = classifyReplayExecution({
    isLive: false,
    suiteResults: [
      {
        suite: "customer-stylist",
        cases: [{ id: "CUS-02", classification: "STALE_OR_UNRECORDED", passed: false }],
      },
    ],
  });
  assert.equal(res.overallStatus, "BLOCKED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.staleCount, 1);
});

test("6. Mixed valid and stale fixtures classify accurately without counting stale as pass", async () => {
  const staleFixture = { ...validFixture, id: "FIX-STALE", fixtureVersion: "v0-old" };
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [validFixture, staleFixture] },
  });
  assert.equal(res.executedFixtures, 1);
  assert.equal(res.passedFixtures, 1);
  assert.equal(res.staleFixtures, 1);
  assert.equal(res.results[0].classification, "FIXTURE_REPLAYED");
  assert.equal(res.results[1].classification, "STALE_FIXTURE");
});

test("7. Provider network request during fixture replay causes immediate FAIL", async () => {
  const res = await runDeterministicFixtureSuite({
    fixtureBundle: { fixtureSetVersion: "v1-ci-deterministic", fixtures: [validFixture] },
    hookExecutor: async (guardedFetch) => {
      await guardedFetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent").catch(() => {});
    },
  });
  assert.equal(res.overallStatus, "FAILED");
  assert.equal(res.exitCode, 1);
  assert.equal(res.providerRequests, 1);
});
