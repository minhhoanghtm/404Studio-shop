import crypto from "node:crypto";
import {
  getCloudinaryClient,
  getCloudinaryConfig,
  isCloudinaryConfigured,
} from "../../configs/cloudinary.config.js";

export const CLOUDINARY_ROOT_FOLDER = "404studio";

export const CLOUDINARY_FOLDER_MAP = {
  product: `${CLOUDINARY_ROOT_FOLDER}/products`,
  category: `${CLOUDINARY_ROOT_FOLDER}/categories`,
  banner: `${CLOUDINARY_ROOT_FOLDER}/banners`,
  hero: `${CLOUDINARY_ROOT_FOLDER}/banners`,
  blog: `${CLOUDINARY_ROOT_FOLDER}/blog`,
  journal: `${CLOUDINARY_ROOT_FOLDER}/blog`,
  avatar: `${CLOUDINARY_ROOT_FOLDER}/avatars`,
  review: `${CLOUDINARY_ROOT_FOLDER}/reviews`,
  ai: `${CLOUDINARY_ROOT_FOLDER}/ai/images`,
  ai_image: `${CLOUDINARY_ROOT_FOLDER}/ai/images`,
  ai_reference: `${CLOUDINARY_ROOT_FOLDER}/ai/references`,
  ai_video: `${CLOUDINARY_ROOT_FOLDER}/ai/videos`,
  video: `${CLOUDINARY_ROOT_FOLDER}/videos`,
  general: `${CLOUDINARY_ROOT_FOLDER}/media`,
};

export const RESPONSIVE_CLOUDINARY_WIDTHS = [400, 800, 1200, 1600];

export function resolveCloudinaryFolder(type = "general", env = process.env) {
  const key = String(type || "general").trim().toLowerCase();
  const productionFolder = CLOUDINARY_FOLDER_MAP[key] || CLOUDINARY_FOLDER_MAP.general;
  if (String(env.APP_ENV || "").trim().toLowerCase() !== "staging") {
    return productionFolder;
  }

  const stagingRoot = String(env.CLOUDINARY_FOLDER || "").trim();
  if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(stagingRoot) ||
      stagingRoot === CLOUDINARY_ROOT_FOLDER || stagingRoot.startsWith(`${CLOUDINARY_ROOT_FOLDER}/`)) {
    throw new Error("Staging requires a separate CLOUDINARY_FOLDER root.");
  }
  return `${stagingRoot}/${productionFolder.slice(CLOUDINARY_ROOT_FOLDER.length + 1)}`;
}

export function detectVideoMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // MP4 / MOV: ISO BMFF 'ftyp' at offset 4
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "qt  ") return "mov";
    return "mp4";
  }

  // WebM / Matroska: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "webm";
  }

  return null;
}

/**
 * Injects f_auto,q_auto (and optional width/crop/effect) into a Cloudinary delivery URL.
 * Leaves non-Cloudinary URLs untouched.
 */
export function buildOptimizedCloudinaryUrl(
  urlOrPublicId,
  { width, height, crop = "limit", quality = "auto", format = "auto", effect, resourceType = "image" } = {}
) {
  if (!urlOrPublicId || typeof urlOrPublicId !== "string") return "";

  const transforms = [`f_${format}`, `q_${quality}`];
  if (width) transforms.push(`w_${Math.round(width)}`);
  if (height) transforms.push(`h_${Math.round(height)}`);
  if (width || height) transforms.push(`c_${crop}`);
  if (effect) transforms.push(effect);
  const transformSegment = transforms.join(",");

  if (/^https?:\/\/res\.cloudinary\.com\//i.test(urlOrPublicId)) {
    const marker = `/${resourceType}/upload/`;
    const idx = urlOrPublicId.indexOf(marker);
    if (idx === -1) return urlOrPublicId;
    const prefix = urlOrPublicId.slice(0, idx + marker.length);
    const rest = urlOrPublicId.slice(idx + marker.length);
    // Avoid duplicating f_auto,q_auto if already present at the start
    if (/^(f_auto|q_auto|w_\d+|c_)/.test(rest)) {
      return `${prefix}${transformSegment}/${rest.replace(/^[^/]+\/(?=v\d+\/)/, "")}`;
    }
    return `${prefix}${transformSegment}/${rest}`;
  }

  const { cloudName } = getCloudinaryConfig();
  if (!cloudName) return urlOrPublicId;
  const cleanId = urlOrPublicId.replace(/^\/+/, "");
  return `https://res.cloudinary.com/${cloudName}/${resourceType}/upload/${transformSegment}/${cleanId}`;
}

export function buildCloudinaryResponsiveVariants(secureUrl, maxWidth = 1600) {
  if (!secureUrl || !/^https?:\/\/res\.cloudinary\.com\//i.test(secureUrl)) {
    return [];
  }
  const widths = RESPONSIVE_CLOUDINARY_WIDTHS.filter((w) => !maxWidth || w <= maxWidth);
  if (widths.length === 0 && maxWidth) {
    widths.push(maxWidth);
  }
  return widths.map((w) => ({
    width: w,
    format: "auto",
    url: buildOptimizedCloudinaryUrl(secureUrl, { width: w, crop: "limit" }),
  }));
}

export function buildCloudinaryBlurUrl(secureUrl) {
  if (!secureUrl || !/^https?:\/\/res\.cloudinary\.com\//i.test(secureUrl)) {
    return undefined;
  }
  return buildOptimizedCloudinaryUrl(secureUrl, {
    width: 24,
    crop: "limit",
    effect: "e_blur:1000",
  });
}

export async function uploadBufferToCloudinary(
  buffer,
  {
    type = "general",
    folder,
    publicId,
    resourceType = "image",
    tags = [],
    context = {},
    overwrite = false,
  } = {}
) {
  const client = getCloudinaryClient();
  if (!client) {
    const err = new Error("Cloudinary chưa được cấu hình trong biến môi trường.");
    err.code = "CLOUDINARY_NOT_CONFIGURED";
    throw err;
  }

  const resolvedFolder = resolveCloudinaryFolder(type);
  const targetFolder = folder || resolvedFolder;
  if (String(process.env.APP_ENV || "").trim().toLowerCase() === "staging") {
    const stagingRoot = String(process.env.CLOUDINARY_FOLDER || "").trim();
    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(targetFolder) ||
        (targetFolder !== resolvedFolder && !targetFolder.startsWith(`${stagingRoot}/`))) {
      throw new Error("Staging Cloudinary uploads must stay inside CLOUDINARY_FOLDER.");
    }
  }
  const hash = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const resolvedPublicId = publicId || `${type}_${hash}_${Date.now()}`;

  const uploadOptions = {
    folder: targetFolder,
    public_id: resolvedPublicId,
    resource_type: resourceType,
    overwrite,
    unique_filename: false,
    use_filename: false,
    tags: Array.isArray(tags) && tags.length > 0 ? tags : ["404studio", String(type || "general")],
    context,
  };

  const result = await new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(uploadOptions, (error, res) => {
      if (error) return reject(error);
      return resolve(res);
    });
    stream.end(buffer);
  });

  const optimizedUrl =
    resourceType === "image"
      ? buildOptimizedCloudinaryUrl(result.secure_url, { resourceType: "image" })
      : result.secure_url;

  const variants =
    resourceType === "image"
      ? buildCloudinaryResponsiveVariants(result.secure_url, result.width)
      : [];

  return {
    secure_url: result.secure_url,
    optimized_url: optimizedUrl,
    url: optimizedUrl,
    public_id: result.public_id,
    resource_type: result.resource_type || resourceType,
    folder: result.folder || targetFolder,
    format: result.format,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
    duration: result.duration,
    version: result.version,
    asset_id: result.asset_id,
    hash,
    variants,
    blurUrl: resourceType === "image" ? buildCloudinaryBlurUrl(result.secure_url) : undefined,
  };
}

export async function deleteFromCloudinary(publicId, { resourceType = "image" } = {}) {
  if (!publicId || !isCloudinaryConfigured()) {
    return { result: "skipped" };
  }
  const client = getCloudinaryClient();
  return client.uploader.destroy(publicId, {
    resource_type: resourceType,
    invalidate: true,
  });
}
