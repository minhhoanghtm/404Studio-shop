import reviewService from "./review.service.js";
import { successResponse } from "../../common/responses/index.js";

/**
 * POST /reviews
 * Customer creates a review with optional images
 */
export const createReviewController = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?._id;
    const review = await reviewService.createReview(userId, req.body, req.files);
    return successResponse(res, review, "Gửi đánh giá thành công. Đánh giá sẽ được hiển thị sau khi duyệt.", 201);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /products/:id/reviews
 * Public endpoint to fetch approved reviews for a product with pagination
 */
export const getProductReviewsController = async (req, res, next) => {
  try {
    const productId = req.params.id || req.params.productId;
    const result = await reviewService.getProductReviews(productId, req.query);
    return successResponse(res, result);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /reviews/featured
 * Public endpoint to fetch featured approved reviews (cached in Redis 5 min)
 */
export const getFeaturedReviewsController = async (req, res, next) => {
  try {
    const reviews = await reviewService.getFeaturedReviews();
    return successResponse(res, reviews);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /admin/reviews
 * Admin/Staff endpoint to filter and paginate reviews
 */
export const getAdminReviewsController = async (req, res, next) => {
  try {
    const result = await reviewService.getAdminReviews(req.query);
    return successResponse(res, result);
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /admin/reviews/:id
 * Admin/Staff endpoint to moderate a review (approve, reject, pin/unpin, featuredOrder, staffNote)
 */
export const moderateReviewController = async (req, res, next) => {
  try {
    const reviewId = req.params.id || req.params.reviewId;
    const updatedReview = await reviewService.moderateReview(reviewId, req.body, req.user);
    return successResponse(res, updatedReview, "Cập nhật đánh giá thành công");
  } catch (error) {
    next(error);
  }
};
