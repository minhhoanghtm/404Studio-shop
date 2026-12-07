import mongoose from "mongoose";
import { Product } from "./product.model.js";
import { Outfit } from "../outfits/outfit.model.js";
import { OrderItem } from "../orders/order.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { enrichProductsForResponse } from "./productStats.service.js";
import { getRedisConnection } from "../../configs/redis.js";
import { AppError } from "../../common/exceptions/AppError.js";

const CTL_CACHE_PREFIX = "ctl:";
const CTL_TTL_SECONDS = 60 * 60; // 1 hour
const CTL_MAX_ITEMS = 4;

function normalizeTokens(value) {
  const source = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(
    source
      .flatMap((entry) =>
        String(entry || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "D")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
      )
      .map((token) => token.trim())
      .filter((token) => token.length > 1)
  );
}

function overlapCount(left, right) {
  let count = 0;
  for (const token of left) {
    if (right.has(token)) count += 1;
  }
  return count;
}

/**
 * Determine whether a product has at least one purchasable in-stock unit.
 */
export function isProductInStock(product) {
  if (!product || product.is_active === false) return false;
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 0) {
    return variants.some((variant) => {
      if (variant.is_active === false) return false;
      if (Array.isArray(variant.sizes) && variant.sizes.length > 0) {
        return variant.sizes.some(
          (sizeItem) => sizeItem.is_active !== false && Number(sizeItem.stock || 0) > 0
        );
      }
      return Number(variant.stock || 0) > 0;
    });
  }
  return Number(product.totalStock ?? product.stock ?? 0) > 0;
}

function getCategoryIdString(product) {
  if (!product?.category_id) return "";
  if (typeof product.category_id === "object" && product.category_id._id) {
    return String(product.category_id._id);
  }
  return String(product.category_id);
}

async function readCtlCache(key) {
  try {
    const redis = getRedisConnection();
    if (!redis) return null;
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeCtlCache(key, value) {
  try {
    const redis = getRedisConnection();
    if (!redis) return;
    await redis.set(key, JSON.stringify(value), "EX", CTL_TTL_SECONDS);
  } catch {
    // Cache write failures should never break public product recommendations
  }
}

/**
 * Invalidate Complete-The-Look Redis cache (specific product or all ctl:* keys).
 */
export async function invalidateCompleteTheLookCache(productId = null) {
  try {
    const redis = getRedisConnection();
    if (!redis) return;
    if (productId) {
      await redis.del(`${CTL_CACHE_PREFIX}${productId}`);
      return;
    }
    const stream = redis.scanStream({ match: `${CTL_CACHE_PREFIX}*`, count: 100 });
    for await (const keys of stream) {
      if (keys && keys.length > 0) {
        await redis.del(...keys);
      }
    }
  } catch {
    // Non-fatal when Redis is unavailable
  }
}

async function loadProductsByIds(ids) {
  if (!ids.length) return [];
  const objectIds = ids
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (!objectIds.length) return [];

  return Product.find({
    _id: { $in: objectIds },
    is_active: true,
  })
    .populate({ path: "category_id", select: "name slug" })
    .populate({
      path: "variants",
      match: { is_active: { $ne: false } },
      options: { sort: { isDefault: -1, position: 1, createdAt: 1 } },
    })
    .lean();
}

async function fetchCoPurchasedProductIds(productObjectId) {
  const rows = await OrderItem.aggregate([
    {
      $match: {
        $or: [
          { product_id: productObjectId },
          { product_id: String(productObjectId) },
        ],
      },
    },
    { $group: { _id: "$order_id" } },
    {
      $lookup: {
        from: "orders",
        localField: "_id",
        foreignField: "_id",
        as: "order",
      },
    },
    { $unwind: "$order" },
    { $match: { "order.status": { $ne: "cancelled" } } },
    { $sort: { "order.createdAt": -1 } },
    { $limit: 500 },
    {
      $lookup: {
        from: "order_items",
        localField: "_id",
        foreignField: "order_id",
        as: "items",
      },
    },
    { $unwind: "$items" },
    {
      $match: {
        "items.product_id": { $nin: [productObjectId, String(productObjectId)] },
      },
    },
    {
      $group: {
        _id: { $toString: "$items.product_id" },
        frequency: { $sum: 1 },
      },
    },
    { $sort: { frequency: -1 } },
    { $limit: 24 },
  ]);

  return rows.map((row) => ({
    productId: row._id,
    frequency: row.frequency,
  }));
}

async function fetchRuleBasedCandidates(current) {
  const query = {
    _id: { $ne: current._id },
    is_active: true,
  };
  if (current.category_id) {
    query.category_id = { $ne: current.category_id._id || current.category_id };
  }

  const currentTags = normalizeTokens(current.tags);
  const currentStyle = normalizeTokens([current.style, ...(current.style_tags || [])]);

  // Prefer products matching style/tags in DB before scoring
  const tagList = Array.isArray(current.tags) ? current.tags.filter(Boolean) : [];
  const styleTagList = Array.isArray(current.style_tags) ? current.style_tags.filter(Boolean) : [];
  const orFilters = [];
  if (current.style) {
    orFilters.push({ style: current.style });
  }
  if (tagList.length > 0) {
    orFilters.push({ tags: { $in: tagList } });
  }
  if (styleTagList.length > 0) {
    orFilters.push({ style_tags: { $in: styleTagList } });
  }

  if (orFilters.length > 0) {
    query.$or = orFilters;
  }

  const candidates = await Product.find(query)
    .populate({ path: "category_id", select: "name slug" })
    .populate({
      path: "variants",
      match: { is_active: { $ne: false } },
      options: { sort: { isDefault: -1, position: 1, createdAt: 1 } },
    })
    .limit(60)
    .lean();

  return candidates
    .map((candidate) => {
      const candidateTags = normalizeTokens(candidate.tags);
      const candidateStyle = normalizeTokens([candidate.style, ...(candidate.style_tags || [])]);
      const score =
        overlapCount(currentStyle, candidateStyle) * 10 +
        overlapCount(currentTags, candidateTags) * 6 +
        Number(candidate.soldCount || candidate.sold || 0) * 0.05;
      return { product: candidate, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Get up to 4 "Complete the Look" product recommendations for a given product.
 * Priority:
 *  1. Curated active Outfits containing this product
 *  2. Frequently co-purchased products from Orders/OrderItems
 *  3. Rule-based fallback: different category, matching style/tag, in stock
 */
export async function getCompleteTheLook(productId) {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new AppError("Mã sản phẩm không hợp lệ", 400);
  }

  const cacheKey = `${CTL_CACHE_PREFIX}${productId}`;
  const cached = await readCtlCache(cacheKey);
  if (cached) return cached;

  const current = await Product.findOne({ _id: productId, is_active: true })
    .populate({ path: "category_id", select: "name slug" })
    .select("_id name category_id tags style style_tags new_price")
    .lean();

  if (!current) {
    throw new AppError("Sản phẩm không tồn tại", 404);
  }

  const usedProductIds = new Set([String(current._id)]);
  const usedCategoryIds = new Set();
  const currentCatId = getCategoryIdString(current);
  if (currentCatId) {
    usedCategoryIds.add(currentCatId);
  }

  const selectedEntries = [];
  const tryPick = (product, meta) => {
    if (selectedEntries.length >= CTL_MAX_ITEMS) return false;
    if (!product || !isProductInStock(product)) return false;

    const pid = String(product._id);
    if (usedProductIds.has(pid)) return false;

    const catId = getCategoryIdString(product);
    if (catId && usedCategoryIds.has(catId)) return false;

    usedProductIds.add(pid);
    if (catId) usedCategoryIds.add(catId);
    selectedEntries.push({ product, ...meta });
    return true;
  };

  // Tier 1: Curated Outfits containing current product
  let matchedOutfitMeta = null;
  const outfits = await Outfit.find({ isActive: true, products: current._id })
    .sort({ createdAt: -1 })
    .lean();

  if (outfits.length > 0) {
    matchedOutfitMeta = {
      _id: String(outfits[0]._id),
      name: outfits[0].name,
      image: outfits[0].image || "",
      tags: outfits[0].tags || [],
    };

    const outfitProductIds = [];
    const outfitNameByProductId = new Map();
    for (const outfit of outfits) {
      for (const pid of outfit.products || []) {
        const pidStr = String(pid);
        if (pidStr !== String(current._id) && !outfitNameByProductId.has(pidStr)) {
          outfitProductIds.push(pidStr);
          outfitNameByProductId.set(pidStr, outfit.name);
        }
      }
    }

    const outfitProducts = await loadProductsByIds(outfitProductIds);
    const outfitProductMap = new Map(outfitProducts.map((p) => [String(p._id), p]));
    for (const pidStr of outfitProductIds) {
      if (selectedEntries.length >= CTL_MAX_ITEMS) break;
      tryPick(outfitProductMap.get(pidStr), {
        source: "outfit",
        outfitName: outfitNameByProductId.get(pidStr) || "",
      });
    }
  }

  // Tier 2: Frequently co-purchased products from Orders
  if (selectedEntries.length < CTL_MAX_ITEMS) {
    const coPurchased = await fetchCoPurchasedProductIds(current._id);
    const coIds = coPurchased.map((c) => c.productId).filter((id) => !usedProductIds.has(id));
    if (coIds.length > 0) {
      const coProducts = await loadProductsByIds(coIds);
      const coMap = new Map(coProducts.map((p) => [String(p._id), p]));
      for (const entry of coPurchased) {
        if (selectedEntries.length >= CTL_MAX_ITEMS) break;
        tryPick(coMap.get(entry.productId), {
          source: "co_purchased",
          coPurchaseCount: entry.frequency,
        });
      }
    }
  }

  // Tier 3: Rule-based fallback (different category, same style/tag, in stock)
  if (selectedEntries.length < CTL_MAX_ITEMS) {
    const ruleCandidates = await fetchRuleBasedCandidates(current);
    for (const entry of ruleCandidates) {
      if (selectedEntries.length >= CTL_MAX_ITEMS) break;
      tryPick(entry.product, {
        source: "rule_based",
      });
    }
  }

  const rawProducts = selectedEntries.map((e) => e.product);
  const priced =
    rawProducts.length > 0 ? await pricingService.resolvePricesForProducts(rawProducts) : [];
  const enriched = priced.length > 0 ? await enrichProductsForResponse(priced) : [];

  let totalPrice = 0;
  const items = enriched.map((prod, idx) => {
    const meta = selectedEntries[idx];
    const unitPrice = Number(
      prod.effectivePrice ?? prod.salePrice ?? prod.priceMin ?? prod.new_price ?? 0
    );
    totalPrice += unitPrice;

    return {
      source: meta.source,
      outfitName: meta.outfitName || null,
      coPurchaseCount: meta.coPurchaseCount || null,
      product: prod,
    };
  });

  const result = {
    sourceProductId: String(current._id),
    outfit: matchedOutfitMeta,
    items,
    totalPrice,
  };

  await writeCtlCache(cacheKey, result);
  return result;
}

export { CTL_CACHE_PREFIX, CTL_TTL_SECONDS, CTL_MAX_ITEMS };
