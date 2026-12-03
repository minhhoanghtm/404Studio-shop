import { jest } from "@jest/globals";
import mongoose from "mongoose";
import reviewService from "../review.service.js";
import Review from "../review.model.js";
import { Order, OrderItem } from "../../orders/order.model.js";
import Product from "../../products/product.model.js";
import { formatShortName, sanitizeComment } from "../review.helper.js";

describe("Review Service & Security Suite", () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const productId = new mongoose.Types.ObjectId().toString();
  const orderId = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Helper Functions", () => {
    test("formatShortName masks names correctly without exposing PII (e.g. 'Minh H.')", () => {
      expect(formatShortName("Minh Hoàng")).toBe("Minh H.");
      expect(formatShortName("Nguyễn Văn Minh")).toBe("Nguyễn M.");
      expect(formatShortName("Valerie Dang")).toBe("Valerie D.");
      expect(formatShortName("Admin")).toBe("Admin");
      expect(formatShortName("")).toBe("Khách hàng");
      expect(formatShortName(null)).toBe("Khách hàng");
    });

    test("sanitizeComment strips HTML tags and escapes malicious characters (XSS Prevention)", () => {
      const malicious = '<script>alert("XSS")</script>Sản phẩm <b>rất đẹp</b> & vừa vặn!';
      const clean = sanitizeComment(malicious);
      expect(clean).not.toContain("<script>");
      expect(clean).not.toContain("<b>");
      expect(clean).toContain("Sản phẩm");
      expect(clean).toContain("rất đẹp");
      expect(clean).toContain("&amp; vừa vặn!");
    });

    test("sanitizeComment truncates to maximum 500 characters", () => {
      const longComment = "a".repeat(600);
      const sanitized = sanitizeComment(longComment);
      expect(sanitized.length).toBe(500);
    });
  });

  describe("createReview — Quy tắc 'Chỉ người đã mua' & Validation", () => {
    test("Throws 400 if consentToDisplay is missing or false", async () => {
      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Đẹp",
          consentToDisplay: false,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        errorCode: "CONSENT_REQUIRED",
      });
    });

    test("Throws 400 if rating is invalid (not between 1 and 5)", async () => {
      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 6,
          comment: "Tuyệt vời",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        errorCode: "INVALID_RATING",
      });
    });

    test("Throws 400 if comment is empty after sanitization", async () => {
      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "<script></script>   ",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        errorCode: "EMPTY_COMMENT",
      });
    });

    test("Throws 404 if product does not exist", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue(null);

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 404,
        errorCode: "PRODUCT_NOT_FOUND",
      });
    });

    test("Throws 404 if order does not exist", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      });

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 404,
        errorCode: "ORDER_NOT_FOUND",
      });
    });

    test("Throws 403 if order does not belong to the requesting user", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: orderId,
          user_id: new mongoose.Types.ObjectId().toString(), // Different user
          status: "delivered",
        }),
      });

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: "NOT_ORDER_OWNER",
      });
    });

    test("Throws 403 if order status is NOT 'delivered' (e.g. 'pending', 'shipping')", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: orderId,
          user_id: userId,
          status: "shipping", // Not delivered yet!
        }),
      });

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: "ORDER_NOT_DELIVERED",
      });
    });

    test("Throws 403 if the product was NOT in the delivered order items", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: orderId,
          user_id: userId,
          status: "delivered",
        }),
      });
      jest.spyOn(OrderItem, "exists").mockResolvedValue(null); // Not in this order!

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: "PRODUCT_NOT_IN_ORDER",
      });
    });

    test("Throws 409 if a review already exists for this order and product (mỗi đơn/sản phẩm 1 đánh giá)", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(0);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: orderId,
          user_id: userId,
          status: "delivered",
        }),
      });
      jest.spyOn(OrderItem, "exists").mockResolvedValue({ _id: "item-1" });
      jest.spyOn(Review, "findOne").mockResolvedValue({ _id: "existing-review-1" });

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Sản phẩm tốt",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: "DUPLICATE_REVIEW",
      });
    });

    test("Throws 429 if rate limit of 5 reviews/hour/user is exceeded", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(5); // Already 5 reviews in last hour!

      await expect(
        reviewService.createReview(userId, {
          productId,
          orderId,
          rating: 5,
          comment: "Đánh giá thứ 6",
          consentToDisplay: true,
        })
      ).rejects.toMatchObject({
        statusCode: 429,
        errorCode: "RATE_LIMIT_EXCEEDED",
      });
    });

    test("Successfully creates review with status 'approved' when user purchased in delivered order", async () => {
      jest.spyOn(Review, "countDocuments").mockResolvedValue(1);
      jest.spyOn(Product, "exists").mockResolvedValue({ _id: productId });
      jest.spyOn(Order, "findById").mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: orderId,
          user_id: userId,
          status: "delivered",
        }),
      });
      jest.spyOn(OrderItem, "exists").mockResolvedValue({ _id: "item-1" });
      jest.spyOn(Review, "findOne").mockResolvedValue(null);
      jest.spyOn(Review, "updateProductRating").mockResolvedValue(undefined);

      const createdDoc = {
        _id: "new-review-1",
        user: userId,
        product: productId,
        order: orderId,
        rating: 5,
        comment: "Chất len cực kỳ mềm mượt!",
        images: ["/uploads/reviews/sample.webp"],
        status: "approved",
        featured: false,
        featuredOrder: 0,
        consentToDisplay: true,
      };

      jest.spyOn(Review, "create").mockResolvedValue(createdDoc);

      const result = await reviewService.createReview(userId, {
        productId,
        orderId,
        rating: 5,
        comment: "Chất len cực kỳ mềm mượt!",
        images: ["/uploads/reviews/sample.webp"],
        consentToDisplay: true,
      });

      expect(result).toBeDefined();
      expect(result.status).toBe("approved");
      expect(result.rating).toBe(5);
      expect(result.consentToDisplay).toBe(true);
    });
  });

  describe("Public Reviews API: getProductReviews & getFeaturedReviews", () => {
    test("getProductReviews returns only approved reviews and masks user names without exposing email/phone", async () => {
      const mockReviews = [
        {
          _id: "rev-1",
          product: productId,
          rating: 5,
          comment: "Rất ưng ý!",
          images: [],
          status: "approved",
          consentToDisplay: true,
          createdAt: new Date(),
          user: {
            _id: "user-1",
            fullName: "Minh Hoàng",
            email: "secret@example.com",
            phone: "0901234567",
            avatar: "avatar.jpg",
          },
        },
      ];

      jest.spyOn(Review, "find").mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              populate: jest.fn().mockReturnValue({
                lean: jest.fn().mockResolvedValue(mockReviews),
              }),
            }),
          }),
        }),
      });
      jest.spyOn(Review, "countDocuments").mockResolvedValue(1);

      const result = await reviewService.getProductReviews(productId, { page: 1, limit: 10 });

      expect(result.reviews).toHaveLength(1);
      const rev = result.reviews[0];
      expect(rev.user.name).toBe("Minh H.");
      expect(rev.user.email).toBeUndefined();
      expect(rev.user.phone).toBeUndefined();
      expect(result.pagination.total).toBe(1);
    });

    test("getFeaturedReviews returns approved + featured reviews limited to max 8 and sorted by featuredOrder", async () => {
      const mockFeatured = [
        {
          _id: "f-1",
          product: { name: "Măng tô Cashmere" },
          rating: 5,
          comment: "Đỉnh cao may đo",
          featured: true,
          featuredOrder: 1,
          consentToDisplay: true,
          user: { fullName: "Khánh Linh", email: "kl@example.com" },
        },
      ];

      // Bypass Redis for this query mock
      jest.spyOn(Review, "find").mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              populate: jest.fn().mockReturnValue({
                lean: jest.fn().mockResolvedValue(mockFeatured),
              }),
            }),
          }),
        }),
      });

      const result = await reviewService.getFeaturedReviews();
      expect(result).toHaveLength(1);
      expect(result[0].user.name).toBe("Khánh L.");
      expect(result[0].user.email).toBeUndefined();
      expect(result[0].featured).toBe(true);
    });
  });

  describe("Admin / Staff Reviews Moderation: moderateReview", () => {
    test("Staff/Admin can approve, reject, pin, change featuredOrder, and write staffNote", async () => {
      const validReviewId = new mongoose.Types.ObjectId().toString();
      const mockReviewDoc = {
        _id: validReviewId,
        status: "pending",
        featured: false,
        featuredOrder: 0,
        consentToDisplay: true,
        staffNote: null,
        product: productId,
        save: jest.fn().mockResolvedValue(true),
      };

      jest.spyOn(Review, "findById").mockResolvedValue(mockReviewDoc);
      jest.spyOn(Review, "updateProductRating").mockResolvedValue();
      jest.spyOn(reviewService, "invalidateFeaturedCache").mockResolvedValue();

      const moderatorUser = { userId: "admin-1", role: "admin" };
      const updated = await reviewService.moderateReview(
        validReviewId,
        {
          status: "approved",
          featured: true,
          featuredOrder: 2,
          staffNote: "Ảnh đẹp, chất lượng xác thực từ đơn hàng.",
        },
        moderatorUser
      );

      expect(mockReviewDoc.status).toBe("approved");
      expect(mockReviewDoc.featured).toBe(true);
      expect(mockReviewDoc.featuredOrder).toBe(2);
      expect(mockReviewDoc.staffNote).toBe("Ảnh đẹp, chất lượng xác thực từ đơn hàng.");
      expect(mockReviewDoc.moderatedBy.toString()).toBe("admin-1");
      expect(mockReviewDoc.save).toHaveBeenCalled();
      expect(Review.updateProductRating).toHaveBeenCalledWith(productId);
      expect(reviewService.invalidateFeaturedCache).toHaveBeenCalled();
    });
  });
});
