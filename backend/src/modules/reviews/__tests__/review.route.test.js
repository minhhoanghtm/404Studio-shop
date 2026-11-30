import express from "express";
import request from "supertest";
import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockReviewService = {
  createReview: jest.fn(),
  getProductReviews: jest.fn(),
  getFeaturedReviews: jest.fn(),
  getAdminReviews: jest.fn(),
  moderateReview: jest.fn(),
};

const authState = {
  authenticated: true,
  role: "customer",
  userId: "user-123",
};

// Mock reviewService
jest.unstable_mockModule("../review.service.js", () => ({
  default: mockReviewService,
}));

// Mock auth middleware for role simulation
jest.unstable_mockModule("../../../middlewares/auth.middleware.js", () => ({
  protectedRoute: (req, res, next) => {
    if (!authState.authenticated) {
      return res.status(401).json({ success: false, message: "Vui lòng đăng nhập" });
    }
    req.user = { userId: authState.userId, role: authState.role };
    return next();
  },
  staffOrAdmin: (req, res, next) => {
    if (!["admin", "manager", "staff"].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: "Bạn không có quyền truy cập" });
    }
    return next();
  },
  adminOnly: (req, res, next) => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ success: false, message: "Yêu cầu quyền admin" });
    }
    return next();
  },
  optionalProtectedRoute: (req, res, next) => next(),
}));

// Import route and build express app
const { default: reviewRouter, adminReviewRouter } = await import("../review.route.js");
const { getProductReviewsController } = await import("../review.controller.js");

const app = express();
app.use(express.json());
app.use("/api/reviews", reviewRouter);
app.use("/api/admin/reviews", adminReviewRouter);
app.get("/api/products/:id/reviews", getProductReviewsController);

describe("Review Route & Authorization (RBAC) Suite", () => {
  const validProductId = new mongoose.Types.ObjectId().toString();
  const validOrderId = new mongoose.Types.ObjectId().toString();
  const validReviewId = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    jest.clearAllMocks();
    authState.authenticated = true;
    authState.role = "customer";
    authState.userId = "user-123";
  });

  describe("POST /api/reviews — Customer review creation", () => {
    test("Rejects unauthenticated customer with 401", async () => {
      authState.authenticated = false;

      const res = await request(app)
        .post("/api/reviews")
        .send({
          productId: validProductId,
          orderId: validOrderId,
          rating: 5,
          comment: "Áo rất đẹp",
          consentToDisplay: true,
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test("Successfully creates review for authenticated customer with delivered order", async () => {
      const mockCreatedReview = {
        _id: validReviewId,
        user: authState.userId,
        product: validProductId,
        order: validOrderId,
        rating: 5,
        comment: "Áo rất đẹp",
        images: [],
        status: "pending",
        featured: false,
        featuredOrder: 0,
        consentToDisplay: true,
      };

      mockReviewService.createReview.mockResolvedValue(mockCreatedReview);

      const res = await request(app)
        .post("/api/reviews")
        .send({
          productId: validProductId,
          orderId: validOrderId,
          rating: 5,
          comment: "Áo rất đẹp",
          consentToDisplay: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("pending");
      expect(mockReviewService.createReview).toHaveBeenCalled();
    });
  });

  describe("GET /api/products/:id/reviews — Public product reviews", () => {
    test("Returns 200 with approved reviews list and pagination", async () => {
      mockReviewService.getProductReviews.mockResolvedValue({
        reviews: [
          {
            _id: "rev-1",
            rating: 5,
            comment: "Rất sang trọng",
            user: { name: "Minh H." },
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

      const res = await request(app).get(`/api/products/${validProductId}/reviews`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reviews).toHaveLength(1);
      expect(res.body.data.reviews[0].user.name).toBe("Minh H.");
      expect(mockReviewService.getProductReviews).toHaveBeenCalledWith(
        validProductId,
        expect.any(Object)
      );
    });
  });

  describe("GET /api/reviews/featured — Public featured reviews", () => {
    test("Returns 200 with approved + featured reviews list (max 8)", async () => {
      mockReviewService.getFeaturedReviews.mockResolvedValue([
        {
          _id: "rev-f-1",
          rating: 5,
          comment: "Chất liệu len tuyệt hảo",
          featured: true,
          featuredOrder: 1,
          user: { name: "Khánh L." },
        },
      ]);

      const res = await request(app).get("/api/reviews/featured");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data[0].featured).toBe(true);
      expect(mockReviewService.getFeaturedReviews).toHaveBeenCalled();
    });
  });

  describe("GET /api/admin/reviews — Phân quyền xem danh sách đánh giá", () => {
    test("Rejects regular customer with 403 Forbidden", async () => {
      authState.role = "customer";

      const res = await request(app).get("/api/admin/reviews");

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(mockReviewService.getAdminReviews).not.toHaveBeenCalled();
    });

    test("Allows staff role to view reviews with status filter", async () => {
      authState.role = "staff";
      mockReviewService.getAdminReviews.mockResolvedValue({
        reviews: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      });

      const res = await request(app).get("/api/admin/reviews?status=pending");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(mockReviewService.getAdminReviews).toHaveBeenCalledWith(
        expect.objectContaining({ status: "pending" })
      );
    });

    test("Allows admin role to view reviews with status filter", async () => {
      authState.role = "admin";
      mockReviewService.getAdminReviews.mockResolvedValue({
        reviews: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      });

      const res = await request(app).get("/api/admin/reviews?status=approved");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(mockReviewService.getAdminReviews).toHaveBeenCalledWith(
        expect.objectContaining({ status: "approved" })
      );
    });
  });

  describe("PATCH /api/admin/reviews/:id — Phân quyền duyệt, ghim & ghi chú", () => {
    test("Rejects regular customer with 403 Forbidden (chỉ admin/staff được duyệt/ghim)", async () => {
      authState.role = "customer";

      const res = await request(app)
        .patch(`/api/admin/reviews/${validReviewId}`)
        .send({
          status: "approved",
          featured: true,
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(mockReviewService.moderateReview).not.toHaveBeenCalled();
    });

    test("Allows staff/admin to moderate review (duyệt, ghim, featuredOrder, staffNote)", async () => {
      authState.role = "staff";
      const updatedDoc = {
        _id: validReviewId,
        status: "approved",
        featured: true,
        featuredOrder: 1,
        staffNote: "Đã duyệt và ghim lên trang chủ",
      };

      mockReviewService.moderateReview.mockResolvedValue(updatedDoc);

      const res = await request(app)
        .patch(`/api/admin/reviews/${validReviewId}`)
        .send({
          status: "approved",
          featured: true,
          featuredOrder: 1,
          staffNote: "Đã duyệt và ghim lên trang chủ",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("approved");
      expect(res.body.data.featured).toBe(true);
      expect(mockReviewService.moderateReview).toHaveBeenCalledWith(
        validReviewId,
        expect.objectContaining({
          status: "approved",
          featured: true,
          featuredOrder: 1,
          staffNote: "Đã duyệt và ghim lên trang chủ",
        }),
        expect.objectContaining({ role: "staff" })
      );
    });
  });
});
