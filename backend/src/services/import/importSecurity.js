import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import AdmZip from "adm-zip";
import { validateAndInspectImage, processAndStoreImage } from "../../modules/uploads/imageProcessor.service.js";

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_IMPORT_ROWS = 1000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 5;

/**
 * Magic-bytes check for OOXML (.xlsx) and .zip files (PK\x03\x04 or empty PK\x05\x06)
 */
export function hasZipMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06))
  );
}

/**
 * Neutralize spreadsheet formula injection when storing/exporting text cells.
 */
export function neutralizeFormula(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Strip unsafe HTML / XSS payloads from text fields.
 */
export function sanitizePlainText(value) {
  if (value === null || value === undefined) return "";
  const str = String(value)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .trim();
  return neutralizeFormula(str);
}

/**
 * Normalize sheet/column header for accent-insensitive, case-insensitive matching.
 */
export function normalizeHeaderKey(raw = "") {
  return String(raw)
    .replace(/\*+$/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) return true;
    if (lower.startsWith("::ffff:")) return isPrivateIp(lower.slice(7));
    return false;
  }
  return true;
}

export async function assertSsrfSafeHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw new Error("URL ảnh không hợp lệ");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Chỉ hỗ trợ URL ảnh HTTPS (chặn HTTP/nội bộ)");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("URL ảnh trỏ về địa chỉ nội bộ bị chặn (SSRF)");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("URL ảnh IP nội bộ bị chặn (SSRF)");
    return parsed.toString();
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error("Tên miền ảnh phân giải về IP nội bộ bị chặn (SSRF)");
  }
  return parsed.toString();
}

export async function downloadSafeImage(rawUrl) {
  let currentUrl = await assertSsrfSafeHttpsUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(currentUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "AtelierVerite-Importer/1.0" },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error("Redirect ảnh không có Location");
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSsrfSafeHttpsUrl(nextUrl);
      continue;
    }

    if (!res.ok) {
      throw new Error(`Không tải được ảnh (HTTP ${res.status})`);
    }

    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      throw new Error("Ảnh vượt quá giới hạn 10MB");
    }

    const arrBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrBuf);
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error("Ảnh vượt quá giới hạn 10MB");
    }
    return buffer;
  }

  throw new Error(`Quá ${MAX_REDIRECTS} lần chuyển hướng khi tải ảnh`);
}

export function extractZipImages(zipBuffer) {
  if (!zipBuffer) return new Map();
  if (!hasZipMagicBytes(zipBuffer)) {
    throw new Error("File ZIP ảnh không đúng định dạng ZIP");
  }
  if (zipBuffer.length > MAX_IMPORT_FILE_BYTES * 5) {
    throw new Error("File ZIP ảnh vượt quá 50MB");
  }
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  if (entries.length > 300) {
    throw new Error("File ZIP chứa quá 300 tệp");
  }
  const map = new Map();
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const safeName = pathBasenameSafe(entry.entryName);
    if (!safeName) continue;
    const data = entry.getData();
    if (data.length > MAX_IMAGE_BYTES) continue;
    map.set(safeName.toLowerCase(), data);
    map.set(entry.entryName.replace(/\\/g, "/").toLowerCase(), data);
  }
  return map;
}

function pathBasenameSafe(entryName) {
  const clean = String(entryName || "").replace(/\\/g, "/");
  if (clean.includes("..")) return "";
  const parts = clean.split("/").filter(Boolean);
  return parts[parts.length - 1] || "";
}

/**
 * Run image buffer through the existing sharp + magic-bytes upload pipeline.
 */
export async function processImportedImageBuffer(buffer) {
  const stored = await processAndStoreImage(buffer, {
    type: "product",
  });
  return {
    url: stored.url,
    variants: stored.variants || [],
    blurDataURL: stored.blurDataURL || "",
    dominantColor: stored.dominantColor || "",
    lowRes: Boolean(stored.lowRes),
    offRatio: Boolean(stored.offRatio),
    fit: stored.fit || (stored.lowRes || stored.offRatio ? "contain" : "cover"),
    hash: stored.hash || crypto.createHash("sha1").update(buffer).digest("hex"),
    warnings: stored.warnings || [],
  };
}
