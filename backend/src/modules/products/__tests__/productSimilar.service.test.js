import { jest } from "@jest/globals";
import mongoose from "mongoose";

const redisStore = new Map();
const redisMock = {
  get: jest.fn(async (key) => redisStore.get(key) ?? null),
  set: jest.fn(async (key, value) => {
    redisStore.set(key, value);
    return "OK";
  }),
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => redisMock,
  default: () => redisMock,
}));

const resolvePricesForProducts = jest.fn(async (products) => products);
jest.unstable_mockModule("../../campaigns/pricing.service.js", () => ({
  default: { resolvePricesForProducts },
}));

const enrichProductsForResponse = jest.fn(async (products) => products);
jest.unstable_mockModule("../productStats.service.js", () => ({
  enrichProductsForResponse,
}));

const { Product } = await import("../product.model.js");
const {
  getSimilarProducts,
  scoreSimilarProduct,
  SIMILAR_LIMIT,
  SIMILAR_TTL_SECONDS,
} = await import("../productSimilar.service.js");

function queryResult(value) {
  return {
    select: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn(async () => value),
  };
}

describe("similar product recommendations", () => {
  beforeEach(() => {
    redisStore.clear();
    jest.clearAllMocks();
  });

  test("scores shared style and tags above price proximity alone", () => {
    const current = { new_price: 1_000_000, tags: ["linen", "tailored"], style: "minimal resort" };
    const matching = { new_price: 1_300_000, tags: ["linen"], style: "minimal" };
    const onlyClosePrice = { new_price: 1_010_000, tags: ["denim"], style: "street" };
    expect(scoreSimilarProduct(current, matching)).toBeGreaterThan(scoreSimilarProduct(current, onlyClosePrice));
  });

  test("filters the same category, active stock and ±40% price, ranks to seven, then caches for ten minutes", async () => {
    const productId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const current = {
      _id: productId,
      category_id: categoryId,
      new_price: 1_000_000,
      tags: ["linen", "tailored"],
      style: "minimal",
      style_tags: ["architectural"],
    };
    const candidates = Array.from({ length: 9 }, (_, index) => ({
      _id: new mongoose.Types.ObjectId(),
      new_price: 900_000 + index * 10_000,
      tags: index === 8 ? ["linen", "tailored"] : ["other"],
      style: index === 8 ? "minimal" : "classic",
      style_tags: index === 8 ? ["architectural"] : [],
      rating: 4 + index / 10,
      stock: 2,
    }));

    const findByIdSpy = jest.spyOn(Product, "findById").mockReturnValue(queryResult(current));
    const candidateQuery = queryResult(candidates);
    const findSpy = jest.spyOn(Product, "find").mockReturnValue(candidateQuery);

    const result = await getSimilarProducts(String(productId));
    expect(result).toHaveLength(SIMILAR_LIMIT);
    expect(String(result[0]._id)).toBe(String(candidates[8]._id));
    expect(findSpy).toHaveBeenCalledWith({
      _id: { $ne: productId },
      category_id: categoryId,
      is_active: true,
      stock: { $gt: 0 },
      new_price: { $gte: 600_000, $lte: 1_400_000 },
    });
    expect(candidateQuery.populate).toHaveBeenCalledWith({
      path: "variants",
      match: { is_active: { $ne: false }, stock: { $gt: 0 } },
    });
    expect(redisMock.set).toHaveBeenCalledWith(
      `product:similar:${productId}`,
      expect.any(String),
      "EX",
      SIMILAR_TTL_SECONDS
    );

    const cached = await getSimilarProducts(String(productId));
    expect(cached).toEqual(JSON.parse(JSON.stringify(result)));
    expect(findByIdSpy).toHaveBeenCalledTimes(1);
    expect(findSpy).toHaveBeenCalledTimes(1);
  });

  test("rejects an invalid product id before querying", async () => {
    await expect(getSimilarProducts("not-an-object-id")).rejects.toMatchObject({ statusCode: 400 });
  });
});
