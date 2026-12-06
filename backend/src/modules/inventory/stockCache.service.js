import { getRedisConnection } from "../../configs/redis.js";
import { LOW_STOCK_THRESHOLD } from "./inventory.constants.js";
import logger from "../../common/logger.js";

const GLOBAL_CACHE_THROTTLE_MS = 30 * 1000;
let lastGlobalPurgeAt = 0;

async function deleteKeysByPattern(redis, pattern) {
  if (typeof redis.scanStream === "function") {
    const stream = redis.scanStream({ match: pattern });
    for await (const keys of stream) {
      if (Array.isArray(keys) && keys.length > 0) {
        await redis.del(...keys);
      }
    }
    return;
  }
  if (typeof redis.keys === "function") {
    const keys = await redis.keys(pattern);
    if (Array.isArray(keys) && keys.length > 0) {
      await redis.del(...keys);
    }
  }
}

export function didCrossStockThreshold(stockBefore, stockAfter, threshold = LOW_STOCK_THRESHOLD) {
  if (stockBefore === undefined || stockBefore === null || stockAfter === undefined || stockAfter === null) {
    return true;
  }
  const b = Number(stockBefore);
  const a = Number(stockAfter);
  if (!Number.isFinite(b) || !Number.isFinite(a)) return true;

  // Crossed 0 (out of stock <-> back in stock)
  if ((b <= 0 && a > 0) || (b > 0 && a <= 0)) return true;
  // Crossed low stock threshold
  if ((b <= threshold && a > threshold) || (b > threshold && a <= threshold)) return true;
  return false;
}

/**
 * Centralized cache invalidation whenever product/variant stock changes.
 * Global storefront caches are purged only on threshold crossings or throttled (max 1x / 30s).
 */
export async function invalidateStockCaches(productId, options = {}) {
  try {
    const redis = getRedisConnection();
    if (!redis || typeof redis.del !== "function") return;

    if (productId) {
      await redis.del(`product:detail:${String(productId)}`).catch(() => {});
    }

    await deleteKeysByPattern(redis, "product:list:*");
    await deleteKeysByPattern(redis, "product:category:*");
    await deleteKeysByPattern(redis, "products:*");
    await deleteKeysByPattern(redis, "product:rec:*");

    const now = Date.now();
    const crossed = didCrossStockThreshold(
      options.stockBefore,
      options.stockAfter,
      options.threshold ?? LOW_STOCK_THRESHOLD
    );
    const shouldPurgeGlobal = crossed || now - lastGlobalPurgeAt >= GLOBAL_CACHE_THROTTLE_MS;

    if (shouldPurgeGlobal) {
      lastGlobalPurgeAt = now;
      await redis.del("home:new_arrivals:v1", "sales:page:offers:v1").catch(() => {});
      await deleteKeysByPattern(redis, "recommendations:popular:*");
    }
  } catch (err) {
    logger.warn("invalidateStockCaches soft-fail: %s", err?.message || err);
  }
}

export function _resetGlobalCacheThrottleForTest() {
  lastGlobalPurgeAt = 0;
}
