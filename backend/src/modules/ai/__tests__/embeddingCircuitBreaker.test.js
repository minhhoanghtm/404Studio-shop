import { jest } from "@jest/globals";
import { EmbeddingService } from "../services/embedding.service.js";

describe("EmbeddingService Circuit Breaker & Stampede Guard", () => {
  test("opens circuit immediately on HTTP 402 and falls back to LocalEmbeddingProvider without hammering external API", async () => {
    const embedMock = jest.fn().mockRejectedValue(
      Object.assign(new Error("OpenRouter Embeddings failed: 402 - Insufficient credits"), { status: 402 })
    );
    const service = new EmbeddingService({
      provider: {
        providerName: "openrouter",
        model: "openai/text-embedding-3-small",
        dimensions: 64,
        embedText: embedMock,
      },
      maxRetries: 0,
    });

    const first = await service.embedText("Áo Khoác Linen", { allowLocalFallback: true });
    expect(first.fallback).toBe(true);
    expect(first.vector).toHaveLength(64);
    expect(embedMock).toHaveBeenCalledTimes(1);
    expect(service._circuit.state).toBe("OPEN");

    // Second different query must NOT call external provider while circuit is OPEN
    const second = await service.embedText("Quần Tây Công Sở", { allowLocalFallback: true });
    expect(second.fallback).toBe(true);
    expect(second.vector).toHaveLength(64);
    expect(embedMock).toHaveBeenCalledTimes(1);

    // Normalized repeat query hits L1 cache
    const third = await service.embedText("  áo   khoác linen ", { allowLocalFallback: true });
    expect(third.fromCache).toBe(true);
    expect(embedMock).toHaveBeenCalledTimes(1);
  });

  test("deduplicates concurrent identical queries via single-flight map", async () => {
    let calls = 0;
    const service = new EmbeddingService({
      provider: {
        providerName: "local-test",
        model: "test-model",
        dimensions: 4,
        embedText: async () => {
          calls += 1;
          await new Promise((r) => setTimeout(r, 30));
          return { vector: [0.1, 0.2, 0.3, 0.4], model: "test-model", dimensions: 4 };
        },
      },
    });

    const [a, b, c] = await Promise.all([
      service.embedText("Váy Lụa", { useCache: false }),
      service.embedText("váy lụa", { useCache: false }),
      service.embedText("  Váy   Lụa ", { useCache: false }),
    ]);

    expect(calls).toBe(1);
    expect(a.vector).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(b.vector).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(c.vector).toEqual([0.1, 0.2, 0.3, 0.4]);
  });
});
