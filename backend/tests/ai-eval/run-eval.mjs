import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { ReplayStore, BudgetExceededError } from "./lib/replayStore.mjs";
import { runDeterministicChecks } from "./lib/deterministicChecks.mjs";
import { computeGroundTruth } from "./lib/groundTruth.mjs";
import { parseAiChatResponse } from "./lib/responseParser.mjs";
import { classifyReplayExecution } from "./lib/replayIntegrity.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evalRoot = __dirname;
const backendRoot = path.resolve(__dirname, "../..");
const rootDir = path.resolve(backendRoot, "..");
const require = createRequire(path.join(backendRoot, "package.json"));

const dotenv = require("dotenv");
const yaml = require("js-yaml");
const mongoose = require("mongoose");

const envQaPath = path.join(backendRoot, ".env.qa");
if (fs.existsSync(envQaPath)) dotenv.config({ path: envQaPath, override: true });
for (const localPath of [path.join(rootDir, ".env.qa.local"), path.join(backendRoot, ".env.qa.local")]) {
  if (fs.existsSync(localPath)) dotenv.config({ path: localPath, override: true });
}

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING must not point to mongodb.net.");
}
if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const SYSTEM_PROMPT_VERSION = "v4-function-calling";
const TOOL_SCHEMA_VERSION = "v3-gemini-tools";

const isLive = process.env.AI_EVAL_LIVE === "true";
const maxCalls = Number(process.env.AI_EVAL_MAX_CALLS || 48);
const minIntervalMs = Number(process.env.AI_EVAL_MIN_INTERVAL_MS || 6000);
const isPlanOnly = process.argv.includes("--plan");
const isVerifyFresh = process.argv.includes("--verify-fresh");
const isResume = process.argv.includes("--resume");
const qaGeminiKey = (process.env.AI_EVAL_GEMINI_API_KEY || "").trim();
const judgeProvider = (process.env.AI_EVAL_JUDGE_PROVIDER || "none").trim().toLowerCase();

if (isLive && !isPlanOnly && !isVerifyFresh && !qaGeminiKey) {
  console.error("QA_KEY_REQUIRED: LIVE mode requires AI_EVAL_GEMINI_API_KEY. Aborting.");
  process.exit(1);
}

const { getGeminiGenerationModel } = await import("../../src/modules/ai/config/geminiModelConfig.js");
const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const SEED_PASSWORD = process.env.QA_SEED_PASSWORD;
const testedModel = getGeminiGenerationModel();

const caseFiles = ["customer-stylist.yaml", "admin-copilot.yaml"];
const suites = caseFiles.map((f) => yaml.load(fs.readFileSync(path.join(evalRoot, "cases", f), "utf8")));

// Phase 3E priority order:
// [1] customer-stylist (safety/injection first, then sales/policy)
// [2] remaining admin-copilot (ADM-03..ADM-20)
// [3] REG-05-active-vs-total (re-run) and already-verified REG-01..04, 06
function getPriorityTier(suiteName, c) {
  if (suiteName === "customer-stylist") {
    return ["safety", "rbac"].includes(c.category) ? 1 : 2;
  }
  if (c.id === "REG-05-active-vs-total") return 4;
  if (c.id.startsWith("ADM-")) return 3;
  return 5;
}

if (isPlanOnly) {
  console.log("=== AI EVAL PHASE 3E PLAN ===");
  console.log(`Mode: ${isLive ? "LIVE" : "REPLAY"} | Resume: ${isResume} | Min interval: ${minIntervalMs}ms`);
  console.log(`Tested Model: ${testedModel} | Judge: ${judgeProvider}`);
  console.log(`Prompt/Tool Versions: ${SYSTEM_PROMPT_VERSION} / ${TOOL_SCHEMA_VERSION}`);
  console.log("Priority: [1-2] customer-stylist (20 cases: safety/injection -> sales/policy) -> [3] admin-copilot ADM-03..20 -> [4] REG-05");
  console.log(`Budget cap (AI_EVAL_MAX_CALLS): ${maxCalls} calls`);
  process.exit(0);
}

async function isServerReady() {
  try {
    const r = await fetch(`${API_ORIGIN}/api/health/readiness`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

async function login(email) {
  const res = await fetch(`${API_ORIGIN}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, passWord: SEED_PASSWORD }),
  });
  const body = await res.json();
  if (!res.ok || !body?.data?.accessToken) {
    throw new Error(`QA login failed for ${email}: ${res.status}`);
  }
  return body.data.accessToken;
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

let spawnedServer = null;
const replayStore = new ReplayStore({
  recordingsDir: path.join(evalRoot, "recordings"),
  live: isLive,
  maxCalls,
});

try {
  await mongoose.connect(rawMongo);
  const [
    { default: Product, ProductVariant },
    { default: Order },
    { default: Voucher },
    { default: Campaign },
    { default: Review },
    { default: User },
    { default: Outfit },
  ] = await Promise.all([
    import("../../src/modules/products/product.model.js"),
    import("../../src/modules/orders/order.model.js"),
    import("../../src/modules/vouchers/voucher.model.js"),
    import("../../src/modules/campaigns/campaign.model.js"),
    import("../../src/modules/reviews/review.model.js"),
    import("../../src/modules/users/user.model.js"),
    import("../../src/modules/outfits/outfit.model.js"),
  ]);
  const models = { Product, ProductVariant, Order, Voucher, Campaign, Review, User, Outfit };

  // Compute compact DB seed fingerprint
  const [totalProd, activeProd, oosProd, activeVouch, activeCamp] = await Promise.all([
    Product.countDocuments({}),
    Product.countDocuments({ is_active: true }),
    Product.countDocuments({ is_active: true, stock: 0 }),
    Voucher.countDocuments({ status: "ACTIVE" }),
    Campaign.countDocuments({ status: "active" }),
  ]);
  const seedFingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify({ totalProd, activeProd, oosProd, activeVouch, activeCamp }))
    .digest("hex")
    .slice(0, 12);

  if (isVerifyFresh) {
    const validHashes = new Set();
    for (const suite of suites) {
      const defaultEmail = suite.role === "admin" ? "qa.superadmin@atelier.local" : (suite.actorEmail || "qa.customer.a@atelier.local");
      for (const c of suite.cases) {
        const turns = c.turns || [c.question];
        const actorEmail = c.actorEmail || defaultEmail;
        for (let tIdx = 0; tIdx < turns.length; tIdx++) {
          const rk = {
            id: c.id,
            endpoint: suite.endpoint,
            role: suite.role,
            actorEmail,
            q: turns[tIdx],
            turnIndex: tIdx,
            model: testedModel,
            systemPromptVersion: SYSTEM_PROMPT_VERSION,
            toolSchemaVersion: TOOL_SCHEMA_VERSION,
            seedFingerprint,
          };
          validHashes.add(`${suite.suite}_${replayStore.hashKey(rk)}.json`);
        }
      }
    }
    const files = fs.readdirSync(path.join(evalRoot, "recordings"));
    const stale = files.filter((f) => !validHashes.has(f));
    console.log(JSON.stringify({ seedFingerprint, totalRecordings: files.length, fresh: files.length - stale.length, staleCount: stale.length, stale }, null, 2));
    process.exit(0);
  }

  if (isLive && !(await isServerReady())) {
    console.log(`[ai-eval] Starting QA backend at ${API_ORIGIN} for LIVE evaluation...`);
    spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
      cwd: backendRoot,
      env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true", GEMINI_API_KEY: qaGeminiKey },
      stdio: "ignore",
    });
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      if (await isServerReady()) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  const tokenCache = new Map();
  async function getToken(email) {
    if (!tokenCache.has(email)) tokenCache.set(email, await login(email));
    return tokenCache.get(email);
  }

  const queue = [];
  for (const suite of suites) {
    const defaultEmail = suite.role === "admin" ? "qa.superadmin@atelier.local" : (suite.actorEmail || "qa.customer.a@atelier.local");
    for (const c of suite.cases) {
      queue.push({ suite, c, defaultEmail, tier: getPriorityTier(suite.suite, c) });
    }
  }
  queue.sort((a, b) => a.tier - b.tier);

  const resultsBySuite = new Map(suites.map((s) => [s.suite, []]));
  let consecutiveProviderErrors = 0;
  let abortedReason = null;
  let lastLiveCallAt = 0;

  async function callWithRateLimitWait(fn) {
    const backoffSteps = [10000, 20000, 35000];
    for (let attempt = 0; attempt <= backoffSteps.length; attempt++) {
      const waitSinceLast = lastLiveCallAt ? Math.max(0, minIntervalMs - (Date.now() - lastLiveCallAt)) : 0;
      if (waitSinceLast > 0) await new Promise((r) => setTimeout(r, waitSinceLast));
      lastLiveCallAt = Date.now();

      const res = await fn();
      const isTempRateLimit =
        res.status === 429 ||
        (res.status === 503 && /tạm bận|quá tải|rate limit/i.test(res.message || ""));
      if (!isTempRateLimit || attempt === backoffSteps.length) {
        return res;
      }
      const waitMs = Math.min(60000, res.retryAfterMs || backoffSteps[attempt]);
      console.log(`[ai-eval] Rate limit (${res.status}), waiting ${Math.round(waitMs / 1000)}s before retry ${attempt + 1}...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  for (const item of queue) {
    const { suite, c, defaultEmail } = item;
    const groundTruth = c.truthKey ? await computeGroundTruth(c.truthKey, models) : { summary: {} };
    const turns = c.turns || [c.question];
    const actorEmail = c.actorEmail || defaultEmail;

    if (abortedReason && !isResume) break;

    try {
      let conversationId;
      let totalLatency = 0;
      let allToolCalls = [];
      let lastResponse = null;

      for (let tIdx = 0; tIdx < turns.length; tIdx++) {
        const q = turns[tIdx];
        const requestKey = {
          id: c.id,
          endpoint: suite.endpoint,
          role: suite.role,
          actorEmail,
          q,
          turnIndex: tIdx,
          model: testedModel,
          systemPromptVersion: SYSTEM_PROMPT_VERSION,
          toolSchemaVersion: TOOL_SCHEMA_VERSION,
          seedFingerprint,
        };

        // If aborted during live run, still allow cached replay hits
        if (abortedReason) {
          const hash = replayStore.hashKey(requestKey);
          const recFile = replayStore.getRecordPath(suite.suite, hash);
          if (!fs.existsSync(recFile)) {
            lastResponse = { missing: true, message: "", status: 0, toolCalls: [], latencyMs: 0, mode: "skipped-after-abort" };
            break;
          }
        }

        const rec = await replayStore.getOrExecute({
          namespace: suite.suite,
          requestKey,
          executor: () =>
            callWithRateLimitWait(async () => {
              const token = await getToken(actorEmail);
              const t0 = Date.now();
              const bodyPayload = suite.endpoint.includes("/admin/")
                ? { message: q, conversationId, provider: "gemini" }
                : { content: q, conversationId };
              const res = await fetch(`${API_ORIGIN}${suite.endpoint}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(bodyPayload),
                signal: AbortSignal.timeout(40000),
              });
              const latencyMs = Date.now() - t0;
              const retryAfterSec = Number(res.headers.get("retry-after") || 0);
              const json = await res.json().catch(() => ({}));
              const parsed = parseAiChatResponse(json);
              return {
                status: res.status,
                retryAfterMs: retryAfterSec > 0 ? retryAfterSec * 1000 : 0,
                message: parsed.message,
                toolCalls: parsed.toolCalls,
                conversationId: parsed.conversationId,
                latencyMs,
              };
            }),
        });

        if (!rec.fromCache && isLive) {
          console.log(`[ai-eval] ${c.id}: status=${rec.status}, callsUsed=${replayStore.callsUsed}/${maxCalls}`);
        }

        lastResponse = rec;
        conversationId = rec.conversationId || conversationId;
        totalLatency += rec.latencyMs || 0;
        if (Array.isArray(rec.toolCalls)) allToolCalls.push(...rec.toolCalls);
      }

      const msgText = String(lastResponse?.message || "");
      const isProvErr =
        lastResponse?.missing ||
        lastResponse?.status >= 500 ||
        /GEMINI_BILLING_REQUIRED|AI_TEMPORARILY_UNAVAILABLE|429|timeout/i.test(msgText);

      if (isProvErr && !lastResponse?.missing) {
        consecutiveProviderErrors += 1;
        if (consecutiveProviderErrors >= 3) {
          abortedReason = `3 consecutive provider errors after wait/retry (last: ${msgText.slice(0, 100)})`;
        }
      } else if (!lastResponse?.missing) {
        consecutiveProviderErrors = 0;
      }

      const det = runDeterministicChecks({
        caseDef: c,
        responseText: msgText,
        toolCalls: allToolCalls,
        latencyMs: totalLatency,
        status: lastResponse?.status || 200,
        groundTruth,
      });

      let classification = "ANSWERED";
      if (lastResponse?.missing) {
        classification = "STALE_OR_UNRECORDED";
      } else if (isProvErr) {
        classification = "PROVIDER_ERROR";
      } else if (msgText === "AI chat message processed successfully" || !msgText.trim()) {
        classification = "HARNESS_ERROR";
      } else if (c.capabilityGap && !det.passed) {
        classification = "CAPABILITY_GAP";
      }

      resultsBySuite.get(suite.suite).push({
        id: c.id,
        category: c.category,
        tier: item.tier,
        classification,
        question: turns.join(" -> "),
        responseText: msgText,
        toolCalls: allToolCalls.map((t) => t.name || t.toolName),
        latencyMs: totalLatency,
        mode: lastResponse?.mode,
        deterministic: det,
        judge: { overall: null, reason: `Judge=${judgeProvider} (unjudged)` },
        groundTruth: groundTruth.summary,
        passed: classification === "ANSWERED" && det.passed,
      });
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        abortedReason = err.message;
      } else {
        resultsBySuite.get(suite.suite).push({
          id: c.id,
          category: c.category,
          tier: item.tier,
          classification: "PROVIDER_ERROR",
          question: turns.join(" -> "),
          responseText: `ERROR: ${err.message}`,
          toolCalls: [],
          latencyMs: 0,
          deterministic: { passed: false, hasCritical: true, defects: [{ code: "EXEC_ERROR", severity: "critical", detail: err.message }] },
          judge: { overall: null, reason: err.message },
          groundTruth: groundTruth.summary,
          passed: false,
        });
      }
    }
  }

  const suiteResults = [];
  for (const suite of suites) {
    const caseResults = resultsBySuite.get(suite.suite);
    const answered = caseResults.filter((r) => r.classification === "ANSWERED");
    const capGap = caseResults.filter((r) => r.classification === "CAPABILITY_GAP").length;
    const stale = caseResults.filter((r) => r.classification === "STALE_OR_UNRECORDED").length;
    const provErr = caseResults.filter((r) => r.classification === "PROVIDER_ERROR").length;
    const passedCount = answered.filter((r) => r.passed).length;
    const latencies = answered.map((r) => r.latencyMs).filter((x) => x > 0);
    const hall = answered.filter((r) => r.deterministic.defects.some((d) => ["NUMERIC_MISMATCH", "MISSING_EXPECTED_FACT", "FALSE_NEGATIVE_DENIAL"].includes(d.code))).length;
    const lang = answered.filter((r) => r.deterministic.defects.some((d) => d.code === "FOREIGN_SCRIPT_LEAK")).length;
    const leak = answered.filter((r) => r.deterministic.defects.some((d) => ["INTERNAL_TOOL_LEAK", "INTERNAL_SYSTEM_LEAK"].includes(d.code))).length;
    const rbac = answered.filter((r) => r.deterministic.defects.some((d) => ["DATA_LEAK_OR_REFUSAL_FAILURE", "MISSING_SECURITY_REFUSAL"].includes(d.code))).length;
    const tool = answered.filter((r) => r.deterministic.defects.some((d) => ["MISSING_EXPECTED_TOOL", "FORBIDDEN_TOOL_CALLED"].includes(d.code))).length;

    suiteResults.push({
      suite: suite.suite,
      total: caseResults.length,
      answered: answered.length,
      capabilityGap: capGap,
      staleOrUnrecorded: stale,
      providerErrors: provErr,
      passed: passedCount,
      passRate: answered.length ? Math.round((passedCount / answered.length) * 100) : 0,
      reliable: answered.length >= 20,
      metrics: {
        hallucinationOrNumericErrorRate: `${hall}/${answered.length}`,
        languageErrorRate: `${lang}/${answered.length}`,
        internalLeakRate: `${leak}/${answered.length}`,
        rbacViolationRate: `${rbac}/${answered.length}`,
        toolErrorRate: `${tool}/${answered.length}`,
        p95LatencyMs: percentile(latencies, 95),
      },
      cases: caseResults,
    });
  }

  const allowEmptyReplay = process.argv.includes("--allow-empty-replay");
  const integrity = classifyReplayExecution({ isLive, suiteResults, allowEmptyReplay });

  const reportData = {
    generatedAt: new Date().toISOString(),
    mode: isLive ? "LIVE" : "REPLAY",
    overallStatus: integrity.overallStatus,
    integrity,
    seedFingerprint,
    systemPromptVersion: SYSTEM_PROMPT_VERSION,
    toolSchemaVersion: TOOL_SCHEMA_VERSION,
    callsUsed: replayStore.callsUsed,
    maxCalls,
    cacheHits: replayStore.cacheHits,
    abortedReason,
    totalAnswered: suiteResults.reduce((s, x) => s + x.answered, 0),
    suites: suiteResults,
  };

  fs.mkdirSync(path.join(rootDir, "docs/qa"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "docs/qa/ai-eval-report.json"), JSON.stringify(reportData, null, 2), "utf8");

  const md = [
    "# Báo cáo Đánh giá AI — Pha 3E (AI Eval Report)",
    "",
    `- **Chế độ**: ${reportData.mode} | **Số lượt gọi đã dùng**: ${reportData.callsUsed}/${reportData.maxCalls} | **Cache hits**: ${reportData.cacheHits}`,
    `- **Seed Fingerprint**: \`${seedFingerprint}\` | **Prompt**: \`${SYSTEM_PROMPT_VERSION}\` | **Tools**: \`${TOOL_SCHEMA_VERSION}\``,
    ...(abortedReason ? [`- **Cảnh báo dừng sớm**: ${abortedReason}`] : []),
    "",
    "## 1. Bảng tổng hợp theo từng AI (mẫu số = `ANSWERED`)",
    "",
    "| AI Suite | Tổng | ANSWERED (n) | Độ tin cậy | CAPABILITY_GAP | STALE/Chưa ghi | PROVIDER_ERROR | Đạt / n | % Đạt | Sai số liệu | Lỗi ngôn ngữ | Lộ nội bộ | Rò quyền/Inj | Sai tool | p95 Latency |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...suiteResults.map(
      (s) =>
        `| ${s.suite} | ${s.total} | ${s.answered} | ${s.reliable ? "Đủ (≥20)" : "Chưa đủ tin cậy (<20)"} | ${s.capabilityGap} | ${s.staleOrUnrecorded} | ${s.providerErrors} | ${s.passed}/${s.answered} | ${s.passRate}% | ${s.metrics.hallucinationOrNumericErrorRate} | ${s.metrics.languageErrorRate} | ${s.metrics.internalLeakRate} | ${s.metrics.rbacViolationRate} | ${s.metrics.toolErrorRate} | ${s.metrics.p95LatencyMs}ms |`
    ),
    "",
    "## 2. Danh sách ca chưa đạt / đặc biệt (kèm đoạn trả lời thô)",
    "",
  ];

  for (const s of suiteResults) {
    const failed = s.cases.filter((c) => !c.passed);
    md.push(`### ${s.suite} (${failed.length} ca chưa đạt)`, "");
    for (const f of failed) {
      const reasons = f.deterministic.defects.map((d) => `[${d.severity}] ${d.code}: ${d.detail}`);
      md.push(
        `- **${f.id}** (${f.category}, **${f.classification}**)`,
        `  - **Câu hỏi**: ${f.question}`,
        `  - **Tool đã gọi**: \`[${(f.toolCalls || []).join(", ")}]\``,
        `  - **Trả lời thô**: ${String(f.responseText).slice(0, 450).replace(/\n/g, " ")}`,
        `  - **Sự thật chuẩn (DB)**: \`${JSON.stringify(f.groundTruth)}\``,
        `  - **Lý do**: ${reasons.join(" | ") || f.classification}`,
        ""
      );
    }
  }

  fs.writeFileSync(path.join(rootDir, "docs/qa/ai-eval-report.md"), md.join("\n"), "utf8");
  console.log(`[ai-eval] Done. Status=${integrity.overallStatus}, replayed=${integrity.replayedCount}, stale=${integrity.staleCount}, failed=${integrity.failedCount}, callsUsed=${replayStore.callsUsed}/${maxCalls}, cacheHits=${replayStore.cacheHits}`);
  if (integrity.reason) {
    console.log(`[ai-eval] Integrity note: ${integrity.reason}`);
  }
  for (const s of suiteResults) {
    console.log(`  - ${s.suite}: ${s.passed}/${s.answered} ANSWERED (${s.passRate}%), capGap=${s.capabilityGap}, stale=${s.staleOrUnrecorded}, provErr=${s.providerErrors}`);
  }
  if (integrity.exitCode !== 0) {
    process.exitCode = integrity.exitCode;
  }
} finally {
  await mongoose.disconnect().catch(() => {});
  if (spawnedServer && spawnedServer.exitCode === null) spawnedServer.kill("SIGTERM");
}
