import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import mongoose from "mongoose";
import { isCloudinaryConfigured } from "../../configs/cloudinary.config.js";
import { uploadBufferToCloudinary } from "./cloudinary.service.js";
import MediaAsset from "./mediaAsset.model.js";

export const RESPONSIVE_WIDTHS = [400, 800, 1200, 1600];
export const MAX_IMAGE_PIXELS = 40_000_000;

export const UPLOAD_RULES = {
  product: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 12,
    minWidth: 1000,
    minHeight: 1333,
    rejectBelowMin: true,
    rejectAnimated: true,
    minAspectRatio: 0.6,
    maxAspectRatio: 1.0,
    subDir: "products",
  },
  banner: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 5,
    minWidth: 1920,
    minHeight: 1080,
    rejectBelowMin: true,
    rejectAnimated: true,
    subDir: "banners",
  },
  category: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 5,
    minWidth: 900,
    minHeight: 1200,
    rejectBelowMin: true,
    rejectAnimated: true,
    subDir: "categories",
  },
  avatar: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 1,
    minWidth: 256,
    minHeight: 256,
    rejectBelowMin: true,
    rejectAnimated: true,
    subDir: "avatars",
  },
  review: {
    maxBytes: 5 * 1024 * 1024,
    maxFiles: 3,
    minShortEdge: 600,
    rejectBelowMin: false,
    rejectAnimated: true,
    subDir: "reviews",
  },
  blog: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 10,
    minWidth: 800,
    minHeight: 450,
    rejectBelowMin: false,
    rejectAnimated: true,
    subDir: "blog",
  },
  ai: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 5,
    minWidth: 512,
    minHeight: 512,
    rejectBelowMin: false,
    rejectAnimated: true,
    subDir: "designs",
  },
  general: {
    maxBytes: 8 * 1024 * 1024,
    maxFiles: 10,
    rejectBelowMin: false,
    rejectAnimated: true,
    subDir: "media",
  },
};

/**
 * Inspect magic bytes without trusting file extension or Content-Type.
 * Supports: jpeg, png, webp, avif. Explicitly detects gif (to reject).
 */
export function detectImageMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  // GIF: GIF87a / GIF89a
  const gifSig = buffer.subarray(0, 6).toString("ascii");
  if (gifSig === "GIF87a" || gifSig === "GIF89a") {
    return "gif";
  }

  // AVIF: ISO BMFF box 'ftyp' at offset 4 with brand avif/avis (or mif1 + avif in compatible brands)
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const boxSize = Math.min(buffer.readUInt32BE(0) || 32, buffer.length, 64);
    const ftypSlice = buffer.subarray(8, boxSize).toString("ascii");
    if (ftypSlice.includes("avif") || ftypSlice.includes("avis")) {
      return "avif";
    }
  }

  return null;
}

function detectApngChunk(buffer) {
  // APNG contains an 'acTL' chunk before 'IDAT'
  const scanLimit = Math.min(buffer.length, 4096);
  return buffer.subarray(0, scanLimit).includes(Buffer.from("acTL"));
}

function rgbToHex({ r = 26, g = 26, b = 23 } = {}) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function normalizeUploadType(rawType) {
  const key = String(rawType || "general").trim().toLowerCase();
  if (key === "hero") return "banner";
  if (key === "journal") return "blog";
  return Object.hasOwn(UPLOAD_RULES, key) ? key : "general";
}

export async function validateAndInspectImage(buffer, rawType = "general") {
  const type = normalizeUploadType(rawType);
  const rules = UPLOAD_RULES[type];

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("File ảnh rỗng hoặc không đọc được.");
  }

  if (buffer.length > rules.maxBytes) {
    const maxMb = Math.round(rules.maxBytes / (1024 * 1024));
    throw new Error(`Dung lượng ảnh vượt quá giới hạn tối đa ${maxMb}MB.`);
  }

  const magicFormat = detectImageMagicBytes(buffer);
  if (!magicFormat || magicFormat === "gif") {
    if (magicFormat === "gif") {
      throw new Error("Không chấp nhận ảnh động GIF; chỉ nhận JPG, PNG, WEBP hoặc AVIF.");
    }
    throw new Error("Định dạng file không hợp lệ (magic bytes không phải JPG, PNG, WEBP hoặc AVIF).");
  }

  if (magicFormat === "png" && rules.rejectAnimated && detectApngChunk(buffer)) {
    throw new Error("Không chấp nhận ảnh động APNG.");
  }

  let metadata;
  try {
    // Rotate EXIF first to read true visual dimensions
    const rotated = sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS }).rotate();
    const { data: orientedRaw, info } = await rotated.toBuffer({ resolveWithObject: true });
    metadata = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
    metadata = {
      ...metadata,
      width: info.width,
      height: info.height,
      orientedBuffer: orientedRaw,
    };
  } catch {
    throw new Error("File ảnh bị lỗi hoặc không thể giải mã.");
  }

  if (!metadata.width || !metadata.height) {
    throw new Error("Không thể xác định kích thước ảnh.");
  }

  if (rules.rejectAnimated && (metadata.pages || 1) > 1) {
    throw new Error("Không chấp nhận ảnh động nhiều khung hình.");
  }

  const width = metadata.width;
  const height = metadata.height;
  const aspectRatio = Number((width / height).toFixed(4));
  const warnings = [];
  let lowRes = false;
  let offRatio = false;
  let fit = "cover";

  if (rules.minWidth && rules.minHeight) {
    if (width < rules.minWidth || height < rules.minHeight) {
      if (rules.rejectBelowMin) {
        throw new Error(
          `Ảnh ${width}x${height} quá nhỏ, cần tối thiểu ${rules.minWidth}x${rules.minHeight}.`
        );
      }
      lowRes = true;
      warnings.push(`Ảnh độ phân giải thấp (${width}x${height}), khuyến nghị tối thiểu ${rules.minWidth}x${rules.minHeight}.`);
    }
  } else if (rules.minShortEdge) {
    if (Math.min(width, height) < rules.minShortEdge) {
      if (rules.rejectBelowMin) {
        throw new Error(
          `Ảnh ${width}x${height} quá nhỏ, cạnh ngắn tối thiểu ${rules.minShortEdge}px.`
        );
      }
      lowRes = true;
      warnings.push(`Ảnh độ phân giải thấp (${width}x${height}), cạnh ngắn dưới ${rules.minShortEdge}px.`);
    }
  }

  if (
    typeof rules.minAspectRatio === "number" &&
    typeof rules.maxAspectRatio === "number" &&
    (aspectRatio < rules.minAspectRatio || aspectRatio > rules.maxAspectRatio)
  ) {
    offRatio = true;
    fit = "contain";
    warnings.push(
      `Tỉ lệ lệch chuẩn (${aspectRatio.toFixed(2)}, khuyến nghị ${rules.minAspectRatio}–${rules.maxAspectRatio}).`
    );
  }

  return {
    type,
    rules,
    format: magicFormat,
    width,
    height,
    aspectRatio,
    fit,
    lowRes,
    offRatio,
    warnings,
  };
}

export async function processAndStoreImage(
  buffer,
  {
    type = "general",
    existingHashes = [],
    focalPoint = { x: 50, y: 50 },
    publicBaseUrl = "",
    uploadRoot = path.resolve("uploads"),
    uploadedBy = null,
    originalName = "",
    mimeType = "",
    deduplicateInDb = true,
    forceLocal = false,
  } = {}
) {
  const inspected = await validateAndInspectImage(buffer, type);

  // Normalize: auto-rotate EXIF, strip metadata, convert to sRGB
  const normalizedPngBuffer = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .toColorspace("srgb")
    .png()
    .toBuffer();

  const hash = crypto.createHash("sha256").update(normalizedPngBuffer).digest("hex").slice(0, 16);
  const existingSet = new Set((existingHashes || []).map((h) => String(h).trim().toLowerCase()));
  if (existingSet.has(hash)) {
    return {
      duplicate: true,
      hash,
      message: "Ảnh trùng",
      warnings: ["Ảnh trùng nội dung đã tồn tại trong sản phẩm."],
    };
  }

  const normalizedFocalPoint = {
    x: Number.isFinite(Number(focalPoint?.x)) ? Math.max(0, Math.min(100, Number(focalPoint.x))) : 50,
    y: Number.isFinite(Number(focalPoint?.y)) ? Math.max(0, Math.min(100, Number(focalPoint.y))) : 50,
  };

  const stats = await sharp(normalizedPngBuffer).stats();
  const dominantColor = rgbToHex(stats.dominant);

  const dbConnected = mongoose.connection.readyState === 1;
  const useCloudinary = !forceLocal && isCloudinaryConfigured();

  // Deduplicate against active Cloudinary MediaAsset in MongoDB when enabled
  if (useCloudinary && deduplicateInDb && dbConnected) {
    const existingAsset = await MediaAsset.findOne({
      hash,
      mediaGroup: inspected.type,
      storage: "cloudinary",
      status: "active",
    }).lean();

    if (existingAsset?.secure_url) {
      return {
        duplicate: false,
        deduplicated: true,
        url: existingAsset.secure_url,
        secure_url: existingAsset.secure_url,
        public_id: existingAsset.public_id,
        resource_type: existingAsset.resource_type || "image",
        folder: existingAsset.folder,
        format: existingAsset.format,
        bytes: existingAsset.bytes,
        storage: "cloudinary",
        assetId: existingAsset._id?.toString(),
        hash,
        width: existingAsset.width || inspected.width,
        height: existingAsset.height || inspected.height,
        aspectRatio: existingAsset.aspectRatio || inspected.aspectRatio,
        fit: existingAsset.fit || inspected.fit,
        dominantColor: existingAsset.dominantColor || dominantColor,
        blurUrl: existingAsset.blurUrl,
        focalPoint: normalizedFocalPoint,
        lowRes: inspected.lowRes,
        offRatio: inspected.offRatio,
        warnings: inspected.warnings,
        variants: Array.isArray(existingAsset.variants) ? existingAsset.variants : [],
      };
    }
  }

  if (useCloudinary) {
    const webpUploadBuffer = await sharp(normalizedPngBuffer)
      .resize({ width: 2048, withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();

    const cloudResult = await uploadBufferToCloudinary(webpUploadBuffer, {
      type: inspected.type,
      publicId: `${inspected.type}_${hash}`,
      resourceType: "image",
      overwrite: false,
      tags: ["404studio", inspected.type],
    });

    let savedAssetId = null;
    if (dbConnected) {
      const assetDoc = await MediaAsset.findOneAndUpdate(
        { public_id: cloudResult.public_id },
        {
          $set: {
            secure_url: cloudResult.url,
            public_id: cloudResult.public_id,
            resource_type: "image",
            folder: cloudResult.folder,
            mediaGroup: inspected.type,
            format: cloudResult.format || "webp",
            mimeType: mimeType || "image/webp",
            originalName: originalName || undefined,
            width: cloudResult.width || inspected.width,
            height: cloudResult.height || inspected.height,
            bytes: cloudResult.bytes || webpUploadBuffer.length,
            hash,
            aspectRatio: inspected.aspectRatio,
            fit: inspected.fit,
            dominantColor,
            blurUrl: cloudResult.blurUrl,
            focalPoint: normalizedFocalPoint,
            lowRes: inspected.lowRes,
            offRatio: inspected.offRatio,
            variants: cloudResult.variants,
            storage: "cloudinary",
            status: "active",
            uploadedBy: uploadedBy || null,
          },
        },
        { upsert: true, new: true }
      );
      savedAssetId = assetDoc?._id?.toString() || null;
    }

    return {
      duplicate: false,
      url: cloudResult.url,
      secure_url: cloudResult.url,
      public_id: cloudResult.public_id,
      resource_type: "image",
      folder: cloudResult.folder,
      format: cloudResult.format || "webp",
      bytes: cloudResult.bytes || webpUploadBuffer.length,
      storage: "cloudinary",
      assetId: savedAssetId,
      hash,
      width: cloudResult.width || inspected.width,
      height: cloudResult.height || inspected.height,
      aspectRatio: inspected.aspectRatio,
      fit: inspected.fit,
      dominantColor,
      blurUrl: cloudResult.blurUrl,
      focalPoint: normalizedFocalPoint,
      lowRes: inspected.lowRes,
      offRatio: inspected.offRatio,
      warnings: inspected.warnings,
      variants: cloudResult.variants,
    };
  }

  const blurBuf = await sharp(normalizedPngBuffer)
    .resize({ width: 16, withoutEnlargement: true })
    .blur(1.2)
    .webp({ quality: 45 })
    .toBuffer();
  const blurDataURL = `data:image/webp;base64,${blurBuf.toString("base64")}`;

  const subDir = inspected.rules.subDir || "media";
  const targetDir = path.join(uploadRoot, subDir);
  if (!fs.existsSync(targetDir)) {
    await fsp.mkdir(targetDir, { recursive: true });
  }

  const widthsToGenerate = RESPONSIVE_WIDTHS.filter((w) => w <= inspected.width);
  if (widthsToGenerate.length === 0) {
    widthsToGenerate.push(inspected.width);
  }

  const variants = [];
  for (const targetWidth of widthsToGenerate) {
    const webpResult = await sharp(normalizedPngBuffer)
      .resize({ width: targetWidth, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });

    const webpFilename = `${hash}-${targetWidth}.webp`;
    const webpPath = path.join(targetDir, webpFilename);
    if (!fs.existsSync(webpPath)) {
      await fsp.writeFile(webpPath, webpResult.data);
    }
    const webpRel = `/uploads/${subDir}/${webpFilename}`;
    variants.push({
      width: webpResult.info.width,
      height: webpResult.info.height,
      format: "webp",
      url: publicBaseUrl ? `${publicBaseUrl}${webpRel}` : webpRel,
      size: webpResult.data.length,
    });

    // Also save AVIF variant if significantly lighter (>=15% smaller than WebP)
    try {
      const avifResult = await sharp(normalizedPngBuffer)
        .resize({ width: targetWidth, withoutEnlargement: true })
        .avif({ quality: 52 })
        .toBuffer({ resolveWithObject: true });

      if (avifResult.data.length < webpResult.data.length * 0.85) {
        const avifFilename = `${hash}-${targetWidth}.avif`;
        const avifPath = path.join(targetDir, avifFilename);
        if (!fs.existsSync(avifPath)) {
          await fsp.writeFile(avifPath, avifResult.data);
        }
        const avifRel = `/uploads/${subDir}/${avifFilename}`;
        variants.push({
          width: avifResult.info.width,
          height: avifResult.info.height,
          format: "avif",
          url: publicBaseUrl ? `${publicBaseUrl}${avifRel}` : avifRel,
          size: avifResult.data.length,
        });
      }
    } catch {
      // AVIF encoding optional if libheif build lacks support
    }
  }

  const webpVariants = variants.filter((v) => v.format === "webp");
  const primaryVariant = webpVariants[webpVariants.length - 1] || variants[0];

  return {
    duplicate: false,
    url: primaryVariant.url,
    hash,
    width: inspected.width,
    height: inspected.height,
    aspectRatio: inspected.aspectRatio,
    fit: inspected.fit,
    dominantColor,
    blurDataURL,
    focalPoint: {
      x: Number.isFinite(Number(focalPoint?.x)) ? Math.max(0, Math.min(100, Number(focalPoint.x))) : 50,
      y: Number.isFinite(Number(focalPoint?.y)) ? Math.max(0, Math.min(100, Number(focalPoint.y))) : 50,
    },
    lowRes: inspected.lowRes,
    offRatio: inspected.offRatio,
    warnings: inspected.warnings,
    variants,
  };
}
