import getRedisConnection from "../configs/redis.js";

const localValidateBuckets = new Map();
const VALIDATE_WINDOW_MS = 60_000;
const VALIDATE_MAX_PER_WINDOW = 15;

export const resetValidateRateLimitStore = () => {
  localValidateBuckets.clear();
};

function consumeLocalBucket(key, limit, windowMs) {
  const now = Date.now();
  const existing = localValidateBuckets.get(key);
  if (!existing || existing.expiresAt <= now) {
    localValidateBuckets.set(key, { count: 1, expiresAt: now + windowMs });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

/**
 * Custom rate limiter middleware for claiming vouchers
 * Max 5 requests per minute per user
 */
export const claimRateLimiter = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Bạn cần đăng nhập để thực hiện chức năng này",
      });
    }

    const redis = getRedisConnection();
    if (!redis || redis.status !== "ready") {
      const count = consumeLocalBucket(`claim:${userId}`, 5, VALIDATE_WINDOW_MS);
      if (count > 5) {
        return res.status(429).json({
          success: false,
          message: "Bạn đã thao tác quá nhanh. Vui lòng thử lại sau 1 phút.",
        });
      }
      return next();
    }

    const key = `rate:voucher:claim:${userId}`;
    const currentRequests = await redis.incr(key);

    if (currentRequests === 1) {
      await redis.expire(key, 60);
    }

    if (currentRequests > 5) {
      return res.status(429).json({
        success: false,
        message: "Bạn đã thao tác quá nhanh. Vui lòng thử lại sau 1 phút.",
      });
    }

    next();
  } catch (error) {
    console.error("Rate limit middleware error:", error);
    next();
  }
};

/**
 * Anti-enumeration rate limiter for POST /vouchers/validate
 * Max 15 attempts per 60 seconds per user or IP address
 */
export const validateVoucherRateLimiter = async (req, res, next) => {
  const identifier =
    req.user?.userId ||
    req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "anonymous";

  try {
    const redis = getRedisConnection();
    if (redis && redis.status === "ready") {
      const key = `rate:voucher:validate:${identifier}`;
      const currentRequests = await redis.incr(key);
      if (currentRequests === 1) {
        await redis.expire(key, 60);
      }
      if (currentRequests > VALIDATE_MAX_PER_WINDOW) {
        return res.status(429).json({
          success: false,
          message: "Bạn đang kiểm tra mã ưu đãi quá nhanh. Vui lòng thử lại sau 1 phút.",
        });
      }
      return next();
    }
  } catch (error) {
    console.error("Validate voucher Redis rate limit fallback:", error.message);
  }

  const count = consumeLocalBucket(
    `validate:${identifier}`,
    VALIDATE_MAX_PER_WINDOW,
    VALIDATE_WINDOW_MS
  );
  if (count > VALIDATE_MAX_PER_WINDOW) {
    return res.status(429).json({
      success: false,
      message: "Bạn đang kiểm tra mã ưu đãi quá nhanh. Vui lòng thử lại sau 1 phút.",
    });
  }
  return next();
};
