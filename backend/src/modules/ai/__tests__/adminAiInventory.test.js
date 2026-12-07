import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockProductFind = jest.fn();
const mockVariantFind = jest.fn();

jest.unstable_mockModule("../../products/product.model.js", () => ({
  default: {
    find: mockProductFind,
  },
  ProductVariant: {
    find: mockVariantFind,
  },
}));

const {
  getInventorySummary,
  getLowStockProducts,
  searchAdminProducts,
} = await import("../services/adminAiTools.service.js");

function makeChain(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe("adminAiTools inventory stock calculation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("computes inventory summary using variant stock instead of stale product.stock=0", async () => {
    const p1 = new mongoose.Types.ObjectId();
    const p2 = new mongoose.Types.ObjectId();

    mockProductFind.mockReturnValueOnce(
      makeChain([
        { _id: p1, stock: 0, totalStock: 0 },
        { _id: p2, stock: 0, totalStock: 0 },
      ])
    );

    mockVariantFind.mockReturnValueOnce(
      makeChain([
        { product_id: p1, stock: 12, sizes: [{ size: "M", stock: 12, is_active: true }], is_active: true },
        { product_id: p2, stock: 3, sizes: [{ size: "S", stock: 3, is_active: true }], is_active: true },
      ])
    );

    const summary = await getInventorySummary();
    expect(summary.totalActiveProducts).toBe(2);
    expect(summary.totalStockUnits).toBe(15);
    expect(summary.outOfStockCount).toBe(0);
    expect(summary.lowStockCount).toBe(1);
  });

  it("returns low stock products and searchAdminProducts using variant stock", async () => {
    const p1 = new mongoose.Types.ObjectId();
    const p2 = new mongoose.Types.ObjectId();

    mockProductFind.mockReturnValueOnce(
      makeChain([
        { _id: p1, name: "Áo Lụa", slug: "ao-lua", stock: 0, new_price: 500000, sold: 2, is_active: true },
        { _id: p2, name: "Quần Âu", slug: "quan-au", stock: 0, new_price: 700000, sold: 1, is_active: true },
      ])
    );
    mockVariantFind.mockReturnValueOnce(
      makeChain([
        { product_id: p1, stock: 2, sizes: [{ size: "M", stock: 2, is_active: true }], is_active: true },
        { product_id: p2, stock: 20, sizes: [{ size: "L", stock: 20, is_active: true }], is_active: true },
      ])
    );

    const lowStock = await getLowStockProducts({ threshold: 5 });
    expect(lowStock.count).toBe(1);
    expect(lowStock.products[0].name).toBe("Áo Lụa");
    expect(lowStock.products[0].stock).toBe(2);

    mockProductFind.mockReturnValueOnce(
      makeChain([
        { _id: p1, name: "Áo Lụa", slug: "ao-lua", stock: 0, new_price: 500000, old_price: 600000, sold: 2, is_active: true },
      ])
    );
    mockVariantFind.mockReturnValueOnce(
      makeChain([
        { product_id: p1, stock: 2, sizes: [{ size: "M", stock: 2, is_active: true }], is_active: true },
      ])
    );

    const searchRes = await searchAdminProducts({ inStock: true });
    expect(searchRes.totalFound).toBe(1);
    expect(searchRes.products[0].stock).toBe(2);
  });
});
