import { AIProvider } from "./AIProvider.js";
import { getGeminiGenerationModel } from "../../../ai/config/geminiModelConfig.js";
import {
  toGeminiFunctionDeclarations,
  serializeMessagesToGemini,
  parseGeminiResponse,
} from "../../../ai/providers/geminiFunctionCalling.js";

export class GeminiProvider extends AIProvider {
  constructor({ apiKey = process.env.GEMINI_API_KEY, model = null, maxTokens = Number(process.env.AI_CHAT_MAX_TOKENS) || 800 } = {}) {
    super();
    this.apiKey = apiKey;
    this.model = getGeminiGenerationModel(model);
    this.maxTokens = maxTokens;
  }

  async chat({ messages, tools = [], temperature = 0.4 }) {
    if (!this.apiKey) throw new Error("GEMINI_API_KEY is required");

    const { systemInstruction, contents } = serializeMessagesToGemini(messages);
    const geminiTools = toGeminiFunctionDeclarations(tools);

    const body = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens: this.maxTokens,
      },
    };
    if (systemInstruction) {
      body.systemInstruction = systemInstruction;
    }
    if (geminiTools) {
      body.tools = geminiTools;
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS || 15000)),
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini request failed: ${response.status}`);
    }

    const data = await response.json();
    const parsed = parseGeminiResponse(data);
    return {
      content: parsed.content,
      toolCalls: parsed.toolCalls,
      usage: parsed.usage,
      model: this.model,
      raw: data,
    };
  }
}
