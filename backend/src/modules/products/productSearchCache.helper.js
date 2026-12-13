import crypto from "node:crypto";
import { getRedisConnection } from "../../configs/redis.js";
import { invalidateCategoriesCache } from "../categories/categoryCache.helper.js";

const CATALOG_VERSION_KEY = "search:catalog_version";
const SEARCH_CACHE_TTL_SEC = 120;
const L1_CACHE_TTL_MS = 5000;
const L1_CACHE_MAX_ENTRIES = 200;
const _inFlightSearches = new Map();
const _l1Cache = new Map();

if (typeof process?.on === "function") {
  process.on("message", (msg) => {
    if (msg?.type === "cache:invalidate" && msg?.scope === "catalog") {
      _l1Cache.clear();
    }
  });
}

const setL1Cache = (key, value) => {
  if (_l1Cache.size >= L1_CACHE_MAX_ENTRIES) {
    const oldestKey = _l1Cache.keys().next().value;
    if (oldestKey !== undefined) _l1Cache.delete(oldestKey);
  }
  _l1Cache.set(key, { value, expiresAt: Date.now() + L1_CACHE_TTL_MS });
};

const getL1Cache = (key) => {
  const entry = _l1Cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    _l1Cache.delete(key);
    return null;
  }
  return entry.value;
};

const isCacheEnabled = () => {
  if (process.env.NODE_ENV === "test" && process.env.SEARCH_CACHE_ENABLE_IN_TEST !== "1") {
    return false;
  }
  const redis = getRedisConnection();
  return Boolean(redis && redis.status === "ready");
};

export const normalizeSearchCacheParams = (filterQuery = {}) => {
  const {
    search = "",
    keyword = "",
    page = 1,
    limit = 12,
    category = "",
    minPrice = "",
    maxPrice = "",
    rating = "",
    sort = "newest",
    semantic = "",
    onlyInStock = "",
  } = filterQuery;

  return {
    kind: filterQuery.__kind ? String(filterQuery.__kind) : "search",
    q: String(search || keyword || "").trim().toLowerCase(),
    page: Number(page) || 1,
    limit: Number(limit) || 12,
    category: category ? String(category).trim() : "",
    minPrice: minPrice !== undefined && minPrice !== null && minPrice !== "" ? Number(minPrice) : "",
    maxPrice: maxPrice !== undefined && maxPrice !== null && maxPrice !== "" ? Number(maxPrice) : "",
    rating: rating !== undefined && rating !== null && rating !== "" ? Number(rating) : "",
    sort: String(sort || "newest").trim(),
    semantic: semantic === false || semantic === "false" ? "false" : "true",
    onlyInStock: onlyInStock === true || onlyInStock === "true" ? "true" : "false",
  };
};

export const buildSearchCacheKey = (version, filterQuery) => {
  const normalized = normalizeSearchCacheParams(filterQuery);
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex")
    .slice(0, 24);
  return `search:v1:${version}:${hash}`;
};

export const getSearchCatalogVersion = async () => {
  const redis = getRedisConnection();
  if (!redis || redis.status !== "ready") return null;
  try {
    const version = await redis.get(CATALOG_VERSION_KEY);
    return version || "0";
  } catch {
    return null;
  }
};

export const invalidateProductSearchCache = async () => {
  _l1Cache.clear();
  process.send?.({ type: "cache:invalidate", scope: "catalog" });
  await invalidateCategoriesCache().catch(() => null);
  const redis = getRedisConnection();
  if (!redis || redis.status !== "ready") return null;
  try {
    return await redis.incr(CATALOG_VERSION_KEY);
  } catch {
    return null;
  }
};

export const withProductSearchCache = async (filterQuery, computeFn) => {
  const includeInactive = filterQuery?.includeInactive === true || filterQuery?.includeInactive === "true";
  if (includeInactive || !isCacheEnabled()) {
    return await computeFn();
  }

  const redis = getRedisConnection();
  const version = await getSearchCatalogVersion();
  // A failed version read cannot prove that a local entry is current.
  if (version === null) return await computeFn();
  const cacheKey = buildSearchCacheKey(version, filterQuery);
  const l1Key = cacheKey;
  const l1Hit = getL1Cache(l1Key);
  if (l1Hit !== null) {
    return l1Hit;
  }

  try {
    const cachedRaw = await redis.get(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      setL1Cache(l1Key, parsed);
      return parsed;
    }
  } catch {
    // Fall through to compute on Redis read/parse error
  }

  if (_inFlightSearches.has(cacheKey)) {
    return await _inFlightSearches.get(cacheKey);
  }

  const computePromise = (async () => {
    const result = await computeFn();
    setL1Cache(l1Key, result);
    try {
      await redis.set(cacheKey, JSON.stringify(result), "EX", SEARCH_CACHE_TTL_SEC);
    } catch {
      // Non-fatal cache write error
    }
    return result;
  })();

  _inFlightSearches.set(cacheKey, computePromise);
  try {
    return await computePromise;
  } finally {
    _inFlightSearches.delete(cacheKey);
  }
};
