import fs from "node:fs/promises";
import path from "node:path";

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");

const EXT_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

function inferMimeType(filePathOrUrl, headerType = "") {
  const cleanHeader = String(headerType || "").split(";")[0].trim().toLowerCase();
  if (cleanHeader.startsWith("image/")) return cleanHeader;
  const ext = path.extname(String(filePathOrUrl || "").split("?")[0]).toLowerCase();
  return EXT_MIME[ext] || "image/jpeg";
}

function extractUploadsRelativePath(rawUrl) {
  const str = String(rawUrl || "").trim();
  if (!str) return null;
  let pathname = str;
  if (/^https?:\/\//i.test(str)) {
    try {
      pathname = new URL(str).pathname;
    } catch {
      return null;
    }
  }
  const normalized = pathname.replace(/\\/g, "/");
  if (!normalized.startsWith("/uploads/")) return null;
  const rel = normalized.slice("/uploads/".length);
  if (!rel || rel.includes("..")) return null;
  return rel;
}

export async function resolveVisionImages(imageUrls = []) {
  const resolved = [];
  for (const rawUrl of imageUrls) {
    const str = String(rawUrl || "").trim();
    if (!str) continue;

    // 1. Already a data URL
    const dataMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(str);
    if (dataMatch) {
      resolved.push({
        mimeType: dataMatch[1],
        base64: dataMatch[2],
        dataUrl: str,
      });
      continue;
    }

    // 2. Local /uploads/... path (direct or localhost/domain URL)
    const relUpload = extractUploadsRelativePath(str);
    if (relUpload) {
      try {
        const targetPath = path.resolve(UPLOADS_ROOT, relUpload);
        if (targetPath.startsWith(UPLOADS_ROOT + path.sep)) {
          const buf = await fs.readFile(targetPath);
          const mimeType = inferMimeType(targetPath);
          const base64 = buf.toString("base64");
          resolved.push({
            mimeType,
            base64,
            dataUrl: `data:${mimeType};base64,${base64}`,
          });
          continue;
        }
      } catch {
        // Fall through to remote fetch if local file is missing
      }
    }

    // 3. Remote http(s) URL
    if (/^https?:\/\//i.test(str)) {
      try {
        const response = await fetch(str, { signal: AbortSignal.timeout(15000) });
        if (response.ok) {
          const arrayBuf = await response.arrayBuffer();
          const mimeType = inferMimeType(str, response.headers.get("content-type"));
          const base64 = Buffer.from(arrayBuf).toString("base64");
          resolved.push({
            mimeType,
            base64,
            dataUrl: `data:${mimeType};base64,${base64}`,
          });
          continue;
        }
      } catch {
        // Fallback to passing original URL
      }
      resolved.push({ mimeType: "image/jpeg", base64: null, dataUrl: str });
    }
  }
  return resolved;
}
