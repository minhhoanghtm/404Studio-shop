import uploadService from "./upload.service.js";
import { normalizeUploadType, UPLOAD_RULES } from "./imageProcessor.service.js";

function parseExistingHashes(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Fallback to comma-separated string
  }
  return String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseFocalPoint(raw) {
  if (!raw) return { x: 50, y: 50 };
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return { x: 50, y: 50 };
  }
}

export const uploadSingleImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Không tìm thấy file ảnh để tải lên.",
      });
    }

    const type = normalizeUploadType(req.body?.type || req.query?.type || "general");
    const existingHashes = parseExistingHashes(req.body?.existingHashes || req.query?.existingHashes);
    const focalPoint = parseFocalPoint(req.body?.focalPoint);
    const baseUrl = uploadService.getBaseUrl(req);

    const result = await uploadService.processImage(req.file.buffer, {
      type,
      existingHashes,
      focalPoint,
      publicBaseUrl: baseUrl,
    });

    if (result.duplicate) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        hash: result.hash,
        message: "Ảnh trùng",
        warnings: result.warnings,
      });
    }

    return res.json({
      success: true,
      url: result.url,
      data: result,
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Không thể xử lý ảnh tải lên.",
    });
  }
};

export const uploadBatchImages = async (req, res) => {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Không tìm thấy file ảnh để tải lên.",
      });
    }

    const type = normalizeUploadType(req.body?.type || req.query?.type || "product");
    const rules = UPLOAD_RULES[type] || UPLOAD_RULES.general;
    if (files.length > rules.maxFiles) {
      return res.status(400).json({
        success: false,
        message: `Tối đa ${rules.maxFiles} ảnh cho loại ${type}.`,
      });
    }

    const existingHashes = parseExistingHashes(req.body?.existingHashes);
    const baseUrl = uploadService.getBaseUrl(req);
    const uploaded = [];
    const errors = [];

    for (const file of files) {
      try {
        const result = await uploadService.processImage(file.buffer, {
          type,
          existingHashes,
          publicBaseUrl: baseUrl,
        });
        if (result.duplicate) {
          errors.push({ filename: file.originalname, message: "Ảnh trùng", duplicate: true });
        } else {
          existingHashes.push(result.hash);
          uploaded.push({ filename: file.originalname, ...result });
        }
      } catch (err) {
        errors.push({ filename: file.originalname, message: err.message });
      }
    }

    return res.status(uploaded.length > 0 ? 200 : 400).json({
      success: uploaded.length > 0,
      data: { uploaded, errors },
      uploaded,
      errors,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Không thể xử lý danh sách ảnh tải lên.",
    });
  }
};
