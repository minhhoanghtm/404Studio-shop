import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const store = new Map();
const mockRedis = {
  status: "ready",
  get: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
  set: jest.fn(async (key, val) => {
    store.set(key, val);
    return "OK";
  }),
  incr: jest.fn(async (key) => {
    const next = Number(store.get(key) || "0") + 1;
    store.set(key, String(next));
    return next;
  }),
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => mockRedis,
}));

const {
  withCategoriesCache,
  invalidateCategoriesCache,
} = await import("../categoryCache.helper.js");

describe("categoryCache.helper", () => {
  beforeEach(() => {
    store.clear();
    jest.clearAllMocks();
    process.env.CATEGORIES_CACHE_ENABLE_IN_TEST = "1";
  });

  it("caches categories list and invalidates O(1) via version increment", async () => {
    const computeFn = jest.fn(async () => [{ _id: "c1", name: "Áo Vest", productCount: 5 }]);

    const first = await withCategoriesCache("all", computeFn);
    const second = await withCategoriesCache("all", computeFn);

    expect(first).toEqual([{ _id: "c1", name: "Áo Vest", productCount: 5 }]);
    expect(second).toEqual(first);
    expect(computeFn).toHaveBeenCalledTimes(1);

    await invalidateCategoriesCache();
    const updatedCompute = jest.fn(async () => [{ _id: "c1", name: "Áo Vest Mới", productCount: 6 }]);
    const third = await withCategoriesCache("all", updatedCompute);
    expect(third).toEqual([{ _id: "c1", name: "Áo Vest Mới", productCount: 6 }]);
    expect(updatedCompute).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent cold cache requests with single-flight", async () => {
    let resolveCompute;
    const computeFn = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveCompute = resolve;
        })
    );

    const p1 = withCategoriesCache("all", computeFn);
    const p2 = withCategoriesCache("all", computeFn);
    const p3 = withCategoriesCache("all", computeFn);
    await new Promise((r) => setTimeout(r, 10));
    resolveCompute([{ _id: "c2", name: "Quần Tây" }]);

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1).toEqual(r2);
    expect(r2).toEqual(r3);
    expect(computeFn).toHaveBeenCalledTimes(1);
  });
});
