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
  buildSearchCacheKey,
  withProductSearchCache,
  invalidateProductSearchCache,
} = await import("../productSearchCache.helper.js");

describe("productSearchCache.helper", () => {
  beforeEach(() => {
    store.clear();
    jest.clearAllMocks();
    process.env.SEARCH_CACHE_ENABLE_IN_TEST = "1";
  });

  it("caches normalized search results and invalidates O(1) via catalog version bump", async () => {
    expect(buildSearchCacheKey("1", { keyword: "  Áo Vest " })).toBe(
      buildSearchCacheKey("1", { search: "áo vest" })
    );

    const computeFn = jest.fn(async () => ({ products: [{ id: "p1" }], total: 1 }));
    const first = await withProductSearchCache({ keyword: "Áo Vest" }, computeFn);
    const second = await withProductSearchCache({ search: "áo vest" }, computeFn);

    expect(first).toEqual({ products: [{ id: "p1" }], total: 1 });
    expect(second).toEqual(first);
    expect(computeFn).toHaveBeenCalledTimes(1);

    await invalidateProductSearchCache();
    const third = await withProductSearchCache({ keyword: "áo vest" }, computeFn);
    expect(third).toEqual(first);
    expect(computeFn).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent cache misses with single-flight and bypasses includeInactive", async () => {
    let resolveCompute;
    const computeFn = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveCompute = resolve;
        })
    );

    const p1 = withProductSearchCache({ keyword: "blazer" }, computeFn);
    const p2 = withProductSearchCache({ keyword: "blazer" }, computeFn);
    await new Promise((r) => setTimeout(r, 10));
    resolveCompute({ products: [{ id: "b1" }] });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(computeFn).toHaveBeenCalledTimes(1);

    const adminCompute = jest.fn(async () => ({ products: [{ id: "inactive" }] }));
    await withProductSearchCache({ keyword: "blazer", includeInactive: true }, adminCompute);
    await withProductSearchCache({ keyword: "blazer", includeInactive: true }, adminCompute);
    expect(adminCompute).toHaveBeenCalledTimes(2);
  });
});
