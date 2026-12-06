import express from "express";
import multer from "multer";
import { uploadBatchImages, uploadSingleImage } from "./upload.controller.js";
import { protectedRoute } from "../../middlewares/auth.middleware.js";
import { uploadLimiter } from "../../middlewares/rateLimiter.middleware.js";

const router = express.Router();

// Allow up to 8MB into memory so magic-bytes validation in imageProcessor can inspect the actual payload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 12,
  },
});

const handleUploadError = (err, res, next) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "Dung lượng file vượt quá giới hạn tối đa 8MB.",
      });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        success: false,
        message: "Số lượng ảnh tải lên vượt quá giới hạn tối đa.",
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

router.post("/", protectedRoute, uploadLimiter, handleSingleUpload, uploadSingleImage);
router.post("/batch", protectedRoute, uploadLimiter, handleBatchUpload, uploadBatchImages);

export default router;
