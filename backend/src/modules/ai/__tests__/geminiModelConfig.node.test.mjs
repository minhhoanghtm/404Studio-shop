import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GEMINI_GENERATION_MODEL,
  DEFAULT_GEMINI_EMBEDDING_MODEL,
  DEFAULT_GEMINI_EMBEDDING_DIMENSIONS,
  getGeminiGenerationModel,
  getGeminiEmbeddingConfig,
} from "../config/geminiModelConfig.js";
import { GeminiProvider as AdminGeminiProvider } from "../providers/GeminiProvider.js";
import { GeminiProvider as CustomerGeminiProvider } from "../../communication/aiChat/providers/GeminiProvider.js";
import { GeminiEmbeddingProvider } from "../providers/GeminiEmbeddingProvider.js";
import { EmbeddingService } from "../services/embedding.service.js";

test("1. Unified Gemini model config rejects deprecated models and prevents drift across providers", () => {
  const prevDirect = process.env.GEMINI_DIRECT_MODEL;
  const prevModel = process.env.GEMINI_MODEL;
  const prevEval = process.env.AI_EVAL_GEMINI_MODEL;
  const prevEmb = process.env.GEMINI_EMBEDDING_MODEL;
  const prevDim = process.env.EMBEDDING_DIMENSIONS;

  try {
    process.env.GEMINI_DIRECT_MODEL = "gemini-3.5-flash-lite";
    delete process.env.GEMINI_MODEL;
    delete process.env.AI_EVAL_GEMINI_MODEL;

    const adminProv = new AdminGeminiProvider("fake-key");
    const custProv = new CustomerGeminiProvider({ apiKey: "fake-key" });
    assert.equal(adminProv.defaultDirectModel, "gemini-3.5-flash-lite");
    assert.equal(custProv.model, "gemini-3.5-flash-lite");

    // Deprecated models must not be used
    assert.equal(getGeminiGenerationModel("gemini-1.5-flash"), DEFAULT_GEMINI_GENERATION_MODEL);
    assert.equal(getGeminiEmbeddingConfig("text-embedding-004").model, DEFAULT_GEMINI_EMBEDDING_MODEL);

    process.env.GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
    process.env.EMBEDDING_DIMENSIONS = "768";
    const embProv = new GeminiEmbeddingProvider({ apiKey: "fake-key" });
    assert.equal(embProv.model, "gemini-embedding-001");
    assert.equal(embProv.dimensions, 768);
  } finally {
    if (prevDirect !== undefined) process.env.GEMINI_DIRECT_MODEL = prevDirect;
    else delete process.env.GEMINI_DIRECT_MODEL;
    if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
    else delete process.env.GEMINI_MODEL;
    if (prevEval !== undefined) process.env.AI_EVAL_GEMINI_MODEL = prevEval;
    else delete process.env.AI_EVAL_GEMINI_MODEL;
    if (prevEmb !== undefined) process.env.GEMINI_EMBEDDING_MODEL = prevEmb;
    else delete process.env.GEMINI_EMBEDDING_MODEL;
    if (prevDim !== undefined) process.env.EMBEDDING_DIMENSIONS = prevDim;
    else delete process.env.EMBEDDING_DIMENSIONS;
  }
});

test("2. Customer GeminiProvider and GeminiEmbeddingProvider build URLs and payloads with unified model (mocked fetch)", async () => {
  const origFetch = globalThis.fetch;
  const seenRequests = [];

  globalThis.fetch = async (url, init) => {
    seenRequests.push({ url: String(url), body: JSON.parse(init?.body || "{}") });
    if (String(url).includes(":embedContent")) {
      return new Response(JSON.stringify({ embedding: { values: new Array(768).fill(0.01) } }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: "Xin chào" }] } }],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3, totalTokenCount: 8 },
      }),
      { status: 200 }
    );
  };

  try {
    const cust = new CustomerGeminiProvider({ apiKey: "test-key", model: "gemini-3.5-flash-lite" });
    const chatRes = await cust.chat({ messages: [{ role: "user", content: "hi" }] });
    assert.equal(chatRes.content, "Xin chào");
    assert.ok(seenRequests[0].url.includes("/v1beta/models/gemini-3.5-flash-lite:generateContent"));
    assert.equal(seenRequests[0].url.includes("gemini-1.5-flash"), false);

    const emb = new GeminiEmbeddingProvider({ apiKey: "test-key" });
    const embRes = await emb.embedText("áo sơ mi");
    assert.equal(embRes.dimensions, DEFAULT_GEMINI_EMBEDDING_DIMENSIONS);
    assert.ok(seenRequests[1].url.includes(`/v1beta/models/${DEFAULT_GEMINI_EMBEDDING_MODEL}:embedContent`));
    assert.equal(seenRequests[1].body.outputDimensionality, DEFAULT_GEMINI_EMBEDDING_DIMENSIONS);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("3. EmbeddingService treats 404 NOT_FOUND as non-retryable and trips circuit breaker", () => {
  const svc = new EmbeddingService({ maxRetries: 2 });
  const err404 = new Error("Gemini Embedding failed: 404 - NOT_FOUND");
  err404.status = 404;
  assert.equal(svc._isRetryableError(err404), false);
  assert.equal(svc._isBillingOrAuthError(err404), true);
});
