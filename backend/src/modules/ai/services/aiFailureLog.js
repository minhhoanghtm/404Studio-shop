function sanitizeFailureMessage(raw) {
  return String(raw || "")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/([?&](?:key|api_key|token|access_token|secret)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\b(?:sk-|AIza|or-|hf_)[A-Za-z0-9_-]{10,}\b/g, "[REDACTED]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

// Keep diagnostics useful without writing provider responses, prompts or secrets.
export function logAiFailure(stage, error, provider = "unknown", meta = {}) {
  const code = String(error?.code || error?.name || "UNKNOWN").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  const errorName = String(error?.name || "Error").slice(0, 64);
  const frame = String(error?.stack || "").split("\n").find((line) => /^\s*at\s/.test(line));
  const location = frame?.match(/(?:[A-Za-z]:)?[^\s()]+\.(?:js|mjs|ts):(\d+):(\d+)/);
  const entry = {
    requestId: meta?.requestId || null,
    module: meta?.module || error?.aiModule || "admin-ai",
    stage,
    provider: provider || error?.provider || "unknown",
    errorName,
    code,
    message: sanitizeFailureMessage(error?.message),
    location: location ? `${location[0].split(/[\\/]/).slice(-2).join("/")}` : "unknown",
  };
  if (process.env.NODE_ENV === "development" && error?.stack) {
    entry.stack = String(error.stack).split("\n").slice(0, 6).join("\n");
  }
  console.error("[AdminAI]", entry);
}
