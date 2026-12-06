// Keep diagnostics useful without writing provider responses, prompts or secrets.
export function logAiFailure(stage, error, provider = "unknown") {
  const code = String(error?.code || error?.name || "UNKNOWN").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  const frame = String(error?.stack || "").split("\n").find((line) => /^\s*at\s/.test(line));
  const location = frame?.match(/(?:[A-Za-z]:)?[^\s()]+\.(?:js|mjs|ts):(\d+):(\d+)/);
  console.error("[AdminAI]", {
    stage,
    provider,
    code,
    location: location ? `${location[0].split(/[\\/]/).slice(-2).join("/")}` : "unknown",
  });
}
