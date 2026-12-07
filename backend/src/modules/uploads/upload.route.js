import express from "express";
import multer from "multer";
import {
  cleanupUnusedMediaController,
  deleteMediaAssetController,
  findUnusedMediaAssetsController,
  listMediaAssetsController,
  uploadBatchImages,
  uploadHealthController,
  uploadSingleImage,
  uploadVideoController,
} from "./upload.controller.js";
import { adminOnly, protectedRoute, staffOrAdmin } from "../../middlewares/auth.middleware.js";
import { uploadLimiter } from "../../middlewares/rateLimiter.middleware.js";
import { MAX_VIDEO_BYTES } from "./upload.service.js";

const router = express.Router();

// Allow up to 8MB into memory so magic-bytes validation in imageProcessor can inspect the actual payload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 12,
  },
});

const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_VIDEO_BYTES,
    files: 1,
  },
});

const handleUploadError = (err, res, next) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "Dung lượng file vượt quá giới hạn tối đa cho phép.",
      });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        success: false,
        message: "Số lượng file tải lên vượt quá giới hạn tối đa.",
      });
    }
    return res.status(400).json({
      success: false,
      message: `Lỗi tải file: ${err.message}`,
    });
  }
  return res.status(400).json({
    success: false,
    message: err.message || "File không hợp lệ.",
  });
};

const handleSingleUpload = (req, res, next) => {
  upload.single("image")(req, res, (err) => handleUploadError(err, res, next));
};

const handleBatchUpload = (req, res, next) => {
  upload.array("images", 12)(req, res, (err) => handleUploadError(err, res, next));
};

const handleVideoUpload = (req, res, next) => {
  uploadVideo.single("video")(req, res, (err) => handleUploadError(err, res, next));
};

router.get("/health", uploadHealthController);
router.post("/", protectedRoute, uploadLimiter, handleSingleUpload, uploadSingleImage);
router.post("/batch", protectedRoute, uploadLimiter, handleBatchUpload, uploadBatchImages);
router.post("/video", protectedRoute, staffOrAdmin, uploadLimiter, handleVideoUpload, uploadVideoController);

// Admin media inventory & orphan cleanup
router.get("/admin/assets", protectedRoute, adminOnly, listMediaAssetsController);
router.get("/admin/orphans", protectedRoute, adminOnly, findUnusedMediaAssetsController);
router.delete("/admin/assets/:id", protectedRoute, adminOnly, deleteMediaAssetController);
router.post("/admin/cleanup-orphans", protectedRoute, adminOnly, cleanupUnusedMediaController);

export default router;
