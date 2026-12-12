import BaseAIProvider, { AI_CAPABILITIES, PROVIDER_STATUS, classifyProviderFailure } from "./BaseAIProvider.js";
import { resolveVisionImages } from "./visionImageHelper.js";
import { getGeminiGenerationModel } from "../config/geminiModelConfig.js";

export class GeminiProvider extends BaseAIProvider {
  constructor(apiKey = null) {
    super({
      id: "gemini",
      name: "Google Gemini 2.0 & Imagen",
      defaultModel: "google/gemini-3.8-flash",
      capabilities: [
        AI_CAPABILITIES.CHAT,
        AI_CAPABILITIES.REASONING,
        AI_CAPABILITIES.VISION,
        AI_CAPABILITIES.TOOL_CALLING,
        AI_CAPABILITIES.STRUCTURED_OUTPUT,
        AI_CAPABILITIES.IMAGE_GENERATION,
        AI_CAPABILITIES.STREAMING,
      ],
    });
    this.customApiKey = apiKey;
    this.defaultDirectModel = getGeminiGenerationModel();
    this.defaultGatewayModel = process.env.OPENROUTER_GEMINI_MODEL || "google/gemini-3.8-flash";
    this.defaultImageModel = "imagen-3.0-generate-002";
  }

  getApiKey() {
    return this.customApiKey || process.env.GEMINI_API_KEY || "";
  }

  getOpenRouterKey() {
    return process.env.OPENROUTER_API_KEY || "";
  }

  getImageCostProfile() {
    return { kind: "METERED_KNOWN", estimatedCostUsd: 0.03 };
  }

  async getStatus() {
    const key = this.getApiKey();
    if (!key) return this.getOpenRouterKey() ? PROVIDER_STATUS.CONFIGURED_UNVERIFIED : PROVIDER_STATUS.NOT_CONFIGURED;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`, {
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 200) return PROVIDER_STATUS.CONNECTED;
      if (res.status === 400 || res.status === 403) return PROVIDER_STATUS.INVALID_KEY;
      if (res.status === 429) return PROVIDER_STATUS.RATE_LIMITED;
      return PROVIDER_STATUS.UNAVAILABLE;
    } catch {
      return PROVIDER_STATUS.UNAVAILABLE;
    }
  }

  async testConnection() {
    const start = Date.now();
    const key = this.getApiKey();
    if (!key && !this.getOpenRouterKey()) {
      return {
        success: false,
        status: PROVIDER_STATUS.NOT_CONFIGURED,
        message: "Chưa cấu hình GEMINI_API_KEY. Quý quản trị viên có thể nhập key tại Cài Đặt AI.",
      };
    }

    try {
      if (!key) {
        const gatewayResult = await this.chat({
          messages: [{ role: "user", content: "Reply with exactly: pong" }],
          maxTokens: 5,
          temperature: 0,
        });
        return { success: Boolean(gatewayResult.message), status: PROVIDER_STATUS.CONNECTED, latencyMs: Date.now() - start, message: "Gemini qua OpenRouter đã phản hồi" };
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.defaultDirectModel}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: "Ping" }] }] }),
          signal: AbortSignal.timeout(8000),
        }
      );
      const latencyMs = Date.now() - start;
      if (res.ok) {
        return { success: true, status: PROVIDER_STATUS.CONNECTED, latencyMs, message: "Kết nối Google Gemini thành công" };
      }
      return {
        success: false,
        status: res.status === 403 ? PROVIDER_STATUS.INVALID_KEY : res.status === 429 ? PROVIDER_STATUS.RATE_LIMITED : PROVIDER_STATUS.UNAVAILABLE,
        latencyMs,
        message: `Lỗi Gemini API: HTTP ${res.status}`,
      };
    } catch (err) {
      return { success: false, latencyMs: Date.now() - start, ...classifyProviderFailure(err) };
    }
  }

  async chat({ messages, tools = [], model = null, temperature = 0.7, maxTokens = 2048 }) {
    const directKey = this.getApiKey();
    const targetModel = model || process.env.GEMINI_CHAT_MODEL || (directKey ? this.defaultDirectModel : this.defaultGatewayModel);

    if (directKey) {
      // Extract system instructions cleanly per Google Gemini REST schema
      const systemMessages = messages
        .filter((m) => m?.role === "system" && String(m?.content || "").trim())
        .map((m) => String(m.content).trim());
      const nonSystemMessages = messages.filter((m) => m?.role !== "system");
      const contents = (nonSystemMessages.length ? nonSystemMessages : messages).map((m) => ({
        role: m?.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m?.content || "") }],
      }));

      const body = { contents, generationConfig: { temperature, maxOutputTokens: maxTokens } };
      if (systemMessages.length > 0) {
        body.systemInstruction = { parts: [{ text: systemMessages.join("\n\n") }] };
      }
      if (tools && tools.length > 0) {
        body.tools = [
          {
            functionDeclarations: tools.map((t) => ({
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            })),
          },
        ];
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${directKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(parseInt(process.env.AI_REQUEST_TIMEOUT_MS) || 60000),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        const classified = classifyProviderFailure(new Error(`Gemini Direct API HTTP ${res.status}: ${errText}`));
        const wrapped = new Error(`GEMINI_${classified.status}: ${classified.message}`);
        wrapped.code = classified.status;
        wrapped.provider = "gemini";
        throw wrapped;
      }

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== "object") {
        const invalidErr = new Error("GEMINI_INVALID_RESPONSE: Phản hồi không đúng định dạng JSON.");
        invalidErr.code = "INVALID_RESPONSE";
        invalidErr.provider = "gemini";
        throw invalidErr;
      }
      const candidate = data.candidates?.[0];
      const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
      const textMessage = parts
        .filter((p) => typeof p?.text === "string" && !p.thought)
        .map((p) => p.text)
        .join("")
        .trim() || parts.find((p) => typeof p?.text === "string")?.text || "";
      const functionCalls = parts
        .filter((p) => p.functionCall)
        .map((p) => ({
          id: `call_${Date.now()}`,
          function: {
            name: p.functionCall.name,
            arguments: JSON.stringify(p.functionCall.args || {}),
          },
        }));

      return {
        provider: "gemini",
        model: targetModel,
        message: textMessage,
        toolCalls: functionCalls || [],
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount || 0,
          outputTokens: data.usageMetadata?.candidatesTokenCount || 0,
        },
      };
    }

    // OpenRouter Unified Gateway for Gemini
    const orKey = this.getOpenRouterKey();
    if (!orKey) throw new Error("GEMINI_NOT_CONFIGURED: Thiếu GEMINI_API_KEY hoặc OPENROUTER_API_KEY");

    const orModel = targetModel.includes("/") ? targetModel : `google/${targetModel}`;
    const body = {
      model: orModel,
      messages,
      temperature,
      max_tokens: maxTokens,
    };
    if (tools && tools.length > 0) {
      body.tools = tools.map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }));
    }

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${orKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(parseInt(process.env.AI_REQUEST_TIMEOUT_MS) || 60000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const classified = classifyProviderFailure(new Error(`Gemini Gateway HTTP ${res.status}: ${errText}`));
      const wrapped = new Error(`GEMINI_${classified.status}: ${classified.message}`);
      wrapped.code = classified.status;
      wrapped.provider = "gemini";
      throw wrapped;
    }

    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object" || !Array.isArray(data.choices)) {
      const invalidErr = new Error("GEMINI_INVALID_RESPONSE: Gateway trả về dữ liệu không hợp lệ.");
      invalidErr.code = "INVALID_RESPONSE";
      invalidErr.provider = "gemini";
      throw invalidErr;
    }
    const choice = data.choices[0];
    return {
      provider: "gemini",
      model: orModel,
      message: choice?.message?.content || "",
      toolCalls: choice?.message?.tool_calls || [],
      usage: {
        inputTokens: data.usage?.prompt_tokens || 0,
        outputTokens: data.usage?.completion_tokens || 0,
      },
    };
  }

  async analyzeVision({ imageUrls = [], imageUrl = null, prompt, model = "gemini-2.0-flash-001" }) {
    const resolvedImages = await resolveVisionImages(
      Array.isArray(imageUrls) && imageUrls.length ? imageUrls : imageUrl ? [imageUrl] : []
    );
    const directKey = this.getApiKey();
    if (directKey) {
      const parts = [{ text: prompt || "Phân tích hình ảnh này cho mục đích thiết kế thời trang và quảng cáo." }];
      for (const img of resolvedImages) {
        if (img.base64) {
          parts.push({
            inlineData: { mimeType: img.mimeType, data: img.base64 },
          });
        } else {
          parts.push({
            fileData: { fileUri: img.dataUrl, mimeType: img.mimeType },
          });
        }
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${directKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts }] }),
          signal: AbortSignal.timeout(60000),
        }
      );

      if (res.ok) {
        const data = await res.json();
        return {
          provider: "gemini",
          model,
          analysis: data.candidates?.[0]?.content?.parts?.[0]?.text || "",
          usage: {
            inputTokens: data.usageMetadata?.promptTokenCount || 0,
            outputTokens: data.usageMetadata?.candidatesTokenCount || 0,
          },
        };
      }
    }

    // Fallback to OpenRouter Multimodal
    const orKey = this.getOpenRouterKey();
    if (!orKey) throw new Error("GEMINI_NOT_CONFIGURED: Thiếu API key cho Vision");

    const contentParts = [{ type: "text", text: prompt || "Phân tích hình ảnh này." }];
    for (const img of resolvedImages) {
      contentParts.push({ type: "image_url", image_url: { url: img.dataUrl } });
    }

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${orKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.defaultGatewayModel,
        messages: [{ role: "user", content: contentParts }],
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) throw new Error(`Gemini Vision Error: HTTP ${res.status}`);
    const data = await res.json();
    return {
      provider: "gemini",
      model: this.defaultGatewayModel,
      analysis: data.choices?.[0]?.message?.content || "",
      usage: {
        inputTokens: data.usage?.prompt_tokens || 0,
        outputTokens: data.usage?.completion_tokens || 0,
      },
    };
  }

  async generateImage({ prompt, width = 1024, height = 1024, n = 1, model = null }) {
    const directKey = this.getApiKey();
    if (!directKey) {
      throw new Error("GEMINI_NOT_CONFIGURED: Cần cấu hình GEMINI_API_KEY cho tạo ảnh Imagen.");
    }
    const imageModel = model || process.env.GEMINI_IMAGE_MODEL || this.defaultImageModel;
    const aspectRatio = width === height ? "1:1" : width > height ? "16:9" : "3:4";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imageModel)}:predict?key=${directKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: Math.min(n, 4), aspectRatio },
        }),
        signal: AbortSignal.timeout(120000),
      }
    );
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const classified = classifyProviderFailure(new Error(`Gemini Imagen HTTP ${res.status}: ${errBody}`));
      throw new Error(`GEMINI_${classified.status}: ${classified.message}`);
    }
    const data = await res.json();
    const images = (data.predictions || []).map((pred) => ({
      url: pred?.bytesBase64Encoded ? `data:image/png;base64,${pred.bytesBase64Encoded}` : null,
      revisedPrompt: prompt,
      width,
      height,
    })).filter((img) => Boolean(img.url));
    if (!images.length) throw new Error("GEMINI_INVALID_RESPONSE: Gemini Imagen returned no image payload");
    return { provider: "gemini", model: imageModel, images, costUsd: 0.03 * images.length };
  }
}

export default GeminiProvider;
