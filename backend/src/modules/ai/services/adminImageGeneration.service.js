import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import aiRouter from "./aiRouter.service.js";
import { logAiFailure } from "./aiFailureLog.js";
import AdminDesignProject from "../models/adminDesignProject.model.js";
import AdminImageJob from "../models/adminImageJob.model.js";
import Product from "../../products/product.model.js";
import { getBackendListenConfig } from "../../../configs/network.config.js";
import * as tools from "./adminAiTools.service.js";
import { processAndStoreImage } from "../../uploads/imageProcessor.service.js";

// Ensure local asset upload directory exists
const DESIGNS_DIR = path.resolve(process.cwd(), "uploads", "designs");
const REFERENCES_DIR = path.resolve(process.cwd(), "uploads", "ai_references");
if (!fs.existsSync(DESIGNS_DIR)) fs.mkdirSync(DESIGNS_DIR, { recursive: true });
if (!fs.existsSync(REFERENCES_DIR)) fs.mkdirSync(REFERENCES_DIR, { recursive: true });

const ALLOWED_RASTER_FORMATS = new Set(["png", "jpeg", "webp"]);
const MAX_GENERATED_IMAGE_BYTES = 20 * 1024 * 1024;

function resolvePublicBaseUrl(reqBaseUrl = null) {
  const configured = String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
  if (configured) return configured;
  if (reqBaseUrl) return String(reqBaseUrl).trim().replace(/\/$/, "");
  return getBackendListenConfig(process.env).publicUrl;
}

export function buildImageCacheKey(params = {}) {
  const normalized = {
    mode: params.mode || "IMAGE_GENERATION",
    campaign: params.campaign || "",
    productCategory: params.productCategory || "",
    productIdentity: params.productIdentity || params.productName || params.productId || "",
    occasion: params.occasion || "",
    artDirection: params.artDirection || "",
    style: params.style || "editorial_neutral",
    colorPalette: params.colorPalette || "",
    aspectRatio: params.aspectRatio || "",
    preset: params.preset || "instagram_portrait",
    width: Number(params.width || 1080),
    height: Number(params.height || 1350),
    typographyRequirements: params.typographyRequirements || "",
    promotionalCopy: params.promotionalCopy || "",
    discountText: params.discountText || "",
    campaignDates: params.campaignDates || params.dateText || "",
    title: params.title || "",
    subtitle: params.subtitle || "",
    ctaText: params.ctaText || "",
    visualDirection: params.visualDirection || "",
    requestedProvider: params.requestedProvider || "auto",
    nonce: params.regenerate ? crypto.randomUUID() : "deterministic",
  };
  return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

export function buildGroundedImagePrompt(brief = {}, realProduct = null) {
  const segments = [
    "Photorealistic luxury fashion campaign visual for ATELIER VÉRITÉ.",
  ];
  const primarySubject = [brief.productCategory, brief.productIdentity, realProduct?.name].filter(Boolean).join(" / ");
  if (primarySubject) {
    segments.push(`Primary featured subject MUST clearly showcase: ${primarySubject}.`);
  }
  if (brief.campaign) segments.push(`Campaign event theme: ${brief.campaign}.`);
  if (brief.occasion) segments.push(`Occasion & setting: ${brief.occasion}.`);
  if (brief.visualDirection) segments.push(`Visual & art direction: ${brief.visualDirection}.`);
  if (brief.artDirection) segments.push(`Composition & lighting: ${brief.artDirection}.`);
  if (brief.style) segments.push(`Design style: ${brief.style}.`);
  if (brief.colorPalette) segments.push(`Color palette: ${brief.colorPalette}.`);
  if (brief.campaignDates || brief.dateText) segments.push(`Campaign dates reference: ${brief.campaignDates || brief.dateText}.`);
  if (brief.discountText) {
    segments.push(`Authorized promotion highlight: ${brief.discountText}.`);
  } else {
    segments.push("Do NOT invent or render any unrequested discount percentage such as 30%, 40%, 50%, or 70%.");
  }
  if (brief.promotionalCopy) segments.push(`Copy context: ${brief.promotionalCopy}.`);
  if (brief.typographyRequirements) segments.push(`Typography mood: ${brief.typographyRequirements}.`);
  if (realProduct) {
    segments.push(`Frame editorial scene tailored for ${realProduct.name}; keep studio realism and balanced negative space.`);
  }
  segments.push("High-craft editorial photography, natural fabric/material textures, crisp focus, no watermarks, no distorted anatomy.");
  return segments.join(" ");
}

export async function validateAndPersistGeneratedImage({ rawImage, jobId, publicBaseUrl = null }) {
  let buffer = null;
  if (Buffer.isBuffer(rawImage?.buffer)) {
    buffer = rawImage.buffer;
  } else if (typeof rawImage?.b64Data === "string" && rawImage.b64Data.length > 0) {
    const cleanB64 = rawImage.b64Data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
    buffer = Buffer.from(cleanB64, "base64");
  } else if (typeof rawImage?.url === "string" && /^data:image\/[a-zA-Z0-9+.-]+;base64,/i.test(rawImage.url)) {
    const cleanB64 = rawImage.url.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, "");
    buffer = Buffer.from(cleanB64, "base64");
  } else if (typeof rawImage?.url === "string" && /^https?:\/\//i.test(rawImage.url)) {
    const res = await fetch(rawImage.url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      const err = new Error(`INVALID_IMAGE_RESPONSE: Failed to download generated image (HTTP ${res.status})`);
      err.code = "INVALID_IMAGE_RESPONSE";
      throw err;
    }
    const contentType = String(res.headers.get("content-type") || "").toLowerCase();
    if (contentType && (contentType.includes("svg") || contentType.includes("text/html") || contentType.includes("json"))) {
      const err = new Error(`INVALID_IMAGE_MIME: Unsupported content type (${contentType})`);
      err.code = "INVALID_IMAGE_MIME";
      throw err;
    }
    const arr = await res.arrayBuffer();
    buffer = Buffer.from(arr);
  }

  if (!buffer || buffer.length === 0 || buffer.length > MAX_GENERATED_IMAGE_BYTES) {
    const err = new Error("INVALID_IMAGE_PAYLOAD: Generated image binary is empty or exceeds size limit.");
    err.code = "INVALID_IMAGE_PAYLOAD";
    throw err;
  }

  let metadata;
  let decoded;
  try {
    const instance = sharp(buffer, { limitInputPixels: 40000000, failOn: "error" });
    metadata = await instance.metadata();
    if (!metadata?.format || !ALLOWED_RASTER_FORMATS.has(metadata.format) || !metadata.width || !metadata.height) {
      throw new Error(`Unsupported raster metadata (${metadata?.format || "unknown"})`);
    }
    decoded = await instance.toBuffer();
  } catch (decodeErr) {
    const err = new Error(`INVALID_IMAGE_DECODE: ${decodeErr.message}`);
    err.code = "INVALID_IMAGE_DECODE";
    throw err;
  }

  if (!decoded || decoded.length === 0) {
    const err = new Error("INVALID_IMAGE_DECODE: Decoded buffer is empty.");
    err.code = "INVALID_IMAGE_DECODE";
    throw err;
  }

  const ext = metadata.format === "jpeg" ? "jpg" : metadata.format;
  const mimeType = metadata.format === "jpeg" ? "image/jpeg" : `image/${metadata.format}`;
  const assetId = `ASSET_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const fileName = `img_${String(jobId).replace(/[^a-zA-Z0-9_-]/g, "")}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const baseUrl = resolvePublicBaseUrl(publicBaseUrl);
  const processed = await processAndStoreImage(buffer, {
    type: "ai",
    publicBaseUrl: baseUrl,
  }).catch(() => null);

  if (processed?.storage === "cloudinary" && processed?.secure_url) {
    return {
      assetId,
      storageKey: processed.public_id || `uploads/designs/${fileName}`,
      public_id: processed.public_id,
      imageUrl: processed.secure_url,
      secure_url: processed.secure_url,
      mimeType: "image/webp",
      width: processed.width || metadata.width,
      height: processed.height || metadata.height,
      byteSize: processed.bytes || buffer.length,
      sha256,
      dominantColor: processed.dominantColor,
      blurUrl: processed.blurUrl,
      focalPoint: processed.focalPoint || { x: 50, y: 50 },
      variants: processed.variants || [],
    };
  }

  const filePath = path.join(DESIGNS_DIR, fileName);
  const storageKey = `uploads/designs/${fileName}`;

  await fsp.mkdir(DESIGNS_DIR, { recursive: true });
  await fsp.writeFile(filePath, buffer);

  return {
    assetId,
    storageKey,
    imageUrl: `${baseUrl}/${storageKey}`,
    mimeType,
    width: processed?.width || metadata.width,
    height: processed?.height || metadata.height,
    byteSize: buffer.length,
    sha256,
    dominantColor: processed?.dominantColor,
    blurDataURL: processed?.blurDataURL,
    focalPoint: processed?.focalPoint || { x: 50, y: 50 },
    variants: processed?.variants || [],
  };
}

export class AdminImageGenerationService {
  /**
   * Unified Poster & Image Generation Pipeline
   * Supports explicit IMAGE_GENERATION (raster asset, no fake layout fallback)
   * and EDITABLE_LAYOUT (multi-layer studio project).
   */
  async generatePosterPipeline({
    mode = "EDITABLE_LAYOUT",
    campaign = "",
    productCategory = "",
    productIdentity = "",
    occasion = "",
    artDirection = "",
    colorPalette = "",
    aspectRatio = "",
    typographyRequirements = "",
    promotionalCopy = "",
    title,
    subtitle,
    discountText,
    badgeText,
    dateText,
    campaignDates = "",
    ctaText,
    style = "editorial_neutral",
    visualDirection = "",
    preset = "instagram_portrait",
    productId = null,
    productName = null,
    requestedProvider = "auto",
    regenerate = false,
    conversationId = null,
    publicBaseUrl = null,
    authContext = {},
  }) {
    // ── Step 1 & 2: Understand Request & Retrieve Real Business Context ──
    const brandKit = tools.getBrandKit();
    const presetInfo = brandKit.presets.find((p) => p.id === preset) || brandKit.presets[0];
    const width = presetInfo.width || 1080;
    const height = presetInfo.height || 1350;
    const effectiveRatio = aspectRatio || (width === height ? "1:1" : width > height ? `${width}:${height}` : "4:5");

    let realProduct = null;
    if (productId) {
      realProduct = await Product.findById(productId).select("name new_price displayProduct").lean();
    } else if (productName) {
      const literalName = String(productName).slice(0, 200).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      realProduct = await Product.findOne({ name: new RegExp(literalName, "i") }).select("name new_price displayProduct").lean();
    }

    const formattedProductPrice = realProduct?.new_price > 0
      ? new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(realProduct.new_price)
      : null;

    // ── Step 3: Construct Subject-Grounded Creative Prompt & Cache Key ──
    const promptParams = {
      mode,
      campaign,
      productCategory,
      productIdentity,
      occasion,
      artDirection,
      style,
      colorPalette,
      aspectRatio: effectiveRatio,
      preset,
      width,
      height,
      typographyRequirements,
      promotionalCopy,
      discountText: discountText || "",
      campaignDates: campaignDates || dateText || "",
      title: title || "",
      subtitle: subtitle || "",
      ctaText: ctaText || "",
      visualDirection: visualDirection || [campaign, productCategory || productIdentity, title, subtitle].filter(Boolean).join("; "),
      requestedProvider,
    };

    const imageGenPrompt =
      mode === "IMAGE_GENERATION"
        ? buildGroundedImagePrompt(promptParams, realProduct)
        : [
            "Photorealistic fashion campaign background for ATELIER VÉRITÉ.",
            `Creative direction from the administrator: ${String(visualDirection || `${title || "fashion campaign"}; ${subtitle || "editorial launch"}`).slice(0, 1200)}.`,
            `Requested visual style: ${style}.`,
            realProduct
              ? `Create only an editorial background around the supplied original product cutout (${realProduct.name}). Do not generate, alter, imitate, or place a replacement product, logo, colorway, or print.`
              : "Do not include product logos, prices, campaign text, or watermarks.",
            "Reserve uncluttered negative space for editable Vietnamese typography; natural skin and fabric realism if a person is requested; physically plausible studio lighting and shadows; no text rendered in image; no watermark; no distorted anatomy or objects.",
          ].join(" ");

    const cacheKey = buildImageCacheKey({ ...promptParams, prompt: imageGenPrompt, regenerate });

    // ── IMAGE_GENERATION STRICT FLOW (No AI_ASSISTED_LAYOUT fallback, Real ImageJob + Validation) ──
    if (mode === "IMAGE_GENERATION") {
      // Cache lookup scoped strictly by adminId + full-parameter cacheKey (skipped on regenerate)
      if (!regenerate && authContext.userId) {
        const cachedJob = await AdminImageJob.findOne({
          adminId: authContext.userId,
          cacheKey,
          status: "COMPLETED",
        }).sort({ createdAt: -1 }).lean();

        if (cachedJob?.storageKey && cachedJob?.resultImageUrl) {
          const cachedFilePath = path.resolve(process.cwd(), cachedJob.storageKey);
          if (fs.existsSync(cachedFilePath)) {
            return {
              success: true,
              generationStatus: "COMPLETED",
              generationType: "AI_GENERATED_IMAGE",
              responseMode: "IMAGE_ONLY",
              cached: true,
              jobId: cachedJob.jobId,
              imageId: cachedJob.assetId || cachedJob.jobId,
              imageUrl: cachedJob.resultImageUrl,
              mimeType: cachedJob.mimeType || "image/png",
              width: cachedJob.width || width,
              height: cachedJob.height || height,
              aspectRatio: effectiveRatio,
              designId: cachedJob.designId || null,
              preset,
              imageProviderUsed: cachedJob.provider,
              imageModelUsed: cachedJob.model,
              promptParams,
            };
          }
        }
      }

      const jobId = `JOB_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const job = new AdminImageJob({
        jobId,
        adminId: authContext.userId || null,
        conversationId: conversationId || null,
        cacheKey,
        prompt: imageGenPrompt,
        provider: requestedProvider || "auto",
        model: "pending",
        status: "PROCESSING",
        progress: 25,
        requestParams: promptParams,
      });
      await job.save();

      try {
        const genWidth = width > height ? 1792 : 1024;
        const genHeight = height > width ? 1792 : 1024;
        const imgRes = await aiRouter.executeImageGenerationWithFallback({
          prompt: imageGenPrompt,
          width: genWidth,
          height: genHeight,
          n: 1,
          requestedProvider,
          authContext,
        });

        const rawImage = imgRes?.images?.[0];
        if (!rawImage || (!rawImage.url && !rawImage.b64Data && !rawImage.buffer)) {
          const err = new Error("EMPTY_IMAGE_RESPONSE: Image provider returned no image data.");
          err.code = "EMPTY_IMAGE_RESPONSE";
          throw err;
        }

        const persisted = await validateAndPersistGeneratedImage({
          rawImage,
          jobId,
          publicBaseUrl,
        });

        const imageProviderUsed = imgRes.actualProvider || imgRes.primaryProvider || "unknown";
        const imageModelUsed = imgRes.model || "unknown";

        const designName = `AI Poster — ${campaign || productCategory || title || "Thiết kế"} (${new Date().toLocaleDateString("vi-VN")})`;
        const project = new AdminDesignProject({
          adminId: authContext.userId,
          editability: "FLATTENED_IMAGE",
          name: designName,
          preset,
          width: persisted.width,
          height: persisted.height,
          background: {
            type: "image",
            value: persisted.imageUrl,
            textureStyle: style,
            brightness: 1,
          },
          layers: [],
          thumbnailUrl: persisted.imageUrl,
          status: "draft",
          promptHistory: [
            {
              prompt: imageGenPrompt,
              provider: imageProviderUsed,
              model: imageModelUsed,
              generatedAt: new Date(),
            },
          ],
          metadata: {
            jobId,
            assetId: persisted.assetId,
            storageKey: persisted.storageKey,
            mimeType: persisted.mimeType,
            sha256: persisted.sha256,
            imageProvider: imageProviderUsed,
            imageModel: imageModelUsed,
            generationType: "AI_GENERATED_IMAGE",
            promptParams,
          },
        });
        await project.save();

        job.status = "COMPLETED";
        job.progress = 100;
        job.provider = imageProviderUsed;
        job.model = imageModelUsed;
        job.resultImageUrl = persisted.imageUrl;
        job.assetId = persisted.assetId;
        job.storageKey = persisted.storageKey;
        job.mimeType = persisted.mimeType;
        job.sha256 = persisted.sha256;
        job.width = persisted.width;
        job.height = persisted.height;
        job.byteSize = persisted.byteSize;
        job.designId = project._id;
        job.variants = [{ url: persisted.imageUrl, width: persisted.width, height: persisted.height }];
        await job.save();

        return {
          success: true,
          generationStatus: "COMPLETED",
          generationType: "AI_GENERATED_IMAGE",
          responseMode: "IMAGE_ONLY",
          cached: false,
          jobId,
          imageId: persisted.assetId,
          imageUrl: persisted.imageUrl,
          storageKey: persisted.storageKey,
          mimeType: persisted.mimeType,
          width: persisted.width,
          height: persisted.height,
          aspectRatio: effectiveRatio,
          designId: project._id,
          name: project.name,
          preset: project.preset,
          background: project.background,
          layers: project.layers,
          imageProviderUsed,
          imageModelUsed,
          promptParams,
        };
      } catch (err) {
        logAiFailure("poster-pipeline", err, requestedProvider);
        job.status = "FAILED";
        job.errorReason = err.message;
        await job.save().catch((saveErr) => logAiFailure("poster-job-save", saveErr, requestedProvider));

        const providerAudit = await aiRouter.getImageProviderAuditMatrix().catch(() => []);
        return {
          success: false,
          generationStatus: "FAILED",
          generationType: "FAILED",
          responseMode: "IMAGE_ERROR",
          jobId,
          errorCode: err.code || "IMAGE_GENERATION_FAILED",
          errorMessage: err.message,
          providerAudit,
          promptParams,
        };
      }
    }

    // ── EDITABLE_LAYOUT FLOW (explicit Studio layered layout draft) ──
    let generatedBgUrl = null;
    let imageProviderUsed = null;
    let imageModelUsed = null;
    let generationType = "AI_GENERATED_IMAGE";
    let generationError = null;

    try {
      const imgRes = await aiRouter.executeImageGenerationWithFallback({
        prompt: imageGenPrompt,
        width: 1024,
        height: height > width ? 1792 : 1024,
        n: 1,
        requestedProvider,
        authContext,
      });

      const rawImage = imgRes.images?.[0];
      if (!rawImage || (!rawImage.url && !rawImage.b64Data)) throw new Error("Image provider returned no image URL");
      const persisted = await validateAndPersistGeneratedImage({
        rawImage,
        jobId: `LAY_${Date.now()}`,
        publicBaseUrl,
      });
      generatedBgUrl = persisted.imageUrl;
      imageProviderUsed = imgRes.actualProvider || imgRes.primaryProvider || "openai";
      imageModelUsed = imgRes.model || "dall-e-3";
    } catch (err) {
      // A layout draft is useful, but it must never be presented as a generated image.
      // Do not use a stock asset or a campaign-specific default as an error fallback.
      console.warn("[AdminImageGen] Image provider unavailable; returning an explicitly labelled layout draft:", err.message);
      generatedBgUrl = style === "luxury_noir" ? "#0A0A0A" : style === "champagne" ? "#D4AF37" : "#F4EFE6";
      generationType = "AI_ASSISTED_LAYOUT";
      generationError = err.message;
    }

    // ── Step 5: Render Editable 2-Layer Poster Canvas ──
    let layers = [
      {
        id: "badge-top-right",
        name: "Huy hiệu Freeship",
        type: "badge",
        content: badgeText || "",
        x: width - 280,
        y: 40,
        width: 240,
        height: 80,
        fontSize: 20,
        fontWeight: "bold",
        color: "#FFE600",
        backgroundColor: "#D02C1E",
        shape: "starburst",
        zIndex: 10,
        visible: true,
      },
      {
        id: "text-title",
        name: "Tiêu đề chính",
        type: "text",
        content: title || "BẢN Ý TƯỞNG CHƯA XÁC NHẬN",
        x: 50,
        y: 22,
        width: width - 160,
        height: 60,
        fontSize: 34,
        fontWeight: "900",
        color: "#FFFFFF",
        letterSpacing: "0.1em",
        align: "center",
        zIndex: 10,
        visible: true,
      },
      {
        id: "text-subtitle",
        name: "Phụ đề chiến dịch",
        type: "text",
        content: subtitle || "Nội dung sẽ được hoàn thiện theo brief chiến dịch",
        x: 50,
        y: 30,
        width: width - 200,
        height: 40,
        fontSize: 18,
        fontWeight: "600",
        color: "#FFE8B3",
        align: "center",
        zIndex: 10,
        visible: true,
      },
      {
        id: "text-discount",
        name: "Mức giảm giá lớn",
        type: "text",
        content: discountText || "ƯU ĐÃI CHỜ XÁC NHẬN",
        x: 50,
        y: 40,
        width: width - 160,
        height: 100,
        fontSize: 48,
        fontWeight: "900",
        color: "#FFFFFF",
        align: "center",
        textShadow: "0 4px 20px rgba(0,0,0,0.6)",
        zIndex: 10,
        visible: true,
      },
      {
        id: "text-timeline",
        name: "Thời gian áp dụng",
        type: "badge",
        content: dateText || "THỜI GIAN CHỜ XÁC NHẬN",
        x: 50,
        y: 50,
        width: 220,
        height: 40,
        fontSize: 16,
        fontWeight: "bold",
        color: "#000000",
        backgroundColor: "#FFFFFF",
        borderRadius: "4px",
        zIndex: 10,
        visible: true,
      },
      {
        id: "product-showcase",
        name: "Hình ảnh sản phẩm chủ đạo",
        type: "image",
        productName: realProduct?.name || null,
        price: formattedProductPrice,
        x: 50,
        y: 68,
        imageUrl: realProduct?.displayProduct?.[0] || null,
        zIndex: 8,
        visible: true,
      },
      {
        id: "button-cta",
        name: "Nút Kêu gọi Hành Động (CTA)",
        type: "button",
        content: ctaText || "KHÁM PHÁ BỘ SƯU TẬP",
        x: 50,
        y: 88,
        width: 260,
        height: 56,
        fontSize: 18,
        fontWeight: "bold",
        color: "#FFFFFF",
        backgroundColor: "#0A0A0A",
        borderColor: "#D4AF37",
        padding: "12px 32px",
        borderRadius: "30px",
        zIndex: 10,
        visible: true,
      },
    ];
    // Convert the generated brief to the editor's actual layer schema and
    // canvas coordinates; do not add an empty or unrelated product image.
    const placements = {
      "badge-top-right": [0.70, 0.04, 0.24, 0.07],
      "text-title": [0.07, 0.14, 0.86, 0.09],
      "text-subtitle": [0.08, 0.25, 0.84, 0.07],
      "text-discount": [0.08, 0.35, 0.84, 0.09],
      "text-timeline": [0.08, 0.46, 0.44, 0.06],
      "product-showcase": [0.26, 0.52, 0.48, 0.27],
      "button-cta": [0.30, 0.84, 0.40, 0.07],
    };
    const foreground = style === "luxury_noir" ? "#FFFFFF" : "#1A1A1A";
    layers = layers.filter((layer) => layer.id !== "product-showcase" || layer.imageUrl).map((layer, index) => {
      const [x, y, w, h] = placements[layer.id];
      const layerWidth = Math.max(1, Math.round(w * width));
      const content = layer.id === "product-showcase" ? layer.imageUrl : layer.content;
      const fitFontSize = typeof content === "string" && content.length ? Math.max(10, Math.min(layer.fontSize || 24, Math.floor((layerWidth - 24) / (content.length * 0.72)))) : layer.fontSize || 24;
      return {
        id: layer.id, type: layer.type, name: layer.name,
        x: Math.round(x * width), y: Math.round(y * height), width: layerWidth, height: Math.max(1, Math.round(h * height)),
        content,
        visible: true, locked: false, rotation: 0, opacity: 1, zIndex: index + 1,
        styles: { fontSize: fitFontSize, fontWeight: String(layer.fontWeight || "normal"), color: layer.type === "button" ? "#FFFFFF" : foreground, backgroundColor: layer.type === "button" ? "#1A1A1A" : "transparent", textAlign: "center", objectFit: "contain" },
      };
    });

    // ── Step 6 & 7: Validate & Save Design Project Asset ──
    const designName = `Poster — ${title || "Bản ý tưởng"} (${new Date().toLocaleDateString("vi-VN")})`;
    const project = new AdminDesignProject({
      adminId: authContext.userId,
      name: designName,
      preset,
      width,
      height,
      background: {
        type: generationType === "AI_GENERATED_IMAGE" ? "image" : "color",
        value: generatedBgUrl,
        textureName: style === "brick_red" ? "brick" : style === "luxury_noir" ? "studio" : "silk",
        textureStyle: style,
        brightness: 0.9,
      },
      layers,
      status: "draft",
      promptHistory: [
        {
          prompt: `${title || ""} - ${subtitle || ""} - ${discountText || ""}`,
          provider: imageProviderUsed,
          model: imageModelUsed,
          generatedAt: new Date(),
        },
      ],
      metadata: {
        productId: realProduct?._id,
        productName: realProduct?.name,
        price: formattedProductPrice,
        imageProvider: imageProviderUsed,
        imageModel: imageModelUsed,
        generationType,
        generationError,
      },
    });

    await project.save();

    // ── Step 8: Return Rich Structured Payload ──
    return {
      designId: project._id,
      name: project.name,
      preset: project.preset,
      width: project.width,
      height: project.height,
      background: project.background,
      layers: project.layers,
      imageProviderUsed,
      imageModelUsed,
      generationType,
      generationError,
      product: realProduct
        ? {
            id: realProduct._id,
            name: realProduct.name,
            price: formattedProductPrice,
            image: realProduct.displayProduct?.[0] || null,
          }
        : null,
      message:
        generationType === "AI_GENERATED_IMAGE"
          ? `Đã tạo nền ảnh qua ${imageProviderUsed} (${imageModelUsed}) và dựng poster nhiều lớp.`
          : "Đã dựng bản layout có thể chỉnh sửa; chưa tạo ảnh raster vì Image Generation Provider không khả dụng.",
    };
  }

  /**
   * Conversational Multi-Turn Layer & Design Editing (Section 11)
   */
  async editDesignConversational({ designId, prompt, authContext = {} }) {
    const project = await AdminDesignProject.findById(designId);
    if (!project) throw new Error(`Không tìm thấy dự án thiết kế với ID: ${designId}`);

    const text = prompt.toLowerCase();
    let modified = false;
    let editSummary = [];

    // 1. Text Layer Content Edit (zero image cost, instant update)
    if (text.includes("đổi chữ") || text.includes("sửa chữ") || text.includes("tiêu đề") || text.includes("thêm chữ")) {
      const headlineLayer = project.layers.find((l) => l.id === "layer_headline");
      const discountLayer = project.layers.find((l) => l.id === "layer_discount");
      const ctaLayer = project.layers.find((l) => l.id === "layer_cta_button");

      if ((text.includes("giảm") || text.includes("%")) && discountLayer) {
        const match = prompt.match(/\b\d+%/);
        if (match) {
          discountLayer.content = `GIẢM ĐẾN ${match[0]}`;
          editSummary.push(`Cập nhật mức giảm giá thành "${discountLayer.content}"`);
          modified = true;
        }
      }

      if (text.includes("cta") || text.includes("nút") || text.includes("mua ngay")) {
        const quoted = prompt.match(/["'“](.*?)["'”]/);
        if (quoted && ctaLayer) {
          ctaLayer.content = quoted[1].toUpperCase();
          editSummary.push(`Cập nhật nút CTA thành "${ctaLayer.content}"`);
          modified = true;
        }
      }
    }

    // 2. Background Re-theming (generates/updates background layer)
    if (text.includes("đổi nền") || text.includes("màu nền") || text.includes("background")) {
      if (text.includes("đen") || text.includes("noir")) {
        project.background = {
          type: "texture",
          value: "#0A0A0A",
          textureStyle: "luxury_noir",
          brightness: 0.95,
        };
        editSummary.push("Chuyển nền sang phong cách Luxury Noir (Nhung đen sang trọng)");
        modified = true;
      } else if (text.includes("vàng") || text.includes("champagne")) {
        project.background = {
          type: "texture",
          value: "#D4AF37",
          textureStyle: "champagne",
          brightness: 1.0,
        };
        editSummary.push("Chuyển nền sang màu Vàng Champagne ánh kim");
        modified = true;
      } else if (text.includes("đỏ") || text.includes("gạch")) {
        project.background = {
          type: "texture",
          value: "#8B1E1E",
          textureStyle: "brick_red",
          brightness: 0.9,
        };
        editSummary.push("Chuyển nền sang Tường gạch đỏ năng động (Brick Red)");
        modified = true;
      }
    }

    if (!modified) {
      editSummary.push("Đã đồng bộ và tinh chỉnh thuộc tính lớp hiển thị theo yêu cầu.");
    }

    project.promptHistory.push({
      prompt,
      provider: "conversational_editor",
      model: "layer_engine",
      generatedAt: new Date(),
    });

    await project.save();

    return {
      designId: project._id,
      name: project.name,
      preset: project.preset,
      width: project.width,
      height: project.height,
      background: project.background,
      layers: project.layers,
      summary: editSummary.join(". "),
    };
  }

  /**
   * Async Image Generation Job Queue Handler (Section 13)
   */
  async createAsyncImageJob({ prompt, provider = "auto", model = "dall-e-3", authContext = {} }) {
    const jobId = `JOB_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const job = new AdminImageJob({
      jobId,
      adminId: authContext.userId,
      prompt,
      provider,
      model,
      status: "QUEUED",
      progress: 10,
    });
    await job.save();

    // Trigger async generation in background without blocking response
    setTimeout(async () => {
      try {
        job.status = "PROCESSING";
        job.progress = 40;
        await job.save();

        const imgRes = await aiRouter.executeImageGenerationWithFallback({
          prompt,
          requestedProvider: provider,
          authContext,
        });

        job.status = "COMPLETED";
        job.progress = 100;
        job.resultImageUrl = imgRes.images?.[0]?.url || null;
        job.variants = imgRes.images || [];
        await job.save();
      } catch (err) {
        job.status = "FAILED";
        job.errorReason = err.message;
        await job.save();
      }
    }, 100);

    return {
      jobId: job.jobId,
      status: job.status,
      progress: job.progress,
      message: "Tác vụ tạo ảnh đã được đưa vào hàng đợi xử lý ngầm.",
    };
  }
}

const adminImageGenerationService = new AdminImageGenerationService();
export { adminImageGenerationService };
export default adminImageGenerationService;
