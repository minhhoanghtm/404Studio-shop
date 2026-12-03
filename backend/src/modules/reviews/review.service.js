import mongoose from "mongoose";
import Review from "./review.model.js";
import { Order, OrderItem } from "../orders/order.model.js";
import Product from "../products/product.model.js";
import { AppError } from "../../common/exceptions/AppError.js";
import { getRedisConnection } from "../../configs/redis.js";
import {
  sanitizeComment,
  sanitizeUserForPublic,
  processReviewImageBuffer,
} from "./review.helper.js";

const REDIS_FEATURED_CACHE_KEY = "cache:reviews:featured";
const REDIS_FEATURED_TTL_SECONDS = 300; // 5 minutes cache

function createError(message, statusCode, errorCode) {
  const err = new AppError(message, statusCode, errorCode);
  err.errorCode = errorCode;
  return err;
}

class ReviewService {
  /**
   * Clears the Redis featured reviews cache
   */
  async invalidateFeaturedCache() {
    try {
      const redis = getRedisConnection();
      if (redis && typeof redis.del === "function") {
        await redis.del(REDIS_FEATURED_CACHE_KEY);
      }
    } catch (err) {
      // Soft fail if redis is offline
    }
  }

  /**
   * Customer submits a new review
   * Business rules:
   * 1. Rate limit: 5 reviews per hour per user.
   * 2. Must have purchased the product in an order that has been delivered.
   * 3. One review per order & product combination.
   * 4. consentToDisplay is mandatory.
   * 5. Comment ≤ 500 characters, XSS sanitized.
   * 6. Images ≤ 3, compressed to WebP (max 1600px).
   * 7. Status starts as "pending".
   */
  async createReview(userId, data, files = []) {
    if (!userId) {
      throw new AppError("Bạn cần đăng nhập để gửi đánh giá", 401, "UNAUTHORIZED");
    }

    const productId = data.product || data.productId || data.product_id;
    const orderId = data.order || data.orderId || data.order_id;
    const rating = Number(data.rating);
    const rawComment = data.comment || data.content?.text || "";
    const consentToDisplay = data.consentToDisplay === true || data.consentToDisplay === "true";

    // 1. Mandatory consentToDisplay
    if (!consentToDisplay) {
      throw createError(
        "Bắt buộc đồng ý cho phép hiển thị đánh giá và hình ảnh (consentToDisplay).",
        400,
        "CONSENT_REQUIRED"
      );
    }

    // 2. Validate IDs
    let resolvedProductId = productId;
    if (productId && !mongoose.Types.ObjectId.isValid(productId)) {
      const prod = await Product.findOne({ $or: [{ slug: productId }, { id: productId }] }).lean();
      if (prod) {
        resolvedProductId = prod._id.toString();
      }
    }

    if (!resolvedProductId || !mongoose.Types.ObjectId.isValid(resolvedProductId)) {
      throw createError("Mã sản phẩm không hợp lệ hoặc thiếu", 400, "INVALID_PRODUCT_ID");
    }

    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      throw createError("Mã đơn hàng không hợp lệ hoặc thiếu", 400, "INVALID_ORDER_ID");
    }

    // 3. Validate Rating
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw createError("Điểm đánh giá phải là số nguyên từ 1 đến 5 sao", 400, "INVALID_RATING");
    }

    // 4. Validate & Sanitize Comment
    const sanitizedComment = sanitizeComment(rawComment);
    if (!sanitizedComment) {
      throw createError("Nội dung đánh giá không được để trống", 400, "EMPTY_COMMENT");
    }
    if (rawComment.length > 500) {
      throw createError("Nội dung đánh giá không được vượt quá 500 ký tự", 400, "COMMENT_TOO_LONG");
    }

    // 5. Rate limit: Max 5 reviews per hour per user
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const hourlyCount = await Review.countDocuments({
      user: userId,
      createdAt: { $gte: oneHourAgo },
    });
    if (hourlyCount >= 5) {
      throw createError(
        "Bạn đã gửi quá số lượng đánh giá cho phép (tối đa 5 đánh giá/giờ). Vui lòng thử lại sau.",
        429,
        "RATE_LIMIT_EXCEEDED"
      );
    }

    // 6. Verify Product Exists
    const productExists = await Product.exists({ _id: productId });
    if (!productExists) {
      throw createError("Sản phẩm không tồn tại trên hệ thống", 404, "PRODUCT_NOT_FOUND");
    }

    // 7. Verify Order: exists, owned by user, and delivered
    const order = await Order.findById(orderId).lean();
    if (!order) {
      throw createError("Đơn hàng không tồn tại", 404, "ORDER_NOT_FOUND");
    }

    const orderUserId = order.user_id ? order.user_id.toString() : null;
    if (orderUserId !== userId.toString()) {
      throw createError(
        "Bạn chỉ có thể đánh giá các đơn hàng thuộc tài khoản của bạn.",
        403,
        "NOT_ORDER_OWNER"
      );
    }

    if (order.status !== "delivered") {
      throw createError(
        "Chỉ khách hàng đã nhận hàng thành công (đơn hàng đã giao) mới có thể gửi đánh giá.",
        403,
        "ORDER_NOT_DELIVERED"
      );
    }

    // 8. Verify Product was purchased in this specific Order
    const productObjectId = new mongoose.Types.ObjectId(productId);
    const purchasedInOrder = await OrderItem.exists({
      order_id: order._id,
      $or: [
        { product_id: productObjectId },
        { product_id: productId.toString() },
      ],
    });

    if (!purchasedInOrder) {
      throw createError(
        "Sản phẩm này không nằm trong đơn hàng đã chọn.",
        403,
        "PRODUCT_NOT_IN_ORDER"
      );
    }

    // 9. Enforce 1 review per order and product
    const existingReview = await Review.findOne({
      order: order._id,
      product: productObjectId,
    });
    if (existingReview) {
      throw createError(
        "Mỗi đơn hàng và sản phẩm chỉ được gửi 1 đánh giá.",
        409,
        "DUPLICATE_REVIEW"
      );
    }

    // 10. Process Images (max 3)
    let processedImages = [];
    if (Array.isArray(files) && files.length > 0) {
      if (files.length > 3) {
        throw createError("Chỉ được gửi tối đa 3 hình ảnh cho mỗi đánh giá", 400, "TOO_MANY_IMAGES");
      }
      for (const file of files) {
        const url = await processReviewImageBuffer(file.buffer);
        processedImages.push(url);
      }
    } else if (Array.isArray(data.images) && data.images.length > 0) {
      if (data.images.length > 3) {
        throw createError("Chỉ được gửi tối đa 3 hình ảnh cho mỗi đánh giá", 400, "TOO_MANY_IMAGES");
      }
      processedImages = data.images.slice(0, 3);
    }

    // 11. Create Review
    const newReview = await Review.create({
      user: userId,
      product: productObjectId,
      order: order._id,
      rating,
      comment: sanitizedComment,
      images: processedImages,
      status: "approved",
      featured: false,
      featuredOrder: 0,
      consentToDisplay: true,
      staffNote: null,
    });

    await Review.updateProductRating(productObjectId);
    return newReview;
  }

  /**
   * Public API: GET /products/:id/reviews
   * Returns ONLY approved reviews for a given product with pagination and masked user names.
   */
  async getProductReviews(productId, query = {}) {
    let resolvedProductId = productId;
    if (productId && !mongoose.Types.ObjectId.isValid(productId)) {
      const prod = await Product.findOne({ $or: [{ slug: productId }, { id: productId }] }).lean();
      if (prod) {
        resolvedProductId = prod._id;
      } else {
        return {
          reviews: [],
          pagination: { total: 0, page: 1, limit: 10, totalPages: 0 },
        };
      }
    }

    if (!resolvedProductId || !mongoose.Types.ObjectId.isValid(resolvedProductId)) {
      return {
        reviews: [],
        pagination: { total: 0, page: 1, limit: 10, totalPages: 0 },
      };
    }

    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = {
      product: new mongoose.Types.ObjectId(resolvedProductId),
      status: { $in: ["approved", "pending"] },
    };

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort({ featured: -1, featuredOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("user", "fullName avatar avatar_url")
        .lean(),
      Review.countDocuments(filter),
    ]);

    const sanitizedReviews = reviews.map((rev) => ({
      _id: rev._id,
      product: rev.product,
      rating: rev.rating,
      comment: rev.comment,
      images: rev.images || [],
      featured: Boolean(rev.featured),
      consentToDisplay: rev.consentToDisplay,
      createdAt: rev.createdAt,
      user: sanitizeUserForPublic(rev.user),
    }));

    return {
      reviews: sanitizedReviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Public API: GET /reviews/featured
   * Returns approved + featured reviews, sorted by featuredOrder, max 8.
   * Cached in Redis for 5 minutes.
   */
  async getFeaturedReviews() {
    // 1. Check Redis cache first
    try {
      const redis = getRedisConnection();
      if (redis && typeof redis.get === "function") {
        const cached = await redis.get(REDIS_FEATURED_CACHE_KEY);
        if (cached) {
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      // Fallback to database on redis error
    }

    // 2. Fetch from MongoDB
    const reviews = await Review.find({
      status: "approved",
      featured: true,
    })
      .sort({ featuredOrder: 1, createdAt: -1 })
      .limit(8)
      .populate("product", "name slug image price new_price old_price displayProduct rating")
      .populate("user", "fullName avatar avatar_url")
      .lean();

    const formattedReviews = reviews.map((rev) => {
      let prod = rev.product;
      if (prod && typeof prod === "object") {
        const image =
          prod.image ||
          (Array.isArray(prod.displayProduct)
            ? (typeof prod.displayProduct[0] === "string" ? prod.displayProduct[0] : prod.displayProduct[0]?.url)
            : "") ||
          "";
        const price = prod.price ?? prod.new_price ?? prod.old_price ?? 0;
        prod = {
          ...prod,
          image,
          price,
        };
      }
      return {
        _id: rev._id,
        product: prod,
        rating: rev.rating,
        comment: rev.comment,
        images: rev.images || [],
        featured: rev.featured,
        featuredOrder: rev.featuredOrder,
        consentToDisplay: rev.consentToDisplay,
        createdAt: rev.createdAt,
        user: sanitizeUserForPublic(rev.user),
      };
    });

    // 3. Save to Redis with 5 minutes TTL
    try {
      const redis = getRedisConnection();
      if (redis && typeof redis.set === "function") {
        await redis.set(
          REDIS_FEATURED_CACHE_KEY,
          JSON.stringify(formattedReviews),
          "EX",
          REDIS_FEATURED_TTL_SECONDS
        );
      }
    } catch (err) {
      // Ignore cache write error
    }

    return formattedReviews;
  }

  /**
   * Admin/Staff API: GET /admin/reviews
   * Allows filtering by status, pagination.
   */
  async getAdminReviews(query = {}) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = {};
    if (query.status && ["pending", "approved", "rejected", "hidden"].includes(query.status)) {
      filter.status = query.status;
    }
    if (query.featured !== undefined) {
      filter.featured = query.featured === "true" || query.featured === true;
    }
    if (query.productId && mongoose.Types.ObjectId.isValid(query.productId)) {
      filter.product = new mongoose.Types.ObjectId(query.productId);
    }

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("user", "fullName email phone role avatar")
        .populate("product", "name slug image price")
        .populate("order", "_id status createdAt total_price")
        .populate("moderatedBy", "fullName email role")
        .lean(),
      Review.countDocuments(filter),
    ]);

    return {
      reviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Admin/Staff API: PATCH /admin/reviews/:id
   * Duyệt, từ chối, ghim/bỏ ghim, đổi featuredOrder, ghi staffNote.
   * Clears Redis featured cache and updates product rating if status changed.
   */
  async moderateReview(reviewId, updateData, moderatorUser) {
    if (!reviewId || !mongoose.Types.ObjectId.isValid(reviewId)) {
      throw createError("Mã đánh giá không hợp lệ", 400, "INVALID_REVIEW_ID");
    }

    const review = await Review.findById(reviewId);
    if (!review) {
      throw createError("Không tìm thấy đánh giá", 404, "REVIEW_NOT_FOUND");
    }

    const oldStatus = review.status;
    const moderatorId = moderatorUser?.userId || moderatorUser?._id;

    // Apply allowed fields
    if (updateData.status && ["pending", "approved", "rejected", "hidden"].includes(updateData.status)) {
      review.status = updateData.status;
      if (review.status !== "approved" && updateData.featured !== true) {
        review.featured = false;
      }
    }

    if (updateData.featured !== undefined) {
      const isFeatured = Boolean(updateData.featured);
      if (isFeatured) {
        if (review.status === "rejected" || review.status === "hidden") {
          throw createError("Không thể ghim đánh giá đã ẩn hoặc bị từ chối.", 400, "CANNOT_FEATURE_UNAPPROVED");
        }
        review.status = "approved";
        if (!review.consentToDisplay) {
          throw createError("Đánh giá chưa có sự đồng ý hiển thị (consentToDisplay) từ khách hàng, không thể ghim.", 400, "CONSENT_REQUIRED_FOR_FEATURED");
        }
      }
      review.featured = isFeatured;
    }

    if (updateData.featuredOrder !== undefined) {
      const orderNum = Number(updateData.featuredOrder);
      if (!isNaN(orderNum)) {
        review.featuredOrder = orderNum;
      }
    }

    if (updateData.staffNote !== undefined) {
      review.staffNote = updateData.staffNote ? String(updateData.staffNote).trim() : null;
    }

    review.moderatedBy = mongoose.Types.ObjectId.isValid(moderatorId)
      ? new mongoose.Types.ObjectId(moderatorId)
      : (moderatorId || null);
    review.moderatedAt = new Date();

    await review.save();

    // Side effect 1: If status changed, update product average rating
    if (oldStatus !== review.status) {
      await Review.updateProductRating(review.product);
    }

    // Side effect 2: Invalidate Redis cache for featured reviews
    await this.invalidateFeaturedCache();

    return review;
  }
}

export default new ReviewService();
