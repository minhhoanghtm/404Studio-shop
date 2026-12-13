import providerRegistry from "../providers/ProviderRegistry.js";
import { AI_CAPABILITIES, PROVIDER_STATUS } from "../providers/BaseAIProvider.js";
import AdminAiSettings from "../models/adminAiSettings.model.js";
import usageCostTracker from "./usageCostTracker.service.js";
import { logAiFailure } from "./aiFailureLog.js";

export class AIRouter {
  constructor() {
    this.providerCooldowns = new Map();
  }

  isProviderCoolingDown(providerId) {
    const entry = this.providerCooldowns.get(providerId);
    if (!entry) return false;
    if (Date.now() >= entry.until) {
      this.providerCooldowns.delete(providerId);
      return false;
    }
    return true;
  }

  tripProviderCircuitBreaker(providerId, error, cooldownMs = 5 * 60 * 1000) {
    if (!providerId) return;
    this.providerCooldowns.set(providerId, {
      until: Date.now() + cooldownMs,
      reason: String(error?.message || "Provider failure").slice(0, 120),
    });
  }

  isNonRetryableBillingOrAuthError(err) {
    const text = `${err?.code || ""} ${err?.message || ""}`;
    return /BILLING_REQUIRED|402|insufficient credits|billing|INVALID_KEY|PERMISSION_DENIED|QUOTA_EXCEEDED/i.test(text);
  }

  getImageRoutingPolicy() {
    const numberFromEnv = (name, fallback) => {
      const value = Number(process.env[name]);
      return Number.isFinite(value) && value >= 0 ? value : fallback;
    };
    return {
      mode: String(process.env.AI_IMAGE_ROUTING_MODE || "FREE_FIRST").toUpperCase(),
      allowPaidFallback: String(process.env.AI_IMAGE_ALLOW_PAID_FALLBACK || "false").toLowerCase() === "true",
      // Metered providers with an included allowance are never assumed free:
      // an administrator must deliberately permit their free-tier use.
      allowMeteredFreeTier: String(process.env.AI_IMAGE_ALLOW_METERED_FREE_TIER || "false").toLowerCase() === "true",
      dailyBudgetUsd: numberFromEnv("AI_IMAGE_DAILY_BUDGET_USD", 0),
      monthlyBudgetUsd: numberFromEnv("AI_IMAGE_MONTHLY_BUDGET_USD", 0),
    };
  }

  isImageProviderAllowed(provider, policy) {
    const profile = provider.getImageCostProfile();
    if (profile.kind === "ZERO_COST_LOCAL") return true;
    if (profile.kind === "METERED_UNKNOWN") return policy.allowMeteredFreeTier;
    return policy.allowPaidFallback && policy.monthlyBudgetUsd > 0;
  }

  async getImageProviderAuditMatrix() {
    const policy = this.getImageRoutingPolicy();
    const specs = [
      {
        id: "comfyui",
        envVars: ["COMFYUI_ENABLED", "COMFYUI_BASE_URL", "COMFYUI_WORKFLOW_PATH"],
        keyPresent: Boolean(process.env.COMFYUI_WORKFLOW_PATH && process.env.COMFYUI_BASE_URL),
        enabled: String(process.env.COMFYUI_ENABLED).toLowerCase() === "true",
        modelConfigured: "local-workflow",
        imageGenerationSupported: true,
      },
      {
        id: "cloudflare",
        envVars: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_IMAGE_MODEL"],
        keyPresent: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
        enabled: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
        modelConfigured: process.env.CLOUDFLARE_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell",
        imageGenerationSupported: true,
      },
      {
        id: "huggingface",
        envVars: ["HF_TOKEN", "HF_IMAGE_MODEL", "HF_INFERENCE_BASE_URL"],
        keyPresent: Boolean(process.env.HF_TOKEN),
        enabled: Boolean(process.env.HF_TOKEN),
        modelConfigured: process.env.HF_IMAGE_MODEL || "stabilityai/stable-diffusion-xl-base-1.0",
        imageGenerationSupported: true,
      },
      {
        id: "pollinations",
        envVars: ["POLLINATIONS_API_KEY", "POLLINATIONS_IMAGE_MODEL"],
        keyPresent: Boolean(process.env.POLLINATIONS_API_KEY),
        enabled: Boolean(process.env.POLLINATIONS_API_KEY),
        modelConfigured: process.env.POLLINATIONS_IMAGE_MODEL || "black-forest-labs/flux.1-schnell",
        imageGenerationSupported: true,
      },
      {
        id: "openai",
        envVars: ["OPENAI_API_KEY", "OPENAI_IMAGE_MODEL", "OPENAI_BASE_URL"],
        keyPresent: Boolean(process.env.OPENAI_API_KEY),
        enabled: Boolean(process.env.OPENAI_API_KEY) && policy.allowPaidFallback,
        modelConfigured: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1-mini",
        imageGenerationSupported: true,
      },
      {
        id: "gemini",
        envVars: ["GEMINI_API_KEY", "GEMINI_IMAGE_MODEL"],
        keyPresent: Boolean(process.env.GEMINI_API_KEY),
        enabled: Boolean(process.env.GEMINI_API_KEY) && policy.allowPaidFallback,
        modelConfigured: process.env.GEMINI_IMAGE_MODEL || "imagen-3.0-generate-002",
        imageGenerationSupported: true,
      },
      {
        id: "flux",
        envVars: ["FLUX_API_KEY", "FLUX_IMAGE_MODEL"],
        keyPresent: Boolean(process.env.FLUX_API_KEY),
        enabled: false,
        modelConfigured: process.env.FLUX_IMAGE_MODEL || "black-forest-labs/flux-1-schnell",
        imageGenerationSupported: false,
      },
      {
        id: "openrouter",
        envVars: ["OPENROUTER_API_KEY"],
        keyPresent: Boolean(process.env.OPENROUTER_API_KEY),
        enabled: false,
        modelConfigured: "chat/embeddings only (no image adapter)",
        imageGenerationSupported: false,
      },
    ];

    const matrix = [];
    for (const s of specs) {
      const provider = providerRegistry.getProvider(s.id);
      const profile = provider?.getImageCostProfile?.() || { kind: "UNKNOWN", estimatedCostUsd: null };
      const allowedByPolicy = provider ? this.isImageProviderAllowed(provider, policy) : false;

      let finalStatus = "NOT_CONFIGURED";
      let authStatus = s.keyPresent ? "UNVERIFIED" : "MISSING_API_KEY";
      let connectivityStatus = "NOT_TESTED";
      let quotaStatus = profile.kind === "ZERO_COST_LOCAL" ? "LOCAL_ZERO_COST" : "UNKNOWN";
      let budgetStatus = allowedByPolicy ? "ALLOWED" : "BUDGET_BLOCKED";
      let requiredUserAction = "";

      if (s.id === "openrouter" || s.id === "flux") {
        // Neither adapter can send a direct image-generation request in this
        // deployment. A Flux key alone must not misleadingly appear to be the
        // remaining requirement for a runnable provider.
        finalStatus = "MODEL_NOT_SUPPORTED";
        connectivityStatus = "NOT_APPLICABLE";
        requiredUserAction = s.id === "openrouter"
          ? "OpenRouter chỉ hỗ trợ Chat/Vision/Embedding trong hệ thống; cấu hình ComfyUI local, Cloudflare Workers AI hoặc Pollinations để tạo ảnh."
          : "FluxProvider hiện chưa có direct endpoint adapter khả dụng; hãy dùng ComfyUI, Cloudflare Workers AI hoặc Pollinations.";
      } else if (s.id === "comfyui") {
        const st = await provider.getStatus();
        finalStatus = st === PROVIDER_STATUS.LOCAL_PROVIDER_UNAVAILABLE ? "SERVICE_OFFLINE" : "NOT_TESTED";
        authStatus = "NOT_REQUIRED";
        connectivityStatus = st === PROVIDER_STATUS.LOCAL_PROVIDER_UNAVAILABLE ? "OFFLINE_OR_UNCONFIGURED" : "CONFIGURED_UNVERIFIED";
        requiredUserAction = "Chạy ComfyUI local, đặt COMFYUI_ENABLED=true, COMFYUI_BASE_URL và COMFYUI_WORKFLOW_PATH tới workflow JSON hợp lệ.";
      } else if (!s.keyPresent) {
        finalStatus = "MISSING_API_KEY";
        requiredUserAction = `Cần cấu hình biến môi trường ${s.envVars.join(" / ")} ở backend.`;
      } else if (!allowedByPolicy) {
        finalStatus = "BUDGET_BLOCKED";
        requiredUserAction = profile.kind === "METERED_UNKNOWN"
          ? "Đặt AI_IMAGE_ALLOW_METERED_FREE_TIER=true nếu tài khoản có hạn mức phù hợp."
          : "Đang tắt paid fallback (AI_IMAGE_ALLOW_PAID_FALLBACK=false hoặc AI_IMAGE_MONTHLY_BUDGET_USD=0).";
      } else {
        const st = await provider.getStatus();
        finalStatus = st === PROVIDER_STATUS.CONNECTED ? "AVAILABLE" : st === PROVIDER_STATUS.INVALID_KEY ? "INVALID_API_KEY" : "NOT_TESTED";
        authStatus = st === PROVIDER_STATUS.INVALID_KEY ? "INVALID_API_KEY" : st === PROVIDER_STATUS.CONNECTED ? "VERIFIED" : "CONFIGURED_UNVERIFIED";
        connectivityStatus = st === PROVIDER_STATUS.CONNECTED ? "REACHABLE" : "NOT_TESTED";
      }

      matrix.push({
        provider: s.id,
        name: provider?.name || "OpenRouter Gateway",
        envVars: s.envVars,
        keyPresent: s.keyPresent,
        enabled: s.enabled,
        modelConfigured: s.modelConfigured,
        imageGenerationSupported: s.imageGenerationSupported,
        authStatus,
        quotaStatus,
        budgetStatus,
        connectivityStatus,
        finalStatus,
        requiredUserAction,
      });
    }
    return matrix;
  }

  async getImageCandidates({ requestedProvider = "auto" } = {}) {
    const policy = this.getImageRoutingPolicy();
    const freePriority = ["cloudflare", "huggingface", "comfyui", "pollinations"];
    const paidPriority = ["openai", "gemini", "flux"];
    const requested = requestedProvider === "premium_paid" ? paidPriority : requestedProvider === "auto" ? freePriority : [requestedProvider];
    const priority = requestedProvider === "auto" && policy.allowPaidFallback ? [...freePriority, ...paidPriority] : requested;
    const candidates = [];
    let blockedByBudgetCount = 0;
    for (const id of priority) {
      if ((this.failedImageProviders?.get(id) || 0) > Date.now()) continue;
      const provider = providerRegistry.getProvider(id);
      if (!provider || !provider.hasCapability(AI_CAPABILITIES.IMAGE_GENERATION)) continue;
      if (!this.isImageProviderAllowed(provider, policy)) {
        const st = await provider.getStatus();
        if (st === PROVIDER_STATUS.CONNECTED || st === PROVIDER_STATUS.CONFIGURED_UNVERIFIED) {
          blockedByBudgetCount += 1;
        }
        continue;
      }
      const status = await provider.getStatus();
      if (status === PROVIDER_STATUS.CONNECTED || status === PROVIDER_STATUS.CONFIGURED_UNVERIFIED) candidates.push(provider);
    }
    return { policy, candidates, blockedByBudgetCount };
  }

  /**
   * Determine task category from message content, mode, and attachments
   */
  detectTaskType(message = "", modeOrAttachments = "auto", hasImagesOrAttachments = false) {
    const mode = typeof modeOrAttachments === "string" ? modeOrAttachments : "auto";
    const attachments = Array.isArray(modeOrAttachments) ? modeOrAttachments : hasImagesOrAttachments;
    const hasImages = Array.isArray(attachments) ? attachments.length > 0 : Boolean(attachments);
    if (hasImages) return "vision";
    if (mode && mode !== "auto") {
      if (mode === "analytics") return "analytics";
      if (mode === "marketing") return "marketing";
      if (mode === "creative" || mode === "image_gen") return "image_generation";
      if (mode === "image_edit") return "image_editing";
    }

    const text = message.toLowerCase();
    if (
      text.includes("sửa layer") ||
      text.includes("sửa chữ") ||
      text.includes("chỉnh sửa") ||
      text.includes("đổi nền") ||
      (text.includes("sửa") && !text.includes("tạo"))
    ) {
      return "image_editing";
    }
    if (text.includes("poster") || text.includes("banner") || text.includes("thiết kế") || text.includes("tạo ảnh")) {
      return "image_generation";
    }
    if (text.includes("doanh thu") || text.includes("so sánh") || text.includes("lợi nhuận") || text.includes("tồn kho") || text.includes("bán chậm")) {
      return "analytics";
    }
    if (text.includes("chiến dịch") || text.includes("kế hoạch") || text.includes("copywriting") || text.includes("quảng cáo") || text.includes("bài viết")) {
      return "marketing";
    }
    return "chat";
  }

  _wrapProvider(provider) {
    if (!provider) return null;
    provider.providerId = provider.id;
    provider.provider = provider;
    provider.model = provider.defaultModel;
    return provider;
  }

  /**
   * Select primary provider based on admin choice, settings, and detected task type
   */
  async resolveProvider({ requestedProvider = "auto", taskType = "chat", requiredCapability = AI_CAPABILITIES.CHAT }) {
    const settings = await AdminAiSettings.getSettings();

    // 1. Explicit provider requested by admin
    if (requestedProvider && requestedProvider !== "auto") {
      const explicit = providerRegistry.getProvider(requestedProvider);
      if (explicit) {
        // If provider has required capability, use it
        if (explicit.hasCapability(requiredCapability)) {
          return this._wrapProvider(explicit);
        }
        // Special case: Claude requested for image generation -> Claude will brief + delegate
        if (explicit.id === "claude" && requiredCapability === AI_CAPABILITIES.IMAGE_GENERATION) {
          return this._wrapProvider(explicit);
        }
      }
    }

    // 2. Task-based Auto Routing
    let targetId = settings.defaultProvider;
    if (taskType === "analytics" && settings.analyticsDefaultProvider !== "auto") {
      targetId = settings.analyticsDefaultProvider;
    } else if (taskType === "marketing" && settings.marketingDefaultProvider !== "auto") {
      targetId = settings.marketingDefaultProvider;
    } else if ((taskType === "image_generation" || taskType === "image_editing") && settings.imageDefaultProvider !== "auto") {
      targetId = settings.imageDefaultProvider;
    }

    if (targetId && targetId !== "auto") {
      const provider = providerRegistry.getProvider(targetId);
      if (provider && provider.hasCapability(requiredCapability)) {
        return this._wrapProvider(provider);
      }
    }

    // 3. Fallback priority list for the required capability
    // OpenAI is the currently verified provider. Auto mode must not spend a
    // request on gateway models known to be unavailable or out of credit.
    const priority =
      requiredCapability === AI_CAPABILITIES.IMAGE_GENERATION
        ? ["cloudflare", "huggingface", "comfyui", "pollinations", "openai", "gemini", "flux"]
        : ["openrouter", "gemini", "openai", "claude", "deepseek"];

    for (const pid of priority) {
      if (this.isProviderCoolingDown(pid)) continue;
      const p = providerRegistry.getProvider(pid);
      if (p && p.hasCapability(requiredCapability)) {
        const status = await p.getStatus();
        if (status === PROVIDER_STATUS.CONNECTED || status === PROVIDER_STATUS.CONFIGURED_UNVERIFIED) {
          return this._wrapProvider(p);
        }
      }
    }

    // Return a deterministic adapter so the caller receives a sanitized
    // NOT_CONFIGURED failure rather than a null dereference.
    const fallback = providerRegistry.getProvider("openrouter") || providerRegistry.getProvider("gemini") || providerRegistry.getProvider("openai");
    return this._wrapProvider(fallback);
  }

  /**
   * Execute chat completion with automatic fallback on failure
   */
  async executeChatWithFallback({ messages, tools = [], requestedProvider = "auto", mode = "auto", authContext = {} }) {
    const taskType = this.detectTaskType(messages[messages.length - 1]?.content || "", mode);
    let primary = await this.resolveProvider({ requestedProvider, taskType, requiredCapability: AI_CAPABILITIES.CHAT });
    if (!primary) {
      const noProviderErr = new Error("NO_AI_PROVIDER_AVAILABLE: Chưa cấu hình nhà cung cấp AI hợp lệ.");
      noProviderErr.code = "NO_AI_PROVIDER_AVAILABLE";
      noProviderErr.provider = "none";
      throw noProviderErr;
    }

    const settings = await AdminAiSettings.getSettings();
    const startTime = Date.now();
    if (this.isProviderCoolingDown(primary.id)) {
      const cbErr = new Error(`AI_TEMPORARILY_UNAVAILABLE: Nhà cung cấp ${primary.id} đang tạm ngắt mạch do lỗi hạn mức.`);
      cbErr.code = "AI_TEMPORARILY_UNAVAILABLE";
      cbErr.provider = primary.id;
      cbErr.statusCode = 503;
      throw cbErr;
    }

    const isTransient = (e) => {
      if (this.isNonRetryableBillingOrAuthError(e)) return false;
      const msg = String(e?.message || "");
      return /429|502|503|504|timeout|timed out|ECONNRESET|ETIMEDOUT|RATE_LIMIT/i.test(msg);
    };
    const callWithRetry = async (prov, maxRetries = 1) => {
      let lastErr;
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        try {
          return await prov.chat({ messages, tools });
        } catch (e) {
          lastErr = e;
          if (this.isNonRetryableBillingOrAuthError(e)) {
            this.tripProviderCircuitBreaker(prov.id, e, 5 * 60 * 1000);
            throw e;
          }
          if (attempt < maxRetries && isTransient(e)) {
            await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
            continue;
          }
          throw e;
        }
      }
      throw lastErr;
    };

    try {
      const result = await callWithRetry(primary, 1);
      if (!result || typeof result !== "object" || (!String(result.message || "").trim() && !(result.toolCalls?.length > 0))) {
        const invalidErr = new Error(`INVALID_PROVIDER_RESPONSE: ${primary.id} trả về dữ liệu rỗng.`);
        invalidErr.code = "INVALID_PROVIDER_RESPONSE";
        invalidErr.provider = primary.id;
        throw invalidErr;
      }
      const latencyMs = Date.now() - startTime;

      await usageCostTracker.recordUsage({
        adminId: authContext.userId,
        provider: primary.id,
        model: result.model,
        taskType,
        inputTokens: result.usage?.inputTokens || 0,
        outputTokens: result.usage?.outputTokens || 0,
        latencyMs,
        status: "success",
      });

      return {
        ...result,
        primaryProvider: primary.id,
        fallbackUsed: false,
        latencyMs,
      };
    } catch (err) {
      const checkedProviders = [primary.id];
      if (err && typeof err === "object" && !err.provider) {
        err.provider = primary.id;
      }
      logAiFailure("chat-provider", err, primary.id);

      if (settings.fallbackEnabled) {
        // Find alternative provider
        const fallbackCandidates = ["openrouter", "gemini", "openai", "claude", "deepseek"].filter((id) => id !== primary.id);
        for (const altId of fallbackCandidates) {
          if (this.isProviderCoolingDown(altId)) continue;
          const altProvider = providerRegistry.getProvider(altId);
          const altStatus = altProvider ? await altProvider.getStatus() : PROVIDER_STATUS.NOT_CONFIGURED;
          if (altProvider && [PROVIDER_STATUS.CONNECTED, PROVIDER_STATUS.CONFIGURED_UNVERIFIED].includes(altStatus)) {
            checkedProviders.push(altProvider.id);
            try {
              const fallbackResult = await altProvider.chat({ messages, tools });
              if (!fallbackResult || typeof fallbackResult !== "object" || (!String(fallbackResult.message || "").trim() && !(fallbackResult.toolCalls?.length > 0))) {
                const emptyAltErr = new Error(`INVALID_PROVIDER_RESPONSE: ${altProvider.id} trả về dữ liệu rỗng.`);
                emptyAltErr.code = "INVALID_PROVIDER_RESPONSE";
                emptyAltErr.provider = altProvider.id;
                throw emptyAltErr;
              }
              const latencyMs = Date.now() - startTime;

              await usageCostTracker.recordUsage({
                adminId: authContext.userId,
                provider: altProvider.id,
                model: fallbackResult.model,
                taskType,
                inputTokens: fallbackResult.usage?.inputTokens || 0,
                outputTokens: fallbackResult.usage?.outputTokens || 0,
                latencyMs,
                status: "fallback",
                errorReason: err.message,
              });

              return {
                ...fallbackResult,
                primaryProvider: primary.id,
                actualProvider: altProvider.id,
                fallbackUsed: true,
                fallbackReason: err.message,
                latencyMs,
              };
            } catch (altErr) {
              logAiFailure("chat-fallback-provider", altErr, altId);
            }
          }
        }
      }

      const errMsg = String(err?.message || "");
      const isMissingKey = /NOT_CONFIGURED|MISSING_API_KEY/i.test(errMsg) || err?.code === "NOT_CONFIGURED";
      const isTimeout = err?.code === "TIMEOUT" || /timed?\s*out|abort/i.test(errMsg);
      const wrappedErr = new Error(
        isMissingKey
          ? `Nhà cung cấp AI (${checkedProviders.join(", ")}) chưa được cấu hình khóa API tại máy chủ.`
          : isTimeout
            ? `Nhà cung cấp AI (${primary.id}) phản hồi quá thời gian chờ. Vui lòng thử lại.`
            : errMsg || `Nhà cung cấp AI (${primary.id}) tạm thời gặp sự cố.`
      );
      wrappedErr.provider = primary.id;
      wrappedErr.code = isMissingKey ? "PROVIDER_NOT_CONFIGURED" : isTimeout ? "PROVIDER_TIMEOUT" : err?.code || "PROVIDER_ERROR";
      wrappedErr.statusCode = isTimeout ? 504 : isMissingKey ? 503 : err?.statusCode || 502;
      wrappedErr.isOperational = true;
      throw wrappedErr;
    }
  }

  /**
   * Execute Image Generation with Quota and Budget Enforcement
   */
  async executeImageGenerationWithFallback({ prompt, width = 1024, height = 1024, n = 1, requestedProvider = "auto", authContext = {} }) {
    const settings = await AdminAiSettings.getSettings();
    const effectiveRequestedProvider =
      requestedProvider && requestedProvider !== "auto"
        ? requestedProvider
        : settings.imageDefaultProvider || "auto";

    const { policy, candidates, blockedByBudgetCount } = await this.getImageCandidates({ requestedProvider: effectiveRequestedProvider });
    if (!candidates.length) {
      if (blockedByBudgetCount > 0) {
        const error = new Error("BUDGET_BLOCKED: Provider tạo ảnh đã có key nhưng bị chặn bởi chính sách ngân sách / paid fallback (AI_IMAGE_ALLOW_PAID_FALLBACK=false hoặc AI_IMAGE_MONTHLY_BUDGET_USD=0).");
        error.code = "BUDGET_BLOCKED";
        throw error;
      }
      const error = new Error("NO_ELIGIBLE_FREE_IMAGE_PROVIDER: No configured zero-cost provider is available. Paid and unverified-metered providers remain blocked by policy.");
      error.code = "NO_ELIGIBLE_FREE_IMAGE_PROVIDER";
      throw error;
    }

    const startTime = Date.now();
    let lastError = null;
    for (let index = 0; index < candidates.length; index += 1) {
      const provider = candidates[index];
      const profile = provider.getImageCostProfile();
      const estimatedCost = profile.estimatedCostUsd === null ? 0 : profile.estimatedCostUsd * n;
      try {
        await usageCostTracker.checkBudgetAndQuotaLimits({
          isImage: true,
          estimatedCost,
          budgetLimitUsd: policy.monthlyBudgetUsd,
          dailyBudgetUsd: policy.dailyBudgetUsd,
        });
        const result = await provider.generateImage({ prompt, width, height, n });
        const latencyMs = Date.now() - startTime;
        const costStatus = result.costUsd === null ? "UNKNOWN" : result.costUsd === 0 ? "ZERO" : "KNOWN";
        await usageCostTracker.recordUsage({
          adminId: authContext.userId,
          provider: provider.id,
          model: result.model,
          taskType: "image_generation",
          imageCount: result.images?.length || 1,
          costUsd: result.costUsd,
          costStatus,
          latencyMs,
          status: index ? "fallback" : "success",
          errorReason: index ? lastError?.message || null : null,
        });
        return { ...result, primaryProvider: candidates[0].id, actualProvider: provider.id, fallbackUsed: index > 0, latencyMs, routingMode: policy.mode };
      } catch (error) {
        lastError = error;
        logAiFailure("image-provider", error, provider.id);
        if (["INVALID_KEY", "PERMISSION_DENIED"].includes(error?.code)) {
          this.failedImageProviders ??= new Map();
          this.failedImageProviders.set(provider.id, Date.now() + 5 * 60_000);
        }
        if (!settings.fallbackEnabled) break;
      }
    }
    throw lastError || new Error("NO_IMAGE_PROVIDER_AVAILABLE");
  }
}

const aiRouter = new AIRouter();
export default aiRouter;
