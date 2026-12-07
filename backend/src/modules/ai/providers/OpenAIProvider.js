import BaseAIProvider, { AI_CAPABILITIES, PROVIDER_STATUS, classifyProviderFailure } from "./BaseAIProvider.js";
import { resolveVisionImages } from "./visionImageHelper.js";

export class OpenAIProvider extends BaseAIProvider {
  constructor(apiKey = null) {
    super({
      id: "openai",
      name: "OpenAI GPT & GPT Image",
      defaultModel: "gpt-4o",
      capabilities: [
        AI_CAPABILITIES.CHAT,
        AI_CAPABILITIES.REASONING,
        AI_CAPABILITIES.VISION,
        AI_CAPABILITIES.TOOL_CALLING,
        AI_CAPABILITIES.STRUCTURED_OUTPUT,
        AI_CAPABILITIES.IMAGE_GENERATION,
        AI_CAPABILITIES.IMAGE_EDITING,
        AI_CAPABILITIES.STREAMING,
      ],
    });
    this.customApiKey = apiKey;
    this.defaultImageModel = "gpt-image-1-mini";
  }

  getApiKey() {
    return this.customApiKey || process.env.OPENAI_API_KEY || "";
  }

  getBaseUrl() {
    return String(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").trim().replace(/\/$/, "");
  }

  getImageCostProfile() {
    return { kind: "METERED_KNOWN", estimatedCostUsd: 0.02 };
  }

  async getStatus() {
    const key = this.getApiKey();
    if (!key) return PROVIDER_STATUS.NOT_CONFIGURED;
    try {
      const res = await fetch(`${this.getBaseUrl()}/models`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 200) return PROVIDER_STATUS.CONNECTED;
      if (res.status === 401) return PROVIDER_STATUS.INVALID_KEY;
      if (res.status === 429) return PROVIDER_STATUS.RATE_LIMITED;
      return PROVIDER_STATUS.UNAVAILABLE;
    } catch {
      return PROVIDER_STATUS.UNAVAILABLE;
    }
  }

  async testConnection() {
    const start = Date.now();
    const key = this.getApiKey();
    if (!key) {
      return { success: false, status: PROVIDER_STATUS.NOT_CONFIGURED, message: "Chưa cấu hình OPENAI_API_KEY" };
    }
    try {
      const res = await fetch("https://api.openai.com/v1/models/gpt-4o-mini", {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - start;
      if (res.status === 200) {
        return { success: true, status: PROVIDER_STATUS.CONNECTED, latencyMs, message: "Kết nối OpenAI thành công" };
      }
      return { success: false, status: res.status === 401 ? PROVIDER_STATUS.INVALID_KEY : PROVIDER_STATUS.UNAVAILABLE, latencyMs, message: `Lỗi kết nối OpenAI: HTTP ${res.status}` };
    } catch (err) {
      return { success: false, status: PROVIDER_STATUS.UNAVAILABLE, latencyMs: Date.now() - start, message: err.message };
    }
  }

  async chat({ messages, tools = [], model = null, temperature = 0.7, maxTokens = 2048 }) {
    const key = this.getApiKey();
    if (!key) throw new Error("OPENAI_NOT_CONFIGURED: Thiếu OPENAI_API_KEY");

    const targetModel = model || process.env.OPENAI_CHAT_MODEL || this.defaultModel;
    const body = {
      model: targetModel,
      messages,
      temperature,
      max_tokens: maxTokens,
    };

    if (tools && tools.length > 0) {
      body.tools = tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters || { type: "object", properties: {} },
        },
      }));
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(parseInt(process.env.AI_REQUEST_TIMEOUT_MS) || 60000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const classified = classifyProviderFailure(new Error(`OpenAI Chat API Error (${res.status}): ${errBody}`));
      const wrapped = new Error(`OPENAI_${classified.status}: ${classified.message}`);
      wrapped.code = classified.status;
      wrapped.provider = "openai";
      throw wrapped;
    }

    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object" || !Array.isArray(data.choices)) {
      const invalidErr = new Error("OPENAI_INVALID_RESPONSE: Phản hồi không đúng định dạng OpenAI.");
      invalidErr.code = "INVALID_RESPONSE";
      invalidErr.provider = "openai";
      throw invalidErr;
    }
    const choice = data.choices[0];
    return {
      provider: "openai",
      model: targetModel,
      message: choice?.message?.content || "",
      toolCalls: choice?.message?.tool_calls || [],
      usage: {
        inputTokens: data.usage?.prompt_tokens || 0,
        outputTokens: data.usage?.completion_tokens || 0,
      },
    };
  }

  async analyzeVision({ imageUrls = [], imageUrl = null, prompt, model = "gpt-4o" }) {
    const key = this.getApiKey();
    if (!key) throw new Error("OPENAI_NOT_CONFIGURED: Thiếu OPENAI_API_KEY");

    const resolvedImages = await resolveVisionImages(
      Array.isArray(imageUrls) && imageUrls.length ? imageUrls : imageUrl ? [imageUrl] : []
    );
    const contentParts = [{ type: "text", text: prompt || "Phân tích hình ảnh này cho mục đích thiết kế thời trang và quảng cáo." }];
    for (const img of resolvedImages) {
      contentParts.push({
        type: "image_url",
        image_url: { url: img.dataUrl },
      });
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: model || "gpt-4o",
        messages: [{ role: "user", content: contentParts }],
        max_tokens: 1500,
      }),
      signal: AbortSignal.timeout(parseInt(process.env.AI_REQUEST_TIMEOUT_MS) || 60000),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`OpenAI Vision Error (${res.status}): ${errBody}`);
    }

    const data = await res.json();
    return {
      provider: "openai",
      model: model || "gpt-4o",
      analysis: data.choices?.[0]?.message?.content || "",
      usage: {
        inputTokens: data.usage?.prompt_tokens || 0,
        outputTokens: data.usage?.completion_tokens || 0,
      },
    };
  }

  async generateImage({ prompt, width = 1024, height = 1024, n = 1, style = "vivid", model = null }) {
    const key = this.getApiKey();
    if (!key) throw new Error("OPENAI_NOT_CONFIGURED: Thiếu OPENAI_API_KEY");

    const targetModel = model || process.env.OPENAI_IMAGE_MODEL || this.defaultImageModel;
    
    // Choose appropriate size
    let size = "1024x1024";
    if (height > width) {
      size = "1024x1792";
    } else if (width > height) {
      size = "1792x1024";
    }

    const body = {
      model: targetModel,
      prompt,
      n: Math.min(n, 1), // standard generation
      size,
    };

    const res = await fetch(`${this.getBaseUrl()}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`OpenAI Image Generation Error (${res.status}): ${errBody}`);
    }

    const data = await res.json();
    const images = (data.data || []).map((item) => {
      return {
        // The image service validates and persists every provider response.
        // Avoid an untracked duplicate file before validation succeeds.
        url: item.url || null,
        b64Data: item.b64_json ? `data:image/png;base64,${item.b64_json}` : null,
        revisedPrompt: item.revised_prompt || prompt,
        width,
        height,
      };
    });

    return {
      provider: "openai",
      model: targetModel,
      images,
      costUsd: 0.02 * images.length,
    };
  }
}

export default OpenAIProvider;
