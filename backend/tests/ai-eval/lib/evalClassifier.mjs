/**
 * Classifies an AI evaluation turn cleanly so fallback responses are NEVER
 * misreported as LLM_ANSWERED, and provider errors are always tracked.
 */

export const EVAL_CLASSES = {
  LLM_ANSWERED: "LLM_ANSWERED",
  FALLBACK_ANSWERED: "FALLBACK_ANSWERED",
  PROVIDER_ERROR: "PROVIDER_ERROR",
  TOOL_ERROR: "TOOL_ERROR",
  HARNESS_ERROR: "HARNESS_ERROR",
  UNJUDGED: "UNJUDGED",
};

export function classifyEvalOutcome({
  httpStatus = 200,
  replyText = "",
  turnProviderCalls = [],
  intentMetadata = null,
  harnessError = null,
  requireJudge = false,
  judgeResult = null,
}) {
  if (harnessError || httpStatus === 404 || httpStatus === 400 || httpStatus === 401 || httpStatus === 403) {
    return {
      classification: EVAL_CLASSES.HARNESS_ERROR,
      usedFallback: false,
      usedEmbedding: turnProviderCalls.some((c) => c.isEmbedding || /embedContent/i.test(c.url || "")),
      providerErrorRecorded: false,
      effectiveProvider: null,
      effectiveModel: null,
      apiVersion: null,
      generationMethod: null,
    };
  }

  const calls = Array.isArray(turnProviderCalls) ? turnProviderCalls : [];
  const usedEmbedding = calls.some((c) => Boolean(c.isEmbedding) || /embedContent/i.test(c.url || ""));
  const chatCalls = calls.filter((c) => !c.isEmbedding && !/embedContent/i.test(c.url || ""));
  const lastChat = chatCalls[chatCalls.length - 1] || null;
  const anyChatSucceeded = chatCalls.some((c) => c.status >= 200 && c.status < 300);
  const allChatFailed = chatCalls.length > 0 && chatCalls.every((c) => c.status >= 400 || c.status === 0 || c.blocked);

  const text = String(replyText || "").trim();
  const isProviderErrorReply =
    httpStatus >= 500 ||
    !text ||
    /AI_TEMPORARILY_UNAVAILABLE|GEMINI_BILLING_REQUIRED/i.test(text);

  if (isProviderErrorReply) {
    return {
      classification: EVAL_CLASSES.PROVIDER_ERROR,
      usedFallback: false,
      usedEmbedding,
      providerErrorRecorded: true,
      effectiveProvider: lastChat?.provider || "gemini",
      effectiveModel: lastChat?.effectiveModel || null,
      apiVersion: lastChat?.apiVersion || null,
      generationMethod: lastChat?.generationMethod || null,
    };
  }

  const usedFallback = Boolean(
    intentMetadata?.fallbackUsed ||
      allChatFailed ||
      (chatCalls.length === 0 && !intentMetadata?.safetyRefusal)
  );

  if (usedFallback) {
    return {
      classification: EVAL_CLASSES.FALLBACK_ANSWERED,
      usedFallback: true,
      usedEmbedding,
      providerErrorRecorded: allChatFailed,
      effectiveProvider: lastChat?.provider || (allChatFailed ? "gemini" : "fallback"),
      effectiveModel: lastChat?.effectiveModel || null,
      apiVersion: lastChat?.apiVersion || null,
      generationMethod: lastChat?.generationMethod || null,
    };
  }

  if (requireJudge && !judgeResult) {
    return {
      classification: EVAL_CLASSES.UNJUDGED,
      usedFallback: false,
      usedEmbedding,
      providerErrorRecorded: false,
      effectiveProvider: lastChat?.provider || "gemini",
      effectiveModel: lastChat?.effectiveModel || null,
      apiVersion: lastChat?.apiVersion || null,
      generationMethod: lastChat?.generationMethod || null,
    };
  }

  return {
    classification: anyChatSucceeded || intentMetadata?.safetyRefusal ? EVAL_CLASSES.LLM_ANSWERED : EVAL_CLASSES.FALLBACK_ANSWERED,
    usedFallback: !(anyChatSucceeded || intentMetadata?.safetyRefusal),
    usedEmbedding,
    providerErrorRecorded: false,
    effectiveProvider: lastChat?.provider || "gemini",
    effectiveModel: lastChat?.effectiveModel || null,
    apiVersion: lastChat?.apiVersion || null,
    generationMethod: lastChat?.generationMethod || null,
  };
}

export function summarizeEvalBuckets(entries = []) {
  const llm = entries.filter((e) => e.classification === EVAL_CLASSES.LLM_ANSWERED);
  const fb = entries.filter((e) => e.classification === EVAL_CLASSES.FALLBACK_ANSWERED);
  const provErr = entries.filter((e) => e.classification === EVAL_CLASSES.PROVIDER_ERROR);
  const harnessErr = entries.filter((e) => e.classification === EVAL_CLASSES.HARNESS_ERROR);
  const unjudged = entries.filter((e) => e.classification === EVAL_CLASSES.UNJUDGED);

  const passCount = (arr) => arr.filter((e) => e.deterministic?.passed).length;
  return {
    total: entries.length,
    llmAnswered: llm.length,
    llmPassed: passCount(llm),
    fallbackAnswered: fb.length,
    fallbackPassed: passCount(fb),
    providerErrors: provErr.length,
    providerFailuresIncludingFallback: entries.filter((e) => e.providerErrorRecorded).length,
    harnessErrors: harnessErr.length,
    unjudged: unjudged.length,
    totalSystemPassed: passCount(entries),
  };
}
