import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evalRoot = __dirname;
const backendRoot = path.resolve(__dirname, "../..");
const rootDir = path.resolve(backendRoot, "..");
const require = createRequire(path.join(backendRoot, "package.json"));
const dotenv = require("dotenv");

// 1. Load QA env strictly (never production backend/.env)
const envQaPath = path.join(backendRoot, ".env.qa");
if (fs.existsSync(envQaPath)) dotenv.config({ path: envQaPath, override: true });
for (const localPath of [path.join(rootDir, ".env.qa.local"), path.join(backendRoot, ".env.qa.local")]) {
  if (fs.existsSync(localPath)) dotenv.config({ path: localPath, override: true });
}

if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const qaGeminiKey = (process.env.AI_EVAL_GEMINI_API_KEY || "").trim();
if (!qaGeminiKey) {
  throw new Error("QA_KEY_REQUIRED: AI_EVAL_GEMINI_API_KEY missing.");
}

const isPlanOnly = process.argv.includes("--plan");
const fromArg = process.argv.find((a) => a.startsWith("--from="));
const startStep = fromArg ? Math.max(1, Number(fromArg.split("=")[1]) || 1) : 1;

// Force QA-only Gemini key and disable all paid providers & retries
process.env.GEMINI_API_KEY = qaGeminiKey;
process.env.OPENROUTER_API_KEY = "";
process.env.OPENAI_API_KEY = "";
process.env.ANTHROPIC_API_KEY = "";
process.env.GROQ_API_KEY = "";
process.env.EMBEDDING_MAX_RETRIES = "0";

const MAX_SMOKE_REQUESTS = startStep > 1 ? 2 : 3;
const MIN_INTERVAL_MS = 6000;
const logFile = path.join(evalRoot, "phase4a3-smoke-provider-log.json");

const { getGeminiGenerationModel, getGeminiEmbeddingConfig } = await import(
  "../../src/modules/ai/config/geminiModelConfig.js"
);
const genModel = getGeminiGenerationModel();
const embCfg = getGeminiEmbeddingConfig();

if (isPlanOnly) {
  console.log("=== PHASE 4A.3A SMOKE TEST PLAN (DRY RUN, 0 CALLS) ===");
  console.log(`Generation Model: ${genModel} | Embedding Model: ${embCfg.model} (${embCfg.dimensions} dims)`);
  console.log(`Hard Budget Cap: ${MAX_SMOKE_REQUESTS} HTTP requests | Retries: 0 | Stop on first failure: true`);
  console.log("1. Customer Stylist -> communication/aiChat/providers/GeminiProvider.js -> v1beta/models/" + genModel + ":generateContent");
  console.log("2. Admin Copilot    -> ai/providers/GeminiProvider.js -> v1beta/models/" + genModel + ":generateContent");
  console.log("3. Embedding        -> ai/providers/GeminiEmbeddingProvider.js -> v1beta/models/" + embCfg.model + ":embedContent (outputDimensionality=" + embCfg.dimensions + ")");
  process.exit(0);
}

if (fs.existsSync(logFile)) fs.unlinkSync(logFile);
process.env.AI_EVAL_MAX_CALLS = String(MAX_SMOKE_REQUESTS);
process.env.AI_EVAL_MIN_INTERVAL_MS = String(MIN_INTERVAL_MS);
process.env.AI_EVAL_PROVIDER_LOG_FILE = logFile;
process.env.AI_EVAL_BLOCK_PAID_PROVIDERS = "true";

// Install provider-level fetch budget hook BEFORE importing provider classes
await import("./lib/providerBudgetHook.mjs");

const { GeminiProvider: CustomerGeminiProvider } = await import(
  "../../src/modules/communication/aiChat/providers/GeminiProvider.js"
);
const { GeminiProvider: AdminGeminiProvider } = await import(
  "../../src/modules/ai/providers/GeminiProvider.js"
);
const { GeminiEmbeddingProvider } = await import(
  "../../src/modules/ai/providers/GeminiEmbeddingProvider.js"
);

function readProviderCalls() {
  if (!fs.existsSync(logFile)) return [];
  return JSON.parse(fs.readFileSync(logFile, "utf8")).calls || [];
}

const results = [];
let aborted = false;

const steps = [
  {
    name: "1. Customer Stylist Generation",
    providerClass: "communication/aiChat/providers/GeminiProvider",
    run: async () => {
      const p = new CustomerGeminiProvider({ apiKey: qaGeminiKey });
      const res = await p.chat({
        messages: [{ role: "user", content: "Trả lời ngắn gọn 1 câu: Xin chào từ 404Studio Stylist." }],
      });
      return { content: res.content, usage: res.usage };
    },
  },
  {
    name: "2. Admin Copilot Generation",
    providerClass: "ai/providers/GeminiProvider",
    run: async () => {
      const p = new AdminGeminiProvider(qaGeminiKey);
      const res = await p.chat({
        messages: [{ role: "user", content: "Trả lời ngắn gọn 1 câu: Xác nhận kết nối Admin Copilot 404Studio." }],
        model: genModel,
      });
      return { content: res?.message || res?.content || res?.text || "", model: res?.model, usage: res?.usage };
    },
  },
  {
    name: "3. Embedding (768 dims)",
    providerClass: "ai/providers/GeminiEmbeddingProvider",
    run: async () => {
      const p = new GeminiEmbeddingProvider({ apiKey: qaGeminiKey });
      const res = await p.embedText("Áo sơ mi lụa công sở 404Studio");
      const vec = Array.isArray(res.vector) ? res.vector : [];
      const allFinite = vec.length === 768 && vec.every((n) => typeof n === "number" && Number.isFinite(n));
      return {
        vectorLength: vec.length,
        allValuesFinite: allFinite,
        dimensions: res.dimensions,
        model: res.model,
        sample: vec.slice(0, 4),
      };
    },
  },
];

for (let i = 0; i < steps.length; i++) {
  const step = steps[i];
  if (i + 1 < startStep) {
    continue;
  }
  if (aborted) {
    results.push({ name: step.name, status: "SKIPPED_AFTER_FAILURE" });
    continue;
  }
  const beforeCount = readProviderCalls().length;
  const t0 = Date.now();
  try {
    const output = await step.run();
    const calls = readProviderCalls().slice(beforeCount);
    const call = calls[0] || {};
    const ok = call.status === 200 && !call.blocked;
    results.push({
      name: step.name,
      providerClass: step.providerClass,
      ok,
      httpStatus: call.status ?? null,
      effectiveModel: call.effectiveModel ?? null,
      apiVersion: call.apiVersion ?? null,
      generationMethod: call.generationMethod ?? null,
      endpoint: call.url ?? null,
      latencyMs: Date.now() - t0,
      usedFallback: false,
      output,
    });
    if (!ok) aborted = true;
  } catch (err) {
    const calls = readProviderCalls().slice(beforeCount);
    const call = calls[0] || {};
    results.push({
      name: step.name,
      providerClass: step.providerClass,
      ok: false,
      httpStatus: call.status ?? null,
      effectiveModel: call.effectiveModel ?? null,
      apiVersion: call.apiVersion ?? null,
      generationMethod: call.generationMethod ?? null,
      endpoint: call.url ?? null,
      latencyMs: Date.now() - t0,
      usedFallback: false,
      error: err.message,
    });
    aborted = true; // Stop immediately on first failure (no further API calls)
  }
}

const outPath = path.join(evalRoot, "phase4a3-smoke-results.json");
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      maxRequests: MAX_SMOKE_REQUESTS,
      requestsUsed: readProviderCalls().length,
      aborted,
      results,
    },
    null,
    2
  )
);
console.log(JSON.stringify({ requestsUsed: readProviderCalls().length, aborted, results }, null, 2));
