#!/usr/bin/env node
/**
 * Idempotent Image Audit Script
 * Usage:
 *   node scripts/audit-images.js          # dry-run audit + CSV report
 *   node scripts/audit-images.js --fix    # backfill missing imageMetadata in MongoDB
 *
 * Never deletes any image.
 */
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import { createRequire } from "module";

const require = createRequire(new URL("../backend/package.json", import.meta.url));
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const sharp = require("sharp");

dotenv.config({ path: path.resolve("backend/.env") });

const FIX_MODE = process.argv.includes("--fix");
const REPORT_PATH = path.resolve("reports/image-audit-report.csv");

function csvEscape(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function fetchImageBuffer(url) {
  if (!url || typeof url !== "string") {
    throw new Error("URL rỗng");
  }

  // Local /uploads/... path
  if (url.startsWith("/uploads/") || url.includes("/uploads/")) {
    const idx = url.indexOf("/uploads/");
    const rel = url.slice(idx + 1);
    const localPath = path.resolve("backend", rel);
    const rootPath = path.resolve(rel);
    const target = fs.existsSync(localPath) ? localPath : fs.existsSync(rootPath) ? rootPath : null;
    if (target) {
      return fsp.readFile(target);
    }
  }

  if (!/^https?:\/\//i.test(url)) {
    throw new Error("404_LOCAL_NOT_FOUND");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  } finally {
    clearTimeout(timer);
  }
}

async function inspectBuffer(buffer) {
  const normalized = await sharp(buffer, { limitInputPixels: 40_000_000 })
    .rotate()
    .toColorspace("srgb")
    .png()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = normalized.info;
  const aspectRatio = Number((width / height).toFixed(4));
  const hash = crypto.createHash("sha256").update(normalized.data).digest("hex").slice(0, 16);
  const stats = await sharp(normalized.data).stats();
  const { r = 26, g = 26, b = 23 } = stats.dominant || {};
  const dominantColor = `#${[r, g, b]
    .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0"))
    .join("")}`;

  const blurBuf = await sharp(normalized.data)
    .resize({ width: 16, withoutEnlargement: true })
    .blur(1.2)
    .webp({ quality: 45 })
    .toBuffer();

  return {
    hash,
    width,
    height,
    aspectRatio,
    fit: aspectRatio < 0.6 || aspectRatio > 1.0 ? "contain" : "cover",
    dominantColor,
    blurDataURL: `data:image/webp;base64,${blurBuf.toString("base64")}`,
    focalPoint: { x: 50, y: 50 },
    lowRes: width < 1000 || height < 1333,
    offRatio: aspectRatio < 0.6 || aspectRatio > 1.0,
  };
}

async function main() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGO_CONNECTIONSTRING;
  if (!mongoUri) {
    console.error("Thiếu MONGO_URI/MONGO_CONNECTIONSTRING trong backend/.env");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  const Product = (await import("../backend/src/modules/products/product.model.js")).default;

  const products = await Product.find({}).select("_id name displayProduct imageMetadata").lean();
  const rows = [];
  let totalImages = 0;
  let issueImages = 0;
  let fixedProducts = 0;

  for (const product of products) {
    const urls = Array.isArray(product.displayProduct) ? product.displayProduct : [];
    const existingMetaMap = new Map(
      (Array.isArray(product.imageMetadata) ? product.imageMetadata : []).map((m) => [m.url, m])
    );
    const seenHashes = new Set();
    const nextMetadata = [];
    let needsUpdate = false;

    for (const url of urls) {
      totalImages += 1;
      const issues = [];
      let meta = existingMetaMap.get(url);

      try {
        if (!meta || !meta.width || !meta.height || !meta.dominantColor || !meta.blurDataURL) {
          const buf = await fetchImageBuffer(url);
          const inspected = await inspectBuffer(buf);
          meta = { url, ...inspected, variants: meta?.variants || [] };
          needsUpdate = true;
        }

        if (meta.width < 1000 || meta.height < 1333) {
          issues.push(`qua_nho_${meta.width}x${meta.height}`);
        }
        if (meta.aspectRatio < 0.6 || meta.aspectRatio > 1.0) {
          issues.push(`ti_le_lech_${meta.aspectRatio}`);
        }
        if (meta.hash) {
          if (seenHashes.has(meta.hash)) {
            issues.push("anh_trung");
          } else {
            seenHashes.add(meta.hash);
          }
        }
        nextMetadata.push(meta);
      } catch (err) {
        issues.push(`link_loi_${err.message}`);
        if (meta) nextMetadata.push(meta);
      }

      if (issues.length > 0) {
        issueImages += 1;
        rows.push([
          String(product._id),
          product.name || "",
          url,
          issues.join("; "),
        ]);
      }
    }

    if (FIX_MODE && needsUpdate && nextMetadata.length > 0) {
      await Product.updateOne({ _id: product._id }, { $set: { imageMetadata: nextMetadata } });
      fixedProducts += 1;
    }
  }

  await fsp.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  const csvLines = [
    "productId,productName,url,issues",
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ];
  await fsp.writeFile(REPORT_PATH, csvLines.join("\n"), "utf8");

  console.log(
    JSON.stringify(
      {
        fixMode: FIX_MODE,
        totalProducts: products.length,
        totalImages,
        issueImages,
        fixedProducts,
        reportPath: REPORT_PATH,
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
