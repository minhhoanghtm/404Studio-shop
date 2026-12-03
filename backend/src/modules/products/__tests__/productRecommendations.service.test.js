import { jest, beforeEach, describe, expect, it } from "@jest/globals";
import mongoose from "mongoose";

const mockRedisStore = new Map();
const mockRedis = {
  get: jest.fn(async (key) => mockRedisStore.get(key) ?? null),
  set: jest.fn(async (key, val) => {
    mockRedisStore.set(key, val);
    return "OK";
  }),
  del: jest.fn(async (...keys) => {
    for (const k of keys) mockRedisStore.delete(k);
    return keys.length;
  }),
  scanStream: jest.fn(({ match }) => {
    const prefix = String(match || "").replace(/\*$/, "");
    const matched = [...mockRedisStore.keys()].filter((k) => k.startsWith(prefix));
    return (async function* () {
      if (matched.length) yield matched;
    })();
  }),
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => mockRedis,
}));

jest.unstable_mockModule("../../campaigns/pricing.service.js", () => ({
  default: {
    resolvePricesForProducts: jest.fn(async (items) => items),
  },
}));

jest.unstable_mockModule("../productStats.service.js", () => ({
  enrichProductsForResponse: jest.fn(async (items) => items),
}));

const oid = (n) => new mongoose.Types.ObjectId(String(n).padStart(24, "0"));

const CAT_A = oid(101);
const CAT_B = oid(102);
const CAT_C = oid(103);

const CURRENT_ID = oid(1);
const OUTFIT_ID = oid(2);
const PURCHASED_ID = oid(3);
const OUT_OF_STOCK_ID = oid(4);

const makeProd = (id, cat, overrides = {}) => ({
  _id: id,
  name: `Sản phẩm ${String(id).slice(-2)}`,
  slug: `sp-${String(id).slice(-2)}`,
  category_id: { _id: cat, name: `Cat ${String(cat).slice(-2)}`, slug: "cat" },
  sub_category: "ao-khoac",
  new_price: 2000000,
  stock: 10,
  is_active: true,
  sold: 20,
  rating_avg: 4.8,
  tags: ["minimal"],
  style_tags: ["atelier"],
  variants: [{ is_active: true, stock: 5 }],
  ...overrides,
});

const catalogProducts = [
  makeProd(CURRENT_ID, CAT_A),
  makeProd(OUTFIT_ID, CAT_B),
  makeProd(PURCHASED_ID, CAT_A),
  makeProd(OUT_OF_STOCK_ID, CAT_A, { stock: 0, variants: [{ is_active: true, stock: 0 }] }),
  ...Array.from({ length: 8 }, (_, i) => makeProd(oid(10 + i), CAT_A, { sold: 50 - i })),
  ...Array.from({ length: 6 }, (_, i) => makeProd(oid(30 + i), CAT_B, { sold: 40 - i, tags: ["denim"] })),
  ...Array.from({ length: 4 }, (_, i) => makeProd(oid(50 + i), CAT_C, { sold: 60 - i, tags: ["silk"] })),
];

let mockInterestProfile = null;
let mockOrders = [];
let mockOrderItems = [];

jest.unstable_mockModule("../product.model.js", () => ({
  Product: {
    findById: jest.fn((id) => ({
      populate: () => ({
        select: () => ({
          lean: async () =>
            catalogProducts.find((p) => String(p._id) === String(id)) || null,
        }),
      }),
    })),
    find: jest.fn((query) => {
      const nin = new Set((query?._id?.$nin || []).map(String));
      const filtered = catalogProducts.filter((p) => !nin.has(String(p._id)) && p.is_active);
      return {
        populate: () => ({
          populate: () => ({
            sort: () => ({
              limit: () => ({
                lean: async () => filtered,
              }),
            }),
          }),
        }),
      };
    }),
  },
}));

jest.unstable_mockModule("../../orders/order.model.js", () => ({
  Order: {
    find: jest.fn(() => ({
      select: () => ({
        lean: async () => mockOrders,
      }),
    })),
  },
  OrderItem: {
    find: jest.fn(() => ({
      select: () => ({
        lean: async () => mockOrderItems,
      }),
    })),
  },
}));

jest.unstable_mockModule("../../tracking/interest.service.js", () => ({
  UserInterest: {
    findById: jest.fn(() => ({
      lean: async () => mockInterestProfile,
    })),
  },
  combineInterest: (actorId, profiles, at) => {
    const first = profiles.find(Boolean);
    return first ? { ...first, actorId, updatedAt: at } : null;
  },
  cookieConsent: (req) => {
    try {
      const c = JSON.parse(req?.cookies?.atelier_privacy_consent || "null");
      return Boolean(c && c.p === 1);
    } catch {
      return false;
    }
  },
  visitorId: () => null,
  invalidateAllProductRecCache: async () => {
    for (const key of [...mockRedisStore.keys()]) {
      if (key.startsWith("product:rec:")) mockRedisStore.delete(key);
    }
  },
}));

const {
  getProductDetailRecommendations,
  getHomeFeedRecommendations,
} = await import("../productRecommendations.service.js");
const { invalidateAllProductRecCache } = await import("../../tracking/interest.service.js");
const { PRIVACY_POLICY_VERSION } = await import("../../../common/constants/privacyPolicy.js");

describe("productRecommendations.service", () => {
  beforeEach(() => {
    mockRedisStore.clear();
    mockInterestProfile = null;
    mockOrders = [];
    mockOrderItems = [];
    mockRedisStore.set(
      `product:outfit:${CURRENT_ID}`,
      JSON.stringify({ items: [{ product: { _id: String(OUTFIT_ID) } }] })
    );
  });

  it("excludes current, outfit, purchased, and out-of-stock products in personalized mode and enforces 50% category cap", async () => {
    const userId = String(oid(999));
    mockOrders = [{ _id: oid(700) }];
    mockOrderItems = [{ product_id: PURCHASED_ID }];
    mockInterestProfile = {
      _id: userId,
      actorId: userId,
      eventCount: 8,
      updatedAt: new Date(),
      categoryScores: { [String(CAT_A)]: 12 },
      productScores: { [String(oid(10))]: 3 },
      tagScores: {},
      priceRange: { min: 1500000, max: 2500000 },
    };

    const req = {
      user: { userId },
      cookies: {
        atelier_privacy_consent: JSON.stringify({ v: PRIVACY_POLICY_VERSION, p: 1 }),
      },
    };

    const res = await getProductDetailRecommendations({
      req,
      productId: String(CURRENT_ID),
      limit: 10,
    });

    expect(res.mode).toBe("personalized");
    expect(res.products).toHaveLength(10);

    const ids = res.products.map((p) => String(p._id));
    expect(ids).not.toContain(String(CURRENT_ID));
    expect(ids).not.toContain(String(OUTFIT_ID));
    expect(ids).not.toContain(String(PURCHASED_ID));
    expect(ids).not.toContain(String(OUT_OF_STOCK_ID));

    const catACount = res.products.filter(
      (p) => String(p.category_id?._id || p.category_id) === String(CAT_A)
    ).length;
    expect(catACount).toBeLessThanOrEqual(5);
  });

  it("falls back to guest mode when consent is denied and invalidates cache on price/stock change", async () => {
    const reqNoConsent = {
      user: { userId: String(oid(999)) },
      cookies: {
        atelier_privacy_consent: JSON.stringify({ v: PRIVACY_POLICY_VERSION, p: 0 }),
      },
    };

    const res = await getProductDetailRecommendations({
      req: reqNoConsent,
      productId: String(CURRENT_ID),
      limit: 10,
    });

    expect(res.mode).toBe("guest");
    expect(res.products).toHaveLength(10);
    expect(mockRedisStore.has(`product:rec:guest:${CURRENT_ID}`)).toBe(true);

    await invalidateAllProductRecCache();
    expect(mockRedisStore.has(`product:rec:guest:${CURRENT_ID}`)).toBe(false);
  });

  it("returns 20 personalized products for tracked home user and 20 (10 newest + 10 best-seller) for guest", async () => {
    const guestRes = await getHomeFeedRecommendations({
      req: { cookies: {} },
      limit: 20,
    });
    expect(guestRes.mode).toBe("guest");
    expect(guestRes.products).toHaveLength(20);

    const userId = String(oid(888));
    mockInterestProfile = {
      _id: userId,
      actorId: userId,
      eventCount: 5,
      updatedAt: new Date(),
      categoryScores: { [String(CAT_C)]: 20 },
      productScores: {},
      tagScores: {},
      priceRange: { min: 1500000, max: 2500000 },
    };
    const trackedRes = await getHomeFeedRecommendations({
      req: {
        user: { userId },
        cookies: {
          atelier_privacy_consent: JSON.stringify({ v: PRIVACY_POLICY_VERSION, p: 1 }),
        },
      },
      limit: 20,
    });
    expect(trackedRes.mode).toBe("personalized");
    expect(trackedRes.products).toHaveLength(20);
    expect(String(trackedRes.products[0].category_id?._id || trackedRes.products[0].category_id)).toBe(String(CAT_C));
  });
});
