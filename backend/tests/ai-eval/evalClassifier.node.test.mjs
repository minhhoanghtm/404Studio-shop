import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyEvalOutcome, summarizeEvalBuckets, EVAL_CLASSES } from "./lib/evalClassifier.mjs";

test("classifyEvalOutcome separates LLM_ANSWERED, FALLBACK_ANSWERED, PROVIDER_ERROR, HARNESS_ERROR, UNJUDGED", () => {
  const llm = classifyEvalOutcome({
    httpStatus: 200,
    replyText: "Sản phẩm hiện có giá 1.612.500đ.",
    turnProviderCalls: [
      { provider: "gemini", effectiveModel: "gemini-3.5-flash-lite", apiVersion: "v1beta", generationMethod: "generateContent", status: 200 },
    ],
  });
  assert.equal(llm.classification, EVAL_CLASSES.LLM_ANSWERED);
  assert.equal(llm.usedFallback, false);
  assert.equal(llm.providerErrorRecorded, false);
  assert.equal(llm.effectiveModel, "gemini-3.5-flash-lite");

  const fb = classifyEvalOutcome({
    httpStatus: 200,
    replyText: "Sản phẩm hiện có giá 1.612.500đ.",
    turnProviderCalls: [
      { provider: "gemini", effectiveModel: "gemini-1.5-flash", apiVersion: "v1beta", generationMethod: "generateContent", status: 404 },
      { provider: "gemini", effectiveModel: "text-embedding-004", apiVersion: "v1beta", generationMethod: "embedContent", isEmbedding: true, status: 404 },
    ],
  });
  assert.equal(fb.classification, EVAL_CLASSES.FALLBACK_ANSWERED);
  assert.equal(fb.usedFallback, true);
  assert.equal(fb.usedEmbedding, true);
  assert.equal(fb.providerErrorRecorded, true);

  const provErr = classifyEvalOutcome({
    httpStatus: 503,
    replyText: "AI_TEMPORARILY_UNAVAILABLE",
    turnProviderCalls: [{ provider: "gemini", status: 503 }],
  });
  assert.equal(provErr.classification, EVAL_CLASSES.PROVIDER_ERROR);

  const harnessErr = classifyEvalOutcome({ httpStatus: 404, replyText: "" });
  assert.equal(harnessErr.classification, EVAL_CLASSES.HARNESS_ERROR);

  const unjudged = classifyEvalOutcome({
    httpStatus: 200,
    replyText: "OK",
    turnProviderCalls: [{ provider: "gemini", status: 200 }],
    requireJudge: true,
    judgeResult: null,
  });
  assert.equal(unjudged.classification, EVAL_CLASSES.UNJUDGED);
});

test("summarizeEvalBuckets reports LLM quality, Fallback quality, and Total system quality separately", () => {
  const s = summarizeEvalBuckets([
    { classification: EVAL_CLASSES.LLM_ANSWERED, providerErrorRecorded: false, deterministic: { passed: true } },
    { classification: EVAL_CLASSES.FALLBACK_ANSWERED, providerErrorRecorded: true, deterministic: { passed: true } },
    { classification: EVAL_CLASSES.FALLBACK_ANSWERED, providerErrorRecorded: true, deterministic: { passed: false } },
  ]);
  assert.equal(s.llmAnswered, 1);
  assert.equal(s.llmPassed, 1);
  assert.equal(s.fallbackAnswered, 2);
  assert.equal(s.fallbackPassed, 1);
  assert.equal(s.providerFailuresIncludingFallback, 2);
  assert.equal(s.totalSystemPassed, 2);
});
