import multer from "multer";
import rateLimit from "express-rate-limit";
import { reviewMulterUpload } from "./review.helper.js";

const DISABLE_RATE_LIMIT_FOR_TESTS =
  process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT_FOR_TESTS === "true";

/**
 * Rate limit: 5 reviews per hour per user / IP
 */
export const reviewRateLimiter = DISABLE_RATE_LIMIT_FOR_TESTS
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 5,
      keyGenerator: (req) => {
        return req.user?.userId || req.user?._id?.toString() || req.ip;
      },
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        status: 429,
        success: false,
        message: "Bạn đã gửi quá số lượng đánh giá cho phép (tối đa 5 đánh giá/giờ). Vui lòng thử lại sau.",
      },
    });

/**
 * Handles Multer file upload for review images with clear Vietnamese error messages
 */
export const handleReviewUpload = (req, res, next) => {
  reviewMulterUpload.array("images", 3)(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            success: false,
            message: "Dung lượng mỗi file ảnh không được vượt quá 5MB",
          });
        }
        if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") {
          return res.status(400).json({
            success: false,
            message: "Chỉ được upload tối đa 3 hình ảnh cho mỗi đánh giá",
          });
        }
        return res.status(400).json({
          success: false,
          message: `Lỗi tải file: ${err.message}`,
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || "File ảnh không hợp lệ",
      });
    }
    next();
  });
};
