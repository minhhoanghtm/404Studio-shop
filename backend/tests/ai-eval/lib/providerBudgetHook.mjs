import fs from "node:fs";
import path from "node:path";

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

function sanitizeUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl));
    if (u.searchParams.has("key")) u.searchParams.set("key", "***REDACTED***");
    return u.toString();
  } catch {
    return String(rawUrl).replace(/([?&]key=)[^&]+/gi, "$1***REDACTED***");
  }
}

function parseProviderCallMeta(rawUrl) {
  const s = String(rawUrl || "");
  const isGemini = /generativelanguage\.googleapis\.com/i.test(s);
  const m = s.match(/\/(v\d+(?:beta)?)\/models\/([^:?/]+):([a-zA-Z]+)/i);
  return {
    provider: isGemini ? "gemini" : "external",
    apiVersion: m ? m[1] : null,
    effectiveModel: m ? m[2] : null,
    generationMethod: m ? m[3] : null,
    isEmbedding: Boolean(m && /embed/i.test(m[3])),
  };
}

const origFetch = globalThis.fetch;

globalThis.fetch = async function guardedProviderFetch(input, init) {
  const urlStr = typeof input === "string" ? input : input?.url || String(input);
  const isGemini = /generativelanguage\.googleapis\.com/i.test(urlStr);
  const isOtherExternalAi =
    /openrouter\.ai|api\.openai\.com|api\.anthropic\.com|api\.groq\.com/i.test(urlStr);

  if (!isGemini && !isOtherExternalAi) {
    return origFetch.call(this, input, init);
  }

  if (blockPaid && isOtherExternalAi) {
    const state = readState();
    state.blockedCount += 1;
    state.calls.push({
      seq: state.calls.length + 1,
      timestamp: new Date().toISOString(),
      url: sanitizeUrl(urlStr),
      blocked: true,
      reason: "PAID_OR_NON_QA_PROVIDER_BLOCKED",
    });
    writeState(state);
    return new Response(
      JSON.stringify({ error: { code: 403, message: "AI_EVAL_PAID_PROVIDER_BLOCKED" } }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // Enforce minimum interval between actual provider requests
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
      url: sanitizeUrl(urlStr),
      blocked: true,
      reason: `PROVIDER_BUDGET_EXCEEDED (${state.requestsUsed}/${maxRequests})`,
    });
    writeState(state);
    return new Response(
      JSON.stringify({ error: { code: 429, message: "AI_EVAL_PROVIDER_BUDGET_EXCEEDED" } }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  state.requestsUsed += 1;
  const seq = state.requestsUsed;
  const startedAt = Date.now();
  lastProviderRequestAt = startedAt;

  let status = 0;
  const meta = parseProviderCallMeta(urlStr);
  try {
    const res = await origFetch.call(this, input, init);
    status = res.status;
    state.calls.push({
      seq,
      timestamp: new Date(startedAt).toISOString(),
      ...meta,
      url: sanitizeUrl(urlStr),
      method: init?.method || "GET",
      status,
      latencyMs: Date.now() - startedAt,
      blocked: false,
    });
    writeState(state);
    return res;
  } catch (err) {
    state.calls.push({
      seq,
      timestamp: new Date(startedAt).toISOString(),
      ...meta,
      url: sanitizeUrl(urlStr),
      method: init?.method || "GET",
      status: 0,
      error: err.message,
      latencyMs: Date.now() - startedAt,
      blocked: false,
    });
    writeState(state);
    throw err;
  }
};
