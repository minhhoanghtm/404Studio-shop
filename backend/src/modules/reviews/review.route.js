import express from "express";
import {
  createReviewController,
  getProductReviewsController,
  getFeaturedReviewsController,
  getAdminReviewsController,
  moderateReviewController,
} from "./review.controller.js";
import { protectedRoute, staffOrAdmin } from "../../middlewares/auth.middleware.js";
import { reviewRateLimiter, handleReviewUpload } from "./review.middleware.js";

const router = express.Router();

// Public: GET /reviews/featured (cached in Redis 5 minutes)
router.get("/featured", getFeaturedReviewsController);

// Public: GET /reviews/:productId or GET /reviews/product/:productId
router.get("/product/:productId", getProductReviewsController);
router.get("/:productId", getProductReviewsController);

// Customer: POST /reviews (with multipart images or json body, rate limited 5/hr, delivered purchase check)
router.post(
  "/",
  protectedRoute,
  reviewRateLimiter,
  handleReviewUpload,
  createReviewController
);

// Admin / Staff: Review moderation routes mounted under /reviews/admin
router.get("/admin/all", protectedRoute, staffOrAdmin, getAdminReviewsController);
router.get("/admin", protectedRoute, staffOrAdmin, getAdminReviewsController);
router.patch("/admin/:id", protectedRoute, staffOrAdmin, moderateReviewController);

// Dedicated Admin Review Router for mounting at /admin/reviews
export const adminReviewRouter = express.Router();
adminReviewRouter.use(protectedRoute, staffOrAdmin);
adminReviewRouter.get("/", getAdminReviewsController);
adminReviewRouter.patch("/:id", moderateReviewController);

export default router;
