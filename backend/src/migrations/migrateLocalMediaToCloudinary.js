import "../configs/env.bootstrap.js";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { assertCloudinaryConfigured } from "../configs/cloudinary.config.js";
import { uploadBufferToCloudinary } from "../modules/uploads/cloudinary.service.js";
import MediaAsset, { isBase64MediaString } from "../modules/uploads/mediaAsset.model.js";

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");

function isLocalUploadUrl(val) {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (trimmed.startsWith("/uploads/")) return true;
  if (/^https?:\/\/[^/]+\/uploads\//i.test(trimmed)) return true;
  return false;
}

function resolveLocalFileFromUrl(url) {
  let pathname = String(url || "").trim();
  if (/^https?:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return null;
    }
  }
  pathname = decodeURIComponent(pathname).replace(/\\/g, "/");
  if (!pathname.startsWith("/uploads/")) return null;
  const relative = pathname.replace(/^\/uploads\//, "");
  const resolved = path.resolve(UPLOADS_ROOT, relative);
  if (!resolved.startsWith(`${UPLOADS_ROOT}${path.sep}`)) return null;
  return resolved;
}

function decodeBase64DataUrl(dataUrl) {
  const match = String(dataUrl || "").match(/^data:(image|video)\/[a-zA-Z0-9+.-]+;base64,(.+)$/i);
  if (!match) return null;
  return {
    resourceType: match[1].toLowerCase() === "video" ? "video" : "image",
    buffer: Buffer.from(match[2], "base64"),
  };
}

const TARGETS = [
  { collection: "products", mediaGroup: "product", fields: ["image_url", "images", "imageMetadata", "variants"] },
  { collection: "categories", mediaGroup: "category", fields: ["image"] },
  { collection: "banners", mediaGroup: "banner", fields: ["imageUrl", "mobileImageUrl"] },
  { collection: "editorials", mediaGroup: "blog", fields: ["heroImage", "coverImage", "sections"] },
  { collection: "users", mediaGroup: "avatar", fields: ["avatar_url", "avatar"] },
  { collection: "reviews", mediaGroup: "review", fields: ["images"] },
  { collection: "campaigns", mediaGroup: "banner", fields: ["bannerImage", "heroImage", "image"] },
  { collection: "adminimagejobs", mediaGroup: "ai_image", fields: ["generatedAssets", "outputUrl", "referenceImageUrl"] },
  { collection: "adminvideojobs", mediaGroup: "ai_video", fields: ["outputUrl"] },
];

async function migrateValue(val, mediaGroup, { execute, cache, stats }) {
  if (!val) return { value: val, changed: false };

    if (typeof val === "string") {
    const trimmed = val.trim();
    if (/^https?:\/\/res\.cloudinary\.com\//i.test(trimmed)) {
      stats.alreadyCloudinary += 1;
      return { value: val, changed: false };
    }
    const isLocal = isLocalUploadUrl(trimmed);
    const isB64 = isBase64MediaString(trimmed);
    if (!isLocal && !isB64) {
      return { value: val, changed: false };
    }

    stats.candidates += 1;
    if (isLocal) stats.localImages += 1;
    if (isB64) stats.base64Images += 1;

    if (cache.has(trimmed)) {
      stats.reusedFromCache += 1;
      stats.duplicateFilesCount += 1;
      return { value: cache.get(trimmed), changed: true };
    }

    if (!execute) {
      if (isLocal) {
        const localPath = resolveLocalFileFromUrl(trimmed);
        if (!localPath || !fs.existsSync(localPath)) {
          stats.missingFiles.push(trimmed);
          stats.missingFilesCount += 1;
          return { value: val, changed: false };
        }
      }
      cache.set(trimmed, trimmed);
      stats.expectedUploads += 1;
      return { value: val, changed: false };
    }

    let buffer = null;
    let resourceType = mediaGroup === "ai_video" ? "video" : "image";

    if (isLocal) {
      const localPath = resolveLocalFileFromUrl(trimmed);
      if (!localPath || !fs.existsSync(localPath)) {
        stats.missingFiles.push(trimmed);
        return { value: val, changed: false };
      }
      buffer = await fsp.readFile(localPath);
      if (/\.(mp4|mov|webm)$/i.test(localPath)) {
        resourceType = "video";
      }
    } else if (isB64) {
      const decoded = decodeBase64DataUrl(trimmed);
      if (!decoded || !decoded.buffer.length) {
        stats.errors.push({ url: "base64", message: "Invalid Base64 payload" });
        return { value: val, changed: false };
      }
      buffer = decoded.buffer;
      resourceType = decoded.resourceType;
    }

    const uploaded = await uploadBufferToCloudinary(buffer, {
      type: mediaGroup,
      resourceType,
      tags: ["404studio", "migrated", mediaGroup],
    });

    await MediaAsset.findOneAndUpdate(
      { public_id: uploaded.public_id },
      {
        $set: {
          secure_url: uploaded.url,
          public_id: uploaded.public_id,
          resource_type: uploaded.resource_type,
          folder: uploaded.folder,
          mediaGroup,
          format: uploaded.format,
          width: uploaded.width,
          height: uploaded.height,
          bytes: uploaded.bytes,
          hash: uploaded.hash,
          variants: uploaded.variants || [],
          blurUrl: uploaded.blurUrl,
          storage: "cloudinary",
          status: "active",
          metadata: { migratedFrom: isLocal ? trimmed : "base64" },
        },
      },
      { upsert: true }
    );

    cache.set(trimmed, uploaded.url);
    stats.migrated += 1;
    return { value: uploaded.url, changed: true };
  }

  if (Array.isArray(val)) {
    let anyChanged = false;
    const nextArr = [];
    for (const item of val) {
      const res = await migrateValue(item, mediaGroup, { execute, cache, stats });
      if (res.changed) anyChanged = true;
      nextArr.push(res.value);
    }
    return { value: nextArr, changed: anyChanged };
  }

  if (typeof val === "object") {
    let anyChanged = false;
    const nextObj = { ...val };
    for (const key of Object.keys(nextObj)) {
      if (["_id", "id", "createdAt", "updatedAt"].includes(key)) continue;
      const res = await migrateValue(nextObj[key], mediaGroup, { execute, cache, stats });
      if (res.changed) {
        anyChanged = true;
        nextObj[key] = res.value;
      }
    }
    return { value: nextObj, changed: anyChanged };
  }

  return { value: val, changed: false };
}

export async function runMediaMigration({ execute = false } = {}) {
  if (execute) {
    assertCloudinaryConfigured();
  }

  const mongoUri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("Thiếu MONGO_CONNECTIONSTRING hoặc MONGO_URI.");
  }

  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  const cache = new Map();
  const stats = {
    mode: execute ? "execute" : "dry-run",
    localImages: 0,
    base64Images: 0,
    alreadyCloudinary: 0,
    missingFilesCount: 0,
    duplicateFilesCount: 0,
    expectedUploads: 0,
    candidates: 0,
    migrated: 0,
    reusedFromCache: 0,
    updatedDocs: 0,
    missingFiles: [],
    errors: [],
    collections: {},
  };

  try {
    for (const target of TARGETS) {
      const exists = await db.listCollections({ name: target.collection }).hasNext();
      if (!exists) continue;

      const col = db.collection(target.collection);
      const docs = await col.find({}).toArray();
      let colUpdated = 0;

      for (const doc of docs) {
        const updateSet = {};
        for (const field of target.fields) {
          if (doc[field] === undefined) continue;
          const res = await migrateValue(doc[field], target.mediaGroup, { execute, cache, stats });
          if (res.changed) {
            updateSet[field] = res.value;
          }
        }
        if (execute && Object.keys(updateSet).length > 0) {
          await col.updateOne({ _id: doc._id }, { $set: updateSet });
          colUpdated += 1;
          stats.updatedDocs += 1;
        }
      }

      stats.collections[target.collection] = { scanned: docs.length, updated: colUpdated };
    }

    const reportPath = path.resolve(process.cwd(), "tmp", "cloudinary-migration-report.json");
    await fsp.mkdir(path.dirname(reportPath), { recursive: true });
    await fsp.writeFile(reportPath, JSON.stringify(stats, null, 2), "utf8");
    return stats;
  } finally {
    await mongoose.disconnect();
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isCli) {
  const execute = process.argv.includes("--execute");
  runMediaMigration({ execute })
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
      console.log(
        execute
          ? "Migration completed. Local files in backend/uploads were NOT deleted; verify references before manual cleanup."
          : "Dry-run completed. Re-run with --execute after setting CLOUDINARY_* env vars."
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err.message);
      process.exit(1);
    });
}
