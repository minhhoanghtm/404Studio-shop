import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockFindById = jest.fn();
const mockFind = jest.fn();
const mockResolvePricesForProducts = jest.fn(async (items) => items);
const mockEnrichProductsForResponse = jest.fn(async (items) => items);
const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();

jest.unstable_mockModule("../product.model.js", () => ({
  Product: {
    findById: mockFindById,
    find: mockFind,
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
  }),
}));

const {
  classifyGarmentGroup,
  classifyGender,
  getProductOutfit,
} = await import("../productOutfit.service.js");

describe("productOutfit.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue("OK");
  });

  it("classifies garment groups and gender accurately", () => {
    expect(classifyGarmentGroup({ name: "Áo Khoác Bomber Unisex" })).toBe("outerwear");
    expect(classifyGarmentGroup({ name: "Quần Tây Ống Đứng Nam" })).toBe("bottom");
    expect(classifyGarmentGroup({ name: "Quần Jeans Nữ Ống Rộng Baggy" })).toBe("bottom");
    expect(classifyGarmentGroup({ name: "Áo Sơ Mi Lụa Nữ" })).toBe("top");
    expect(classifyGarmentGroup({ name: "Áo sơ mi Oxford Basic" })).toBe("top");
    expect(classifyGarmentGroup({ name: "Giày Loafer Da Bò" })).toBe("shoes");
    expect(classifyGarmentGroup({ name: "Túi Tote Da Minimal" })).toBe("bag");
    expect(classifyGarmentGroup({ name: "Thắt Lưng Da Bản Nhỏ" })).toBe("accessory");

    expect(classifyGender({ name: "Quần Tây Nam", category: "men" })).toBe("men");
    expect(classifyGender({ name: "Áo Sơ Mi Nữ", category: "women" })).toBe("women");
    expect(classifyGender({ name: "Áo Khoác Bomber Unisex" })).toBe("unisex");
  });

  it("returns complementary in-stock outfit items without repeating current garment group and caches in Redis", async () => {
    const productId = new mongoose.Types.ObjectId();
    const current = {
      _id: productId,
      name: "Áo Khoác Bomber Unisex",
      new_price: 589000,
      tags: ["streetwear", "minimal"],
      style: "minimal",
      gender: "unisex",
    };

    const sameGroupJacket = {
      _id: new mongoose.Types.ObjectId(),
      name: "Áo Khoác Denim Khác",
      new_price: 550000,
      tags: ["streetwear"],
      stock: 5,
    };
    const topItem = {
      _id: new mongoose.Types.ObjectId(),
      name: "Áo Thun Cotton Cơ Bản",
      new_price: 290000,
      tags: ["streetwear", "minimal"],
      stock: 10,
    };
    const bottomItem = {
      _id: new mongoose.Types.ObjectId(),
      name: "Quần Tây Ống Suông",
      new_price: 490000,
      tags: ["minimal"],
      stock: 8,
    };
    const shoesItem = {
      _id: new mongoose.Types.ObjectId(),
      name: "Giày Sneaker Da Trắng",
      new_price: 890000,
      tags: ["streetwear"],
      stock: 4,
    };

    mockFindById.mockReturnValue({
      populate: () => ({
        select: () => ({
          lean: async () => current,
        }),
      }),
    });

    mockFind.mockReturnValue({
      populate: () => ({
        populate: () => ({
          limit: () => ({
            lean: async () => [sameGroupJacket, topItem, bottomItem, shoesItem],
          }),
        }),
      }),
    });

    const result = await getProductOutfit(String(productId));

    expect(result.sourceGroup).toBe("outerwear");
    expect(result.items).toHaveLength(3);
    expect(result.items.map((i) => i.slot)).toEqual(["top", "bottom", "shoes"]);
    expect(result.items.some((i) => i.product.name === sameGroupJacket.name)).toBe(false);
    expect(result.stylistNote).toContain("Áo Khoác Bomber Unisex");
    expect(mockRedisSet).toHaveBeenCalledWith(
      `product:outfit:${productId}`,
      expect.any(String),
      "EX",
      600
    );

    // Second call serves from Redis cache
    mockRedisGet.mockResolvedValueOnce(JSON.stringify(result));
    const cached = await getProductOutfit(String(productId));
    expect(cached.items).toHaveLength(3);
    expect(mockFindById).toHaveBeenCalledTimes(1);
  });

  it("throws 400 for invalid product ID", async () => {
    await expect(getProductOutfit("not-a-valid-id")).rejects.toMatchObject({ statusCode: 400 });
  });
});
