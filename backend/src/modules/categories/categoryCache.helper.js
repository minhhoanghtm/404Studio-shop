import { getRedisConnection } from "../../configs/redis.js";

const CATEGORIES_VERSION_KEY = "categories:catalog_version";
const CATEGORIES_CACHE_TTL_SEC = 120;
const L1_CATEGORIES_TTL_MS = 10000;
const L1_CATEGORIES_MAX_ENTRIES = 200;
const _inFlightCategories = new Map();
const _l1CategoriesCache = new Map();

if (typeof process?.on === "function") {
  process.on("message", (msg) => {
    if (msg?.type === "cache:invalidate" && (msg?.scope === "categories" || msg?.scope === "catalog")) {
      _l1CategoriesCache.clear();
    }
  });
}
const setL1Categories = (key, value) => {
  if (_l1CategoriesCache.size >= L1_CATEGORIES_MAX_ENTRIES) {
    _l1CategoriesCache.delete(_l1CategoriesCache.keys().next().value);
  }
  _l1CategoriesCache.set(key, { value, expiresAt: Date.now() + L1_CATEGORIES_TTL_MS });
};

const isCacheEnabled = () => {
  if (process.env.NODE_ENV === "test" && process.env.CATEGORIES_CACHE_ENABLE_IN_TEST !== "1") {
    return false;
  }
  const redis = getRedisConnection();
  return Boolean(redis && redis.status === "ready");
};

export const getCategoriesCatalogVersion = async () => {
  const redis = getRedisConnection();
  if (!redis || redis.status !== "ready") return null;
  try {
    const version = await redis.get(CATEGORIES_VERSION_KEY);
    return version || "0";
  } catch {
    return null;
  }
};

export const invalidateCategoriesCache = async () => {
  _l1CategoriesCache.clear();
  process.send?.({ type: "cache:invalidate", scope: "categories" });
  const redis = getRedisConnection();
  if (!redis || redis.status !== "ready") return null;
  try {
    return await redis.incr(CATEGORIES_VERSION_KEY);
  } catch {
    return null;
  }
};

export const withCategoriesCache = async (cacheSuffix, computeFn) => {
  if (!isCacheEnabled()) {
    return await computeFn();
  }

  const redis = getRedisConnection();
  const version = await getCategoriesCatalogVersion();
  if (version === null) return await computeFn();
  const cacheKey = `categories:v1:${version}:${cacheSuffix}`;
  const l1Entry = _l1CategoriesCache.get(cacheKey);
  if (l1Entry && l1Entry.expiresAt > Date.now()) {
    return l1Entry.value;
  }

  try {
    const cachedRaw = await redis.get(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      setL1Categories(cacheKey, parsed);
      return parsed;
    }
  } catch {
    // Fall through to compute on Redis read/parse error
  }

  if (_inFlightCategories.has(cacheKey)) {
    return await _inFlightCategories.get(cacheKey);
  }

  const computePromise = (async () => {
    const result = await computeFn();
    setL1Categories(cacheKey, result);
    try {
      await redis.set(cacheKey, JSON.stringify(result), "EX", CATEGORIES_CACHE_TTL_SEC);
    } catch {
      // Non-fatal cache write error
    }
    return result;
  })();

  _inFlightCategories.set(cacheKey, computePromise);
  try {
    return await computePromise;
  } finally {
    _inFlightCategories.delete(cacheKey);
  }
};
