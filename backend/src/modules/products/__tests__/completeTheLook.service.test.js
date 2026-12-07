import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockProductFindOne = jest.fn();
const mockProductFind = jest.fn();
const mockOutfitFind = jest.fn();
const mockOrderItemAggregate = jest.fn();
const mockResolvePricesForProducts = jest.fn(async (items) => items);
const mockEnrichProductsForResponse = jest.fn(async (items) => items);
const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisDel = jest.fn();

jest.unstable_mockModule("../product.model.js", () => ({
  Product: {
    findOne: mockProductFindOne,
    find: mockProductFind,
  },
}));

jest.unstable_mockModule("../../outfits/outfit.model.js", () => ({
  Outfit: {
    find: mockOutfitFind,
  },
}));

jest.unstable_mockModule("../../orders/order.model.js", () => ({
  OrderItem: {
    aggregate: mockOrderItemAggregate,
  },
}));

jest.unstable_mockModule("../../campaigns/pricing.service.js", () => ({
  default: {
    resolvePricesForProducts: mockResolvePricesForProducts,
  },
}));

jest.unstable_mockModule("../productStats.service.js", () => ({
  enrichProductsForResponse: mockEnrichProductsForResponse,
}));

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => ({
    get: mockRedisGet,
    set: mockRedisSet,
    del: mockRedisDel,
    scanStream: async function* () {
      yield ["ctl:1", "ctl:2"];
    },
  }),
}));

const {
  getCompleteTheLook,
  invalidateCompleteTheLookCache,
  isProductInStock,
  CTL_TTL_SECONDS,
} = await import("../completeTheLook.service.js");

function makeChain(result) {
  const chain = {
    populate: () => chain,
    select: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe("completeTheLook.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
    mockRedisDel.mockResolvedValue(1);
    mockOrderItemAggregate.mockResolvedValue([]);
  });

  it("throws 400 AppError for invalid productId", async () => {
    await expect(getCompleteTheLook("invalid-id")).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("returns cached payload immediately on Redis hit", async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const cachedPayload = { sourceProductId: id, items: [], totalPrice: 0 };
    mockRedisGet.mockResolvedValueOnce(JSON.stringify(cachedPayload));

    const result = await getCompleteTheLook(id);
    expect(result).toEqual(cachedPayload);
    expect(mockRedisGet).toHaveBeenCalledWith(`ctl:${id}`);
    expect(mockProductFindOne).not.toHaveBeenCalled();
  });

  it("checks stock correctly for products with and without variants", () => {
    expect(isProductInStock({ is_active: true, stock: 5 })).toBe(true);
    expect(isProductInStock({ is_active: true, stock: 0 })).toBe(false);
    expect(isProductInStock({ is_active: false, stock: 10 })).toBe(false);
    expect(
      isProductInStock({
        is_active: true,
        variants: [{ is_active: true, sizes: [{ size: "M", stock: 2, is_active: true }] }],
      })
    ).toBe(true);
    expect(
      isProductInStock({
        is_active: true,
        variants: [{ is_active: true, sizes: [{ size: "M", stock: 0, is_active: true }] }],
      })
    ).toBe(false);
  });

  it("prioritizes Outfit -> Co-purchased -> Rule-based, deduplicates, filters out-of-stock, enforces 1 per category and max 4 items", async () => {
    const currentId = new mongoose.Types.ObjectId();
    const catCurrent = new mongoose.Types.ObjectId();
    const catBottom = new mongoose.Types.ObjectId();
    const catShoes = new mongoose.Types.ObjectId();
    const catBag = new mongoose.Types.ObjectId();
    const catAcc = new mongoose.Types.ObjectId();

    const pBottom = {
      _id: new mongoose.Types.ObjectId(),
      name: "Quần Tây",
      category_id: { _id: catBottom, name: "Quần" },
      new_price: 800000,
      stock: 5,
      is_active: true,
    };
    const pBottomDupCat = {
      _id: new mongoose.Types.ObjectId(),
      name: "Quần Jeans",
      category_id: { _id: catBottom, name: "Quần" },
      new_price: 700000,
      stock: 5,
      is_active: true,
    };
    const pOutOfStock = {
      _id: new mongoose.Types.ObjectId(),
      name: "Giày Hết Hàng",
      category_id: { _id: catShoes, name: "Giày" },
      new_price: 1200000,
      stock: 0,
      is_active: true,
    };
    const pShoes = {
      _id: new mongoose.Types.ObjectId(),
      name: "Giày Loafer",
      category_id: { _id: catShoes, name: "Giày" },
      new_price: 1500000,
      stock: 3,
      is_active: true,
    };
    const pBag = {
      _id: new mongoose.Types.ObjectId(),
      name: "Túi Tote",
      category_id: { _id: catBag, name: "Túi" },
      new_price: 900000,
      stock: 4,
      is_active: true,
    };
    const pAcc = {
      _id: new mongoose.Types.ObjectId(),
      name: "Thắt Lưng",
      category_id: { _id: catAcc, name: "Phụ kiện" },
      new_price: 400000,
      tags: ["minimal"],
      style: "minimal",
      stock: 6,
      is_active: true,
    };

    mockProductFindOne.mockReturnValueOnce(
      makeChain({
        _id: currentId,
        name: "Áo Sơ Mi",
        category_id: { _id: catCurrent, name: "Áo" },
        tags: ["minimal"],
        style: "minimal",
        new_price: 600000,
      })
    );

    mockOutfitFind.mockReturnValueOnce(
      makeChain([
        {
          _id: new mongoose.Types.ObjectId(),
          name: "Bộ Công Sở",
          image: "/img/outfit.jpg",
          tags: ["minimal"],
          products: [currentId, pBottom._id, pBottomDupCat._id, pOutOfStock._id],
        },
      ])
    );

    // Tier 1 loadProductsByIds
    mockProductFind.mockReturnValueOnce(makeChain([pBottom, pBottomDupCat, pOutOfStock]));

    // Tier 2 co-purchased (MongoDB $group returns _id)
    mockOrderItemAggregate.mockResolvedValueOnce([
      { _id: String(pBottom._id), frequency: 10 }, // duplicate of tier 1
      { _id: String(pShoes._id), frequency: 7 },
      { _id: String(pBag._id), frequency: 4 },
    ]);
    mockProductFind.mockReturnValueOnce(makeChain([pShoes, pBag]));

    // Tier 3 rule-based fallback
    mockProductFind.mockReturnValueOnce(makeChain([pAcc]));

    const result = await getCompleteTheLook(String(currentId));

    expect(result.items).toHaveLength(4);
    expect(result.items.map((i) => String(i.product._id))).toEqual([
      String(pBottom._id),
      String(pShoes._id),
      String(pBag._id),
      String(pAcc._id),
    ]);
    expect(result.items.map((i) => i.source)).toEqual([
      "outfit",
      "co_purchased",
      "co_purchased",
      "rule_based",
    ]);
    expect(result.totalPrice).toBe(800000 + 1500000 + 900000 + 400000);
    expect(mockRedisSet).toHaveBeenCalledWith(
      `ctl:${String(currentId)}`,
      expect.any(String),
      "EX",
      CTL_TTL_SECONDS
    );
  });

  it("invalidates specific or all ctl:* cache keys", async () => {
    await invalidateCompleteTheLookCache("abc123");
    expect(mockRedisDel).toHaveBeenCalledWith("ctl:abc123");

    await invalidateCompleteTheLookCache();
    expect(mockRedisDel).toHaveBeenCalledWith("ctl:1", "ctl:2");
  });
});
