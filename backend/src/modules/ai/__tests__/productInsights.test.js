import { jest } from "@jest/globals";
import mongoose from "mongoose";
import {
  extractVariantSummary,
  summarizeReviewsData,
  buildProductSummaryPayload,
  formatProductSummaryMarkdown,
  formatReviewSummaryMarkdown,
  maskReviewerName,
} from "../services/productInsights.service.js";
import Product, { ProductVariant } from "../../products/product.model.js";
import Category from "../../categories/category.model.js";
import Review from "../../reviews/review.model.js";
import pricingService from "../../campaigns/pricing.service.js";
import aiToolRegistry from "../services/aiAgent.service.js";

describe("Customer AI Product & Review Summary Suite", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("extractVariantSummary handles both nested sizes[] and legacy flat variants", () => {
    const prod = { _id: new mongoose.Types.ObjectId(), stock: 0, displayProduct: ["https://cdn.example/img1.jpg"] };
    const nestedVariants = [
      {
        _id: new mongoose.Types.ObjectId(),
        color: "Kem",
        is_active: true,
        sizes: [
          { size: "S", stock: 3, is_active: true },
          { size: "M", stock: 0, is_active: true },
          { size: "L", stock: 5, is_active: true },
        ],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        color: "Đen",
        size: "M",
        stock: 4,
        is_active: true,
      },
    ];

    const summary = extractVariantSummary(prod, nestedVariants);
    expect(summary.available_colors).toEqual(["Kem", "Đen"]);
    expect(summary.available_sizes).toEqual(["S", "L", "M"]);
    expect(summary.total_stock).toBe(12);
    expect(summary.in_stock).toBe(true);
    expect(summary.variants).toHaveLength(3);
  });

  test("summarizeReviewsData computes exact distribution, aspects, masked authors, pros/cons", () => {
    const product = { _id: new mongoose.Types.ObjectId(), name: "Áo Blazer Linen", slug: "ao-blazer-linen" };
    const reviews = [
      {
        rating: 5,
        comment: "Chất liệu vải linen rất mát, đường may tỉ mỉ, form đẹp tôn dáng.",
        images: ["https://cdn.example/rev1.jpg"],
        featured: true,
        user: { fullName: "Nguyễn Minh Hoàng" },
        createdAt: new Date("2026-10-01"),
      },
      {
        rating: 4,
        comment: "Màu sắc giống ảnh, giao hàng nhanh và đóng gói cẩn thận.",
        images: [],
        user: { fullName: "Trần Lan Anh" },
        createdAt: new Date("2026-10-02"),
      },
      {
        rating: 2,
        comment: "Form hơi rộng so với size M bình thường, vải hơi nhăn nhẹ.",
        images: [],
        user: { fullName: "Lê Quân" },
        createdAt: new Date("2026-10-03"),
      },
    ];

    const res = summarizeReviewsData(product, reviews);
    expect(res.success).toBe(true);
    expect(res.has_reviews).toBe(true);
    expect(res.total_reviews).toBe(3);
    expect(res.average_rating).toBe(3.7);
    expect(res.positive_count).toBe(2);
    expect(res.negative_count).toBe(1);
    expect(res.positive_rate).toBe(67);
    expect(res.with_images_count).toBe(1);
    expect(res.rating_distribution).toEqual({ 5: 1, 4: 1, 3: 0, 2: 1, 1: 0 });
    expect(res.recent_reviews[0].author).toBe("Nguyễn H.");
    expect(res.aspect_insights.length).toBeGreaterThan(0);
    expect(res.pros).toHaveLength(2);
    expect(res.cons).toHaveLength(1);

    const md = formatReviewSummaryMarkdown(res);
    expect(md).toContain("Áo Blazer Linen");
    expect(md).toContain("3.7/5 sao");
    expect(md).toContain("3 đánh giá");
  });

  test("summarizeReviewsData handles 0 reviews without hallucination", () => {
    const product = { _id: new mongoose.Types.ObjectId(), name: "Đầm Lụa Mới", slug: "dam-lua-moi" };
    const res = summarizeReviewsData(product, []);
    expect(res.has_reviews).toBe(false);
    expect(res.total_reviews).toBe(0);
    expect(res.average_rating).toBe(0);
    expect(formatReviewSummaryMarkdown(res)).toContain("chưa có đánh giá nào");
  });

  test("maskReviewerName never exposes full last name or PII", () => {
    expect(maskReviewerName("Nguyễn Thị Mai")).toBe("Nguyễn M.");
    expect(maskReviewerName("")).toBe("Khách hàng");
  });

  test("buildProductSummaryPayload & formatProductSummaryMarkdown format grounded product fields", () => {
    const product = {
      _id: new mongoose.Types.ObjectId(),
      name: "Áo Khoác Dạ Cashmere",
      slug: "ao-khoac-da-cashmere",
      new_price: 2450000,
      old_price: 2950000,
      material: "Len Cashmere pha Wool",
      fitDescription: "Phom suông hiện đại",
      craftDetails: ["May thủ công hai lớp", "Khuy sừng tự nhiên"],
      careInstructions: "Giặt khô chuyên dụng",
      shortDescription: "Áo khoác dạ thanh lịch cho mùa thu đông.",
    };
    const payload = buildProductSummaryPayload(product, {
      categoryName: "Áo Khoác",
      finalPrice: 2450000,
      variantSummary: {
        available_colors: ["Đen", "Be"],
        available_sizes: ["S", "M", "L"],
        total_stock: 9,
        in_stock: true,
        variants: [],
        image: "https://cdn.example/coat.jpg",
      },
      reviewSummary: {
        has_reviews: true,
        average_rating: 4.9,
        total_reviews: 12,
        positive_rate: 92,
        aspect_insights: [],
      },
    });

    expect(payload.has_sale).toBe(true);
    expect(payload.discount_percent).toBe(17);
    expect(payload.average_rating).toBe(4.9);
    const md = formatProductSummaryMarkdown(payload);
    expect(md).toContain("Áo Khoác Dạ Cashmere");
    expect(md).toContain("Len Cashmere pha Wool");
    expect(md).toContain("4.9/5 sao");
  });

  test("aiToolRegistry executes get_product_review_summary using real Review schema (product + status + comment)", async () => {
    const productId = new mongoose.Types.ObjectId();
    const mockProduct = {
      _id: productId,
      name: "Váy Lụa Tơ Tằm",
      slug: "vay-lua-to-tam",
      is_active: true,
    };

    jest.spyOn(Product, "findOne").mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockProduct),
    });

    const mockReviews = [
      {
        rating: 5,
        comment: "Vải lụa mềm mịn, mặc đi tiệc rất sang!",
        images: [],
        featured: true,
        user: { fullName: "Phạm Thảo" },
        createdAt: new Date("2026-11-01"),
      },
    ];

    const reviewFindSpy = jest.spyOn(Review, "find").mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(mockReviews),
    });

    const result = await aiToolRegistry.executeTool(
      "get_product_review_summary",
      {},
      { userId: null, role: "guest", currentProductId: String(productId) }
    );

    expect(reviewFindSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        product: productId,
        status: { $in: ["approved", "pending"] },
      })
    );
    expect(result.success).toBe(true);
    expect(result.total_reviews).toBe(1);
    expect(result.average_rating).toBe(5);
    expect(result.recent_reviews[0].comment).toContain("Vải lụa mềm mịn");
  });

  test("aiToolRegistry executes get_product_summary using currentProductId fallback", async () => {
    const productId = new mongoose.Types.ObjectId();
    const catId = new mongoose.Types.ObjectId();
    const mockProduct = {
      _id: productId,
      name: "Áo Sơ Mi Lụa",
      slug: "ao-so-mi-lua",
      category_id: catId,
      new_price: 890000,
      old_price: 890000,
      material: "Lụa Mulberry",
      fitDescription: "Regular fit",
      is_active: true,
    };

    jest.spyOn(Product, "findOne").mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockProduct),
    });
    jest.spyOn(Category, "findById").mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue({ name: "Áo Sơ Mi" }),
    });
    jest.spyOn(ProductVariant, "find").mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { _id: new mongoose.Types.ObjectId(), color: "Trắng", sizes: [{ size: "M", stock: 6, is_active: true }], is_active: true },
      ]),
    });
    jest.spyOn(pricingService, "resolvePrice").mockResolvedValue({
      finalPrice: 890000,
    });
    jest.spyOn(Review, "find").mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([]),
    });

    const result = await aiToolRegistry.executeTool(
      "get_product_summary",
      {},
      { userId: null, role: "guest", currentProductId: String(productId) }
    );

    expect(result.success).toBe(true);
    expect(result.name).toBe("Áo Sơ Mi Lụa");
    expect(result.category_name).toBe("Áo Sơ Mi");
    expect(result.material).toBe("Lụa Mulberry");
    expect(result.available_colors).toEqual(["Trắng"]);
    expect(result.available_sizes).toEqual(["M"]);
  });
});
