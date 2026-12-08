import crypto from "node:crypto";
import Product, { ProductVariant } from "../products/product.model.js";
import SizeChart from "../sizeCharts/sizeChart.model.js";
import { Order, OrderItem } from "../orders/order.model.js";
import UserSizeProfile from "./userSizeProfile.model.js";
import { getRedisConnection } from "../../configs/redis.js";

const CACHE_TTL_SECONDS = 300;

export function detectFitType(product = {}) {
  const haystack = `${product.fitDescription || ""} ${product.style || ""} ${product.name || ""}`
    .toLowerCase()
    .normalize("NFC");
  if (/oversiz|rộng\s*thùng|suông\s*rộng|form\s*rộng|wide\s*leg/.test(haystack)) return "Oversized";
  if (/slim|ôm\s*sát|dáng\s*ôm|bodyfit|bó/.test(haystack)) return "Slim Fit";
  if (/relax|thoải\s*mái|suông/.test(haystack)) return "Relaxed Fit";
  return "Regular Fit";
}

export function parseNumericRange(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const rangeMatch = str.match(/(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return { min, max, mid: (min + max) / 2 };
    }
  }
  const singleMatch = str.match(/(\d+(?:\.\d+)?)/);
  if (singleMatch) {
    const val = Number(singleMatch[1]);
    if (Number.isFinite(val)) {
      return { min: val - 1.5, max: val + 1.5, mid: val };
    }
  }
  return null;
}

export function estimateAnthropometrics(profile = {}, productGender = "Unisex") {
  const h = Number(profile.heightCm || 0);
  const w = Number(profile.weightKg || 0);
  const effectiveGender = profile.gender || productGender || "Unisex";
  const isFemale = effectiveGender === "Nữ";

  let chestCm = Number(profile.chestCm || 0) || null;
  let waistCm = Number(profile.waistCm || 0) || null;
  let hipsCm = Number(profile.hipsCm || 0) || null;
  let footLengthCm = Number(profile.footLengthCm || 0) || null;
  let usedEstimation = false;

  if (h > 0 && w > 0) {
    if (!chestCm) {
      chestCm = isFemale
        ? Math.round((0.46 * w + 0.28 * h + 8) * 10) / 10
        : Math.round((0.52 * w + 0.29 * h + 10) * 10) / 10;
      usedEstimation = true;
    }
    if (!waistCm) {
      waistCm = isFemale
        ? Math.round((0.48 * w + 0.16 * h + 11) * 10) / 10
        : Math.round((0.54 * w + 0.18 * h + 14) * 10) / 10;
      usedEstimation = true;
    }
    if (!hipsCm) {
      hipsCm = isFemale
        ? Math.round((0.52 * w + 0.25 * h + 17) * 10) / 10
        : Math.round((0.48 * w + 0.26 * h + 18) * 10) / 10;
      usedEstimation = true;
    }
    if (!footLengthCm) {
      footLengthCm = Math.round((h * 0.147) * 10) / 10;
      usedEstimation = true;
    }
  }

  return {
    heightCm: h || null,
    weightKg: w || null,
    chestCm,
    waistCm,
    hipsCm,
    shoulderCm: Number(profile.shoulderCm || 0) || null,
    footLengthCm,
    fitPreference: profile.fitPreference || "regular",
    usedEstimation,
  };
}

function getFitOffsetSteps(fitType, fitPreference) {
  let step = 0;
  if (fitType === "Slim Fit") step += 0.3;
  else if (fitType === "Oversized") step -= 0.45;
  else if (fitType === "Relaxed Fit") step -= 0.2;

  if (fitPreference === "slim") step -= 0.25;
  else if (fitPreference === "relaxed") step += 0.25;
  else if (fitPreference === "oversized") step += 0.4;

  return step;
}

function getChartKind(sizeChart, availableSizes) {
  const code = String(sizeChart?.code || "").toUpperCase();
  if (code.includes("GIAY") || availableSizes.some((s) => /^3[5-9]|^4[0-5]$/.test(s.size))) return "shoes";
  if (code.includes("QUAN") || availableSizes.some((s) => /^2[5-9]|^3[0-4]$/.test(s.size))) return "bottoms";
  if (code.includes("PHU_KIEN") || (availableSizes.length === 1 && availableSizes[0].size.includes("ONE"))) return "accessory";
  return "tops";
}

function scoreSizeRow(row, metrics, chartKind) {
  const bust = parseNumericRange(row.bust);
  const waist = parseNumericRange(row.waist);
  const hips = parseNumericRange(row.hips);
  const height = parseNumericRange(row.height);

  let totalPenalty = 0;
  let factors = 0;

  if (chartKind === "shoes") {
    if (metrics.footLengthCm && height) {
      const diff = Math.abs(metrics.footLengthCm - height.mid);
      totalPenalty += diff * 3.2;
      factors++;
    }
    return { penalty: factors > 0 ? totalPenalty / factors : 999, factors };
  }

  if (chartKind === "bottoms") {
    if (metrics.waistCm && waist) {
      totalPenalty += Math.abs(metrics.waistCm - waist.mid) * 1.4;
      factors++;
    }
    if (metrics.hipsCm && hips) {
      totalPenalty += Math.abs(metrics.hipsCm - hips.mid) * 1.1;
      factors++;
    }
    if (metrics.heightCm && height && height.mid > 130) {
      totalPenalty += Math.abs(metrics.heightCm - height.mid) * 0.4;
      factors++;
    }
    return { penalty: factors > 0 ? totalPenalty / factors : 999, factors };
  }

  if (metrics.chestCm && bust) {
    totalPenalty += Math.abs(metrics.chestCm - bust.mid) * 1.3;
    factors++;
  }
  if (metrics.waistCm && waist) {
    totalPenalty += Math.abs(metrics.waistCm - waist.mid) * 1.1;
    factors++;
  }
  if (metrics.hipsCm && hips && hips.mid > 70) {
    totalPenalty += Math.abs(metrics.hipsCm - hips.mid) * 0.8;
    factors++;
  }
  if (metrics.heightCm && height && height.mid > 130) {
    totalPenalty += Math.abs(metrics.heightCm - height.mid) * 0.55;
    factors++;
  }
  return { penalty: factors > 0 ? totalPenalty / factors : 999, factors };
}

export async function extractUserOrderSizeHints(userId, categoryId) {
  if (!userId) return { preferredSize: null, returnBias: 0, orderCount: 0 };

  const orders = await Order.find({
    user_id: userId,
    status: { $nin: ["cancelled"] },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .select("_id status returnReason note")
    .lean();

  if (!orders.length) return { preferredSize: null, returnBias: 0, orderCount: 0 };

  let returnBias = 0;
  for (const ord of orders) {
    const txt = `${ord.returnReason || ""} ${ord.note || ""}`.toLowerCase();
    if (/chật|nhỏ|bó/.test(txt)) returnBias += 1;
    if (/rộng|lớn|dài/.test(txt)) returnBias -= 1;
  }

  const orderIds = orders.map((o) => o._id);
  const items = await OrderItem.find({ order_id: { $in: orderIds } })
    .populate("product_id", "category_id")
    .lean();

  const sizeCounts = new Map();
  for (const it of items) {
    const sz = String(it.size || "").trim().toUpperCase();
    if (!sz) continue;
    const sameCat = categoryId && it.product_id?.category_id?.toString() === categoryId.toString();
    const weight = sameCat ? 3 : 1;
    sizeCounts.set(sz, (sizeCounts.get(sz) || 0) + weight);
  }

  let preferredSize = null;
  let bestWeight = 0;
  for (const [sz, wt] of sizeCounts.entries()) {
    if (wt > bestWeight) {
      bestWeight = wt;
      preferredSize = sz;
    }
  }

  return { preferredSize, returnBias: Math.max(-1, Math.min(1, returnBias)), orderCount: orders.length };
}

export function computeRecommendationFromData({
  product,
  variant,
  sizeChart,
  profile,
  orderHints = { preferredSize: null, returnBias: 0, orderCount: 0 },
}) {
  const fitType = detectFitType(product);
  const rawSizes = Array.isArray(variant?.sizes) ? variant.sizes : [];
  const inStockSizes = rawSizes
    .filter((s) => s && s.is_active !== false && Number(s.stock || 0) > 0)
    .map((s) => ({
      size: String(s.size).trim().toUpperCase(),
      stock: Number(s.stock || 0),
      sku: s.sku || "",
    }));

  const allSizes = rawSizes
    .filter((s) => s && s.is_active !== false)
    .map((s) => ({
      size: String(s.size).trim().toUpperCase(),
      stock: Number(s.stock || 0),
      sku: s.sku || "",
    }));

  if (inStockSizes.length === 0) {
    return {
      recommendedSize: null,
      confidence: 0,
      needsConfirmation: true,
      outOfStock: true,
      needsProfileInput: false,
      fitType,
      reason: "Tất cả kích cỡ của mẫu này hiện đang hết hàng.",
      alternativeSizes: [],
      inStock: false,
      availableSizes: allSizes,
      hasSizeChart: Boolean(sizeChart?.rows?.length),
      source: "out_of_stock",
    };
  }

  if (inStockSizes.length === 1) {
    return {
      recommendedSize: inStockSizes[0].size,
      confidence: 0.96,
      needsConfirmation: false,
      outOfStock: false,
      needsProfileInput: false,
      fitType,
      reason: `Mẫu này hiện chỉ có kích cỡ ${inStockSizes[0].size} còn hàng (${inStockSizes[0].stock} sản phẩm).`,
      alternativeSizes: [],
      inStock: true,
      availableSizes: inStockSizes,
      hasSizeChart: Boolean(sizeChart?.rows?.length),
      source: "single_size",
    };
  }

  const hasProfileMetrics = Boolean(
    profile &&
      (profile.heightCm ||
        profile.weightKg ||
        profile.chestCm ||
        profile.waistCm ||
        profile.hipsCm ||
        profile.footLengthCm)
  );

  // 1. No profile metrics & no order history -> ask first-time user for quick setup
  if (!hasProfileMetrics && !orderHints?.preferredSize) {
    return {
      recommendedSize: null,
      confidence: 0,
      needsConfirmation: true,
      outOfStock: false,
      needsProfileInput: true,
      fitType,
      reason: "Chưa có hồ sơ kích thước hoặc lịch sử mua hàng. Nhập chiều cao và cân nặng để AI đề xuất size phù hợp.",
      alternativeSizes: inStockSizes.map((s) => s.size),
      inStock: true,
      availableSizes: inStockSizes,
      hasSizeChart: Boolean(sizeChart?.rows?.length),
      source: "needs_input",
    };
  }

  // 2. Fallback to order history if no profile measurements
  if (!hasProfileMetrics && orderHints?.preferredSize) {
    const allOrder = allSizes.map((s) => s.size);
    let targetIdx = allOrder.indexOf(orderHints.preferredSize);
    if (targetIdx !== -1) {
      targetIdx = Math.max(0, Math.min(allOrder.length - 1, targetIdx + (orderHints.returnBias || 0)));
      const ideal = allOrder[targetIdx];
      const matchInStock = inStockSizes.find((s) => s.size === ideal);
      if (matchInStock) {
        const alts = inStockSizes.filter((s) => s.size !== ideal).slice(0, 2).map((s) => s.size);
        return {
          recommendedSize: ideal,
          confidence: 0.72,
          needsConfirmation: false,
          outOfStock: false,
          needsProfileInput: false,
          fitType,
          reason: `Đề xuất dựa trên lịch sử size ${orderHints.preferredSize} bạn đã mua tại 404Studio (${fitType}).`,
          alternativeSizes: alts,
          inStock: true,
          availableSizes: inStockSizes,
          hasSizeChart: Boolean(sizeChart?.rows?.length),
          source: "order_history",
        };
      }
      // Ideal out of stock -> nearest in-stock
      const nearest = inStockSizes.reduce((best, cur) => {
        const dCur = Math.abs(allOrder.indexOf(cur.size) - targetIdx);
        const dBest = Math.abs(allOrder.indexOf(best.size) - targetIdx);
        return dCur < dBest ? cur : best;
      }, inStockSizes[0]);
      return {
        recommendedSize: nearest.size,
        confidence: 0.56,
        needsConfirmation: true,
        outOfStock: false,
        needsProfileInput: false,
        fitType,
        reason: `Size ${ideal} theo lịch sử mua hàng hiện đã hết; đề xuất size ${nearest.size} gần nhất còn hàng.`,
        alternativeSizes: inStockSizes.filter((s) => s.size !== nearest.size).slice(0, 2).map((s) => s.size),
        inStock: true,
        availableSizes: inStockSizes,
        hasSizeChart: Boolean(sizeChart?.rows?.length),
        source: "order_history_fallback",
      };
    }
  }

  // 3. Body measurements vs product SizeChart matching
  const metrics = estimateAnthropometrics(profile || {}, product?.gender);
  const chartRows = Array.isArray(sizeChart?.rows) && sizeChart.rows.length > 0
    ? sizeChart.rows
    : Array.isArray(product?.customSizeChart?.rows)
      ? product.customSizeChart.rows
      : [];

  const chartKind = getChartKind(sizeChart, allSizes);

  // If product has no SizeChart rows at all, map by height/weight BMI heuristic across ordered available sizes
  if (chartRows.length === 0) {
    const ordered = allSizes.map((s) => s.size);
    const bmiProxy = metrics.heightCm && metrics.weightCm
      ? metrics.weightCm / Math.pow(metrics.heightCm / 100, 2)
      : 21.5;
    const norm = Math.max(0, Math.min(1, (bmiProxy - 17.5) / 10));
    let idx = Math.round(norm * (ordered.length - 1) + getFitOffsetSteps(fitType, metrics.fitPreference));
    idx = Math.max(0, Math.min(ordered.length - 1, idx));
    const ideal = ordered[idx];
    const inStockMatch = inStockSizes.find((s) => s.size === ideal) || inStockSizes[0];
    return {
      recommendedSize: inStockMatch.size,
      confidence: 0.55,
      needsConfirmation: true,
      outOfStock: false,
      needsProfileInput: false,
      fitType,
      reason: `Sản phẩm chưa có bảng thông số chi tiết; đề xuất sơ bộ theo chiều cao/cân nặng và phom ${fitType}. Vui lòng xác nhận lại.`,
      alternativeSizes: inStockSizes.filter((s) => s.size !== inStockMatch.size).slice(0, 2).map((s) => s.size),
      inStock: true,
      availableSizes: inStockSizes,
      hasSizeChart: false,
      source: "heuristic_no_chart",
    };
  }

  const scored = chartRows
    .map((row, idx) => {
      const sz = String(row.size || "").trim().toUpperCase();
      const { penalty, factors } = scoreSizeRow(row, metrics, chartKind);
      return { size: sz, idx, penalty, factors };
    })
    .filter((r) => allSizes.some((a) => a.size === r.size));

  scored.sort((a, b) => a.penalty - b.penalty);

  let bestRow = scored[0];
  const fitOffset = getFitOffsetSteps(fitType, metrics.fitPreference) + (orderHints?.returnBias || 0) * 0.5;
  if (bestRow && scored.length > 1 && Math.abs(fitOffset) >= 0.3) {
    const second = scored[1];
    if (Math.abs(second.penalty - bestRow.penalty) < 1.8) {
      const dir = fitOffset > 0 ? 1 : -1;
      if (Math.sign(second.idx - bestRow.idx) === dir) {
        bestRow = second;
      }
    }
  }

  const idealSize = bestRow?.size || inStockSizes[0].size;
  const idealInStock = inStockSizes.find((s) => s.size === idealSize);

  let chosenSize = idealSize;
  let wasOutOfStockFallback = false;
  if (!idealInStock) {
    wasOutOfStockFallback = true;
    const idealIdx = chartRows.findIndex((r) => String(r.size).trim().toUpperCase() === idealSize);
    const nearest = inStockSizes.reduce((best, cur) => {
      const cIdx = chartRows.findIndex((r) => String(r.size).trim().toUpperCase() === cur.size);
      const bIdx = chartRows.findIndex((r) => String(r.size).trim().toUpperCase() === best.size);
      return Math.abs(cIdx - idealIdx) < Math.abs(bIdx - idealIdx) ? cur : best;
    }, inStockSizes[0]);
    chosenSize = nearest.size;
  }

  const rawPenalty = bestRow?.penalty ?? 4;
  let confidence = Math.max(0.45, Math.min(0.95, 0.94 - rawPenalty * 0.055));
  if (metrics.usedEstimation) confidence = Math.min(confidence, 0.86);
  if (wasOutOfStockFallback) confidence = Math.min(confidence, 0.62);
  if ((bestRow?.factors || 0) === 0) confidence = 0.52;
  confidence = Math.round(confidence * 100) / 100;

  const needsConfirmation = confidence < 0.65 || wasOutOfStockFallback;
  const alts = inStockSizes.filter((s) => s.size !== chosenSize).slice(0, 2).map((s) => s.size);

  const reason = wasOutOfStockFallback
    ? `Size ${idealSize} phù hợp nhất hiện đã hết hàng; đề xuất size ${chosenSize} gần nhất còn hàng (${fitType}).`
    : `Đề xuất dựa trên thông số cơ thể${metrics.usedEstimation ? " (ước tính từ chiều cao/cân nặng)" : ""} và bảng kích thước sản phẩm (${fitType}).`;

  return {
    recommendedSize: chosenSize,
    confidence,
    needsConfirmation,
    outOfStock: false,
    needsProfileInput: false,
    fitType,
    reason,
    alternativeSizes: alts,
    inStock: true,
    availableSizes: inStockSizes,
    hasSizeChart: true,
    source: profile?._id ? "profile" : "measurements",
  };
}

export async function recommendSize({ userId = null, productId, variantId = null, measurements = null }) {
  const product = await Product.findById(productId)
    .select("name slug gender fitDescription style category_id sizeChartId customSizeChart updatedAt")
    .lean();

  if (!product) {
    const err = new Error("Sản phẩm không tồn tại.");
    err.statusCode = 404;
    throw err;
  }

  let variant = null;
  if (variantId) {
    variant = await ProductVariant.findOne({ _id: variantId, product_id: product._id }).lean();
  }
  if (!variant) {
    variant = await ProductVariant.findOne({ product_id: product._id, is_active: true })
      .sort({ isDefault: -1, position: 1 })
      .lean();
  }

  const [sizeChart, savedProfile, orderHints] = await Promise.all([
    product.sizeChartId ? SizeChart.findById(product.sizeChartId).lean() : null,
    userId ? UserSizeProfile.findOne({ userId }).lean() : null,
    userId ? extractUserOrderSizeHints(userId, product.category_id) : Promise.resolve({ preferredSize: null, returnBias: 0, orderCount: 0 }),
  ]);

  const effectiveProfile = measurements && Object.keys(measurements).length > 0
    ? { ...(savedProfile || {}), ...measurements }
    : savedProfile;

  const cacheSignature = crypto
    .createHash("sha256")
    .update(JSON.stringify({
      p: product._id,
      pUpd: product.updatedAt || null,
      v: variant?._id,
      sc: sizeChart?.updatedAt || product.sizeChartId || null,
      m: effectiveProfile || null,
      o: orderHints?.preferredSize || null,
      b: orderHints?.returnBias || 0,
      stock: (variant?.sizes || []).map((s) => `${s.size}:${s.stock}`),
    }))
    .digest("hex")
    .slice(0, 16);

  const cacheKey = `size_rec:${product._id}:${variant?._id || "default"}:${cacheSignature}`;
  try {
    const redis = getRedisConnection();
    if (redis && redis.status === "ready") {
      const cached = await redis.get(cacheKey);
      if (cached) return JSON.parse(cached);
    }
  } catch {
    // Never let cache error disrupt recommendation
  }

  const result = computeRecommendationFromData({
    product,
    variant,
    sizeChart,
    profile: effectiveProfile,
    orderHints,
  });

  try {
    const redis = getRedisConnection();
    if (redis && redis.status === "ready") {
      await redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL_SECONDS);
    }
  } catch {
    // Non-blocking
  }

  return result;
}
