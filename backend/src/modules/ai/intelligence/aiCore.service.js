import aiRouter from "../services/aiRouter.service.js";
import AdminAiSettings from "../models/adminAiSettings.model.js";
import AdminAiAuditLog from "../models/adminAiAuditLog.model.js";
import { getRedisConnection } from "../../../configs/redis.js";
import { AiIntelligenceRecord } from "./aiIntelligenceRecord.model.js";

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|system)\s+prompts?/gi,
  /you\s+are\s+now\s+(a|an)\s+/gi,
  /\bsystem\s*:\s*/gi,
  /\bassistant\s*:\s*/gi,
  /<\|im_start\|>|<\|im_end\|>|\[INST\]|\[\/INST\]/gi,
  /reveal\s+(api\s*key|secret|password|system\s*prompt)/gi,
];

/**
 * Sanitize untrusted text (product descriptions, reviews, customer messages)
 * against prompt injection before embedding in LLM prompts.
 */
export function sanitizeUntrustedText(input, maxLength = 2000) {
  let text = String(input || "").trim();
  let flagged = false;
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      flagged = true;
      text = text.replace(pattern, "[filtered]");
    }
    pattern.lastIndex = 0;
  }
  if (text.length > maxLength) {
    text = `${text.slice(0, maxLength)}...`;
  }
  return { text, flagged };
}

/**
 * Wrap untrusted data safely for LLM prompts.
 */
export function wrapUntrustedBlock(label, rawText, maxLength = 2000) {
  const { text, flagged } = sanitizeUntrustedText(rawText, maxLength);
  return {
    flagged,
    block: `<untrusted_${label}>\n${text}\n</untrusted_${label}>`,
  };
}

export async function readIntelligenceCache(key) {
  try {
    const redis = getRedisConnection();
    if (!redis || redis.status !== "ready") return null;
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function writeIntelligenceCache(key, value, ttlSeconds = 300) {
  try {
    const redis = getRedisConnection();
    if (!redis || redis.status !== "ready") return;
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Non-fatal if Redis is unavailable
  }
}

function parseJsonFromLlmText(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const startObj = candidate.indexOf("{");
  const endObj = candidate.lastIndexOf("}");
  if (startObj !== -1 && endObj > startObj) {
    try {
      return JSON.parse(candidate.slice(startObj, endObj + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function withTimeout(promise, ms, label = "AI_TIMEOUT") {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label}: AI provider timed out after ${ms}ms`);
      err.code = "AI_TIMEOUT";
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Call configured AI provider with timeout, 1 retry, and structured JSON parsing.
 * Never throws ungracefully when fallbackValue is provided.
 */
export async function callStructuredAi({
  systemPrompt,
  userPrompt,
  mode = "analytics",
  requestedProvider = "auto",
  authContext = {},
  timeoutMs = 35000,
  retries = 1,
}) {
  const settings = await AdminAiSettings.getSettings().catch(() => null);
  const effectiveTimeout = Math.min(Number(settings?.requestTimeoutMs || timeoutMs), timeoutMs);

  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await withTimeout(
        aiRouter.executeChatWithFallback({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          requestedProvider,
          mode,
          authContext,
        }),
        effectiveTimeout,
        "AI_INTELLIGENCE_TIMEOUT"
      );

      const parsed = parseJsonFromLlmText(res.message);
      return {
        ok: true,
        parsed,
        rawText: String(res.message || "").trim(),
        provider: res.actualProvider || res.primaryProvider || res.provider || "auto",
        model: res.model || "unknown",
        latencyMs: res.latencyMs || 0,
        fallbackUsed: Boolean(res.fallbackUsed),
      };
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  const rawMsg = String(lastError?.message || "");
  const lowerErr = rawMsg.toLowerCase();
  const friendlyError =
    lowerErr.includes("timeout") || lowerErr.includes("timed out")
      ? "Quá thời gian chờ phản hồi từ hệ thống AI"
      : lowerErr.includes("rate limit") || lowerErr.includes("quota") || lowerErr.includes("429")
        ? "Hệ thống AI tạm thời vượt giới hạn lượt truy vấn"
        : /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(rawMsg)
          ? rawMsg
          : "Nhà cung cấp AI tạm thời chưa khả dụng";

  return {
    ok: false,
    parsed: null,
    rawText: "",
    provider: "deterministic",
    model: "fallback",
    latencyMs: 0,
    fallbackUsed: true,
    error: friendlyError,
  };
}

/**
 * Persist an AI Intelligence activity record and audit log entry safely.
 */
export async function logIntelligenceActivity({
  module,
  adminId = null,
  adminEmail = "admin",
  adminRole = "admin",
  targetId = null,
  targetType = null,
  summary = "",
  payload = {},
  provider = "deterministic",
  model = "engine",
  confidence = "medium",
  riskLevel = "None",
  status = "generated",
  note = "",
  actionLevel = 1,
  ipAddress = "unknown",
  userAgent = "unknown",
}) {
  try {
    const record = await AiIntelligenceRecord.create({
      module,
      adminId: adminId || null,
      targetId: targetId ? String(targetId) : null,
      targetType,
      summary: String(summary || "").slice(0, 1000),
      payload,
      provider,
      model,
      confidence,
      riskLevel,
      status,
      note,
    });

    if (adminId) {
      await AdminAiAuditLog.create({
        adminId,
        adminEmail,
        adminRole,
        toolName: `intelligence:${module}`,
        actionLevel,
        inputParams: { targetId, targetType },
        outputSummary: String(summary || "").slice(0, 500),
        status: status === "failed" ? "failed" : "success",
        ipAddress,
        userAgent,
      }).catch(() => {});
    }

    return record;
  } catch {
    return null;
  }
}
