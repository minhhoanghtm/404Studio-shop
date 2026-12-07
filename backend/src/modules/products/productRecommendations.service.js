import mongoose from "mongoose";
import { Product } from "./product.model.js";
import { Order, OrderItem } from "../orders/order.model.js";
import Voucher from "../vouchers/voucher.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { enrichProductsForResponse } from "./productStats.service.js";
import { getProductOutfit } from "./productOutfit.service.js";
import { getRedisConnection } from "../../configs/redis.js";
import { AppError } from "../../common/exceptions/AppError.js";
import {
  UserInterest,
  combineInterest,
  cookieConsent,
  visitorId,
} from "../tracking/interest.service.js";

const PERSONALIZED_TTL_SECONDS = 180; // 3 phút
const GUEST_TTL_SECONDS = 600; // 10 phút
const PERSONALIZED_TIMEOUT_MS = 500;
const MAX_RESULTS = 10;
const CANDIDATE_LIMIT = 120;

const tagHash = (tag) =>
  `tag_${Buffer.from(String(tag).trim().toLowerCase().slice(0, 40)).toString("hex")}`;

function productTagHashes(product) {
  const raw = [
    product?.style,
    ...(Array.isArray(product?.style_tags) ? product.style_tags : []),
    ...(Array.isArray(product?.tags) ? product.tags : []),
  ].filter(Boolean);
  return new Set(raw.map(tagHash));
}

function productRawTags(product) {
  return new Set(
    [
      product?.style,
      product?.sub_category,
      ...(Array.isArray(product?.style_tags) ? product.style_tags : []),
      ...(Array.isArray(product?.tags) ? product.tags : []),
    ]
      .filter(Boolean)
      .map((item) => String(item).trim().toLowerCase())
  );
}

function hasInStockInventory(product) {
  if (Array.isArray(product?.variants) && product.variants.length > 0) {
    return product.variants.some((v) => {
      if (!v || v.is_active === false) return false;
      if (Array.isArray(v.sizes) && v.sizes.length > 0) {
        return v.sizes.some((s) => s && s.is_active !== false && (Number(s.stock) || 0) > 0);
      }
      return (Number(v.stock) || 0) > 0;
    });
  }
  return (Number(product?.totalStock ?? product?.stock) || 0) > 0;
}

async function readRedisJson(key) {
  try {
    const raw = await getRedisConnection().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeRedisJson(key, value, ttlSeconds) {
  try {
    await getRedisConnection().set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Cache failure should never break recommendations
  }
}

async function getOutfitExcludedIds(productId) {
  const outfitCacheKey = `product:outfit:${productId}`;
  let outfit = await readRedisJson(outfitCacheKey);
  if (!outfit) {
    try {
      outfit = await Promise.race([
        getProductOutfit(productId),
        new Promise((resolve) => setTimeout(() => resolve(null), 200)),
      ]);
    } catch {
      outfit = null;
    }
  }
  const ids = new Set();
  for (const item of outfit?.items || []) {
    const pid = item?.product?._id || item?.product?.id;
    if (pid) ids.add(String(pid));
  }
  return ids;
}

async function getPurchasedProductIds(userId) {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) return new Set();
  const orders = await Order.find({
    user_id: userId,
    status: { $ne: "cancelled" },
  })
    .select("_id")
    .lean();
  if (!orders.length) return new Set();
  const items = await OrderItem.find({
    order_id: { $in: orders.map((o) => o._id) },
  })
    .select("product_id")
    .lean();
  return new Set(items.map((item) => String(item.product_id)).filter(Boolean));
}

function computeSimilarity(current, candidate) {
  const currentCat = current?.category_id?._id
    ? String(current.category_id._id)
    : String(current?.category_id || "");
  const candCat = candidate?.category_id?._id
    ? String(candidate.category_id._id)
    : String(candidate?.category_id || "");

  let score = 0;
  if (currentCat && candCat && currentCat === candCat) score += 0.45;
  if (
    current?.sub_category &&
    candidate?.sub_category &&
    String(current.sub_category).toLowerCase() === String(candidate.sub_category).toLowerCase()
  ) {
    score += 0.15;
  }

  const curTags = productRawTags(current);
  const candTags = productRawTags(candidate);
  let overlap = 0;
  for (const tag of curTags) {
    if (candTags.has(tag)) overlap += 1;
  }
  if (curTags.size > 0 && overlap > 0) {
    score += Math.min(0.25, (overlap / Math.max(curTags.size, 1)) * 0.25);
  }

  const curPrice = Number(current?.new_price) || 0;
  const candPrice = Number(candidate?.new_price) || 0;
  if (curPrice > 0 && candPrice > 0) {
    const ratioDiff = Math.abs(candPrice - curPrice) / curPrice;
    if (ratioDiff <= 0.4) {
      score += 0.15 * (1 - ratioDiff / 0.4);
    }
  }
  return Math.min(1, score);
}

function computePopularity(candidate, maxSold) {
  const soldScore = maxSold > 0 ? Math.min(1, (Number(candidate?.sold) || 0) / maxSold) : 0;
  const ratingScore = Math.min(1, (Number(candidate?.rating_avg) || 0) / 5);
  return 0.65 * soldScore + 0.35 * ratingScore;
}

function pickWithCategoryCap(ordered, limit, maxPerCategory) {
  const selected = [];
  const usedIds = new Set();
  const categoryCounts = new Map();

  for (const entry of ordered) {
    if (selected.length >= limit) break;
    const id = String(entry.product._id);
    if (usedIds.has(id)) continue;
    const catKey = entry.product.category_id?._id
      ? String(entry.product.category_id._id)
      : String(entry.product.category_id || "uncategorized");
    const count = categoryCounts.get(catKey) || 0;
    if (count >= maxPerCategory) continue;
    usedIds.add(id);
    categoryCounts.set(catKey, count + 1);
    selected.push(entry);
  }

  return { selected, usedIds, categoryCounts };
}

async function finalizeProducts(entries) {
  if (!entries.length) return [];
  const raw = entries.map((e) => e.product);
  const priced = await pricingService.resolvePricesForProducts(raw);
  const enriched = await enrichProductsForResponse(priced);
  return enriched;
}

async function buildGuestRecommendations(current, candidates, limit) {
  const maxSold = Math.max(1, ...candidates.map((p) => Number(p?.sold) || 0));
  const curPrice = Number(current?.new_price) || 0;

  const ranked = candidates
    .map((product) => {
      const sim = computeSimilarity(current, product);
      const pop = computePopularity(product, maxSold);
      const price = Number(product?.new_price) || 0;
      const inBand = curPrice > 0 && price > 0 && Math.abs(price - curPrice) / curPrice <= 0.4;
      const score = sim * 0.65 + pop * 0.35 + (inBand ? 0.1 : 0);
      return { product, score, isExplore: false };
    })
    .sort((a, b) => b.score - a.score);

  const maxPerCategory = Math.floor(limit / 2);
  const { selected, usedIds } = pickWithCategoryCap(ranked, limit, maxPerCategory);

  // Backfill if category cap left fewer than limit
  if (selected.length < limit) {
    const byPopular = [...ranked].sort(
      (a, b) => (Number(b.product?.sold) || 0) - (Number(a.product?.sold) || 0)
    );
    for (const entry of byPopular) {
      if (selected.length >= limit) break;
      const id = String(entry.product._id);
      if (usedIds.has(id)) continue;
      usedIds.add(id);
      selected.push(entry);
    }
  }

  return finalizeProducts(selected);
}

async function buildPersonalizedRecommendations(current, candidates, profile, limit) {
  const maxSold = Math.max(1, ...candidates.map((p) => Number(p?.sold) || 0));
  const maxCatScore = Math.max(1, ...Object.values(profile.categoryScores || {}), 0);
  const maxTagScore = Math.max(1, ...Object.values(profile.tagScores || {}), 0);
  const maxProdScore = Math.max(1, ...Object.values(profile.productScores || {}), 0);
  const range = profile.priceRange;

  const scored = candidates.map((product) => {
    const pid = String(product._id);
    const catId = product?.category_id?._id
      ? String(product.category_id._id)
      : String(product?.category_id || "");
    const catNorm = catId ? Math.min(1, (profile.categoryScores?.[catId] || 0) / maxCatScore) : 0;

    const tags = productTagHashes(product);
    let tagSum = 0;
    for (const hash of tags) {
      tagSum += profile.tagScores?.[hash] || 0;
    }
    const tagNorm = tags.size > 0 ? Math.min(1, tagSum / (maxTagScore * Math.min(tags.size, 3))) : 0;

    let priceFit = 0.5;
    const price = Number(product?.new_price) || 0;
    if (range && range.min > 0 && range.max >= range.min && price > 0) {
      const low = range.min * 0.7;
      const high = range.max * 1.3;
      priceFit = price >= low && price <= high ? 1 : 0.15;
    }

    const interestScore = 0.5 * catNorm + 0.35 * tagNorm + 0.15 * priceFit;
    const similarityScore = computeSimilarity(current, product);
    const viewedScore = Math.min(1, (profile.productScores?.[pid] || 0) / maxProdScore);
    const popularityScore = computePopularity(product, maxSold);

    const total =
      0.45 * interestScore +
      0.30 * similarityScore +
      0.15 * viewedScore +
      0.10 * popularityScore;

    return {
      product,
      score: total,
      interestScore,
      popularityScore,
      catId,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const maxPerCategory = Math.floor(limit / 2); // tối đa 50% từ 1 danh mục
  const coreLimit = Math.max(1, limit - 2);
  const { selected: coreSelected, usedIds, categoryCounts } = pickWithCategoryCap(
    scored,
    coreLimit,
    maxPerCategory
  );

  // 2 món "khám phá": bán chạy ngoài sở thích chính
  const exploreCandidates = scored
    .filter((entry) => !usedIds.has(String(entry.product._id)) && entry.interestScore < 0.2)
    .sort((a, b) => b.popularityScore - a.popularityScore);

  const explorePicked = [];
  for (const entry of exploreCandidates) {
    if (explorePicked.length >= limit - coreSelected.length) break;
    const catCount = categoryCounts.get(entry.catId || "uncategorized") || 0;
    if (catCount >= maxPerCategory) continue;
    usedIds.add(String(entry.product._id));
    categoryCounts.set(entry.catId || "uncategorized", catCount + 1);
    explorePicked.push(entry);
  }

  // Fill up to limit if explore pool was smaller
  const combined = [...coreSelected, ...explorePicked];
  if (combined.length < limit) {
    for (const entry of scored) {
      if (combined.length >= limit) break;
      const id = String(entry.product._id);
      if (usedIds.has(id)) continue;
      const catCount = categoryCounts.get(entry.catId || "uncategorized") || 0;
      if (catCount >= maxPerCategory) continue;
      usedIds.add(id);
      categoryCounts.set(entry.catId || "uncategorized", catCount + 1);
      combined.push(entry);
    }
  }

  return finalizeProducts(combined);
}

export async function getProductDetailRecommendations({ req, productId, limit = MAX_RESULTS }) {
  const safeLimit = Math.min(MAX_RESULTS, Math.max(1, Number(limit) || MAX_RESULTS));

  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new AppError("Mã sản phẩm không hợp lệ", 400);
  }

  const current = await Product.findById(productId)
    .populate({ path: "category_id", select: "name slug" })
    .select("_id name category_id sub_category new_price tags style style_tags")
    .lean();

  if (!current) {
    throw new AppError("Sản phẩm không tồn tại", 404);
  }

  const hasConsent = cookieConsent(req);
  const userId = req?.user?.userId ? String(req.user.userId) : null;
  const guestVisitor = hasConsent ? visitorId(req) : null;
  const actorId = hasConsent ? userId || guestVisitor : null;

  const [outfitExcludedIds, purchasedIds] = await Promise.all([
    getOutfitExcludedIds(productId),
    actorId && userId ? getPurchasedProductIds(userId) : Promise.resolve(new Set()),
  ]);

  const excludeSet = new Set([String(current._id), ...outfitExcludedIds, ...purchasedIds]);

  const loadCandidates = async () => {
    const excludeObjectIds = [...excludeSet]
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const docs = await Product.find({
      _id: { $nin: excludeObjectIds },
      is_active: true,
    })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
      .sort({ sold: -1, rating_avg: -1 })
      .limit(CANDIDATE_LIMIT)
      .lean();

    return docs.filter(hasInStockInventory);
  };

  // Personalized path when consent granted and actorId present
  if (hasConsent && actorId) {
    const actorCacheKey = `product:rec:actor:${actorId}:${productId}`;
    const cachedActor = await readRedisJson(actorCacheKey);
    if (cachedActor && Array.isArray(cachedActor.products)) {
      const filteredCached = cachedActor.products.filter(
        (p) => !excludeSet.has(String(p._id || p.id))
      );
      if (filteredCached.length >= 4 || filteredCached.length === cachedActor.products.length) {
        return {
          mode: cachedActor.mode || "personalized",
          products: filteredCached.slice(0, safeLimit),
          source: "redis_cache",
        };
      }
    }

    const personalizedWork = async () => {
      const rawProfile = await UserInterest.findById(actorId).lean();
      const decayedProfile = rawProfile
        ? combineInterest(actorId, [rawProfile], Date.now())
        : null;
      const isReturning =
        Boolean(decayedProfile) &&
        ((decayedProfile.eventCount || 0) >= 5 || purchasedIds.size > 0);

      if (!isReturning) return null;

      const candidates = await loadCandidates();
      const products = await buildPersonalizedRecommendations(
        current,
        candidates,
        decayedProfile,
        safeLimit
      );
      const payload = {
        mode: "personalized",
        products,
        source: "user_interest_hybrid",
      };
      await writeRedisJson(actorCacheKey, payload, PERSONALIZED_TTL_SECONDS);
      return payload;
    };

    try {
      const result = await Promise.race([
        personalizedWork(),
        new Promise((resolve) => setTimeout(() => resolve("TIMEOUT"), PERSONALIZED_TIMEOUT_MS)),
      ]);
      if (result && result !== "TIMEOUT") {
        return result;
      }
      if (result === "TIMEOUT") {
        const candidates = await loadCandidates();
        const products = await buildGuestRecommendations(current, candidates, safeLimit);
        return { mode: "guest", products, source: "timeout_guest_fallback" };
      }
    } catch {
      // Fall back cleanly to guest mode below
    }
  }

  // Guest / no-consent path
  const guestCacheKey = `product:rec:guest:${productId}`;
  const cachedGuest = await readRedisJson(guestCacheKey);
  if (cachedGuest && Array.isArray(cachedGuest.products)) {
    const filteredCached = cachedGuest.products.filter(
      (p) => !excludeSet.has(String(p._id || p.id))
    );
    return {
      mode: "guest",
      products: filteredCached.slice(0, safeLimit),
      source: "redis_guest_cache",
    };
  }

  const candidates = await loadCandidates();
  const products = await buildGuestRecommendations(current, candidates, safeLimit);
  const guestPayload = {
    mode: "guest",
    products,
    source: "item_similarity_popular",
  };
  await writeRedisJson(guestCacheKey, guestPayload, GUEST_TTL_SECONDS);
  return guestPayload;
}

/**
 * Homepage "Những sản phẩm bạn có thể thích" feed (always 20 items, no cross-section exclusions):
 * - Tracked user (consent granted + UserInterest profile): ranked by UserInterest tracking scores
 * - New user / no consent: 10 newest products + 10 best-selling products = 20 items
 */
export async function getHomeFeedRecommendations({ req, limit = 20 }) {
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 20));
  const hasConsent = cookieConsent(req);
  const userId = req?.user?.userId ? String(req.user.userId) : null;
  const guestVisitor = hasConsent ? visitorId(req) : null;
  const actorId = hasConsent ? userId || guestVisitor : null;

  if (hasConsent && actorId) {
    const actorCacheKey = `product:rec:home:actor:${actorId}:${safeLimit}`;
    const cachedActor = await readRedisJson(actorCacheKey);
    if (cachedActor && Array.isArray(cachedActor.products) && cachedActor.products.length > 0) {
      return cachedActor;
    }

    const rawProfile = await UserInterest.findById(actorId).lean();
    const decayedProfile = rawProfile ? combineInterest(actorId, [rawProfile], Date.now()) : null;

    if (decayedProfile && (decayedProfile.eventCount || 0) >= 1) {
      const docs = await Product.find({ is_active: true })
        .populate({ path: "category_id", select: "name slug" })
        .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
        .sort({ sold: -1, createdAt: -1 })
        .limit(160)
        .lean();

      const inStockDocs = docs.filter(hasInStockInventory);
      const maxSold = Math.max(1, ...inStockDocs.map((p) => Number(p?.sold) || 0));
      const maxCatScore = Math.max(1, ...Object.values(decayedProfile.categoryScores || {}), 0);
      const maxTagScore = Math.max(1, ...Object.values(decayedProfile.tagScores || {}), 0);
      const maxProdScore = Math.max(1, ...Object.values(decayedProfile.productScores || {}), 0);
      const range = decayedProfile.priceRange;

      const ranked = inStockDocs
        .map((product) => {
          const pid = String(product._id);
          const catId = product?.category_id?._id
            ? String(product.category_id._id)
            : String(product?.category_id || "");
          const catNorm = catId
            ? Math.min(1, (decayedProfile.categoryScores?.[catId] || 0) / maxCatScore)
            : 0;
          const tags = productTagHashes(product);
          let tagSum = 0;
          for (const hash of tags) {
            tagSum += decayedProfile.tagScores?.[hash] || 0;
          }
          const tagNorm =
            tags.size > 0 ? Math.min(1, tagSum / (maxTagScore * Math.min(tags.size, 3))) : 0;

          let priceFit = 0.5;
          const price = Number(product?.new_price) || 0;
          if (range && range.min > 0 && range.max >= range.min && price > 0) {
            priceFit = price >= range.min * 0.7 && price <= range.max * 1.3 ? 1 : 0.15;
          }

          const interestScore = 0.5 * catNorm + 0.35 * tagNorm + 0.15 * priceFit;
          const viewedScore = Math.min(1, (decayedProfile.productScores?.[pid] || 0) / maxProdScore);
          const popularityScore = computePopularity(product, maxSold);
          const total = 0.65 * interestScore + 0.2 * viewedScore + 0.15 * popularityScore;
          return { product, score: total };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, safeLimit);

      const products = await finalizeProducts(ranked);
      const payload = {
        mode: "personalized",
        products,
        source: "home_user_interest",
      };
      await writeRedisJson(actorCacheKey, payload, PERSONALIZED_TTL_SECONDS);
      return payload;
    }
  }

  // Guest / new user: 10 newest + 10 best-selling = 20 items
  const guestCacheKey = `product:rec:home:guest:${safeLimit}`;
  const cachedGuest = await readRedisJson(guestCacheKey);
  if (cachedGuest && Array.isArray(cachedGuest.products) && cachedGuest.products.length > 0) {
    return cachedGuest;
  }

  const [newestDocs, bestSellerDocs] = await Promise.all([
    Product.find({ is_active: true })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    Product.find({ is_active: true })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
      .sort({ sold: -1, rating_avg: -1 })
      .limit(40)
      .lean(),
  ]);

  const newestInStock = newestDocs.filter(hasInStockInventory);
  const bestInStock = bestSellerDocs.filter(hasInStockInventory);

  const half = Math.ceil(safeLimit / 2);
  const picked = [];
  const usedIds = new Set();

  for (const doc of newestInStock) {
    if (picked.length >= half) break;
    const id = String(doc._id);
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    picked.push({ product: doc });
  }

  for (const doc of bestInStock) {
    if (picked.length >= safeLimit) break;
    const id = String(doc._id);
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    picked.push({ product: doc });
  }

  // Backfill up to safeLimit if overlap reduced count
  if (picked.length < safeLimit) {
    for (const doc of [...newestInStock, ...bestInStock]) {
      if (picked.length >= safeLimit) break;
      const id = String(doc._id);
      if (usedIds.has(id)) continue;
      usedIds.add(id);
      picked.push({ product: doc });
    }
  }

  const products = await finalizeProducts(picked);
  const guestPayload = {
    mode: "guest",
    products,
    source: "home_newest_plus_bestseller",
  };
  await writeRedisJson(guestCacheKey, guestPayload, GUEST_TTL_SECONDS);
  return guestPayload;
}

/**
 * Frequently Bought Together: real OrderItem co-occurrence filtered to active in-stock products,
 * with graceful complementary/popular cold-start backfill.
 */
export async function getFrequentlyBoughtTogether(productId, { limit = 4 } = {}) {
  const safeLimit = Math.min(8, Math.max(1, Number(limit) || 4));
  let resolvedId = productId;
  if (productId && !mongoose.Types.ObjectId.isValid(productId)) {
    const prod = await Product.findOne({ slug: String(productId), is_active: true }).select("_id").lean();
    resolvedId = prod?._id ? String(prod._id) : null;
  }
  if (!resolvedId || !mongoose.Types.ObjectId.isValid(resolvedId)) {
    return { mode: "empty", source: "frequently_bought_together", products: [] };
  }

  const cacheKey = `product:rec:fbt:${resolvedId}:${safeLimit}`;
  const cached = await readRedisJson(cacheKey);
  if (cached && Array.isArray(cached.products)) {
    return cached;
  }

  const targetObjectId = new mongoose.Types.ObjectId(resolvedId);
  const currentProduct = await Product.findById(targetObjectId)
    .select("_id category_id new_price style tags style_tags")
    .lean();
  if (!currentProduct) {
    return { mode: "empty", source: "frequently_bought_together", products: [] };
  }

  // 1. Real co-occurrence from OrderItem (excluding cancelled orders)
  const orderItemsForProduct = await OrderItem.find({ product_id: targetObjectId })
    .select("order_id")
    .limit(250)
    .lean();
  const orderIds = [...new Set(orderItemsForProduct.map((oi) => oi.order_id).filter(Boolean))];

  const coCounts = new Map();
  if (orderIds.length > 0) {
    const validOrders = await Order.find({
      _id: { $in: orderIds },
      status: { $ne: "cancelled" },
    })
      .select("_id")
      .lean();
    const validOrderIds = validOrders.map((o) => o._id);

    if (validOrderIds.length > 0) {
      const siblingItems = await OrderItem.find({
        order_id: { $in: validOrderIds },
        product_id: { $ne: targetObjectId },
      })
        .select("product_id")
        .lean();

      for (const item of siblingItems) {
        const pid = String(item.product_id);
        coCounts.set(pid, (coCounts.get(pid) || 0) + 1);
      }
    }
  }

  const rankedCoIds = [...coCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, safeLimit * 3)
    .map(([pid]) => pid);

  const selectedEntries = [];
  const usedIds = new Set([String(targetObjectId)]);

  if (rankedCoIds.length > 0) {
    const coDocs = await Product.find({
      _id: { $in: rankedCoIds },
      is_active: true,
    })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false } } })
      .lean();

    const docById = new Map(coDocs.map((d) => [String(d._id), d]));
    for (const pid of rankedCoIds) {
      if (selectedEntries.length >= safeLimit) break;
      const doc = docById.get(pid);
      if (!doc || !hasInStockInventory(doc) || usedIds.has(pid)) continue;
      usedIds.add(pid);
      selectedEntries.push({ product: doc, reason: "frequently_bought_together" });
    }
  }

  // 2. Complementary & popular cold-start backfill (distinct category preferred to complement outfit)
  if (selectedEntries.length < safeLimit) {
    const fallbackDocs = await Product.find({
      _id: { $nin: [...usedIds] },
      is_active: true,
    })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false } } })
      .sort({ soldCount: -1, sold: -1, avgRating: -1 })
      .limit(30)
      .lean();

    const curCatId = String(currentProduct.category_id || "");
    const sortedFallback = fallbackDocs
      .filter(hasInStockInventory)
      .sort((a, b) => {
        const aDiff = String(a.category_id?._id || a.category_id || "") !== curCatId ? 1 : 0;
        const bDiff = String(b.category_id?._id || b.category_id || "") !== curCatId ? 1 : 0;
        return bDiff - aDiff || (Number(b.soldCount ?? b.sold ?? 0) - Number(a.soldCount ?? a.sold ?? 0));
      });

    for (const doc of sortedFallback) {
      if (selectedEntries.length >= safeLimit) break;
      const pid = String(doc._id);
      if (usedIds.has(pid)) continue;
      usedIds.add(pid);
      selectedEntries.push({ product: doc, reason: "complementary_popular" });
    }
  }

  const products = await finalizeProducts(selectedEntries);
  const payload = {
    mode: rankedCoIds.length > 0 ? "co_purchase" : "complementary_popular",
    source: "frequently_bought_together",
    products,
  };
  await writeRedisJson(cacheKey, payload, GUEST_TTL_SECONDS);
  return payload;
}

/**
 * Cart Page Recommendations: excludes items already in cart & previously purchased items,
 * surfaces complementary / co-purchased in-stock products + real active voucher threshold nudge.
 */
export async function getCartRecommendations({
  cartProductIds = [],
  cartSubtotal = 0,
  userId = null,
  limit = 6,
} = {}) {
  const safeLimit = Math.min(12, Math.max(1, Number(limit) || 6));
  const validCartIds = (Array.isArray(cartProductIds) ? cartProductIds : [])
    .map((id) => String(id || "").trim())
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  const excludeSet = new Set(validCartIds);
  const purchasedSet = await getPurchasedProductIds(userId).catch(() => new Set());
  for (const pid of purchasedSet) excludeSet.add(pid);

  const selectedEntries = [];
  const usedIds = new Set(excludeSet);

  // 1. Co-purchased items with products currently in cart
  if (validCartIds.length > 0) {
    const cartObjectIds = validCartIds.map((id) => new mongoose.Types.ObjectId(id));
    const cartProducts = await Product.find({ _id: { $in: cartObjectIds } })
      .select("_id category_id")
      .lean();
    const cartCatIds = new Set(cartProducts.map((p) => String(p.category_id || "")).filter(Boolean));

    const matchingOrders = await OrderItem.find({ product_id: { $in: cartObjectIds } })
      .select("order_id")
      .limit(200)
      .lean();
    const orderIds = [...new Set(matchingOrders.map((m) => m.order_id).filter(Boolean))];

    if (orderIds.length > 0) {
      const coItems = await OrderItem.find({
        order_id: { $in: orderIds },
        product_id: { $nin: [...usedIds].map((id) => new mongoose.Types.ObjectId(id)) },
      })
        .select("product_id")
        .lean();

      const counts = new Map();
      for (const item of coItems) {
        const pid = String(item.product_id);
        counts.set(pid, (counts.get(pid) || 0) + 1);
      }

      const topCoIds = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, safeLimit * 2)
        .map(([id]) => id);

      if (topCoIds.length > 0) {
        const coDocs = await Product.find({ _id: { $in: topCoIds }, is_active: true })
          .populate({ path: "category_id", select: "name slug" })
          .populate({ path: "variants", match: { is_active: { $ne: false } } })
          .lean();
        const byId = new Map(coDocs.map((d) => [String(d._id), d]));
        for (const id of topCoIds) {
          if (selectedEntries.length >= safeLimit) break;
          const doc = byId.get(id);
          if (!doc || !hasInStockInventory(doc) || usedIds.has(id)) continue;
          usedIds.add(id);
          selectedEntries.push({ product: doc });
        }
      }
    }

    // 2. Complementary categories + popular backfill
    if (selectedEntries.length < safeLimit) {
      const candidates = await Product.find({
        _id: { $nin: [...usedIds] },
        is_active: true,
      })
        .populate({ path: "category_id", select: "name slug" })
        .populate({ path: "variants", match: { is_active: { $ne: false } } })
        .sort({ soldCount: -1, sold: -1, avgRating: -1 })
        .limit(36)
        .lean();

      const ranked = candidates
        .filter(hasInStockInventory)
        .sort((a, b) => {
          const aNewCat = !cartCatIds.has(String(a.category_id?._id || a.category_id || "")) ? 1 : 0;
          const bNewCat = !cartCatIds.has(String(b.category_id?._id || b.category_id || "")) ? 1 : 0;
          return bNewCat - aNewCat || (Number(b.soldCount ?? b.sold ?? 0) - Number(a.soldCount ?? a.sold ?? 0));
        });

      const { selected } = pickWithCategoryCap(
        ranked.map((product) => ({ product })),
        safeLimit - selectedEntries.length,
        2
      );
      for (const entry of selected) {
        const pid = String(entry.product._id);
        if (usedIds.has(pid)) continue;
        usedIds.add(pid);
        selectedEntries.push(entry);
      }
    }
  } else {
    const popular = await Product.find({
      _id: { $nin: [...usedIds] },
      is_active: true,
    })
      .populate({ path: "category_id", select: "name slug" })
      .populate({ path: "variants", match: { is_active: { $ne: false } } })
      .sort({ soldCount: -1, sold: -1, avgRating: -1 })
      .limit(24)
      .lean();
    for (const doc of popular.filter(hasInStockInventory)) {
      if (selectedEntries.length >= safeLimit) break;
      selectedEntries.push({ product: doc });
    }
  }

  // 3. Real active voucher nudge (ONLY if a real active voucher exists in DB above current subtotal)
  let voucherNudge = null;
  const subtotalNum = Number(cartSubtotal || 0);
  if (subtotalNum > 0) {
    try {
      const now = new Date();
      const nextVoucher = await Voucher.findOne({
        status: "ACTIVE",
        isDeleted: false,
        startDate: { $lte: now },
        endDate: { $gte: now },
        minOrderValue: { $gt: subtotalNum },
      })
        .sort({ minOrderValue: 1 })
        .select("code discountType discountValue minOrderValue description")
        .lean();

      if (nextVoucher) {
        const remaining = Math.max(0, Number(nextVoucher.minOrderValue) - subtotalNum);
        voucherNudge = {
          code: nextVoucher.code,
          minOrderValue: Number(nextVoucher.minOrderValue),
          remainingAmount: remaining,
          discountLabel:
            nextVoucher.discountType === "percentage"
              ? `Giảm ${nextVoucher.discountValue}%`
              : `Giảm ${Number(nextVoucher.discountValue || 0).toLocaleString("vi-VN")}đ`,
          description: nextVoucher.description || "",
        };
      }
    } catch {
      // Non-blocking
    }
  }

  const products = await finalizeProducts(selectedEntries);
  return {
    mode: validCartIds.length > 0 ? "cart_complementary" : "popular",
    source: "cart_recommendations",
    products,
    voucherNudge,
  };
}
