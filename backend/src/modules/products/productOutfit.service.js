import mongoose from "mongoose";
import { Product } from "./product.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { enrichProductsForResponse } from "./productStats.service.js";
import { getRedisConnection } from "../../configs/redis.js";
import { AppError } from "../../common/exceptions/AppError.js";

const OUTFIT_TTL_SECONDS = 60 * 10;
const OUTFIT_MAX_ITEMS = 4;
const OUTFIT_CANDIDATE_LIMIT = 80;

const SLOT_LABELS = {
  top: "Áo phối trong",
  bottom: "Quần / Chân váy",
  outerwear: "Áo khoác ngoài",
  dress: "Váy / Đầm liền",
  shoes: "Giày hoàn thiện",
  bag: "Túi xách đồng điệu",
  accessory: "Phụ kiện điểm nhấn",
};

const SLOT_REASONS = {
  top: "Cân bằng lớp nền và tỷ lệ phom dáng cùng thiết kế chính.",
  bottom: "Tạo trục đứng tôn dáng và hài hòa bảng màu tổng thể.",
  outerwear: "Tăng chiều sâu cấu trúc và hoàn thiện lớp khoác ngoài tinh tế.",
  dress: "Kết nối phom dáng liền mạch theo cùng ngôn ngữ thiết kế.",
  shoes: "Giữ nhịp tối giản và hoàn thiện tỷ lệ tổng thể từ đầu đến chân.",
  bag: "Bổ sung điểm nhấn công năng đồng điệu chất liệu và sắc độ.",
  accessory: "Chốt trọn bộ trang phục với chi tiết tinh giản chuẩn Atelier.",
};

const OUTFIT_SLOTS_BY_GROUP = {
  outerwear: ["top", "bottom", "shoes", "bag", "accessory"],
  top: ["bottom", "outerwear", "shoes", "bag", "accessory"],
  bottom: ["top", "outerwear", "shoes", "accessory", "bag"],
  dress: ["outerwear", "shoes", "bag", "accessory"],
  shoes: ["top", "bottom", "outerwear", "bag", "accessory"],
  bag: ["top", "bottom", "outerwear", "shoes", "accessory"],
  accessory: ["top", "bottom", "outerwear", "shoes", "bag"],
};

function stripDiacritics(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function normalizeTokens(value) {
  const source = Array.isArray(value) ? value : value ? [value] : [];
  return new Set(
    source
      .flatMap((entry) => stripDiacritics(entry).split(/[^a-z0-9]+/))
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

export function classifyGarmentGroup(product) {
  const text = stripDiacritics(
    [
      product?.name,
      product?.sub_category,
      product?.category_id?.name,
      product?.category,
      ...(Array.isArray(product?.tags) ? product.tags : []),
    ].join(" ")
  );

  if (/\b(giay|dep|boots?|sneakers?|loafers?|sandals?|heels?|cao got|derby)\b/.test(text)) {
    return "shoes";
  }
  if (/\b(tui|balo|clutch|tote|bags?|crossbody|backpack)\b/.test(text)) {
    return "bag";
  }
  if (
    /\b(that lung|day nit|non|mu|kinh|dong ho|trang suc|vong|nhan|khuyen tai|khan|tat|vo|ca vat|belt|hat|cap|scarf|jewelry|watch|socks?)\b/.test(
      text
    )
  ) {
    return "accessory";
  }
  if (
    /\b(ao khoac|khoac|bomber|blazer|vest|cardigan|trench|mang to|coat|jacket|parka|gile|tweed jacket)\b/.test(
      text
    )
  ) {
    return "outerwear";
  }
  if (/\b(vay lien|dam|vay|jumpsuit|dress|gown)\b/.test(text) && !/\bchan vay\b/.test(text)) {
    return "dress";
  }
  if (/\b(quan|chan vay|jeans?|short|jogger|kaki|trouser|pants?|skirt|culotte|baggy)\b/.test(text)) {
    return "bottom";
  }
  return "top";
}

export function classifyGender(product) {
  const text = stripDiacritics(
    [
      product?.gender,
      product?.category_id?.name,
      product?.category,
      product?.name,
      ...(Array.isArray(product?.tags) ? product.tags : []),
    ].join(" ")
  );

  if (/\bunisex\b/.test(text)) return "unisex";
  const hasMen = /(\bnam\b|\bmen\b|\bmale\b)/.test(text);
  const hasWomen = /(\bnu\b|\bwomen\b|\bfemale\b|\bdam\b|\bvay\b)/.test(text);
  if (hasMen && !hasWomen) return "men";
  if (hasWomen && !hasMen) return "women";
  return "unisex";
}

function isGenderCompatible(currentGender, candidateGender) {
  if (currentGender === "unisex" || candidateGender === "unisex") return true;
  return currentGender === candidateGender;
}

export function scoreOutfitCandidate(current, candidate) {
  const currentTags = normalizeTokens(current.tags);
  const candidateTags = normalizeTokens(candidate.tags);
  const currentStyle = normalizeTokens([current.style, ...(current.style_tags || [])]);
  const candidateStyle = normalizeTokens([candidate.style, ...(candidate.style_tags || [])]);

  const tagScore = overlapCount(currentTags, candidateTags) * 8;
  const styleScore = overlapCount(currentStyle, candidateStyle) * 10;

  const currentPrice = Math.max(1, Number(current.new_price || 0));
  const candidatePrice = Math.max(0, Number(candidate.new_price || 0));
  const ratio = candidatePrice / currentPrice;
  const priceHarmony = ratio >= 0.35 && ratio <= 2.2 ? 5 : Math.max(0, 3 - Math.abs(1 - ratio));
  const ratingBonus = Number(candidate.avgRating || candidate.rating || 0) * 0.6;

  return tagScore + styleScore + priceHarmony + ratingBonus;
}

function buildStylistNote(current, selectedItems) {
  const names = selectedItems
    .map((entry) => entry.product?.name)
    .filter(Boolean)
    .slice(0, 3);
  if (names.length === 0) {
    return `Gợi ý phối đồ đồng điệu cùng ${current.name} từ các thiết kế có sẵn tại Atelier Vérité.`;
  }
  return `Kết hợp ${current.name} cùng ${names.join(", ")} để hoàn thiện trọn bộ trang phục cân đối phom dáng và sắc độ.`;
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
    await getRedisConnection().set(key, JSON.stringify(value), "EX", OUTFIT_TTL_SECONDS);
  } catch {
    // Outfit suggestions remain available when Redis is temporarily unavailable.
  }
}

export async function getProductOutfit(productId) {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new AppError("Mã sản phẩm không hợp lệ", 400);
  }

  const cacheKey = `product:outfit:${productId}`;
  const cached = await readCache(cacheKey);
  if (cached) return cached;

  const current = await Product.findById(productId)
    .populate({ path: "category_id", select: "name slug" })
    .select("_id name category_id sub_category new_price tags style style_tags gender")
    .lean();
  if (!current) {
    throw new AppError("Sản phẩm không tồn tại", 404);
  }

  const currentGroup = classifyGarmentGroup(current);
  const currentGender = classifyGender(current);
  const targetSlots = OUTFIT_SLOTS_BY_GROUP[currentGroup] || [
    "top",
    "bottom",
    "outerwear",
    "accessory",
  ];

  const candidates = await Product.find({
    _id: { $ne: current._id },
    is_active: true,
    stock: { $gt: 0 },
  })
    .populate({ path: "category_id", select: "name slug" })
    .populate({ path: "variants", match: { is_active: { $ne: false }, stock: { $gt: 0 } } })
    .limit(OUTFIT_CANDIDATE_LIMIT)
    .lean();

  const groupedCandidates = new Map();
  for (const candidate of candidates) {
    const group = classifyGarmentGroup(candidate);
    if (group === currentGroup) continue;
    if (!isGenderCompatible(currentGender, classifyGender(candidate))) continue;
    const score = scoreOutfitCandidate(current, candidate);
    if (!groupedCandidates.has(group)) groupedCandidates.set(group, []);
    groupedCandidates.get(group).push({ candidate, score, group });
  }

  for (const list of groupedCandidates.values()) {
    list.sort((a, b) => b.score - a.score);
  }

  const picked = [];
  const usedIds = new Set([String(current._id)]);

  // Pass 1: pick best candidate for each complementary outfit slot in priority order
  for (const slot of targetSlots) {
    if (picked.length >= OUTFIT_MAX_ITEMS) break;
    const pool = groupedCandidates.get(slot) || [];
    const best = pool.find((entry) => !usedIds.has(String(entry.candidate._id)));
    if (best) {
      usedIds.add(String(best.candidate._id));
      picked.push({
        slot,
        label: SLOT_LABELS[slot] || "Phối cùng",
        reason: SLOT_REASONS[slot] || "Hài hòa phong cách cùng thiết kế đang xem.",
        candidate: best.candidate,
      });
    }
  }

  // Pass 2: if catalog has fewer distinct groups, fill remaining slots with other non-duplicate-group items
  if (picked.length < 3) {
    const extras = Array.from(groupedCandidates.values())
      .flat()
      .sort((a, b) => b.score - a.score);
    for (const entry of extras) {
      if (picked.length >= 3) break;
      const cid = String(entry.candidate._id);
      if (usedIds.has(cid)) continue;
      usedIds.add(cid);
      picked.push({
        slot: entry.group,
        label: SLOT_LABELS[entry.group] || "Phối cùng",
        reason: SLOT_REASONS[entry.group] || "Hài hòa phong cách cùng thiết kế đang xem.",
        candidate: entry.candidate,
      });
    }
  }

  const rawProducts = picked.map((p) => p.candidate);
  const priced =
    rawProducts.length > 0 ? await pricingService.resolvePricesForProducts(rawProducts) : [];
  const enriched = priced.length > 0 ? await enrichProductsForResponse(priced) : [];

  const items = enriched.map((prod, idx) => ({
    slot: picked[idx].slot,
    slotLabel: picked[idx].label,
    reason: picked[idx].reason,
    product: prod,
  }));

  const result = {
    sourceProductId: String(current._id),
    sourceGroup: currentGroup,
    sourceGender: currentGender,
    outfitTitle: "Phối trọn bộ cùng Stylist AI",
    stylistNote: buildStylistNote(current, items),
    items,
  };

  await writeCache(cacheKey, result);
  return result;
}

export { OUTFIT_MAX_ITEMS, OUTFIT_TTL_SECONDS };
