/**
 * Unified Gemini model configuration for runtime, AI evaluation, and replay fingerprints.
 * Prevents drift between Customer Stylist, Admin Copilot, Embedding, and QA eval harnesses.
 */

export const DEFAULT_GEMINI_GENERATION_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
export const DEFAULT_GEMINI_EMBEDDING_DIMENSIONS = 768;

export const DEPRECATED_GEMINI_MODELS = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-flash-latest",
  "gemini-1.5-pro",
  "text-embedding-004",
]);

export function getGeminiGenerationModel(explicitModel = null) {
  const candidate = String(
    explicitModel ||
      process.env.AI_EVAL_GEMINI_MODEL ||
      process.env.GEMINI_DIRECT_MODEL ||
      process.env.GEMINI_MODEL ||
      DEFAULT_GEMINI_GENERATION_MODEL
  ).trim();

  if (!candidate || DEPRECATED_GEMINI_MODELS.has(candidate)) {
    return DEFAULT_GEMINI_GENERATION_MODEL;
  }
  return candidate;
}

export function getGeminiEmbeddingConfig(explicitModel = null, explicitDimensions = null) {
  const candidateModel = String(
    explicitModel || process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_GEMINI_EMBEDDING_MODEL
  ).trim();

  const model =
    !candidateModel || DEPRECATED_GEMINI_MODELS.has(candidateModel)
      ? DEFAULT_GEMINI_EMBEDDING_MODEL
      : candidateModel;

  const parsedDim = Number(
    explicitDimensions ?? process.env.EMBEDDING_DIMENSIONS ?? DEFAULT_GEMINI_EMBEDDING_DIMENSIONS
  );
  const dimensions =
    Number.isFinite(parsedDim) && parsedDim > 0 ? parsedDim : DEFAULT_GEMINI_EMBEDDING_DIMENSIONS;

  return { model, dimensions };
}
