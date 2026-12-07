import { jest, describe, expect, test, beforeEach } from "@jest/globals";

const mockOrderRepo = {
  find: jest.fn(),
  countDocuments: jest.fn(),
};

const mockProductRepo = {
  countDocuments: jest.fn(),
  findPaginated: jest.fn(),
};

const mockCategoryFind = jest.fn();

jest.unstable_mockModule("../order.repository.js", () => ({
  default: mockOrderRepo,
}));

jest.unstable_mockModule("../../products/product.repository.js", () => ({
  default: mockProductRepo,
}));

jest.unstable_mockModule("../../categories/category.model.js", () => ({
  default: { find: mockCategoryFind },
}));

const { getAllOrders } = await import("../queries/order.query.js");
const { searchProducts } = await import("../../products/queries/product.query.js");

describe("Order & Product Query Hardening", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOrderRepo.find.mockResolvedValue([]);
    mockOrderRepo.countDocuments.mockResolvedValue(0);
    mockProductRepo.countDocuments.mockResolvedValue(0);
    mockProductRepo.findPaginated.mockResolvedValue([]);
    mockCategoryFind.mockReturnValue({
      select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
    });
  });

  test("escapes regex special characters and clamps pagination in getAllOrders", async () => {
    const result = await getAllOrders({
      page: -5,
      limit: 9999,
      search: "([unclosed.*regex+",
    });

    expect(result.pagination).toEqual({
      page: 1,
      limit: 100,
      total: 0,
      totalPages: 0,
    });
    expect(mockOrderRepo.find).toHaveBeenCalledTimes(1);
    const [filterArg, , skipArg, limitArg] = mockOrderRepo.find.mock.calls[0];
    expect(skipArg).toBe(0);
    expect(limitArg).toBe(100);
    expect(() => new RegExp(filterArg.$or[0]["shipping_address.full_name"].$regex, "i")).not.toThrow();
  });

  test("escapes category regex slugs and applies subCategory filter in searchProducts", async () => {
    await searchProducts({
      category: "ao+[women(",
      subCategory: "Outerwear",
      page: 1,
      limit: 12,
    });

    expect(mockCategoryFind).toHaveBeenCalledTimes(1);
    const catQuery = mockCategoryFind.mock.calls[0][0];
    const nameRegex = catQuery.$or[1].name.$in[0];
    expect(nameRegex).toBeInstanceOf(RegExp);
    expect(nameRegex.source).toContain("\\[women\\(");

    const [prodQuery] = mockProductRepo.findPaginated.mock.calls[0];
    expect(Array.isArray(prodQuery.$and)).toBe(true);
    expect(prodQuery.$and[0].$or[0].style).toBeInstanceOf(RegExp);
    expect(prodQuery.$and[0].$or[0].style.source).toContain("Outerwear");
  });
});
