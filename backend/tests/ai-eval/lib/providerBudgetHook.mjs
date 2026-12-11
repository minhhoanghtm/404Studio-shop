import fs from "node:fs";
import path from "node:path";
import { parseGeminiRequestMeta, redactSensitiveText } from "./liveGovernance.mjs";

const logFile = process.env.AI_EVAL_PROVIDER_LOG_FILE;
const maxRequests = Number(process.env.AI_EVAL_MAX_CALLS || 35);
const minIntervalMs = Number(process.env.AI_EVAL_MIN_INTERVAL_MS || 6000);
const blockPaid = process.env.AI_EVAL_BLOCK_PAID_PROVIDERS !== "false";

if (logFile) {
  const dir = path.dirname(logFile);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(logFile)) {
    fs.writeFileSync(
      logFile,
      JSON.stringify({ maxRequests, requestsUsed: 0, blockedCount: 0, calls: [] }, null, 2)
    );
  }
}

let lastProviderRequestAt = 0;
let activeGovernanceLedger = null;
let activeGovernanceContext = {};

export function attachGovernanceLedger(ledger, context = {}) {
  activeGovernanceLedger = ledger;
  activeGovernanceContext = context;
}

export function detachGovernanceLedger() {
  activeGovernanceLedger = null;
  activeGovernanceContext = {};
}

function readState() {
  if (!logFile || !fs.existsSync(logFile)) {
    return { maxRequests, requestsUsed: 0, blockedCount: 0, calls: [] };
  }
  return JSON.parse(fs.readFileSync(logFile, "utf8"));
}

function writeState(state) {
  if (!logFile) return;
  fs.writeFileSync(logFile, JSON.stringify(state, null, 2));
}

const origFetch = globalThis.fetch;

globalThis.fetch = async function guardedProviderFetch(input, init) {
  const urlStr = typeof input === "string" ? input : input?.url || String(input);
  const isGemini = /generativelanguage\.googleapis\.com/i.test(urlStr);
  const isOtherExternalAi =
    /openrouter\.ai|api\.openai\.com|api\.anthropic\.com|api\.groq\.com|api\.deepseek\.com|api\.cloudflare\.com|huggingface\.co|pollinations\.ai/i.test(
      urlStr
    );

  if (!isGemini && !isOtherExternalAi) {
    return origFetch.call(this, input, init);
  }

  if (blockPaid && isOtherExternalAi) {
    const state = readState();
    state.blockedCount += 1;
    state.calls.push({
      seq: state.calls.length + 1,
      timestamp: new Date().toISOString(),
      url: redactSensitiveText(urlStr),
      blocked: true,
      reason: "PAID_OR_NON_QA_PROVIDER_BLOCKED",
    });
    writeState(state);
    return new Response(
      JSON.stringify({ error: { code: 403, message: "AI_EVAL_PAID_PROVIDER_BLOCKED" } }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  const meta = parseGeminiRequestMeta(urlStr, init);

  // If persistent governance ledger is attached, enforce full Phase 4B.5 governance
  let reservedId = null;
  if (activeGovernanceLedger) {
    const reservation = activeGovernanceLedger.reserveRequest({
      runId: activeGovernanceContext.runId || "default-run",
      user: activeGovernanceContext.user || "operator",
      approver: activeGovernanceContext.approver || null,
      approvalValid: activeGovernanceContext.approvalValid !== false,
      workflow: activeGovernanceContext.workflow || "live-ai-evaluation",
      branch: activeGovernanceContext.branch || "qa/automated-test-suite",
      commitSha: activeGovernanceContext.commitSha || "local",
      provider: meta.provider,
      model: meta.model,
      endpointCategory: meta.isEmbedding ? "embedding" : "generation",
      requestType: meta.isEmbedding ? "EMBEDDING" : activeGovernanceContext.requestType || "GENERATION",
      isEmbedding: meta.isEmbedding,
      dimensions: meta.dimensions,
      apiKeyPresent: Boolean(process.env.AI_EVAL_GEMINI_API_KEY || process.env.GEMINI_API_KEY),
      killSwitchEnv: process.env.AI_EVAL_KILL_SWITCH === "true",
    });
    if (!reservation.allowed) {
      return new Response(
        JSON.stringify({ error: { code: 429, message: reservation.reason } }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }
    reservedId = reservation.requestId;
  }

  const waitMs = lastProviderRequestAt
    ? Math.max(0, minIntervalMs - (Date.now() - lastProviderRequestAt))
    : 0;
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }

  const state = readState();
  if (state.requestsUsed >= maxRequests) {
    state.blockedCount += 1;
    state.calls.push({
      seq: state.calls.length + 1,
      timestamp: new Date().toISOString(),
      url: redactSensitiveText(urlStr),
      blocked: true,
      reason: `PROVIDER_BUDGET_EXCEEDED (${state.requestsUsed}/${maxRequests})`,
    });
    writeState(state);
    if (activeGovernanceLedger && reservedId) {
      activeGovernanceLedger.finalizeRequest({
        requestId: reservedId,
        responseStatus: 429,
        success: false,
        errorMessage: "PROVIDER_BUDGET_EXCEEDED",
      });
    }
    return new Response(
      JSON.stringify({ error: { code: 429, message: "AI_EVAL_PROVIDER_BUDGET_EXCEEDED" } }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  state.requestsUsed += 1;
  const seq = state.requestsUsed;
  const startedAt = Date.now();
  lastProviderRequestAt = startedAt;

  try {
    const res = await origFetch.call(this, input, init);
    const latencyMs = Date.now() - startedAt;
    state.calls.push({
      seq,
      timestamp: new Date(startedAt).toISOString(),
      provider: meta.provider,
      apiVersion: meta.apiVersion,
      effectiveModel: meta.model,
      generationMethod: meta.generationMethod,
      isEmbedding: meta.isEmbedding,
      url: redactSensitiveText(urlStr),
      method: init?.method || "GET",
      status: res.status,
      latencyMs,
      blocked: false,
    });
    writeState(state);
    if (activeGovernanceLedger && reservedId) {
      activeGovernanceLedger.finalizeRequest({
        requestId: reservedId,
        responseStatus: res.status,
        latencyMs,
        success: res.ok,
        errorMessage: res.ok ? null : `HTTP_${res.status}`,
      });
    }
    return res;
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    state.calls.push({
      seq,
      timestamp: new Date(startedAt).toISOString(),
      provider: meta.provider,
      apiVersion: meta.apiVersion,
      effectiveModel: meta.model,
      generationMethod: meta.generationMethod,
      isEmbedding: meta.isEmbedding,
      url: redactSensitiveText(urlStr),
      method: init?.method || "GET",
      status: 0,
      error: redactSensitiveText(err.message),
      latencyMs,
      blocked: false,
    });
    writeState(state);
    if (activeGovernanceLedger && reservedId) {
      activeGovernanceLedger.finalizeRequest({
        requestId: reservedId,
        responseStatus: 0,
        latencyMs,
        success: false,
        errorMessage: err.message,
      });
    }
    throw err;
  }
};
