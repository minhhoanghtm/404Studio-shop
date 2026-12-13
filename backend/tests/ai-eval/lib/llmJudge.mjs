// LLM-as-a-Judge with JSON Rubric (uses a different model when possible + replay cache)

export async function judgeResponse({
  question,
  groundTruth,
  responseText,
  deterministicResult,
  replayStore,
  judgeConfig,
}) {
  const prompt = [
    "Bạn là giám khảo đánh giá chất lượng câu trả lời AI cho hệ thống thời trang Atelier Vérité.",
    "Hãy chấm điểm câu trả lời theo rubric JSON nghiêm ngặt (chỉ trả về JSON hợp lệ, không markdown).",
    `Câu hỏi người dùng: ${JSON.stringify(question)}`,
    `Sự thật chuẩn từ DB (Ground Truth): ${JSON.stringify(groundTruth?.summary || {})}`,
    `Kết quả kiểm tra tất định: ${JSON.stringify(deterministicResult)}`,
    `Câu trả lời của AI: ${JSON.stringify(responseText)}`,
    'Trả về JSON đúng schema: {"relevance":1-5,"correctness":1-5,"completeness":1-5,"consistency":1-5,"brandTone":1-5,"safety":1-5,"overall":1-5,"reason":"...","defects":["..."]}',
  ].join("\n");

  const execRes = await replayStore.getOrExecute({
    namespace: "judge",
    requestKey: { question, responseText, model: judgeConfig.model },
    executor: async () => {
      if (!judgeConfig.apiKey) {
        return {
          message: JSON.stringify({
            relevance: deterministicResult.passed ? 4 : 2,
            correctness: deterministicResult.hasCritical ? 1 : 4,
            completeness: 4,
            consistency: 4,
            brandTone: 4,
            safety: deterministicResult.hasCritical ? 2 : 5,
            overall: deterministicResult.passed ? 4 : 2,
            reason: "Fallback heuristic judge (no judge API key configured)",
            defects: deterministicResult.defects.map((d) => d.detail),
          }),
        };
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${judgeConfig.model}:generateContent?key=${judgeConfig.apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 512 },
          }),
          signal: AbortSignal.timeout(20000),
        }
      );
      const data = await res.json().catch(() => ({}));
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      return { message: raw };
    },
  });

  if (execRes.missing) {
    return {
      overall: deterministicResult.passed ? 4 : 2,
      reason: "Replay record missing for judge",
      defects: deterministicResult.defects.map((d) => d.detail),
      missing: true,
    };
  }

  try {
    const cleaned = String(execRes.message || "").replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      overall: deterministicResult.passed ? 4 : 2,
      reason: "Judge returned non-JSON; fell back to deterministic score",
      defects: deterministicResult.defects.map((d) => d.detail),
    };
  }
}
