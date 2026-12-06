import { describe, expect, it, jest } from "@jest/globals";
import fs from "fs";
import path from "path";
import sharp from "sharp";
import {
  buildGroundedImagePrompt,
  buildImageCacheKey,
  validateAndPersistGeneratedImage,
  AdminImageGenerationService,
} from "../services/adminImageGeneration.service.js";
import { AIRouter } from "../services/aiRouter.service.js";
import AdminImageJob from "../models/adminImageJob.model.js";
import AdminDesignProject from "../models/adminDesignProject.model.js";
import AdminAiConversation from "../models/adminAiConversation.model.js";
import AdminAiAuditLog from "../models/adminAiAuditLog.model.js";
import aiRouter from "../services/aiRouter.service.js";
import { AdminAiAgentService } from "../services/adminAiAgent.service.js";

describe("Admin AI Image Generation, Validation, Cache & Image-Only Contract", () => {
  it("constructs distinct subject-grounded prompts without hallucinating discounts or Black Friday", () => {
    const shoesPrompt = buildGroundedImagePrompt({
      campaign: "12.12",
      productCategory: "giày dép",
      style: "editorial_neutral",
    });
    expect(shoesPrompt).toContain("giày dép");
    expect(shoesPrompt).toContain("12.12");
    expect(shoesPrompt).not.toMatch(/\b(?:30%|40%|50%|70%)\b/);

    const bagsPrompt = buildGroundedImagePrompt({
      campaign: "12.12",
      productCategory: "túi xách",
      style: "editorial_neutral",
    });
    expect(bagsPrompt).toContain("túi xách");
    expect(bagsPrompt).not.toContain("giày dép");

    const winterPrompt = buildGroundedImagePrompt({
      campaign: "Bộ sưu tập mùa đông",
      productCategory: "áo khoác len",
    });
    expect(winterPrompt).toContain("mùa đông");
    expect(winterPrompt).not.toContain("Black Friday");
    expect(winterPrompt).not.toContain("12.12");
  });

  it("produces distinct cache keys for same preset/campaign when subject differs or regenerate=true", () => {
    const keyShoes = buildImageCacheKey({
      campaign: "12.12",
      productCategory: "giày dép",
      preset: "instagram_portrait",
      width: 1080,
      height: 1350,
    });
    const keyBags = buildImageCacheKey({
      campaign: "12.12",
      productCategory: "túi xách",
      preset: "instagram_portrait",
      width: 1080,
      height: 1350,
    });
    const keyRegen1 = buildImageCacheKey({
      campaign: "12.12",
      productCategory: "giày dép",
      preset: "instagram_portrait",
      width: 1080,
      height: 1350,
      regenerate: true,
    });
    const keyRegen2 = buildImageCacheKey({
      campaign: "12.12",
      productCategory: "giày dép",
      preset: "instagram_portrait",
      width: 1080,
      height: 1350,
      regenerate: true,
    });

    expect(keyShoes).not.toBe(keyBags);
    expect(keyRegen1).not.toBe(keyShoes);
    expect(keyRegen1).not.toBe(keyRegen2);
  });

  it("validates real raster PNG binary via sharp and persists asset to disk while rejecting SVG/empty/corrupt bytes", async () => {
    const pngBuffer = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 212, g: 175, b: 55 } },
    })
      .png()
      .toBuffer();

    const persisted = await validateAndPersistGeneratedImage({
      rawImage: { buffer: pngBuffer },
      jobId: "JOB_UNIT_PNG_TEST",
      publicBaseUrl: "https://assets.atelier.local",
    });

    expect(persisted.mimeType).toBe("image/png");
    expect(persisted.width).toBe(16);
    expect(persisted.height).toBe(16);
    expect(persisted.storageKey).toMatch(/^uploads\/designs\/img_JOB_UNIT_PNG_TEST_/);
    const savedPath = path.resolve(process.cwd(), persisted.storageKey);
    expect(fs.existsSync(savedPath)).toBe(true);
    fs.unlinkSync(savedPath);

    await expect(
      validateAndPersistGeneratedImage({
        rawImage: { buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') },
        jobId: "JOB_BAD_SVG",
      })
    ).rejects.toThrow(/INVALID_IMAGE_DECODE/);

    await expect(
      validateAndPersistGeneratedImage({
        rawImage: { buffer: Buffer.alloc(0) },
        jobId: "JOB_EMPTY",
      })
    ).rejects.toThrow(/INVALID_IMAGE_PAYLOAD/);
  });

  it("persists a Cloudflare-style data URI as a valid raster asset", async () => {
    const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#d4af37" } }).png().toBuffer();
    const persisted = await validateAndPersistGeneratedImage({
      rawImage: { url: `data:image/jpeg;base64,${png.toString("base64")}` },
      jobId: "JOB_UNIT_DATA_URI",
      publicBaseUrl: "https://assets.atelier.local",
    });
    expect(persisted.mimeType).toBe("image/png");
    expect(persisted.imageUrl).toContain(persisted.storageKey);
    fs.unlinkSync(path.resolve(process.cwd(), persisted.storageKey));
  });

  it("returns full provider audit matrix classifying missing keys, offline local ComfyUI, budget blocks & OpenRouter", async () => {
    const router = new AIRouter();
    const matrix = await router.getImageProviderAuditMatrix();
    const ids = matrix.map((m) => m.provider);
    expect(ids).toEqual(expect.arrayContaining(["comfyui", "cloudflare", "pollinations", "openai", "gemini", "flux", "openrouter"]));
    const openrouter = matrix.find((m) => m.provider === "openrouter");
    expect(openrouter.imageGenerationSupported).toBe(false);
    expect(openrouter.finalStatus).toBe("MODEL_NOT_SUPPORTED");
    const flux = matrix.find((m) => m.provider === "flux");
    expect(flux.imageGenerationSupported).toBe(false);
    expect(flux.finalStatus).toBe("MODEL_NOT_SUPPORTED");
  });

  it("accepts persisted image error messages instead of losing honest provider failures on reload", async () => {
    const conversation = new AdminAiConversation({
      adminId: "507f1f77bcf86cd799439011",
      messages: [{
        role: "assistant",
        content: "Không thể tạo ảnh: provider chưa được cấu hình.",
        cardType: "image_error",
        cardData: { generationStatus: "FAILED" },
      }],
    });
    await expect(conversation.validate()).resolves.toBeUndefined();
  });

  it("executes IMAGE_GENERATION pipeline to completion with real raster output and returns IMAGE_ONLY response in AdminAiAgentService", async () => {
    const pngBuffer = await sharp({
      create: { width: 32, height: 40, channels: 3, background: { r: 25, g: 25, b: 25 } },
    })
      .png()
      .toBuffer();

    const jobSave = jest.spyOn(AdminImageJob.prototype, "save").mockImplementation(async function () { return this; });
    const designSave = jest.spyOn(AdminDesignProject.prototype, "save").mockImplementation(async function () { return this; });
    const convSave = jest.spyOn(AdminAiConversation.prototype, "save").mockImplementation(async function () { return this; });
    const auditCreate = jest.spyOn(AdminAiAuditLog, "create").mockResolvedValue({});
    const jobFindOne = jest.spyOn(AdminImageJob, "findOne").mockReturnValue({ sort: () => ({ lean: async () => null }) });
    const execImg = jest.spyOn(aiRouter, "executeImageGenerationWithFallback").mockResolvedValue({
      provider: "pollinations",
      actualProvider: "pollinations",
      model: "black-forest-labs/flux.1-schnell",
      images: [{ url: `data:image/png;base64,${pngBuffer.toString("base64")}` }],
      costUsd: null,
    });
    const chatSpy = jest.spyOn(aiRouter, "executeChatWithFallback").mockResolvedValueOnce({
      message: JSON.stringify({
        intent: "POSTER_GENERATION",
        toolCalls: [],
        creativeBrief: {
          mode: "IMAGE_GENERATION",
          campaign: "12.12",
          productCategory: "giày dép",
          style: "luxury_noir",
          preset: "instagram_portrait",
          visualDirection: "Luxury leather shoes for 12.12 sale campaign",
        },
      }),
      model: "google/gemini-2.5-flash",
      primaryProvider: "gemini",
      latencyMs: 120,
    });

    let createdStoragePath = null;
    try {
      const agent = new AdminAiAgentService();
      const res = await agent.processAdminChat(
        "Tạo poster sale giày dép cho 12.12",
        { mode: "auto", provider: "auto", publicBaseUrl: "https://assets.atelier.local" },
        { userId: "507f1f77bcf86cd799439011", role: "admin", email: "admin@atelier.local" }
      );

      // Must only call planner chat once — NEVER call final prose generator for IMAGE_ONLY!
      expect(chatSpy).toHaveBeenCalledTimes(1);
      expect(res.responseMode).toBe("IMAGE_ONLY");
      expect(res.message).toBe("");
      expect(res.cardType).toBe("poster_preview");
      expect(res.cardData.generationType).toBe("AI_GENERATED_IMAGE");
      expect(res.cardData.imageUrl).toMatch(/^https:\/\/assets\.atelier\.local\/uploads\/designs\/img_/);
      createdStoragePath = path.resolve(process.cwd(), res.cardData.storageKey);
      expect(fs.existsSync(createdStoragePath)).toBe(true);
    } finally {
      if (createdStoragePath && fs.existsSync(createdStoragePath)) fs.unlinkSync(createdStoragePath);
      jobSave.mockRestore();
      designSave.mockRestore();
      convSave.mockRestore();
      auditCreate.mockRestore();
      jobFindOne.mockRestore();
      execImg.mockRestore();
      chatSpy.mockRestore();
    }
  });

  it("returns IMAGE_ERROR (not AI_ASSISTED_LAYOUT) when provider fails during IMAGE_GENERATION", async () => {
    const jobSave = jest.spyOn(AdminImageJob.prototype, "save").mockImplementation(async function () { return this; });
    const convSave = jest.spyOn(AdminAiConversation.prototype, "save").mockImplementation(async function () { return this; });
    const jobFindOne = jest.spyOn(AdminImageJob, "findOne").mockReturnValue({ sort: () => ({ lean: async () => null }) });
    const execImg = jest.spyOn(aiRouter, "executeImageGenerationWithFallback").mockRejectedValue(
      Object.assign(new Error("BUDGET_BLOCKED: Monthly image budget is $0"), { code: "BUDGET_BLOCKED" })
    );
    const chatSpy = jest.spyOn(aiRouter, "executeChatWithFallback").mockResolvedValueOnce({
      message: JSON.stringify({
        intent: "POSTER_GENERATION",
        toolCalls: [],
        creativeBrief: { mode: "IMAGE_GENERATION", campaign: "12.12", visualDirection: "12.12 fashion sale" },
      }),
      model: "google/gemini-2.5-flash",
      primaryProvider: "gemini",
      latencyMs: 90,
    });

    try {
      const agent = new AdminAiAgentService();
      const res = await agent.processAdminChat(
        "Tạo poster sale 12.12",
        { mode: "auto", provider: "auto" },
        { userId: "507f1f77bcf86cd799439011", role: "admin", email: "admin@atelier.local" }
      );

      expect(chatSpy).toHaveBeenCalledTimes(1);
      expect(res.responseMode).toBe("IMAGE_ERROR");
      expect(res.cardType).toBe("image_error");
      expect(res.cardData.generationStatus).toBe("FAILED");
      expect(res.cardData.errorCode).toBe("BUDGET_BLOCKED");
      expect(res.message).toContain("BUDGET_BLOCKED");
      expect(res.message).not.toMatch(/50%|chi tiết font|AI_ASSISTED_LAYOUT/);
    } finally {
      jobSave.mockRestore();
      convSave.mockRestore();
      jobFindOne.mockRestore();
      execImg.mockRestore();
      chatSpy.mockRestore();
    }
  });

  it("isolates cached image jobs across two different admin users", async () => {
    const findOneSpy = jest.spyOn(AdminImageJob, "findOne").mockImplementation((query) => {
      const mockDoc = query?.adminId === "admin-A"
        ? {
            jobId: "JOB_ADMIN_A",
            assetId: "ASSET_A",
            storageKey: "uploads/designs/nonexistent_keep_safe.png",
            resultImageUrl: "https://assets.atelier.local/uploads/designs/nonexistent_keep_safe.png",
            status: "COMPLETED",
          }
        : null;
      return { sort: () => ({ lean: async () => mockDoc }) };
    });
    const saveSpy = jest.spyOn(AdminImageJob.prototype, "save").mockImplementation(async function () { return this; });
    const execSpy = jest.spyOn(aiRouter, "executeImageGenerationWithFallback").mockRejectedValue(
      new Error("NO_ELIGIBLE_FREE_IMAGE_PROVIDER")
    );

    try {
      const service = new AdminImageGenerationService();
      await service.generatePosterPipeline({
        mode: "IMAGE_GENERATION",
        campaign: "12.12",
        authContext: { userId: "admin-B" },
      });
      expect(findOneSpy).toHaveBeenCalledWith(expect.objectContaining({ adminId: "admin-B", status: "COMPLETED" }));
    } finally {
      findOneSpy.mockRestore();
      saveSpy.mockRestore();
      execSpy.mockRestore();
    }
  });
});
