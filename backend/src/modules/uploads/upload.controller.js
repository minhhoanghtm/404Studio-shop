import uploadService from "./upload.service.js";
import { normalizeUploadType, UPLOAD_RULES } from "./imageProcessor.service.js";
import { checkCloudinaryHealth } from "../../configs/cloudinary.config.js";

const ADMIN_ONLY_UPLOAD_TYPES = new Set([
  "product",
  "banner",
  "category",
  "blog",
  "ai",
  "ai_image",
  "ai_video",
  "video",
  "general",
]);

function isStaffOrAdminUser(user) {
  const role = String(user?.role || "").toLowerCase();
  return role === "admin" || role === "staff" || role === "super_admin";
}

function assertUploadTypePermission(req, type) {
  if (ADMIN_ONLY_UPLOAD_TYPES.has(type) && !isStaffOrAdminUser(req.user)) {
    const err = new Error("Chỉ quản trị viên hoặc nhân viên mới được phép tải lên loại media này.");
    err.statusCode = 403;
    throw err;
  }
}

export const uploadHealthController = async (_req, res) => {
  const health = await checkCloudinaryHealth();
  const statusCode = health.status === "error" ? 503 : 200;
  return res.status(statusCode).json({
    success: health.status !== "error",
    data: health,
  });
};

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
    assertUploadTypePermission(req, type);

    const existingHashes = parseExistingHashes(req.body?.existingHashes || req.query?.existingHashes);
    const focalPoint = parseFocalPoint(req.body?.focalPoint);
    const baseUrl = uploadService.getBaseUrl(req);

    const result = await uploadService.processImage(req.file.buffer, {
      type,
      existingHashes,
      focalPoint,
      publicBaseUrl: baseUrl,
      uploadedBy: req.user?.userId || req.user?._id || null,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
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
      secure_url: result.secure_url || result.url,
      public_id: result.public_id || null,
      data: result,
      ...result,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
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
    assertUploadTypePermission(req, type);

    const rules = UPLOAD_RULES[type] || UPLOAD_RULES.general;
    if (files.length > rules.maxFiles) {
      return res.status(400).json({
        success: false,
        message: `Tối đa ${rules.maxFiles} ảnh cho loại ${type}.`,
      });
    }

    const existingHashes = parseExistingHashes(req.body?.existingHashes);
    const baseUrl = uploadService.getBaseUrl(req);
    const uploadedBy = req.user?.userId || req.user?._id || null;
    const uploaded = [];
    const errors = [];

    for (const file of files) {
      try {
        const result = await uploadService.processImage(file.buffer, {
          type,
          existingHashes,
          publicBaseUrl: baseUrl,
          uploadedBy,
          originalName: file.originalname,
          mimeType: file.mimetype,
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
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || "Không thể xử lý danh sách ảnh tải lên.",
    });
  }
};

export const uploadVideoController = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Không tìm thấy file video để tải lên.",
      });
    }

    const rawType = String(req.body?.type || req.query?.type || "video").trim().toLowerCase();
    const type = rawType === "ai_video" ? "ai_video" : "video";
    assertUploadTypePermission(req, type);

    const result = await uploadService.processVideo(req.file.buffer, {
      type,
      uploadedBy: req.user?.userId || req.user?._id || null,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      publicBaseUrl: uploadService.getBaseUrl(req),
    });

    return res.json({
      success: true,
      url: result.url,
      secure_url: result.secure_url,
      public_id: result.public_id || null,
      data: result,
      ...result,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || "Không thể xử lý video tải lên.",
    });
  }
};

export const listMediaAssetsController = async (req, res) => {
  try {
    const result = await uploadService.listMediaAssets({
      page: req.query.page,
      limit: req.query.limit,
      mediaGroup: req.query.mediaGroup,
      status: req.query.status || "active",
      resourceType: req.query.resourceType,
    });
    return res.json({ success: true, data: result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const findUnusedMediaAssetsController = async (req, res) => {
  try {
    const orphans = await uploadService.findUnusedMediaAssets({
      olderThanMinutes: req.query.olderThanMinutes ?? 60,
      limit: req.query.limit ?? 100,
    });
    return res.json({
      success: true,
      data: { count: orphans.length, items: orphans },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteMediaAssetController = async (req, res) => {
  try {
    const deleted = await uploadService.deleteMediaAsset(req.params.id);
    return res.json({
      success: true,
      message: "Đã xóa media thành công.",
      data: deleted,
    });
  } catch (error) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || "Không thể xóa media.",
    });
  }
};

export const cleanupUnusedMediaController = async (req, res) => {
  try {
    const orphans = await uploadService.findUnusedMediaAssets({
      olderThanMinutes: req.body?.olderThanMinutes ?? 60,
      limit: req.body?.limit ?? 50,
    });
    const deleted = [];
    const errors = [];
    for (const item of orphans) {
      try {
        await uploadService.deleteMediaAsset(item._id);
        deleted.push(item._id);
      } catch (err) {
        errors.push({ id: item._id, message: err.message });
      }
    }
    return res.json({
      success: true,
      data: {
        scanned: orphans.length,
        deletedCount: deleted.length,
        deleted,
        errors,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
