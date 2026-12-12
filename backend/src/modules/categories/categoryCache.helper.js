import { getRedisConnection } from "../../configs/redis.js";

const CATEGORIES_VERSION_KEY = "categories:catalog_version";
const CATEGORIES_CACHE_TTL_SEC = 120;
const L1_CATEGORIES_TTL_MS = 10000;
const _inFlightCategories = new Map();
const _l1CategoriesCache = new Map();

const isCacheEnabled = () => {
  if (process.env.NODE_ENV === "test" && process.env.CATEGORIES_CACHE_ENABLE_IN_TEST !== "1") {
    return false;
  }
  const redis = getRedisConnection();
  return Boolean(redis && redis.status === "ready");
};

export const getCategoriesCatalogVersion = async () => {
  const redis = getRedisConnection();
  if (!redis || redis.status !== "ready") return "0";
  try {
    const version = await redis.get(CATEGORIES_VERSION_KEY);
    return version || "0";
  } catch {
    return "0";
  }
};

export const invalidateCategoriesCache = async () => {
  _l1CategoriesCache.clear();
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

  const l1Entry = _l1CategoriesCache.get(cacheSuffix);
  if (l1Entry && l1Entry.expiresAt > Date.now()) {
    return l1Entry.value;
  }

  const redis = getRedisConnection();
  const version = await getCategoriesCatalogVersion();
  const cacheKey = `categories:v1:${version}:${cacheSuffix}`;

  try {
    const cachedRaw = await redis.get(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      _l1CategoriesCache.set(cacheSuffix, { value: parsed, expiresAt: Date.now() + L1_CATEGORIES_TTL_MS });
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
    _l1CategoriesCache.set(cacheSuffix, { value: result, expiresAt: Date.now() + L1_CATEGORIES_TTL_MS });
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
