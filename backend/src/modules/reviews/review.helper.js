import sharp from "sharp";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import multer from "multer";

const MAX_IMAGE_PIXELS = 20_000_000;
const MAX_REVIEW_IMAGE_DIMENSION = 1600; // max 1600px longest edge

/**
 * Strips dangerous HTML tags and escapes special characters to prevent stored XSS
 */
export function sanitizeComment(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/<[^>]*>/g, "") // strip HTML tags
    .replace(/[<>'"&]/g, (char) => {
      switch (char) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "'":
          return "&#x27;";
        case '"':
          return "&quot;";
        case "&":
          return "&amp;";
        default:
          return char;
      }
    })
    .trim()
    .slice(0, 500); // Max 500 characters
}

/**
 * Formats a user's full name to a masked short name, e.g. "Minh Hoàng" -> "Minh H."
 * Ensures zero exposure of email or phone numbers.
 */
export function formatShortName(fullName, fallback = "Khách hàng") {
  if (!fullName || typeof fullName !== "string") return fallback;
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0];

  const firstWord = parts[0];
  const lastWord = parts[parts.length - 1];
  return `${firstWord} ${lastWord[0].toUpperCase()}.`;
}

/**
 * Sanitizes user object for public review responses (no email, no phone, masked name)
 */
export function sanitizeUserForPublic(userDoc) {
  if (!userDoc) {
    return { name: "Khách hàng", avatar: null };
  }
  return {
    _id: userDoc._id ? userDoc._id.toString() : null,
    name: formatShortName(userDoc.fullName),
    avatar: userDoc.avatar || userDoc.avatar_url || null,
  };
}

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export const reviewMulterUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 3, // max 3 files
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const isMimeValid = ALLOWED_MIME_TYPES.has(file.mimetype);
    const isExtValid = ALLOWED_EXTENSIONS.has(ext);

    if (isMimeValid && isExtValid) {
      return cb(null, true);
    }
    return cb(new Error("Chỉ chấp nhận file ảnh định dạng JPG, PNG hoặc WEBP"), false);
  },
});

import { processAndStoreImage } from "../uploads/imageProcessor.service.js";

/**
 * Validates via magic bytes (allows lowRes flag below 600px short edge),
 * auto-rotates EXIF, strips metadata, converts to sRGB, and saves WebP/AVIF variants.
 */
export async function processReviewImageBuffer(buffer) {
  const result = await processAndStoreImage(buffer, { type: "review" });
  return result.url;
}
