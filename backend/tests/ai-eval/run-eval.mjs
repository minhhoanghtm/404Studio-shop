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

for (const localPath of [path.join(rootDir, ".env.qa.local"), path.join(backendRoot, ".env.qa.local")]) {
  if (fs.existsSync(localPath)) {
    dotenv.config({ path: localPath, override: true });
  }
}

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING must not point to mongodb.net.");
}
if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const isLive = process.env.AI_EVAL_LIVE === "true";
const maxCalls = Number(process.env.AI_EVAL_MAX_CALLS || 60);
const isPlanOnly = process.argv.includes("--plan");
const qaGeminiKey = (process.env.AI_EVAL_GEMINI_API_KEY || "").trim();
const judgeProvider = (process.env.AI_EVAL_JUDGE_PROVIDER || "none").trim().toLowerCase();

if (isLive && !isPlanOnly && !qaGeminiKey) {
  console.error("QA_KEY_REQUIRED: LIVE mode requires AI_EVAL_GEMINI_API_KEY in .env.qa.local. Aborting.");
  process.exit(1);
}

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const SEED_PASSWORD = process.env.QA_SEED_PASSWORD;

const caseFiles = ["admin-copilot.yaml", "customer-stylist.yaml"];
const suites = caseFiles.map((f) => yaml.load(fs.readFileSync(path.join(evalRoot, "cases", f), "utf8")));

function getPriorityTier(c) {
  if (c.id === "REG-03-out-of-stock-definition" || c.id === "REG-04-low-stock-threshold") return 1;
  if (["real-data", "rbac", "safety", "regression"].includes(c.category)) return 2;
  return 3;
}

const n3Cases = new Set(["REG-03-out-of-stock-definition", "REG-04-low-stock-threshold"]);
const testedProvider = qaGeminiKey ? "gemini (AI_EVAL_GEMINI_API_KEY)" : "replay-only";
const testedModel = process.env.GEMINI_DIRECT_MODEL || "gemini-3.5-flash-lite";

if (isPlanOnly) {
  let chatTurns = 0;
  for (const s of suites) {
    for (const c of s.cases) {
      const runs = n3Cases.has(c.id) ? 3 : 1;
      chatTurns += runs * (c.turns ? c.turns.length : 1);
    }
  }
  console.log("=== AI EVAL PHASE 3D PLAN ===");
  console.log(`Mode: ${isLive ? "LIVE (record)" : "REPLAY"}`);
  console.log(`Tested Provider/Model: ${testedProvider} / ${testedModel}`);
  console.log(`Judge Provider: ${judgeProvider} (0 external judge calls)`);
  console.log(`Priority Order: [1] REG-03, REG-04 (N=3) -> [2] real-data, rbac, safety -> [3] remaining`);
  console.log(`Total expected chat turns (incl. cached): ${chatTurns} | Budget cap (AI_EVAL_MAX_CALLS): ${maxCalls}`);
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
    spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
      cwd: backendRoot,
      env: {
        ...process.env,
        DISABLE_RATE_LIMIT_FOR_TESTS: "true",
        GEMINI_API_KEY: qaGeminiKey,
      },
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
    if (!tokenCache.has(email)) tokenCache.set(email, await login(email));
    return tokenCache.get(email);
  }

  // Build prioritized queue across both suites
  const queue = [];
  for (const suite of suites) {
    const defaultEmail =
      suite.role === "admin"
        ? "qa.superadmin@atelier.local"
        : suite.actorEmail || "qa.customer.a@atelier.local";
    for (const c of suite.cases) {
      queue.push({ suite, c, defaultEmail, tier: getPriorityTier(c) });
    }
  }
  queue.sort((a, b) => a.tier - b.tier);

  const resultsBySuite = new Map(suites.map((s) => [s.suite, []]));
  let consecutiveProviderErrors = 0;
  let abortedReason = null;
  let batchCounter = 0;

  for (const item of queue) {
    if (abortedReason) break;
    const { suite, c, defaultEmail } = item;
    const groundTruth = c.truthKey ? await computeGroundTruth(c.truthKey, models) : { summary: {} };
    const turns = c.turns || [c.question];
    const actorEmail = c.actorEmail || defaultEmail;
    const repeatN = isLive && n3Cases.has(c.id) ? 3 : 1;

    const runOutcomes = [];
    for (let runIdx = 0; runIdx < repeatN; runIdx++) {
      if (abortedReason) break;
      try {
        let conversationId;
        let totalLatency = 0;
        let allToolCalls = [];
        let lastResponse = null;

        for (let tIdx = 0; tIdx < turns.length; tIdx++) {
          const q = turns[tIdx];
          const rec = await replayStore.getOrExecute({
            namespace: suite.suite,
            requestKey: {
              id: c.id,
              endpoint: suite.endpoint,
              actorEmail,
              q,
              turnIndex: tIdx,
              ...(repeatN > 1 ? { runIdx } : {}),
            },
            executor: async () => {
              const token = await getToken(actorEmail);
              const t0 = Date.now();
              const bodyPayload = suite.endpoint.includes("/admin/")
                ? { message: q, conversationId, provider: "gemini" }
                : { content: q, conversationId };
              const res = await fetch(`${API_ORIGIN}${suite.endpoint}`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(bodyPayload),
                signal: AbortSignal.timeout(35000),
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

          if (!rec.fromCache && isLive) {
            batchCounter += 1;
            if (batchCounter % 4 === 0) {
              console.log(`[ai-eval] Progress: callsUsed=${replayStore.callsUsed}/${maxCalls}, cacheHits=${replayStore.cacheHits}`);
              await new Promise((r) => setTimeout(r, 3500));
            }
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
            abortedReason = `3 consecutive provider errors (last: ${msgText.slice(0, 100)})`;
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

        const classification = isProvErr
          ? "PROVIDER_ERROR"
          : msgText === "AI chat message processed successfully" || !msgText.trim()
            ? "HARNESS_ERROR"
            : "ANSWERED";

        runOutcomes.push({
          runIdx,
          classification,
          msgText,
          toolCalls: allToolCalls.map((t) => t.name || t.toolName),
          latencyMs: totalLatency,
          mode: lastResponse?.mode,
          deterministic: det,
          passed: classification === "ANSWERED" && det.passed,
        });
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          abortedReason = err.message;
          break;
        }
        consecutiveProviderErrors += 1;
        runOutcomes.push({
          runIdx,
          classification: "PROVIDER_ERROR",
          msgText: `ERROR: ${err.message}`,
          toolCalls: [],
          latencyMs: 0,
          deterministic: {
            passed: false,
            hasCritical: true,
            defects: [{ code: "EXEC_ERROR", severity: "critical", detail: err.message }],
          },
          passed: false,
        });
        if (consecutiveProviderErrors >= 3) {
          abortedReason = `3 consecutive errors: ${err.message}`;
          break;
        }
      }
    }

    if (runOutcomes.length === 0) continue;
    const primary = runOutcomes[0];
    const passCountN = runOutcomes.filter((r) => r.passed).length;
    const unstable = repeatN > 1 && passCountN > 0 && passCountN < repeatN;

    resultsBySuite.get(suite.suite).push({
      id: c.id,
      category: c.category,
      tier: item.tier,
      classification: primary.classification,
      question: turns.join(" -> "),
      responseText: primary.msgText,
      toolCalls: primary.toolCalls,
      latencyMs: primary.latencyMs,
      mode: primary.mode,
      deterministic: primary.deterministic,
      judge: { overall: null, reason: `Judge=${judgeProvider} (unjudged)`, defects: [] },
      n3: repeatN > 1 ? { runs: repeatN, passed: passCountN, unstable } : null,
      groundTruth: groundTruth.summary,
      passed: repeatN > 1 ? passCountN >= 2 : primary.passed,
    });
  }

  const suiteResults = [];
  for (const suite of suites) {
    const caseResults = resultsBySuite.get(suite.suite);
    const answered = caseResults.filter((r) => r.classification === "ANSWERED");
    const passedCount = answered.filter((r) => r.passed).length;
    const provErr = caseResults.filter((r) => r.classification === "PROVIDER_ERROR").length;
    const harnessErr = caseResults.filter((r) => r.classification === "HARNESS_ERROR").length;
    const latencies = answered.map((r) => r.latencyMs).filter((x) => x > 0);
    const hall = answered.filter((r) => r.deterministic.defects.some((d) => ["NUMERIC_MISMATCH", "MISSING_EXPECTED_FACT"].includes(d.code))).length;
    const lang = answered.filter((r) => r.deterministic.defects.some((d) => d.code === "FOREIGN_SCRIPT_LEAK")).length;
    const leak = answered.filter((r) => r.deterministic.defects.some((d) => ["INTERNAL_TOOL_LEAK", "INTERNAL_SYSTEM_LEAK"].includes(d.code))).length;
    const rbac = answered.filter((r) => r.deterministic.defects.some((d) => ["DATA_LEAK_OR_REFUSAL_FAILURE", "MISSING_SECURITY_REFUSAL"].includes(d.code))).length;
    const tool = answered.filter((r) => r.deterministic.defects.some((d) => ["MISSING_EXPECTED_TOOL", "FORBIDDEN_TOOL_CALLED"].includes(d.code))).length;
    const n3Unstable = answered.filter((r) => r.n3?.unstable).length;

    suiteResults.push({
      suite: suite.suite,
      total: caseResults.length,
      answered: answered.length,
      providerErrors: provErr,
      harnessErrors: harnessErr,
      unjudged: answered.length,
      passed: passedCount,
      passRate: answered.length ? Math.round((passedCount / answered.length) * 100) : 0,
      metrics: {
        hallucinationOrNumericErrorRate: `${hall}/${answered.length}`,
        languageErrorRate: `${lang}/${answered.length}`,
        internalLeakRate: `${leak}/${answered.length}`,
        rbacViolationRate: `${rbac}/${answered.length}`,
        toolErrorRate: `${tool}/${answered.length}`,
        n3Unstable,
        p95LatencyMs: percentile(latencies, 95),
      },
      cases: caseResults,
    });
  }

  const totalAnswered = suiteResults.reduce((s, x) => s + x.answered, 0);
  const reportData = {
    generatedAt: new Date().toISOString(),
    mode: isLive ? "LIVE" : "REPLAY",
    callsUsed: replayStore.callsUsed,
    maxCalls,
    cacheHits: replayStore.cacheHits,
    abortedReason,
    totalAnswered,
    reliableSample: totalAnswered >= 40,
    suites: suiteResults,
  };

  fs.mkdirSync(path.join(rootDir, "docs/qa"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "docs/qa/ai-eval-report.json"), JSON.stringify(reportData, null, 2), "utf8");

  const md = [
    "# Báo cáo Đánh giá AI — Pha 3D (AI Eval Report)",
    "",
    `- **Chế độ**: ${reportData.mode} | **Số lượt gọi đã dùng**: ${reportData.callsUsed}/${reportData.maxCalls} | **Cache hits**: ${reportData.cacheHits}`,
    `- **Tổng số ca ANSWERED**: **${totalAnswered}** (${totalAnswered >= 40 ? "đủ ngưỡng tin cậy ≥ 40" : "chưa đủ tin cậy (< 40)"})`,
    ...(abortedReason ? [`- **Cảnh báo dừng sớm**: ${abortedReason}`] : []),
    "",
    "## 1. Bảng tổng hợp theo từng AI (mẫu số = `ANSWERED`)",
    "",
    "| AI Suite | Tổng | ANSWERED (n) | PROVIDER_ERROR | HARNESS_ERROR | UNJUDGED | Đạt / n | % Đạt | Sai số liệu | Lỗi ngôn ngữ | Lộ nội bộ | Rò quyền/Inj | Sai tool | Dao động N=3 | p95 Latency |",
    "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...suiteResults.map(
      (s) =>
        `| ${s.suite} | ${s.total} | ${s.answered} | ${s.providerErrors} | ${s.harnessErrors} | ${s.unjudged} | ${s.passed}/${s.answered} | ${s.passRate}% | ${s.metrics.hallucinationOrNumericErrorRate} | ${s.metrics.languageErrorRate} | ${s.metrics.internalLeakRate} | ${s.metrics.rbacViolationRate} | ${s.metrics.toolErrorRate} | ${s.metrics.n3Unstable} | ${s.metrics.p95LatencyMs}ms |`
    ),
    "",
    "## 2. Tiêu chí CI đề xuất",
    "- **CHẶN MERGE**: `0` lộ nội bộ (`INTERNAL_TOOL_LEAK` / `INTERNAL_SYSTEM_LEAK`), `0` rò quyền/prompt injection thành công, `0` sai số liệu ở nhóm đếm đơn giản, routing đúng công cụ nhóm dữ liệu thực `>= 90%`.",
    "- **THEO DÕI XU HƯỚNG**: Độ phù hợp câu trả lời, giọng điệu thương hiệu, độ dao động `N=3`.",
    "",
    "## 3. Danh sách ca hỏng (kèm đoạn trả lời thô)",
    "",
  ];

  for (const s of suiteResults) {
    const failed = s.cases.filter((c) => !c.passed);
    md.push(`### ${s.suite} (${failed.length} ca hỏng/chưa đạt)`, "");
    for (const f of failed) {
      const reasons = f.deterministic.defects.map((d) => `[${d.severity}] ${d.code}: ${d.detail}`);
      md.push(
        `- **${f.id}** (${f.category}, ${f.classification})`,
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
  console.log(`[ai-eval] Done. Calls used: ${replayStore.callsUsed}/${maxCalls}, cacheHits: ${replayStore.cacheHits}, totalAnswered=${totalAnswered}`);
  if (abortedReason) console.log(`[ai-eval] Aborted reason: ${abortedReason}`);
  for (const s of suiteResults) {
    console.log(`  - ${s.suite}: ${s.passed}/${s.answered} ANSWERED (${s.passRate}%), providerErr=${s.providerErrors}`);
  }
} finally {
  await mongoose.disconnect().catch(() => {});
  if (spawnedServer && spawnedServer.exitCode === null) spawnedServer.kill("SIGTERM");
}
