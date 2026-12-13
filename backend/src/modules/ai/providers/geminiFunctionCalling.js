/**
 * Shared Google Gemini REST v1beta Function Calling helpers:
 * - Converts backend tool definitions to Gemini functionDeclarations
 * - Serializes OpenAI-style messages (system, user, assistant + tool_calls, tool) into Gemini contents + systemInstruction
 * - Parses text and functionCall parts from Gemini responses
 */

function sanitizeSchemaForGemini(schema) {
  if (!schema || typeof schema !== "object") return { type: "object", properties: {} };
  const out = {};
  if (schema.type) out.type = schema.type;
  if (schema.description) out.description = schema.description;
  if (Array.isArray(schema.enum)) out.enum = schema.enum;
  if (Array.isArray(schema.required)) out.required = schema.required;
  if (schema.items) out.items = sanitizeSchemaForGemini(schema.items);
  if (schema.properties && typeof schema.properties === "object") {
    out.properties = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      out.properties[k] = sanitizeSchemaForGemini(v);
    }
  }
  return out;
}

export function toGeminiFunctionDeclarations(tools = []) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  const declarations = tools
    .map((t) => {
      const fn = t?.type === "function" && t?.function ? t.function : t;
      if (!fn?.name) return null;
      return {
        name: String(fn.name),
        description: String(fn.description || ""),
        parameters: sanitizeSchemaForGemini(fn.parameters),
      };
    })
    .filter(Boolean);

  return declarations.length > 0 ? [{ functionDeclarations: declarations }] : undefined;
}

export function serializeMessagesToGemini(messages = []) {
  const systemParts = [];
  const contents = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg) continue;

    if (msg.role === "system") {
      if (String(msg.content || "").trim()) {
        systemParts.push({ text: String(msg.content).trim() });
      }
      continue;
    }

    if (msg.role === "assistant" && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      const parts = msg.tool_calls.map((tc) => {
        const part = {
          functionCall: {
            name: String(tc.name || tc.function?.name || ""),
            args:
              tc.args && typeof tc.args === "object"
                ? tc.args
                : typeof tc.function?.arguments === "string"
                  ? (() => {
                      try {
                        return JSON.parse(tc.function.arguments);
                      } catch {
                        return {};
                      }
                    })()
                  : {},
          },
        };
        if (tc.thoughtSignature) part.thoughtSignature = tc.thoughtSignature;
        return part;
      });
      contents.push({ role: "model", parts });
      continue;
    }

    if (msg.role === "tool") {
      // Group consecutive tool responses into a single Gemini user turn
      const parts = [];
      while (i < messages.length && messages[i]?.role === "tool") {
        const tMsg = messages[i];
        let parsedPayload;
        try {
          parsedPayload = typeof tMsg.content === "string" ? JSON.parse(tMsg.content) : tMsg.content;
        } catch {
          parsedPayload = String(tMsg.content ?? "");
        }
        const responseObj =
          parsedPayload && typeof parsedPayload === "object" && !Array.isArray(parsedPayload)
            ? parsedPayload
            : { result: parsedPayload };
        parts.push({
          functionResponse: {
            name: String(tMsg.name || tMsg.tool_name || "tool"),
            response: responseObj,
          },
        });
        i++;
      }
      i--; // outer loop will increment
      contents.push({ role: "user", parts });
      continue;
    }

    contents.push({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: String(msg.content || "") }],
    });
  }

  return {
    systemInstruction: systemParts.length > 0 ? { parts: systemParts } : undefined,
    contents,
  };
}

export function parseGeminiResponse(data = {}) {
  const candidate = data?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];

  const textContent = parts
    .filter((p) => typeof p?.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("")
    .trim();

  const functionCalls = parts
    .filter((p) => p?.functionCall && p.functionCall.name)
    .map((p, idx) => ({
      id: `call_${Date.now()}_${idx}_${p.functionCall.name}`,
      name: String(p.functionCall.name),
      args:
        p.functionCall.args && typeof p.functionCall.args === "object" && !Array.isArray(p.functionCall.args)
          ? p.functionCall.args
          : {},
      ...(p.thoughtSignature ? { thoughtSignature: p.thoughtSignature } : {}),
    }));

  return {
    content: textContent,
    toolCalls: functionCalls,
    usage: {
      prompt_tokens: data?.usageMetadata?.promptTokenCount || 0,
      completion_tokens: data?.usageMetadata?.candidatesTokenCount || 0,
      total_tokens: data?.usageMetadata?.totalTokenCount || 0,
    },
  };
}
