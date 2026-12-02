import mongoose from "mongoose";
import { Product } from "./product.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { enrichProductsForResponse } from "./productStats.service.js";
import { getRedisConnection } from "../../configs/redis.js";
import { AppError } from "../../common/exceptions/AppError.js";

const SIMILAR_TTL_SECONDS = 60 * 10;
const SIMILAR_LIMIT = 7;
const CANDIDATE_LIMIT = 40;

function normalizeTokens(value) {
  const source = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(
    source
      .flatMap((entry) => String(entry).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/))
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 1)
  );
}

function overlapCount(left, right) {
  let total = 0;
  for (const token of left) {
    if (right.has(token)) total += 1;
  }
  return total;
}

export function scoreSimilarProduct(current, candidate) {
  const currentTags = normalizeTokens(current.tags);
  const candidateTags = normalizeTokens(candidate.tags);
  const currentStyle = normalizeTokens([current.style, ...(current.style_tags || [])]);
  const candidateStyle = normalizeTokens([candidate.style, ...(candidate.style_tags || [])]);
  const tagScore = overlapCount(currentTags, candidateTags) * 8;
  const styleScore = overlapCount(currentStyle, candidateStyle) * 10;
  const currentPrice = Math.max(1, Number(current.new_price || 0));
  const priceDistance = Math.abs(Number(candidate.new_price || 0) - currentPrice) / currentPrice;
  return tagScore + styleScore + Math.max(0, 4 - priceDistance * 10);
}

async function readCache(key) {
  try {
    const cached = await getRedisConnection().get(key);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}

async function writeCache(key, value) {
  try {
    await getRedisConnection().set(key, JSON.stringify(value), "EX", SIMILAR_TTL_SECONDS);
  } catch {
    // Similar products remain available when Redis is temporarily unavailable.
  }
}

export async function getSimilarProducts(productId) {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new AppError("Mã sản phẩm không hợp lệ", 400);
  }

  const cacheKey = `product:similar:${productId}`;
  const cached = await readCache(cacheKey);
  if (cached) return cached;

  const current = await Product.findById(productId)
    .select("_id category_id new_price tags style style_tags")
    .lean();
  if (!current) {
    throw new AppError("Sản phẩm không tồn tại", 404);
  }

  const price = Math.max(0, Number(current.new_price || 0));
  const candidates = await Product.find({
    _id: { $ne: current._id },
    category_id: current.category_id,
    is_active: true,
    stock: { $gt: 0 },
    new_price: { $gte: price * 0.6, $lte: price * 1.4 },
  })
    .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
    .limit(CANDIDATE_LIMIT)
    .lean();

  const ranked = candidates
    .map((candidate) => ({ candidate, score: scoreSimilarProduct(current, candidate) }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      const leftDistance = Math.abs(Number(left.candidate.new_price || 0) - price);
      const rightDistance = Math.abs(Number(right.candidate.new_price || 0) - price);
      if (leftDistance !== rightDistance) return leftDistance - rightDistance;
      return Number(right.candidate.avgRating || right.candidate.rating || 0) - Number(left.candidate.avgRating || left.candidate.rating || 0);
    })
    .slice(0, SIMILAR_LIMIT)
    .map(({ candidate }) => candidate);

  const priced = await pricingService.resolvePricesForProducts(ranked);
  const result = await enrichProductsForResponse(priced);
  await writeCache(cacheKey, result);
  return result;
}

export { SIMILAR_LIMIT, SIMILAR_TTL_SECONDS };
