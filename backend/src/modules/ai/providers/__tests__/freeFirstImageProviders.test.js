import { describe, expect, it } from "@jest/globals";
import CloudflareWorkersAIProvider from "../CloudflareWorkersAIProvider.js";
import PollinationsProvider from "../PollinationsProvider.js";
import ComfyUIProvider from "../ComfyUIProvider.js";
import { PROVIDER_STATUS, classifyProviderFailure } from "../BaseAIProvider.js";
import { AIRouter } from "../../services/aiRouter.service.js";

describe("free-first image providers", () => {
  it("does not mark missing local, Cloudflare, or Pollinations configuration as connected", async () => {
    const original = { ...process.env };
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.POLLINATIONS_API_KEY;
    process.env.COMFYUI_ENABLED = "false";
    expect(await new CloudflareWorkersAIProvider().getStatus()).toBe(PROVIDER_STATUS.NOT_CONFIGURED);
    expect(await new PollinationsProvider().getStatus()).toBe(PROVIDER_STATUS.NOT_CONFIGURED);
    expect(await new ComfyUIProvider().getStatus()).toBe(PROVIDER_STATUS.LOCAL_PROVIDER_UNAVAILABLE);
    process.env = original;
  });

  it("blocks paid and unknown-metered providers by default while allowing a local zero-cost provider", () => {
    const router = new AIRouter();
    const policy = router.getImageRoutingPolicy();
    expect(policy.allowPaidFallback).toBe(false);
    expect(policy.monthlyBudgetUsd).toBe(0);
    expect(router.isImageProviderAllowed({ getImageCostProfile: () => ({ kind: "ZERO_COST_LOCAL", estimatedCostUsd: 0 }) }, policy)).toBe(true);
    expect(router.isImageProviderAllowed({ getImageCostProfile: () => ({ kind: "METERED_KNOWN", estimatedCostUsd: 0.02 }) }, policy)).toBe(false);
    expect(router.isImageProviderAllowed({ getImageCostProfile: () => ({ kind: "METERED_UNKNOWN", estimatedCostUsd: null }) }, policy)).toBe(false);
  });

  it("uses Cloudflare before Hugging Face and skips unconfigured local providers", async () => {
    const originals = Object.fromEntries([
      "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "HF_TOKEN",
      "COMFYUI_ENABLED", "POLLINATIONS_API_KEY", "AI_IMAGE_ALLOW_METERED_FREE_TIER",
      "AI_IMAGE_ALLOW_PAID_FALLBACK",
    ].map((key) => [key, process.env[key]]));
    Object.assign(process.env, {
      CLOUDFLARE_ACCOUNT_ID: "test-account",
      CLOUDFLARE_API_TOKEN: "test-token",
      HF_TOKEN: "test-token",
      COMFYUI_ENABLED: "false",
      AI_IMAGE_ALLOW_METERED_FREE_TIER: "true",
      AI_IMAGE_ALLOW_PAID_FALLBACK: "false",
    });
    delete process.env.POLLINATIONS_API_KEY;
    try {
      const { candidates } = await new AIRouter().getImageCandidates();
      expect(candidates.map((provider) => provider.id)).toEqual(["cloudflare", "huggingface"]);
    } finally {
      for (const [key, value] of Object.entries(originals)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it("classifies HTTP 403 as a permission failure and skips it during the cooldown", async () => {
    expect(classifyProviderFailure(new Error("Hugging Face HTTP 403")).status).toBe(PROVIDER_STATUS.PERMISSION_DENIED);
    const router = new AIRouter();
    router.failedImageProviders = new Map([["huggingface", Date.now() + 60_000]]);
    const { candidates } = await router.getImageCandidates();
    expect(candidates.map((provider) => provider.id)).not.toContain("huggingface");
  });

  it("decodes documented image payloads without pretending a provider is free", async () => {
    const originalFetch = global.fetch;
    const originalKey = process.env.POLLINATIONS_API_KEY;
    process.env.POLLINATIONS_API_KEY = "test-key";
    global.fetch = async () => new Response(JSON.stringify({ data: [{ b64_json: "ZmFrZQ==" }] }), { status: 200 });
    const result = await new PollinationsProvider().generateImage({ prompt: "studio fashion", width: 1024, height: 1024 });
    expect(result.images[0].url).toBe("data:image/png;base64,ZmFrZQ==");
    expect(result.costUsd).toBeNull();
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.POLLINATIONS_API_KEY;
    else process.env.POLLINATIONS_API_KEY = originalKey;
  });

  it("keeps Cloudflare model path segments separate in the image request", async () => {
    const originalFetch = global.fetch;
    const originalAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const originalToken = process.env.CLOUDFLARE_API_TOKEN;
    const originalModel = process.env.CLOUDFLARE_IMAGE_MODEL;
    process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
    process.env.CLOUDFLARE_API_TOKEN = "test-token";
    process.env.CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

    try {
      let requestedUrl = "";
      global.fetch = async (url) => {
        requestedUrl = String(url);
        return new Response(JSON.stringify({ result: { image: "ZmFrZQ==" } }), { status: 200 });
      };
      const result = await new CloudflareWorkersAIProvider().generateImage({ prompt: "studio fashion" });
      expect(requestedUrl).toContain("/ai/run/%40cf/black-forest-labs/flux-1-schnell");
      expect(requestedUrl).not.toContain("%2F");
      expect(result.images).toHaveLength(1);
    } finally {
      global.fetch = originalFetch;
      if (originalAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
      else process.env.CLOUDFLARE_ACCOUNT_ID = originalAccountId;
      if (originalToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = originalToken;
      if (originalModel === undefined) delete process.env.CLOUDFLARE_IMAGE_MODEL;
      else process.env.CLOUDFLARE_IMAGE_MODEL = originalModel;
    }
  });
});
