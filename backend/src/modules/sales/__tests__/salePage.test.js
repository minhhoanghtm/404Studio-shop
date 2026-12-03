import { describe, expect, it } from "@jest/globals";
import { selectSalePage } from "../salePage.service.js";

const now = Date.parse("2026-12-03T12:00:00Z");
const before = new Date(now - 10_000).toISOString();
const after = new Date(now + 10_000).toISOString();
const offer = (id, overrides = {}) => ({
  productId: String(id), categoryId: "coats", sizes: ["M"], discountPercent: 30,
  salePrice: 700_000, price: 1_000_000, savings: 300_000, saleStartAt: before,
  saleEndAt: after, saleStock: 4, inStock: true, soldCount: 2, ...overrides,
});

describe("sale catalog", () => {
  it("excludes expired, upcoming and exhausted offers before producing statistics", () => {
    const result = selectSalePage([
      offer("live"), offer("expired", { saleEndAt: before }),
      offer("upcoming", { saleStartAt: after }), offer("exhausted", { saleStock: 0 }),
    ], {}, now);
    expect(result.products.map((item) => item.productId)).toEqual(["live"]);
    expect(result.stats).toEqual({ count: 1, maxDiscount: 30, maxSavings: 300_000, endsAt: after });
    expect(result.products[0].salePrice).toBe(700_000);
  });

  it("combines sale filters and sorts matching offers by actual sale price", () => {
    const result = selectSalePage([
      offer("high"), offer("low", { salePrice: 600_000, discountPercent: 40 }),
      offer("small", { sizes: ["S"] }), offer("sold-out", { inStock: false }),
      offer("other", { categoryId: "bags" }), offer("smaller-discount", { discountPercent: 20 }),
    ], { discount: "30+", size: "M", stock: "1", category: "coats", minPrice: "500000", maxPrice: "750000", sort: "price" }, now);
    expect(result.products.map((item) => item.productId)).toEqual(["low", "high"]);
  });

  it("returns 30 items on the first page and clamps to the final five", () => {
    const offers = Array.from({ length: 35 }, (_, i) => offer(i));
    const first = selectSalePage(offers, {}, now);
    const last = selectSalePage(offers, { page: "80" }, now);
    expect(first.products).toHaveLength(30);
    expect(last.products).toHaveLength(5);
    expect(last.pagination).toEqual({ page: 2, totalPages: 2, total: 35, limit: 30 });
    expect(last.products.every((item) => !first.products.includes(item))).toBe(true);
  });
});
