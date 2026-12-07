import BaseAIProvider, { AI_CAPABILITIES, PROVIDER_STATUS, classifyProviderFailure } from "./BaseAIProvider.js";
import { resolveVisionImages } from "./visionImageHelper.js";

const API_ROOT = "https://openrouter.ai/api/v1";

export class OpenRouterProvider extends BaseAIProvider {
  constructor() {
    super({
      id: "openrouter",
      name: "OpenRouter (Free-first text)",
      defaultModel: process.env.OPENROUTER_MODEL || "openrouter/free",
      capabilities: [
        AI_CAPABILITIES.CHAT,
        AI_CAPABILITIES.REASONING,
        AI_CAPABILITIES.VISION,
        AI_CAPABILITIES.TOOL_CALLING,
        AI_CAPABILITIES.STRUCTURED_OUTPUT,
      ],
    });
  }

  get apiKey() { return process.env.OPENROUTER_API_KEY || ""; }
  get chatModel() { return process.env.OPENROUTER_MODEL || this.defaultModel; }

  getHeaders() {
    const frontendUrl = String(process.env.FRONTEND_URL || process.env.CLIENT_URL || "").trim();
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      ...(frontendUrl ? { "HTTP-Referer": frontendUrl } : {}),
      "X-Title": "404Studio Admin AI",
    };
  }

  async getStatus() {
    if (!this.apiKey) return PROVIDER_STATUS.NOT_CONFIGURED;
    try {
      const response = await fetch(`${API_ROOT}/models`, {
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(6_000),
      });
      if (response.ok) return PROVIDER_STATUS.CONNECTED;
      if (response.status === 401 || response.status === 403) return PROVIDER_STATUS.INVALID_KEY;
      if (response.status === 429) return PROVIDER_STATUS.RATE_LIMITED;
      return PROVIDER_STATUS.UNAVAILABLE;
    } catch (error) {
      return classifyProviderFailure(error).status;
    }
  }

  async testConnection() {
    const startedAt = Date.now();
    const status = await this.getStatus();
    return {
      success: status === PROVIDER_STATUS.CONNECTED,
      status,
      latencyMs: Date.now() - startedAt,
      message: status === PROVIDER_STATUS.CONNECTED
        ? "Kết nối OpenRouter thành công; chưa gửi prompt nên không tiêu thụ quota."
        : status === PROVIDER_STATUS.NOT_CONFIGURED
          ? "Cần OPENROUTER_API_KEY ở backend."
          : "Không thể xác minh OpenRouter bằng cấu hình hiện tại.",
    };
  }

  async chat({ messages, tools = [], model = null, temperature = 0.4, maxTokens = 2048 }) {
    if (!this.apiKey) throw new Error("OPENROUTER_NOT_CONFIGURED");
    const targetModel = model || this.chatModel;
    try {
      const body = {
        model: targetModel,
        messages,
        temperature,
        max_tokens: Number(process.env.OPENROUTER_MAX_TOKENS || maxTokens),
      };
      if (tools.length) body.tools = tools;
      const response = await fetch(`${API_ROOT}/chat/completions`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS) || 60_000),
      });
      if (!response.ok) throw new Error(`OpenRouter HTTP ${response.status}`);
      const payload = await response.json().catch(() => null);
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.choices)) {
        const invalidErr = new Error("OPENROUTER_INVALID_RESPONSE: Phản hồi không đúng định dạng OpenRouter.");
        invalidErr.code = "INVALID_RESPONSE";
        invalidErr.provider = this.id;
        throw invalidErr;
      }
      const choice = payload.choices[0]?.message || {};
      const messageText = typeof choice.content === "string" ? choice.content : "";
      const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
      if (!messageText.trim() && toolCalls.length === 0) {
        const emptyErr = new Error("OPENROUTER_EMPTY_RESPONSE: Mô hình OpenRouter trả về nội dung rỗng.");
        emptyErr.code = "EMPTY_RESPONSE";
        emptyErr.provider = this.id;
        throw emptyErr;
      }
      return {
        provider: this.id,
        model: payload.model || targetModel,
        message: messageText,
        toolCalls,
        usage: {
          inputTokens: Number(payload.usage?.prompt_tokens) || 0,
          outputTokens: Number(payload.usage?.completion_tokens) || 0,
        },
      };
    } catch (error) {
      if (error?.code === "INVALID_RESPONSE" || error?.code === "EMPTY_RESPONSE") throw error;
      const normalized = classifyProviderFailure(error);
      const wrapped = new Error(`OPENROUTER_${normalized.status}: ${normalized.message}`);
      wrapped.code = normalized.status;
      wrapped.provider = this.id;
      throw wrapped;
    }
  }

  async analyzeVision({ imageUrls = [], imageUrl = null, prompt, model = null }) {
    const resolvedImages = await resolveVisionImages(
      Array.isArray(imageUrls) && imageUrls.length ? imageUrls : imageUrl ? [imageUrl] : []
    );
    const content = [{ type: "text", text: prompt || "Phân tích hình ảnh cho chiến dịch quảng cáo." }];
    for (const img of resolvedImages) content.push({ type: "image_url", image_url: { url: img.dataUrl } });
    const result = await this.chat({
      messages: [{ role: "user", content }],
      model: model || this.chatModel,
      maxTokens: 1500,
    });
    return { ...result, analysis: result.message };
  }
}

export default OpenRouterProvider;
