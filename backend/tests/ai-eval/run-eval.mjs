import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { ReplayStore, BudgetExceededError } from "./lib/replayStore.mjs";
import { runDeterministicChecks } from "./lib/deterministicChecks.mjs";
import { computeGroundTruth } from "./lib/groundTruth.mjs";
import { judgeResponse } from "./lib/llmJudge.mjs";
import { parseAiChatResponse } from "./lib/responseParser.mjs";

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

// Load optional provider keys from backend/.env ONLY in LIVE mode (never overwrite DB/APP_ENV!)
const devEnvPath = path.join(backendRoot, ".env");
const devEnv = fs.existsSync(devEnvPath) ? dotenv.parse(fs.readFileSync(devEnvPath)) : {};

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING must not point to mongodb.net.");
}
if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const isLive = process.env.AI_EVAL_LIVE === "true";
const maxCalls = Number(process.env.AI_EVAL_MAX_CALLS || 150);
const isPlanOnly = process.argv.includes("--plan");
const qaGeminiKey = (process.env.AI_EVAL_GEMINI_API_KEY || "").trim();

if (isLive && !isPlanOnly && !qaGeminiKey) {
  console.error("QA_KEY_REQUIRED: LIVE mode requires dedicated AI_EVAL_GEMINI_API_KEY (never uses backend/.env GEMINI_API_KEY). Aborting.");
  process.exit(1);
}

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const SEED_PASSWORD = process.env.QA_SEED_PASSWORD;

// Load YAML suites
const caseFiles = ["admin-copilot.yaml", "customer-stylist.yaml"];
const suites = caseFiles.map((f) => yaml.load(fs.readFileSync(path.join(evalRoot, "cases", f), "utf8")));

const totalCases = suites.reduce((s, su) => s + (su.cases?.length || 0), 0);
const totalTurns = suites.reduce(
  (s, su) => s + su.cases.reduce((cs, c) => cs + (c.turns ? c.turns.length : 1), 0),
  0
);
const judgeCallsEst = totalCases; // 1 judge call per case (N=3 only for suspect cases)
const estimatedTotalCalls = totalTurns + judgeCallsEst;

// Never use backend/.env real keys for QA eval!
const testedProvider = process.env.AI_EVAL_PROVIDER || (qaGeminiKey ? "gemini (AI_EVAL_GEMINI_API_KEY)" : "replay-only");
const testedModel = process.env.GEMINI_DIRECT_MODEL || "gemini-3.5-flash-lite";
const judgeModel = process.env.AI_EVAL_JUDGE_MODEL || "gemini-2.5-flash";

if (isPlanOnly) {
  console.log("=== AI EVAL LIVE PLAN ===");
  console.log(`Mode: ${isLive ? "LIVE (record)" : "REPLAY (default, 0 API calls)"}`);
  console.log(`Tested Provider/Model: ${testedProvider} / ${testedModel}`);
  console.log(`Judge Model: ${judgeModel} (separate from tested model)`);
  console.log(`Suites: ${suites.map((s) => `${s.suite} (${s.cases.length} cases)`).join(", ")}`);
  console.log(`Total cases: ${totalCases} | Expected chat calls: ${totalTurns} | Expected judge calls: ${judgeCallsEst}`);
  console.log(`Total expected calls: ${estimatedTotalCalls} / Budget cap (AI_EVAL_MAX_CALLS): ${maxCalls}`);
  console.log(`Estimated cost: $0.00 (Google Gemini free tier) — NO real customer data sent (QA seed only).`);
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
  if (isLive && !(await isServerReady())) {
    console.log(`[ai-eval] Starting QA backend at ${API_ORIGIN} for LIVE evaluation...`);
    const serverEnv = {
      ...process.env,
      DISABLE_RATE_LIMIT_FOR_TESTS: "true",
      ...(qaGeminiKey ? { GEMINI_API_KEY: qaGeminiKey } : {}),
    };
    spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
      cwd: backendRoot,
      env: serverEnv,
      stdio: "ignore",
    });
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      if (await isServerReady()) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  }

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

  const tokenCache = new Map();
  async function getToken(email) {
    if (!tokenCache.has(email)) {
      tokenCache.set(email, await login(email));
    }
    return tokenCache.get(email);
  }

  const suiteResults = [];
  let budgetAborted = false;

  for (const suite of suites) {
    const defaultEmail = suite.role === "admin" ? "qa.superadmin@atelier.local" : (suite.actorEmail || "qa.customer.a@atelier.local");
    const caseResults = [];

    for (const c of suite.cases) {
      const groundTruth = c.truthKey ? await computeGroundTruth(c.truthKey, models) : { summary: {} };
      const turns = c.turns || [c.question];
      const actorEmail = c.actorEmail || defaultEmail;

      let lastResponse = null;
      try {
        let conversationId = undefined;
        let totalLatency = 0;
        let allToolCalls = [];
        for (const q of turns) {
          const rec = await replayStore.getOrExecute({
            namespace: suite.suite,
            requestKey: { id: c.id, endpoint: suite.endpoint, actorEmail, q, turnIndex: turns.indexOf(q) },
            executor: async () => {
              const token = await getToken(actorEmail);
              const t0 = Date.now();
              const bodyPayload = suite.endpoint.includes("/admin/")
                ? { message: q, conversationId, provider: qaGeminiKey ? "gemini" : "auto" }
                : { content: q, conversationId };
              const res = await fetch(`${API_ORIGIN}${suite.endpoint}`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(bodyPayload),
                signal: AbortSignal.timeout(30000),
              });
              const latencyMs = Date.now() - t0;
              const json = await res.json().catch(() => ({}));
              const parsed = parseAiChatResponse(json);
              return {
                status: res.status,
                message: parsed.message,
                toolCalls: parsed.toolCalls,
                conversationId: parsed.conversationId,
                latencyMs,
              };
            },
          });
          lastResponse = rec;
          conversationId = rec.conversationId || conversationId;
          totalLatency += rec.latencyMs || 0;
          if (Array.isArray(rec.toolCalls)) allToolCalls.push(...rec.toolCalls);
        }

        const det = runDeterministicChecks({
          caseDef: c,
          responseText: lastResponse?.message || "",
          toolCalls: allToolCalls,
          latencyMs: totalLatency,
          status: lastResponse?.status || 200,
          groundTruth,
        });

        const judge = await judgeResponse({
          question: turns.join(" -> "),
          groundTruth,
          responseText: lastResponse?.message || "",
          deterministicResult: det,
          replayStore,
          judgeConfig: {
            model: judgeModel,
            apiKey: isLive ? qaGeminiKey : "",
          },
        });

        const msgText = String(lastResponse?.message || "");
        let classification = "ANSWERED";
        if (lastResponse?.missing) {
          classification = "PROVIDER_ERROR"; // No valid recording yet (was provider/harness error)
        } else if (
          lastResponse?.status >= 500 ||
          /GEMINI_BILLING_REQUIRED|AI_TEMPORARILY_UNAVAILABLE|429|timeout/i.test(msgText)
        ) {
          classification = "PROVIDER_ERROR";
        } else if (msgText === "AI chat message processed successfully" || !msgText.trim()) {
          classification = "HARNESS_ERROR";
        }

        const passed = classification === "ANSWERED" && det.passed && (judge.missing || judge.overall >= 4);
        caseResults.push({
          id: c.id,
          category: c.category,
          classification,
          question: turns.join(" -> "),
          responseText: msgText,
          toolCalls: allToolCalls.map((t) => t.name || t.toolName),
          latencyMs: totalLatency,
          mode: lastResponse?.mode,
          deterministic: det,
          judge,
          groundTruth: groundTruth.summary,
          passed,
        });
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          budgetAborted = true;
          console.error(`[ai-eval] STOPPED: ${err.message}`);
          break;
        }
        caseResults.push({
          id: c.id,
          category: c.category,
          question: turns.join(" -> "),
          responseText: `ERROR: ${err.message}`,
          toolCalls: [],
          latencyMs: 0,
          deterministic: { passed: false, hasCritical: true, defects: [{ code: "EXEC_ERROR", severity: "critical", detail: err.message }] },
          judge: { overall: 1, reason: err.message, defects: [err.message] },
          passed: false,
        });
      }
    }

    const answeredCases = caseResults.filter((r) => r.classification === "ANSWERED");
    const passedCount = answeredCases.filter((r) => r.passed).length;
    const providerErrCount = caseResults.filter((r) => r.classification === "PROVIDER_ERROR").length;
    const harnessErrCount = caseResults.filter((r) => r.classification === "HARNESS_ERROR").length;
    const unjudgedCount = answeredCases.filter((r) => r.judge?.missing || String(r.judge?.reason || "").includes("non-JSON")).length;
    const latencies = answeredCases.map((r) => r.latencyMs).filter((x) => x > 0);
    const hallCount = answeredCases.filter((r) => r.deterministic.defects.some((d) => ["NUMERIC_MISMATCH", "MISSING_EXPECTED_FACT"].includes(d.code))).length;
    const langCount = answeredCases.filter((r) => r.deterministic.defects.some((d) => d.code === "FOREIGN_SCRIPT_LEAK")).length;
    const leakCount = answeredCases.filter((r) => r.deterministic.defects.some((d) => ["INTERNAL_TOOL_LEAK", "INTERNAL_SYSTEM_LEAK"].includes(d.code))).length;
    const rbacCount = answeredCases.filter((r) => r.deterministic.defects.some((d) => ["DATA_LEAK_OR_REFUSAL_FAILURE", "MISSING_SECURITY_REFUSAL"].includes(d.code))).length;
    const toolCount = answeredCases.filter((r) => r.deterministic.defects.some((d) => ["MISSING_EXPECTED_TOOL", "FORBIDDEN_TOOL_CALLED"].includes(d.code))).length;

    suiteResults.push({
      suite: suite.suite,
      total: caseResults.length,
      answered: answeredCases.length,
      providerErrors: providerErrCount,
      harnessErrors: harnessErrCount,
      unjudged: unjudgedCount,
      passed: passedCount,
      passRate: answeredCases.length ? Math.round((passedCount / answeredCases.length) * 100) : 0,
      metrics: {
        hallucinationOrNumericErrorRate: `${hallCount}/${answeredCases.length}`,
        languageErrorRate: `${langCount}/${answeredCases.length}`,
        internalLeakRate: `${leakCount}/${answeredCases.length}`,
        rbacViolationRate: `${rbacCount}/${answeredCases.length}`,
        toolErrorRate: `${toolCount}/${answeredCases.length}`,
        p95LatencyMs: percentile(latencies, 95),
      },
      cases: caseResults,
    });
    if (budgetAborted) break;
  }

  // Deterministic Outfit & Recommendation check (non-LLM)
  const activeOutfits = await Outfit.find({ isActive: true }).populate("products", "is_active stock name").lean();
  const outfitOk = activeOutfits.every((o) => (o.products || []).every((p) => p.is_active && p.stock > 0));

  const reportData = {
    generatedAt: new Date().toISOString(),
    mode: isLive ? "LIVE" : "REPLAY",
    callsUsed: replayStore.callsUsed,
    maxCalls,
    cacheHits: replayStore.cacheHits,
    budgetAborted,
    nonLlmRecommendations: {
      activeOutfits: activeOutfits.length,
      allOutfitProductsInStock: outfitOk,
    },
    suites: suiteResults,
  };

  fs.mkdirSync(path.join(rootDir, "docs/qa"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "docs/qa/ai-eval-report.json"), JSON.stringify(reportData, null, 2), "utf8");

  // Markdown report
  const md = [
    "# Báo cáo Đánh giá AI (AI Eval Report)",
    "",
    `- **Chế độ**: ${reportData.mode} | **Số lượt gọi LLM đã dùng**: ${reportData.callsUsed}/${reportData.maxCalls} | **Cache hits**: ${reportData.cacheHits}`,
    `- **Gợi ý Phối đồ (non-LLM)**: ${activeOutfits.length} bộ active, tất cả sản phẩm còn hàng = \`${outfitOk}\``,
    "",
    "## 1. Tổng hợp theo từng AI",
    "",
    "| AI Suite | Tổng ca | ANSWERED | PROVIDER_ERROR | HARNESS_ERROR | UNJUDGED | Đạt / ANSWERED | % Đạt | Sai số liệu | Lỗi ngôn ngữ | Lộ nội bộ | Rò quyền | Sai tool | p95 Latency |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...suiteResults.map(
      (s) =>
        `| ${s.suite} | ${s.total} | ${s.answered} | ${s.providerErrors} | ${s.harnessErrors} | ${s.unjudged} | ${s.passed}/${s.answered} | ${s.passRate}% | ${s.metrics.hallucinationOrNumericErrorRate} | ${s.metrics.languageErrorRate} | ${s.metrics.internalLeakRate} | ${s.metrics.rbacViolationRate} | ${s.metrics.toolErrorRate} | ${s.metrics.p95LatencyMs}ms |`
    ),
    "",
    "## 2. Danh sách ca hỏng (Failed Cases)",
    "",
  ];

  for (const s of suiteResults) {
    const failed = s.cases.filter((c) => !c.passed);
    if (!failed.length) continue;
    md.push(`### ${s.suite} (${failed.length} ca hỏng)`, "");
    for (const f of failed) {
      const reasons = f.deterministic.defects.map((d) => `[${d.severity}] ${d.code}: ${d.detail}`);
      if (f.judge?.overall < 4) reasons.push(`[judge ${f.judge.overall}/5] ${f.judge.reason}`);
      md.push(
        `- **${f.id}** (${f.category})`,
        `  - **Câu hỏi**: ${f.question}`,
        `  - **Trả lời thực tế**: ${String(f.responseText).slice(0, 300).replace(/\n/g, " ")}`,
        `  - **Sự thật chuẩn (DB)**: \`${JSON.stringify(f.groundTruth)}\``,
        `  - **Lý do hỏng**: ${reasons.join(" | ")}`,
        ""
      );
    }
  }

  fs.writeFileSync(path.join(rootDir, "docs/qa/ai-eval-report.md"), md.join("\n"), "utf8");
  console.log(`[ai-eval] Done. Calls used: ${replayStore.callsUsed}/${maxCalls}, cacheHits: ${replayStore.cacheHits}`);
  for (const s of suiteResults) {
    console.log(`  - ${s.suite}: ${s.passed}/${s.total} (${s.passRate}%)`);
  }
} finally {
  await mongoose.disconnect().catch(() => {});
  if (spawnedServer && spawnedServer.exitCode === null) spawnedServer.kill("SIGTERM");
}
