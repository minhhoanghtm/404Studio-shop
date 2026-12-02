import { jest } from "@jest/globals";
import mongoose from "mongoose";

// Simulated Redis key-value store matching ioredis del/keys behavior
const redisStore = new Map();
const matchGlob = (pattern, key) => {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`).test(key);
};

const redisMock = {
  get: jest.fn(async (key) => redisStore.get(key) ?? null),
  set: jest.fn(async (key, val) => {
    redisStore.set(key, val);
    return "OK";
  }),
  keys: jest.fn(async (pattern) =>
    [...redisStore.keys()].filter((k) => matchGlob(pattern, k))
  ),
  del: jest.fn(async (...keys) => {
    let deleted = 0;
    for (const key of keys) {
      if (redisStore.delete(key)) deleted += 1;
    }
    return deleted;
  }),
  status: "ready",
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => redisMock,
  closeRedisConnection: jest.fn(async () => {}),
  default: () => redisMock,
}));

jest.unstable_mockModule("../../../sockets/events.js", () => ({
  emitOrderNotification: jest.fn(),
  emitOrderStatusChanged: jest.fn(),
  emitPaymentUpdated: jest.fn(),
}));

jest.unstable_mockModule("../../tracking/tracking.service.js", () => ({
  default: {
    trackPurchaseCompleted: jest.fn(),
    trackOrderCancelled: jest.fn(),
  },
}));

const { Product, ProductVariant } = await import("../product.model.js");
const { OrderItem } = await import("../../orders/order.model.js");
const { default: orderRepository } = await import("../../orders/order.repository.js");
const { default: Review } = await import("../../reviews/review.model.js");
const { default: reviewService } = await import("../../reviews/review.service.js");
const { updateOrderStatus } = await import("../../orders/commands/updateOrderStatus.command.js");
const { deleteOrder } = await import("../../orders/commands/cancelOrder.command.js");
const {
  recalculateProductReviewStats,
  formatProductStatsAndVariants,
  enrichProductsForResponse,
} = await import("../productStats.service.js");
const { migrateProductStats } = await import("../../../scripts/migrate-product-stats.js");

function mockQueryChain(resolvedValue) {
  const promise = Promise.resolve(resolvedValue);
  return {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    session: jest.fn().mockReturnThis(),
    lean: jest.fn(() => promise),
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
  };
}

const oid = () => new mongoose.Types.ObjectId();

describe("Product Statistics & Enriched Product APIs Tests", () => {
  beforeEach(() => {
    redisStore.clear();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. soldCount automatic updates on order delivered / cancelled / refunded
  // =========================================================================
  describe("1. Automatic soldCount Updates & Cache Invalidation", () => {
    test("Product schema includes soldCount=0, reviewCount=0, avgRating=0 defaults", () => {
      const prod = new Product({
        name: "Áo Trench Wool",
        slug: "ao-trench-wool",
        category_id: oid(),
        old_price: 2000000,
        new_price: 1600000,
      });

      expect(prod.soldCount).toBe(0);
      expect(prod.reviewCount).toBe(0);
      expect(prod.avgRating).toBe(0);
    });

    test("soldCount increments when order moves to delivered and invalidates product Redis caches", async () => {
      const orderId = oid();
      const prodA = oid();
      const prodB = oid();

      redisStore.set("products:all:limit:default", "cached-list");
      redisStore.set("product:list:1:20:abc", "cached-page");
      redisStore.set(`product:detail:${prodA}`, "cached-detail-a");
      redisStore.set("unrelated:key", "keep-me");

      const orderDoc = {
        _id: orderId,
        status: "shipping",
        payment_status: "pending",
        payment_method: "cod",
        save: jest.fn(async function () {
          return this;
        }),
      };

      jest.spyOn(orderRepository, "findById").mockResolvedValue(orderDoc);
      jest.spyOn(OrderItem, "find").mockReturnValue(
        mockQueryChain([
          { product_id: prodA, quantity: 2 },
          { product_id: prodA, quantity: 1 }, // aggregate same product -> 3 total
          { product_id: prodB, quantity: 4 },
        ])
      );
      const updateOneSpy = jest
        .spyOn(Product, "updateOne")
        .mockResolvedValue({ modifiedCount: 1 });

      await updateOrderStatus(String(orderId), "delivered");

      expect(updateOneSpy).toHaveBeenCalledWith(
        { _id: String(prodA) },
        { $inc: { soldCount: 3 } }
      );
      expect(updateOneSpy).toHaveBeenCalledWith(
        { _id: String(prodB) },
        { $inc: { soldCount: 4 } }
      );
      expect(redisStore.has("products:all:limit:default")).toBe(false);
      expect(redisStore.has("product:list:1:20:abc")).toBe(false);
      expect(redisStore.has(`product:detail:${prodA}`)).toBe(false);
      expect(redisStore.has("unrelated:key")).toBe(true);
    });

    test("soldCount does NOT change for non-delivered transitions or duplicate delivered calls", async () => {
      const orderId = oid();
      const pendingOrder = {
        _id: orderId,
        status: "pending",
        payment_status: "pending",
        payment_method: "cod",
        save: jest.fn(async function () {
          return this;
        }),
      };
      jest.spyOn(orderRepository, "findById").mockResolvedValue(pendingOrder);
      const updateOneSpy = jest.spyOn(Product, "updateOne").mockResolvedValue({});

      await updateOrderStatus(String(orderId), "confirmed");
      await updateOrderStatus(String(orderId), "shipping");
      expect(updateOneSpy).not.toHaveBeenCalled();

      const alreadyDeliveredOrder = {
        _id: orderId,
        status: "delivered",
        payment_status: "paid",
        payment_method: "cod",
        save: jest.fn(async function () {
          return this;
        }),
      };
      jest.spyOn(orderRepository, "findById").mockResolvedValue(alreadyDeliveredOrder);

      await updateOrderStatus(String(orderId), "delivered");
      expect(updateOneSpy).not.toHaveBeenCalled();
    });

    test("soldCount decrements cleanly (clamped >= 0) on delivered -> cancelled or refunded and clears Redis cache", async () => {
      const orderId = oid();
      const prodId = oid();
      redisStore.set("products:all:limit:default", "cached-list");

      const deliveredOrder = {
        _id: orderId,
        status: "delivered",
        payment_status: "paid",
        payment_method: "momo",
        save: jest.fn(async function () {
          return this;
        }),
      };

      jest.spyOn(orderRepository, "findById").mockResolvedValue(deliveredOrder);
      jest.spyOn(OrderItem, "find").mockReturnValue(
        mockQueryChain([{ product_id: prodId, quantity: 2 }])
      );
      jest.spyOn(Product, "updateOne").mockResolvedValue({ modifiedCount: 1 });
      // Also stub Order.findOneAndUpdate used inside restoreOrderStock
      const { Order } = await import("../../orders/order.model.js");
      jest.spyOn(Order, "findOneAndUpdate").mockResolvedValue(null);

      await updateOrderStatus(String(orderId), "refunded");

      expect(Product.updateOne).toHaveBeenCalledWith(
        { _id: String(prodId) },
        [
          {
            $set: {
              soldCount: {
                $max: [0, { $subtract: [{ $ifNull: ["$soldCount", 0] }, 2] }],
              },
            },
          },
        ]
      );
      expect(redisStore.has("products:all:limit:default")).toBe(false);

      // Test deleteOrder on a delivered order also decrements soldCount
      jest.clearAllMocks();
      redisStore.set(`product:detail:${prodId}`, "cached");
      jest.spyOn(orderRepository, "findById").mockResolvedValue({
        _id: orderId,
        status: "delivered",
        payment_status: "paid",
      });
      jest.spyOn(orderRepository, "findByIdAndDelete").mockResolvedValue({ _id: orderId });
      jest.spyOn(OrderItem, "find").mockReturnValue(
        mockQueryChain([{ product_id: prodId, quantity: 1 }])
      );
      jest.spyOn(Product, "updateOne").mockResolvedValue({ modifiedCount: 1 });
      jest.spyOn(Order, "findOneAndUpdate").mockResolvedValue(null);

      await deleteOrder(String(orderId));
      expect(Product.updateOne).toHaveBeenCalledTimes(1);
      expect(redisStore.has(`product:detail:${prodId}`)).toBe(false);
    });
  });

  // =========================================================================
  // 2. reviewCount & avgRating updates when admin approves / hides / rejects reviews
  // =========================================================================
  describe("2. Review Approval / Hide / Reject -> reviewCount, avgRating & Cache Invalidation", () => {
    test("recalculateProductReviewStats calculates approved reviews only, rounds avgRating to 1 decimal, and invalidates Redis cache", async () => {
      const prodId = oid();
      redisStore.set(`product:detail:${prodId}`, "stale");
      redisStore.set("products:all:limit:10", "stale");
      redisStore.set("product:category:cat1:1:20", "stale");

      const aggSpy = jest.spyOn(Review, "aggregate").mockResolvedValue([
        { _id: null, avgRating: 4.6666667, count: 3 },
      ]);
      const prodUpdateSpy = jest
        .spyOn(Product, "findByIdAndUpdate")
        .mockResolvedValue({ _id: prodId, avgRating: 4.7, reviewCount: 3 });

      const result = await recalculateProductReviewStats(String(prodId));

      expect(aggSpy).toHaveBeenCalledWith([
        { $match: { product: expect.any(mongoose.Types.ObjectId), status: "approved" } },
        { $group: { _id: null, avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
      ]);
      expect(result).toEqual({ avgRating: 4.7, reviewCount: 3 });
      expect(prodUpdateSpy).toHaveBeenCalledWith(String(prodId), {
        avgRating: 4.7,
        reviewCount: 3,
        rating: 4.7,
        numReviews: 3,
      });
      expect(redisStore.has(`product:detail:${prodId}`)).toBe(false);
      expect(redisStore.has("products:all:limit:10")).toBe(false);
      expect(redisStore.has("product:category:cat1:1:20")).toBe(false);
    });

    test("recalculateProductReviewStats resets avgRating and reviewCount to 0 when no approved reviews remain", async () => {
      const prodId = oid();
      jest.spyOn(Review, "aggregate").mockResolvedValue([]);
      const prodUpdateSpy = jest
        .spyOn(Product, "findByIdAndUpdate")
        .mockResolvedValue({});

      const result = await recalculateProductReviewStats(String(prodId));

      expect(result).toEqual({ avgRating: 0, reviewCount: 0 });
      expect(prodUpdateSpy).toHaveBeenCalledWith(String(prodId), {
        avgRating: 0,
        reviewCount: 0,
        rating: 0,
        numReviews: 0,
      });
    });

    test("moderateReview supports hiding/rejecting an approved review, unfeatures it, recalculates stats, and invalidates caches", async () => {
      const revId = oid();
      const prodId = oid();
      redisStore.set(`product:detail:${prodId}`, "cached");
      redisStore.set("cache:reviews:featured", "cached-featured");

      const reviewDoc = {
        _id: revId,
        product: prodId,
        status: "approved",
        featured: true,
        consentToDisplay: true,
        save: jest.fn(async function () {
          return this;
        }),
      };

      jest.spyOn(Review, "findById").mockResolvedValue(reviewDoc);
      jest.spyOn(Review, "aggregate").mockResolvedValue([{ _id: null, avgRating: 4.0, count: 1 }]);
      const prodUpdateSpy = jest.spyOn(Product, "findByIdAndUpdate").mockResolvedValue({});

      const updated = await reviewService.moderateReview(
        String(revId),
        { status: "hidden" },
        { userId: String(oid()), role: "admin" }
      );

      expect(updated.status).toBe("hidden");
      expect(updated.featured).toBe(false);
      expect(prodUpdateSpy).toHaveBeenCalledWith(prodId, {
        avgRating: 4,
        reviewCount: 1,
        rating: 4,
        numReviews: 1,
      });
      expect(redisStore.has(`product:detail:${prodId}`)).toBe(false);
      expect(redisStore.has("cache:reviews:featured")).toBe(false);

      // Also verify rejecting triggers recalculation cleanly
      reviewDoc.status = "pending";
      await reviewService.moderateReview(
        String(revId),
        { status: "rejected" },
        { userId: String(oid()), role: "staff" }
      );
      expect(prodUpdateSpy).toHaveBeenCalledTimes(2);
    });
  });

  // =========================================================================
  // 3. Product list/detail response enrichment (colors, sizes, max 4 images)
  // =========================================================================
  describe("3. Product Response Enrichment (stats, colors, sizes, max 4 images)", () => {
    test("formatProductStatsAndVariants exposes soldCount, reviewCount, avgRating, deduped colors, aggregated sizes, and max 4 images", () => {
      const prodId = oid();
      const raw = {
        _id: prodId,
        name: "Blazer Cashmere",
        soldCount: 28,
        reviewCount: 7,
        avgRating: 4.8,
        displayProduct: ["p1.webp", "p2.webp", "p3.webp"],
        image: "p1.webp",
        variants: [
          {
            _id: oid(),
            color: "Đen",
            color_code: "#111111",
            color_key: "den",
            size: "M",
            stock: 0,
            image_url: "v-black.webp",
            position: 2,
            is_active: true,
          },
          {
            _id: oid(),
            color: "Đen",
            color_code: "#111111",
            color_key: "den",
            size: "L",
            stock: 5,
            image_url: "v-black.webp",
            position: 1,
            is_active: true,
          },
          {
            _id: oid(),
            color: "Kem",
            color_code: "#F5EFE6",
            color_key: "kem",
            size: "M",
            stock: 3,
            image_url: "v-cream.webp",
            position: 3,
            is_active: true,
          },
          {
            _id: oid(),
            color: "Xanh rêu",
            color_code: "#3B4D3B",
            color_key: "xanh-reu",
            size: "S",
            stock: 0,
            image_url: "v-olive.webp",
            position: 4,
            is_active: true,
          },
          {
            _id: oid(),
            color: "Ẩn",
            color_code: "#999999",
            color_key: "an",
            size: "XL",
            stock: 10,
            image_url: "v-hidden.webp",
            position: 5,
            is_active: false, // inactive must be excluded
          },
        ],
      };

      const formatted = formatProductStatsAndVariants(raw);

      expect(formatted.soldCount).toBe(28);
      expect(formatted.reviewCount).toBe(7);
      expect(formatted.avgRating).toBe(4.8);

      // Deduplicated colors sorted by position asc (Đen position 1, Kem position 3, Xanh rêu position 4)
      expect(formatted.colors).toEqual([
        { name: "Đen", code: "#111111", image: "v-black.webp" },
        { name: "Kem", code: "#F5EFE6", image: "v-cream.webp" },
        { name: "Xanh rêu", code: "#3B4D3B", image: "v-olive.webp" },
      ]);

      // Aggregated sizes with inStock status (M combines Đen=0 + Kem=3 => stock=3, inStock=true; S => stock=0, inStock=false)
      expect(formatted.sizes).toEqual([
        { size: "L", inStock: true, stock: 5 },
        { size: "M", inStock: true, stock: 3 },
        { size: "S", inStock: false, stock: 0 },
      ]);

      // Deduplicated images strictly capped at 4
      expect(formatted.images).toHaveLength(4);
      expect(formatted.images).toEqual([
        "p1.webp",
        "p2.webp",
        "p3.webp",
        "v-black.webp",
      ]);
    });

    test("enrichProductsForResponse batch-loads variants when product list lacks populated variants", async () => {
      const p1 = oid();
      jest.spyOn(ProductVariant, "find").mockReturnValue(
        mockQueryChain([
          {
            _id: oid(),
            product_id: p1,
            color: "Be",
            color_code: "#E6DAC3",
            size: "S",
            stock: 4,
            image_url: "be.webp",
            position: 0,
            is_active: true,
          },
        ])
      );

      const enriched = await enrichProductsForResponse([
        {
          _id: p1,
          name: "Áo Dạ",
          soldCount: 12,
          reviewCount: 4,
          avgRating: 4.5,
          displayProduct: ["main.webp"],
        },
      ]);

      expect(enriched[0].soldCount).toBe(12);
      expect(enriched[0].reviewCount).toBe(4);
      expect(enriched[0].avgRating).toBe(4.5);
      expect(enriched[0].colors).toEqual([
        { name: "Be", code: "#E6DAC3", image: "be.webp" },
      ]);
      expect(enriched[0].sizes).toEqual([{ size: "S", inStock: true, stock: 4 }]);
      expect(enriched[0].images).toEqual(["main.webp", "be.webp"]);
    });
  });

  // =========================================================================
  // 4. One-time migration script test
  // =========================================================================
  describe("4. One-Time Migration Script (migrateProductStats)", () => {
    test("migrateProductStats computes soldCount, reviewCount, and avgRating for all existing products and invalidates Redis", async () => {
      const p1 = oid();
      const p2 = oid();
      redisStore.set("products:all:limit:default", "old");
      redisStore.set(`product:detail:${p1}`, "old");

      jest.spyOn(OrderItem, "aggregate").mockResolvedValue([
        { _id: p1, soldCount: 15 },
      ]);
      jest.spyOn(Review, "aggregate").mockResolvedValue([
        { _id: p1, avgRating: 4.3333, reviewCount: 6 },
      ]);
      jest.spyOn(Product, "find").mockReturnValue(
        mockQueryChain([{ _id: p1 }, { _id: p2 }])
      );
      const bulkSpy = jest
        .spyOn(Product, "bulkWrite")
        .mockResolvedValue({ modifiedCount: 2 });

      const summary = await migrateProductStats();

      expect(summary).toEqual({
        processedProducts: 2,
        soldMatchedProducts: 1,
        reviewMatchedProducts: 1,
        modifiedCount: 2,
        dryRun: false,
      });

      expect(bulkSpy).toHaveBeenCalledWith([
        {
          updateOne: {
            filter: { _id: p1 },
            update: {
              $set: {
                soldCount: 15,
                reviewCount: 6,
                avgRating: 4.3,
                rating: 4.3,
                numReviews: 6,
              },
            },
          },
        },
        {
          updateOne: {
            filter: { _id: p2 },
            update: {
              $set: {
                soldCount: 0,
                reviewCount: 0,
                avgRating: 0,
                rating: 0,
                numReviews: 0,
              },
            },
          },
        },
      ]);

      expect(redisStore.has("products:all:limit:default")).toBe(false);
      expect(redisStore.has(`product:detail:${p1}`)).toBe(false);
    });
  });
});
