import { OpenAIProvider } from "./OpenAIProvider.js";
import { GeminiProvider } from "./GeminiProvider.js";
import { DeepSeekProvider } from "./DeepSeekProvider.js";
import { OpenRouterProvider } from "./OpenRouterProvider.js";
import logger from "../../../../common/logger.js";

const DEFAULT_COOLDOWN_MS = Number(process.env.AI_PROVIDER_COOLDOWN_MS || 60_000);
const MAX_TRANSIENT_RETRIES = 1;

export const PROVIDER_ERROR_TYPES = {
  INVALID_MODEL: "INVALID_MODEL",
  AUTH_ERROR: "AUTH_ERROR",
  INSUFFICIENT_CREDIT: "INSUFFICIENT_CREDIT",
  RATE_LIMIT: "RATE_LIMIT",
  TIMEOUT: "TIMEOUT",
  PROVIDER_UNAVAILABLE: "PROVIDER_UNAVAILABLE",
};

export function classifyProviderError(error) {
  const status = Number(error?.status ?? error?.statusCode ?? error?.response?.status ?? 0) || null;
  const code = String(error?.code || error?.name || "").toUpperCase();
  const msg = String(error?.message || "").toLowerCase();

  if (
    code === "INVALID_MODEL" ||
    msg.includes("invalid_model") ||
    msg.includes("invalid model") ||
    msg.includes("model not found") ||
    msg.includes("not a valid model") ||
    (status === 400 && msg.includes("model")) ||
    (status === 404 && msg.includes("model"))
  ) {
    return { type: PROVIDER_ERROR_TYPES.INVALID_MODEL, retryable: false, status };
  }

  if (
    status === 401 ||
    status === 403 ||
    msg.includes("invalid api key") ||
    msg.includes("incorrect api key") ||
    msg.includes("unauthorized") ||
    msg.includes("authentication") ||
    msg.includes("api_key is required") ||
    msg.includes("api key")
  ) {
    return { type: PROVIDER_ERROR_TYPES.AUTH_ERROR, retryable: false, status: status || 401 };
  }

  if (
    status === 402 ||
    msg.includes("insufficient") ||
    msg.includes("credit") ||
    msg.includes("quota exceeded") ||
    msg.includes("billing") ||
    msg.includes("payment required")
  ) {
    return { type: PROVIDER_ERROR_TYPES.INSUFFICIENT_CREDIT, retryable: false, status: status || 402 };
  }

  if (
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  ) {
    return { type: PROVIDER_ERROR_TYPES.RATE_LIMIT, retryable: false, status: 429 };
  }

  if (
    code === "ABORTERROR" ||
    code === "ETIMEDOUT" ||
    code === "ECONNABORTED" ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("aborted")
  ) {
    return { type: PROVIDER_ERROR_TYPES.TIMEOUT, retryable: true, status: status || 504 };
  }

  return {
    type: PROVIDER_ERROR_TYPES.PROVIDER_UNAVAILABLE,
    retryable: !status || status >= 500,
    status: status || 503,
  };
}

function instantiateSingleProvider(name) {
  switch (name) {
    case "openai":
      return new OpenAIProvider();
    case "gemini":
      return new GeminiProvider();
    case "deepseek":
      return new DeepSeekProvider();
    case "openrouter":
      return new OpenRouterProvider();
    default:
      throw new Error(`Unsupported AI_PROVIDER: ${name}`);
  }
}

function isProviderConfigured(name) {
  switch (name) {
    case "openrouter":
      return Boolean(process.env.OPENROUTER_API_KEY);
    case "gemini":
      return Boolean(process.env.GEMINI_API_KEY);
    case "deepseek":
      return Boolean(process.env.DEEPSEEK_API_KEY);
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY);
    default:
      return false;
  }
}

export class ResilientAIProvider {
  constructor(providersList = null, options = {}) {
    this.cooldownMs = Number(options.cooldownMs ?? DEFAULT_COOLDOWN_MS);
    this.maxTransientRetries = Number(options.maxTransientRetries ?? MAX_TRANSIENT_RETRIES);

    if (Array.isArray(providersList) && providersList.length > 0) {
      this.entries = providersList.map((item, idx) => ({
        name: item.name || item.constructor?.name || `provider_${idx}`,
        instance: item.instance || item,
        cooldownUntil: 0,
        consecutiveFailures: 0,
        lastErrorType: null,
      }));
    } else {
      const primary = (
        process.env.AI_PROVIDER ||
        (process.env.OPENROUTER_API_KEY ? "openrouter" : "openai")
      ).toLowerCase();

      const candidateNames = [
        primary,
        ...["openrouter", "gemini", "deepseek", "openai"].filter((p) => p !== primary),
      ];

      this.entries = [];
      for (const name of candidateNames) {
        if (name === primary || isProviderConfigured(name)) {
          try {
            this.entries.push({
              name,
              instance: instantiateSingleProvider(name),
              cooldownUntil: 0,
              consecutiveFailures: 0,
              lastErrorType: null,
            });
          } catch {
            // Skip uninstantiable backup
          }
        }
      }
    }
  }

  getHealthSnapshot() {
    const now = Date.now();
    return this.entries.map((e) => ({
      name: e.name,
      healthy: now >= e.cooldownUntil,
      consecutiveFailures: e.consecutiveFailures,
      lastErrorType: e.lastErrorType,
      cooldownRemainingMs: Math.max(0, e.cooldownUntil - now),
    }));
  }

  async chat(payload) {
    const now = Date.now();
    // Order: healthy providers first (preserving priority order, so primary wins when recovered),
    // then cooled-down providers as last resort before giving up.
    const healthy = this.entries.filter((e) => now >= e.cooldownUntil);
    const cooling = this.entries.filter((e) => now < e.cooldownUntil);
    const ordered = [...healthy, ...cooling];

    const errors = [];

    for (const entry of ordered) {
      let attempts = 0;
      const maxAttempts = 1 + this.maxTransientRetries;

      while (attempts < maxAttempts) {
        attempts += 1;
        try {
          const response = await entry.instance.chat(payload);
          // Provider succeeded -> reset health so primary resumes normally
          entry.cooldownUntil = 0;
          entry.consecutiveFailures = 0;
          entry.lastErrorType = null;
          return response;
        } catch (err) {
          const classification = classifyProviderError(err);
          entry.consecutiveFailures += 1;
          entry.lastErrorType = classification.type;
          errors.push({
            provider: entry.name,
            type: classification.type,
            status: classification.status,
            message: err?.message,
          });

          logger.warn("AI provider call failed", {
            provider: entry.name,
            attempt: attempts,
            errorType: classification.type,
            status: classification.status,
            message: err?.message,
          });

          if (!classification.retryable || attempts >= maxAttempts) {
            entry.cooldownUntil = Date.now() + this.cooldownMs;
            break;
          }
        }
      }
    }

    const aggregate = new Error("ALL_AI_PROVIDERS_UNAVAILABLE");
    aggregate.code = "ALL_AI_PROVIDERS_UNAVAILABLE";
    aggregate.providerErrors = errors;
    throw aggregate;
  }
}

export const createAIProvider = () => {
  return new ResilientAIProvider();
};
