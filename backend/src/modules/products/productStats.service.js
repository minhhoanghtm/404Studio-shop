import mongoose from "mongoose";
import { Product, ProductVariant } from "./product.model.js";
import { OrderItem } from "../orders/order.model.js";
import { getRedisConnection } from "../../configs/redis.js";

const MAX_PRODUCT_IMAGES = 4;

/**
 * Only delivered orders that have not been refunded count toward product soldCount.
 */
export function isCountedAsDeliveredSold(status, paymentStatus) {
  return status === "delivered" && paymentStatus !== "refunded";
}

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

/**
 * Invalidates product list, category, and per-product detail caches in Redis
 * when product statistics change.
 */
export async function invalidateProductStatsCache(productIds = []) {
  try {
    const redis = getRedisConnection();
    if (!redis || typeof redis.del !== "function") {
      return;
    }

    const detailKeys = [...new Set(productIds.filter(Boolean).map((id) => `product:detail:${String(id)}`))];
    if (detailKeys.length > 0) {
      await redis.del(...detailKeys);
    }

    await deleteKeysByPattern(redis, "products:*");
    await deleteKeysByPattern(redis, "product:list:*");
    await deleteKeysByPattern(redis, "product:category:*");
    await deleteKeysByPattern(redis, "product:similar:*");
  } catch (_) {
    // Soft-fail if Redis is offline or unavailable during tests
  }

  if (process.env.NODE_ENV !== "test") {
    import("../recommendations/recommendation.service.js")
      .then((mod) => mod.invalidatePopularRecommendationsCache?.())
      .catch(() => {});
  }
}

/**
 * Adjusts Product.soldCount for all items in an order (+1 on delivery, -1 on cancel/refund).
 */
export async function adjustProductSoldCountForOrder(orderId, direction = 1) {
  if (!orderId) {
    return { updatedProductIds: [], totalDelta: 0 };
  }

  const orderItems = await OrderItem.find({ order_id: orderId })
    .select("product_id quantity")
    .lean();

  if (!Array.isArray(orderItems) || orderItems.length === 0) {
    return { updatedProductIds: [], totalDelta: 0 };
  }

  const qtyByProduct = new Map();
  let totalQty = 0;

  for (const item of orderItems) {
    const qty = Number(item?.quantity || 0);
    if (!item?.product_id || !Number.isFinite(qty) || qty <= 0) continue;
    const pid = String(item.product_id);
    qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
    totalQty += qty;
  }

  const affectedProductIds = [...qtyByProduct.keys()];
  if (affectedProductIds.length === 0) {
    return { updatedProductIds: [], totalDelta: 0 };
  }

  for (const [pid, qty] of qtyByProduct.entries()) {
    if (direction > 0) {
      await Product.updateOne({ _id: pid }, { $inc: { soldCount: qty } });
    } else {
      await Product.updateOne({ _id: pid }, [
        {
          $set: {
            soldCount: {
              $max: [0, { $subtract: [{ $ifNull: ["$soldCount", 0] }, qty] }],
            },
          },
        },
      ]);
    }
  }

  await invalidateProductStatsCache(affectedProductIds);

  return {
    updatedProductIds: affectedProductIds,
    totalDelta: direction > 0 ? totalQty : -totalQty,
  };
}

/**
 * Synchronizes Product.soldCount across order status / payment_status transitions.
 * No-ops immediately when delivered-counted status does not change.
 */
export async function syncOrderSoldCountOnTransition({
  orderId,
  oldStatus,
  newStatus,
  oldPaymentStatus,
  newPaymentStatus,
}) {
  const wasCounted = isCountedAsDeliveredSold(oldStatus, oldPaymentStatus);
  const isNowCounted = isCountedAsDeliveredSold(newStatus, newPaymentStatus);

  if (!wasCounted && isNowCounted) {
    return await adjustProductSoldCountForOrder(orderId, 1);
  }
  if (wasCounted && !isNowCounted) {
    return await adjustProductSoldCountForOrder(orderId, -1);
  }
  return { updatedProductIds: [], totalDelta: 0 };
}

/**
 * Recalculates reviewCount & avgRating (0-5, rounded to 1 decimal place)
 * from ONLY approved reviews and updates the Product document + Redis cache.
 */
export async function recalculateProductReviewStats(productId) {
  if (!productId) {
    return { avgRating: 0, reviewCount: 0 };
  }

  const ReviewModel =
    mongoose.models.Review || (await import("../reviews/review.model.js")).default;

  const validProductId = mongoose.Types.ObjectId.isValid(productId)
    ? new mongoose.Types.ObjectId(productId)
    : productId;

  const stats = await ReviewModel.aggregate([
    {
      $match: {
        product: validProductId,
        status: "approved",
      },
    },
    {
      $group: {
        _id: null,
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  let avgRating = 0;
  let reviewCount = 0;

  if (Array.isArray(stats) && stats.length > 0 && stats[0].count > 0) {
    const rawAvg = Number(stats[0].avgRating || 0);
    avgRating = Math.min(5, Math.max(0, Number(rawAvg.toFixed(1))));
    reviewCount = Math.max(0, Number(stats[0].count || 0));
  }

  try {
    await Product.findByIdAndUpdate(productId, {
      avgRating,
      reviewCount,
      rating: avgRating,
      numReviews: reviewCount,
    });
  } catch (_) {
    // Soft-fail if Product model isn't wired in an isolated test
  }

  await invalidateProductStatsCache([String(productId)]);

  return { avgRating, reviewCount };
}

function resolveImageUrl(entry) {
  if (typeof entry === "string") return entry.trim();
  if (entry && typeof entry.url === "string") return entry.url.trim();
  return "";
}

/**
 * Attaches stored stats (soldCount, reviewCount, avgRating) plus structured
 * colors, sizes (with stock availability), and up to 4 deduplicated images.
 */
export function formatProductStatsAndVariants(product, variantsOverride = null) {
  if (!product) return product;
  const prodObj = product.toObject ? product.toObject() : { ...product };

  const rawVariants = Array.isArray(variantsOverride)
    ? variantsOverride
    : Array.isArray(prodObj.variants)
      ? prodObj.variants
      : [];

  const activeVariants = rawVariants
    .map((v) => (v?.toObject ? v.toObject() : v))
    .filter((v) => v && v.is_active !== false)
    .sort((a, b) => Number(a.position || 0) - Number(b.position || 0));

  const seenImages = new Set();
  const images = [];
  const pushImage = (candidate) => {
    const url = resolveImageUrl(candidate);
    if (!url || seenImages.has(url) || images.length >= MAX_PRODUCT_IMAGES) {
      return;
    }
    seenImages.add(url);
    images.push(url);
  };

  if (Array.isArray(prodObj.displayProduct)) {
    for (const img of prodObj.displayProduct) {
      pushImage(img);
    }
  }
  pushImage(prodObj.image);
  for (const variant of activeVariants) {
    pushImage(variant.image_url);
  }

  const fallbackImage = images[0] || null;
  const colorMap = new Map();

  for (const variant of activeVariants) {
    const colorName = String(variant.color || "").trim();
    if (!colorName) continue;
    const colorKey = String(variant.color_key || colorName)
      .trim()
      .toLowerCase();
    const variantImg = resolveImageUrl(variant.image_url);

    if (!colorMap.has(colorKey)) {
      colorMap.set(colorKey, {
        name: colorName,
        code: variant.color_code || "#1E1E24",
        image: variantImg || fallbackImage,
      });
    } else if (!colorMap.get(colorKey).image && variantImg) {
      colorMap.get(colorKey).image = variantImg;
    }
  }

  const sizeMap = new Map();
  for (const variant of activeVariants) {
    const rawSize = String(variant.size || "").trim();
    if (!rawSize) continue;
    const sizeKey = rawSize.toLowerCase();
    const variantStock = Math.max(
      0,
      Number(variant.available_stock ?? variant.stock ?? 0)
    );

    if (!sizeMap.has(sizeKey)) {
      sizeMap.set(sizeKey, {
        size: rawSize,
        inStock: variantStock > 0,
        stock: variantStock,
      });
    } else {
      const existing = sizeMap.get(sizeKey);
      existing.stock += variantStock;
      existing.inStock = existing.stock > 0;
    }
  }

  const rawAvg = Number(prodObj.avgRating ?? prodObj.rating ?? 0);
  const avgRating = Number.isFinite(rawAvg)
    ? Math.min(5, Math.max(0, Number(rawAvg.toFixed(1))))
    : 0;

  return {
    ...prodObj,
    soldCount: Math.max(0, Number(prodObj.soldCount ?? 0)),
    reviewCount: Math.max(0, Number(prodObj.reviewCount ?? 0)),
    avgRating,
    colors: [...colorMap.values()],
    sizes: [...sizeMap.values()],
    images,
  };
}

/**
 * Batch-enriches product list payloads (including aggregate results without populated variants).
 */
export async function enrichProductsForResponse(products) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const missingVariantIds = products
    .filter((p) => p && p._id && !Array.isArray(p.variants))
    .map((p) => p._id);

  const variantsByProduct = new Map();
  if (missingVariantIds.length > 0) {
    try {
      const variants = await ProductVariant.find({
        product_id: { $in: missingVariantIds },
        is_active: { $ne: false },
      })
        .sort({ position: 1 })
        .lean();

      for (const variant of variants || []) {
        const pid = String(variant.product_id);
        if (!variantsByProduct.has(pid)) {
          variantsByProduct.set(pid, []);
        }
        variantsByProduct.get(pid).push(variant);
      }
    } catch (_) {
      // Fall back gracefully when variants cannot be batch-fetched
    }
  }

  return products.map((product) => {
    const pid = product?._id ? String(product._id) : null;
    const override = pid && variantsByProduct.has(pid) ? variantsByProduct.get(pid) : null;
    return formatProductStatsAndVariants(product, override);
  });
}
