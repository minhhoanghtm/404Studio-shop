/**
 * Extracts the actual AI reply text and tool trace from either Admin Copilot
 * or Customer Stylist API responses. Never falls back to the outer HTTP status
 * message (e.g. "AI chat message processed successfully").
 */
export function parseAiChatResponse(json) {
  const data = json?.data ?? json ?? {};
  const textCandidates = [
    data?.aiMessage?.content,
    data?.replyMessage?.content,
    data?.assistantMessage?.content,
    data?.message,
    data?.reply,
    data?.content,
  ];

  let message = "";
  for (const candidate of textCandidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      message = candidate.trim();
      break;
    }
  }

  // If still empty and it's an HTTP error envelope (success === false), capture error message
  if (!message && json?.success === false && typeof json?.message === "string") {
    message = json.message;
  }

  const toolCalls = Array.isArray(data?.toolCalls)
    ? data.toolCalls
    : Array.isArray(data?.toolsUsed)
      ? data.toolsUsed
      : Array.isArray(data?.aiMessage?.metadata?.toolCalls)
        ? data.aiMessage.metadata.toolCalls
        : [];

  return {
    message,
    toolCalls,
    conversationId: data?.conversationId || data?.aiMessage?.conversationId || null,
  };
}
