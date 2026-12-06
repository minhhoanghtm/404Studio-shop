import BaseAIProvider, { AI_CAPABILITIES, PROVIDER_STATUS, classifyProviderFailure } from "./BaseAIProvider.js";

const DEFAULT_API_ROOT = "https://router.huggingface.co/hf-inference/models";

export class HuggingFaceProvider extends BaseAIProvider {
  constructor() {
    super({
      id: "huggingface",
      name: "Hugging Face Inference (Image fallback)",
      defaultModel: process.env.HF_IMAGE_MODEL || "stabilityai/stable-diffusion-xl-base-1.0",
      capabilities: [AI_CAPABILITIES.IMAGE_GENERATION],
    });
  }

  get apiToken() { return process.env.HF_TOKEN || ""; }
  get imageModel() { return process.env.HF_IMAGE_MODEL || this.defaultModel; }
  get apiRoot() { return String(process.env.HF_INFERENCE_BASE_URL || DEFAULT_API_ROOT).replace(/\/$/, ""); }

  getImageCostProfile() {
    // Current HF Inference Providers are metered. Model availability and free
    // credits change by account, so this provider requires an explicit opt-in.
    return { kind: "METERED_UNKNOWN", estimatedCostUsd: null };
  }

  async getStatus() {
    return this.apiToken ? PROVIDER_STATUS.CONFIGURED_UNVERIFIED : PROVIDER_STATUS.NOT_CONFIGURED;
  }

  async testConnection() {
    const startedAt = Date.now();
    if (!this.apiToken) {
      return { success: false, status: PROVIDER_STATUS.NOT_CONFIGURED, message: "Cần HF_TOKEN ở backend." };
    }
    try {
      const response = await fetch("https://huggingface.co/api/whoami-v2", {
        headers: { Authorization: `Bearer ${this.apiToken}` },
        signal: AbortSignal.timeout(8_000),
      });
      const status = response.ok
        ? PROVIDER_STATUS.CONNECTED
        : response.status === 401 || response.status === 403
          ? PROVIDER_STATUS.INVALID_KEY
          : PROVIDER_STATUS.UNAVAILABLE;
      return {
        success: status === PROVIDER_STATUS.CONNECTED,
        status,
        latencyMs: Date.now() - startedAt,
        message: status === PROVIDER_STATUS.CONNECTED
          ? "Token Hugging Face hợp lệ; chưa chạy model nên chưa xác minh quota/model."
          : "Không thể xác minh token Hugging Face.",
      };
    } catch (error) {
      const normalized = classifyProviderFailure(error);
      return { success: false, status: normalized.status, latencyMs: Date.now() - startedAt, message: normalized.message };
    }
  }

  async generateImage({ prompt, width = 1024, height = 1024, n = 1, model = null }) {
    if (!this.apiToken) throw new Error("HUGGINGFACE_NOT_CONFIGURED");
    if (n !== 1) throw new Error("HUGGINGFACE_ONE_IMAGE_PER_REQUEST");
    const targetModel = model || this.imageModel;
    try {
      const response = await fetch(`${this.apiRoot}/${targetModel.split("/").map(encodeURIComponent).join("/")}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          "Content-Type": "application/json",
          Accept: "image/*",
          "X-Wait-For-Model": "true",
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: { width, height, num_inference_steps: 4 },
          options: { wait_for_model: true, use_cache: false },
        }),
        signal: AbortSignal.timeout(Math.min(Number(process.env.AI_HF_TIMEOUT_MS) || 15_000, 30_000)),
      });
      if (!response.ok) {
        const httpErr = new Error(`Hugging Face HTTP ${response.status}`);
        if (response.status === 401 || response.status === 403) httpErr.code = "PERMISSION_DENIED";
        throw httpErr;
      }
      const contentType = String(response.headers.get("content-type") || "image/png").toLowerCase();
      if (!contentType.startsWith("image/")) throw new Error("Hugging Face returned a non-image response");
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length) throw new Error("Hugging Face returned an empty image payload");
      return {
        provider: this.id,
        model: targetModel,
        images: [{ buffer, revisedPrompt: prompt, width, height }],
        costUsd: null,
        costStatus: "UNKNOWN_METERED_QUOTA",
      };
    } catch (error) {
      const normalized = classifyProviderFailure(error);
      const wrapped = new Error(`HUGGINGFACE_${normalized.status}: ${normalized.message}`);
      wrapped.code = normalized.status;
      throw wrapped;
    }
  }
}

export default HuggingFaceProvider;
