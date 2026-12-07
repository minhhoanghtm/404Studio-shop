import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import { processAndStoreImage } from "./imageProcessor.service.js";
import {
  deleteFromCloudinary,
  detectVideoMagicBytes,
  uploadBufferToCloudinary,
} from "./cloudinary.service.js";
import { isCloudinaryConfigured } from "../../configs/cloudinary.config.js";
import MediaAsset from "./mediaAsset.model.js";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function extractCloudinaryPublicIdFromUrl(url) {
  if (!url || typeof url !== "string") return null;
  const match = url.match(/\/(?:image|video|raw)\/upload\/(?:[^/]+\/)*v\d+\/(.+?)(?:\.[a-z0-9]+)?$/i);
  return match ? match[1] : null;
}

function collectUrlsFromValue(val, outSet) {
  if (!val) return;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed) {
      outSet.add(trimmed);
      const pid = extractCloudinaryPublicIdFromUrl(trimmed);
      if (pid) outSet.add(pid);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) collectUrlsFromValue(item, outSet);
    return;
  }
  if (typeof val === "object") {
    for (const key of ["url", "secure_url", "image", "imageUrl", "image_url", "avatar_url", "outputUrl", "public_id"]) {
      if (val[key]) collectUrlsFromValue(val[key], outSet);
    }
  }
}

class UploadService {
  getBaseUrl(req) {
    if (!req) return "";
    return `${req.protocol}://${req.get("host")}`;
  }

  getFileUrl(req, filename) {
    const baseUrl = this.getBaseUrl(req);
    return `${baseUrl}/uploads/${filename}`;
  }

  async processImage(buffer, options = {}) {
    return processAndStoreImage(buffer, {
      ...options,
      uploadRoot: path.resolve("uploads"),
    });
  }

  async processVideo(
    buffer,
    {
      type = "video",
      uploadedBy = null,
      originalName = "",
      mimeType = "video/mp4",
      publicBaseUrl = "",
      forceLocal = false,
    } = {}
  ) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new Error("File video rỗng hoặc không đọc được.");
    }
    if (buffer.length > MAX_VIDEO_BYTES) {
      throw new Error("Dung lượng video vượt quá giới hạn tối đa 50MB.");
    }

    const format = detectVideoMagicBytes(buffer);
    if (!format) {
      throw new Error("Định dạng video không hợp lệ. Chỉ chấp nhận MP4, MOV hoặc WebM.");
    }

    const mediaGroup = type === "ai_video" ? "ai_video" : "video";
    const hash = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
    const dbConnected = mongoose.connection.readyState === 1;
    const useCloudinary = !forceLocal && isCloudinaryConfigured();

    if (useCloudinary && dbConnected) {
      const existing = await MediaAsset.findOne({
        hash,
        resource_type: "video",
        storage: "cloudinary",
        status: "active",
      }).lean();

      if (existing?.secure_url) {
        return {
          duplicate: false,
          deduplicated: true,
          url: existing.secure_url,
          secure_url: existing.secure_url,
          public_id: existing.public_id,
          resource_type: "video",
          folder: existing.folder,
          format: existing.format || format,
          bytes: existing.bytes || buffer.length,
          duration: existing.duration,
          storage: "cloudinary",
          assetId: existing._id?.toString(),
          hash,
        };
      }
    }

    if (useCloudinary) {
      const cloudResult = await uploadBufferToCloudinary(buffer, {
        type: mediaGroup,
        publicId: `${mediaGroup}_${hash}`,
        resourceType: "video",
        overwrite: false,
        tags: ["404studio", mediaGroup, "video"],
      });

      let savedAssetId = null;
      if (dbConnected) {
        const assetDoc = await MediaAsset.findOneAndUpdate(
          { public_id: cloudResult.public_id },
          {
            $set: {
              secure_url: cloudResult.secure_url,
              public_id: cloudResult.public_id,
              resource_type: "video",
              folder: cloudResult.folder,
              mediaGroup,
              format: cloudResult.format || format,
              mimeType: mimeType || `video/${format}`,
              originalName: originalName || undefined,
              width: cloudResult.width,
              height: cloudResult.height,
              bytes: cloudResult.bytes || buffer.length,
              duration: cloudResult.duration,
              hash,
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
        url: cloudResult.secure_url,
        secure_url: cloudResult.secure_url,
        public_id: cloudResult.public_id,
        resource_type: "video",
        folder: cloudResult.folder,
        format: cloudResult.format || format,
        bytes: cloudResult.bytes || buffer.length,
        duration: cloudResult.duration,
        storage: "cloudinary",
        assetId: savedAssetId,
        hash,
      };
    }

    const videoDir = path.resolve("uploads", "videos");
    if (!fs.existsSync(videoDir)) {
      await fsp.mkdir(videoDir, { recursive: true });
    }
    const filename = `${hash}.${format}`;
    const filePath = path.join(videoDir, filename);
    if (!fs.existsSync(filePath)) {
      await fsp.writeFile(filePath, buffer);
    }
    const relUrl = `/uploads/videos/${filename}`;
    const url = publicBaseUrl ? `${publicBaseUrl}${relUrl}` : relUrl;

    return {
      duplicate: false,
      url,
      secure_url: url,
      resource_type: "video",
      folder: "uploads/videos",
      format,
      bytes: buffer.length,
      storage: "local",
      hash,
    };
  }

  async listMediaAssets({ page = 1, limit = 30, mediaGroup, status = "active", resourceType } = {}) {
    const query = {};
    if (mediaGroup) query.mediaGroup = mediaGroup;
    if (status) query.status = status;
    if (resourceType) query.resource_type = resourceType;

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      MediaAsset.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      MediaAsset.countDocuments(query),
    ]);

    return {
      items,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async collectReferencedMediaRefs() {
    const refs = new Set();
    const db = mongoose.connection.db;
    if (!db) return refs;

    const collections = [
      { name: "products", fields: ["image_url", "images", "imageMetadata", "variants"] },
      { name: "categories", fields: ["image"] },
      { name: "banners", fields: ["imageUrl"] },
      { name: "editorials", fields: ["image", "gallery"] },
      { name: "users", fields: ["avatar_url", "avatar"] },
      { name: "reviews", fields: ["images"] },
      { name: "campaigns", fields: ["bannerImage", "heroImage", "image"] },
      { name: "pages", fields: ["sections", "ogImage"] },
      { name: "pagesections", fields: ["data", "blocks"] },
      { name: "admindesignprojects", fields: ["thumbnailUrl", "layers", "backgroundUrl"] },
      { name: "adminimagejobs", fields: ["generatedAssets", "outputUrl", "referenceImageUrl"] },
      { name: "adminvideojobs", fields: ["outputUrl", "requestParams"] },
    ];

    for (const col of collections) {
      try {
        const exists = await db.listCollections({ name: col.name }).hasNext();
        if (!exists) continue;
        const projection = col.fields.reduce((acc, f) => ({ ...acc, [f]: 1 }), {});
        const docs = await db.collection(col.name).find({}, { projection }).toArray();
        for (const doc of docs) {
          for (const field of col.fields) {
            collectUrlsFromValue(doc[field], refs);
          }
        }
      } catch {
        // Skip inaccessible collections safely
      }
    }

    return refs;
  }

  async findUnusedMediaAssets({ olderThanMinutes = 60, limit = 100 } = {}) {
    const cutoff = new Date(Date.now() - Math.max(0, Number(olderThanMinutes) || 0) * 60 * 1000);
    const activeAssets = await MediaAsset.find({
      status: "active",
      createdAt: { $lte: cutoff },
    })
      .sort({ createdAt: 1 })
      .limit(Math.min(500, Math.max(1, Number(limit) || 100)))
      .lean();

    const refs = await this.collectReferencedMediaRefs();
    return activeAssets.filter((asset) => {
      const urlMatch = asset.secure_url && refs.has(asset.secure_url);
      const idMatch = asset.public_id && refs.has(asset.public_id);
      return !urlMatch && !idMatch;
    });
  }

  async deleteMediaAsset(assetId) {
    const asset = await MediaAsset.findById(assetId);
    if (!asset) {
      const err = new Error("Không tìm thấy media asset.");
      err.statusCode = 404;
      throw err;
    }

    if (asset.storage === "cloudinary" && asset.public_id) {
      await deleteFromCloudinary(asset.public_id, {
        resourceType: asset.resource_type || "image",
      });
    }

    asset.status = "deleted";
    await asset.save();
    return asset;
  }
}

export default new UploadService();
