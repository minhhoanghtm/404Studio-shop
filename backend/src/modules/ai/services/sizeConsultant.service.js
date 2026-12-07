import SizeChart from "../../sizeCharts/sizeChart.model.js";
import { DEFAULT_SIZE_CHARTS, ensureDefaultSizeCharts } from "../../sizeCharts/sizeChart.service.js";
import Product, { ProductVariant } from "../../products/product.model.js";
import { extractVariantSummary, resolveActiveProduct } from "./productInsights.service.js";

/**
 * Parses a measurement range string like "162 - 170" or "88-92" into [min, max].
 */
export function parseRange(rangeStr) {
  if (!rangeStr || typeof rangeStr !== "string") return null;
  const nums = rangeStr.match(/\d+(?:[.,]\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const first = Number(nums[0].replace(",", "."));
  const second = nums.length > 1 ? Number(nums[1].replace(",", ".")) : first;
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
  return [Math.min(first, second), Math.max(first, second)];
}

/**
 * Normalizes height input (supports 1.70, 1m70, 170cm -> 170 cm).
 */
export function normalizeHeightCm(rawHeight) {
  if (rawHeight === undefined || rawHeight === null || rawHeight === "") return null;
  if (typeof rawHeight === "number" && Number.isFinite(rawHeight)) {
    return rawHeight < 3 ? Math.round(rawHeight * 100) : Math.round(rawHeight);
  }
  const str = String(rawHeight).trim().toLowerCase();
  const decimalMeterMatch = str.match(/^(\d)[.,](\d{1,2})\s*m?$/);
  if (decimalMeterMatch) {
    const val = Number(`${decimalMeterMatch[1]}.${decimalMeterMatch[2]}`);
    return val < 3 ? Math.round(val * 100) : Math.round(val);
  }
  const mMatch = str.match(/(?:^|\s)(\d)\s*m\s*(\d{1,2})?(?:\s|$)/);
  if (mMatch) {
    const meters = Number(mMatch[1]);
    const cmPart = mMatch[2] ? (mMatch[2].length === 1 ? Number(mMatch[2]) * 10 : Number(mMatch[2])) : 0;
    return meters * 100 + cmPart;
  }
  const numMatch = str.match(/\d+(?:[.,]\d+)?/);
  if (!numMatch) return null;
  const val = Number(numMatch[0].replace(",", "."));
  if (!Number.isFinite(val)) return null;
  return val < 3 ? Math.round(val * 100) : Math.round(val);
}

/**
 * Normalizes weight input (supports "65kg", 65 -> 65 kg).
 */
export function normalizeWeightKg(rawWeight) {
  if (rawWeight === undefined || rawWeight === null || rawWeight === "") return null;
  if (typeof rawWeight === "number" && Number.isFinite(rawWeight)) {
    return rawWeight > 20 && rawWeight < 250 ? rawWeight : null;
  }
  const numMatch = String(rawWeight).match(/\d+(?:[.,]\d+)?/);
  if (!numMatch) return null;
  const val = Number(numMatch[0].replace(",", "."));
  return Number.isFinite(val) && val > 20 && val < 250 ? val : null;
}

function normalizeSizeCode(sizeLabel) {
  const match = String(sizeLabel || "").trim().toUpperCase().match(/^(XXS|XS|S|M|L|XL|XXL|2XL|3XL|FREE)/);
  return match ? match[1] : String(sizeLabel || "").trim().toUpperCase();
}

/**
 * Heuristic weight bracket per standard size code (used alongside real SizeChart height/measurements).
 */
const WEIGHT_BRACKETS = {
  "ATELIER-NAM": {
    S: [52, 62],
    M: [60, 70],
    L: [68, 78],
    XL: [76, 88],
    XXL: [86, 98],
  },
  "ATELIER-NU": {
    XS: [40, 47],
    S: [45, 53],
    M: [51, 59],
    L: [57, 66],
    XL: [64, 74],
  },
  "ATELIER-UNISEX": {
    S: [45, 58],
    M: [56, 68],
    L: [66, 80],
    XL: [78, 92],
    FREE: [45, 85],
  },
};

function distanceToRange(val, range) {
  if (!range || val === null || val === undefined) return null;
  const [min, max] = range;
  if (val >= min && val <= max) return 0;
  return val < min ? min - val : val - max;
}

/**
 * Pure recommendation scorer over a real SizeChart document.
 */
export function evaluateSizeChartMatch(sizeChart, measurements = {}) {
  const rows = Array.isArray(sizeChart?.rows) ? sizeChart.rows : [];
  if (rows.length === 0) {
    return {
      recommendedSize: null,
      recommendedRowLabel: null,
      alternativeSize: null,
      confidence: "low",
      confidencePercent: 30,
      reasons: ["Chưa có dữ liệu bảng size chi tiết cho sản phẩm này."],
      missingMeasurements: ["chiều cao", "cân nặng", "số đo vòng ngực/eo/hông"],
    };
  }

  const heightCm = normalizeHeightCm(measurements.heightCm ?? measurements.height);
  const weightKg = normalizeWeightKg(measurements.weightKg ?? measurements.weight);
  const bustCm = Number(measurements.bustCm ?? measurements.bust) || null;
  const waistCm = Number(measurements.waistCm ?? measurements.waist) || null;
  const hipsCm = Number(measurements.hipsCm ?? measurements.hips) || null;
  const fitPref = String(measurements.fitPreference || "").toLowerCase();

  const providedCount = [heightCm, weightKg, bustCm, waistCm, hipsCm].filter(Boolean).length;
  const missingMeasurements = [];
  if (!heightCm) missingMeasurements.push("chiều cao (cm)");
  if (!weightKg) missingMeasurements.push("cân nặng (kg)");
  if (!bustCm) missingMeasurements.push("vòng ngực (cm)");
  if (!waistCm) missingMeasurements.push("vòng eo (cm)");
  if (!hipsCm) missingMeasurements.push("vòng hông (cm)");

  if (providedCount === 0) {
    return {
      recommendedSize: null,
      recommendedRowLabel: null,
      alternativeSize: null,
      confidence: "low",
      confidencePercent: 0,
      reasons: ["Chưa có thông số chiều cao, cân nặng hoặc số đo cơ thể để tư vấn size chính xác."],
      missingMeasurements: ["chiều cao (cm)", "cân nặng (kg)", "số đo vòng ngực/eo/hông (tùy chọn)"],
    };
  }

  const chartCode = String(sizeChart?.code || "ATELIER-UNISEX").toUpperCase();
  const weightTable = WEIGHT_BRACKETS[chartCode] || WEIGHT_BRACKETS["ATELIER-UNISEX"];

  const scored = rows.map((row, idx) => {
    const code = normalizeSizeCode(row.size);
    let penalty = 0;
    let signalsUsed = 0;
    let inRangeSignals = 0;
    const matchNotes = [];

    const hRange = parseRange(row.height);
    if (heightCm && hRange) {
      signalsUsed++;
      const d = distanceToRange(heightCm, hRange);
      if (d === 0) {
        inRangeSignals++;
        matchNotes.push(`chiều cao ${heightCm}cm nằm trong khung ${row.height}cm`);
      } else {
        penalty += d * 1.4;
      }
    }

    const wRange = weightTable[code];
    if (weightKg && wRange) {
      signalsUsed++;
      const d = distanceToRange(weightKg, wRange);
      if (d === 0) {
        inRangeSignals++;
        matchNotes.push(`cân nặng ${weightKg}kg phù hợp khung ${wRange[0]}–${wRange[1]}kg`);
      } else {
        penalty += d * 2.0;
      }
    }

    const bRange = parseRange(row.bust);
    if (bustCm && bRange) {
      signalsUsed++;
      const d = distanceToRange(bustCm, bRange);
      if (d === 0) {
        inRangeSignals++;
        matchNotes.push(`vòng ngực ${bustCm}cm khớp ${row.bust}cm`);
      } else {
        penalty += d * 2.2;
      }
    }

    const waRange = parseRange(row.waist);
    if (waistCm && waRange) {
      signalsUsed++;
      const d = distanceToRange(waistCm, waRange);
      if (d === 0) {
        inRangeSignals++;
        matchNotes.push(`vòng eo ${waistCm}cm khớp ${row.waist}cm`);
      } else {
        penalty += d * 2.2;
      }
    }

    const hiRange = parseRange(row.hips);
    if (hipsCm && hiRange) {
      signalsUsed++;
      const d = distanceToRange(hipsCm, hiRange);
      if (d === 0) {
        inRangeSignals++;
        matchNotes.push(`vòng hông ${hipsCm}cm khớp ${row.hips}cm`);
      } else {
        penalty += d * 1.8;
      }
    }

    return {
      idx,
      row,
      code,
      penalty,
      signalsUsed,
      inRangeSignals,
      matchNotes,
    };
  });

  scored.sort((a, b) => a.penalty - b.penalty || b.inRangeSignals - a.inRangeSignals);
  let best = scored[0];
  let alt = scored[1] || null;

  // Adjust by fit preference if user explicitly asks for oversized / relaxed or slim / tight
  if (/(?:rộng|thoải\s*mái|oversize|relaxed|loose)/iu.test(fitPref) && best.idx < rows.length - 1) {
    const nextUp = scored.find((s) => s.idx === best.idx + 1);
    if (nextUp && nextUp.penalty <= best.penalty + 10) {
      alt = best;
      best = nextUp;
    }
  } else if (/(?:ôm|gọn|slim|vừa\s*sát|tight)/iu.test(fitPref) && best.idx > 0) {
    const nextDown = scored.find((s) => s.idx === best.idx - 1);
    if (nextDown && nextDown.penalty <= best.penalty + 8) {
      alt = best;
      best = nextDown;
    }
  }

  let confidence = "medium";
  let confidencePercent = 72;
  if (providedCount >= 3 && best.penalty <= 2) {
    confidence = "high";
    confidencePercent = 90;
  } else if (providedCount >= 2 && best.penalty === 0) {
    confidence = "medium";
    confidencePercent = 80;
  } else if (providedCount === 1 || best.penalty > 8) {
    confidence = "low";
    confidencePercent = 58;
  }

  const reasons = [...best.matchNotes];
  if (reasons.length === 0) {
    reasons.push(`Gần nhất với thông số bảng size ${sizeChart.name} (${best.row.size}).`);
  }
  if (alt && Math.abs(alt.penalty - best.penalty) <= 5) {
    reasons.push(
      `Bạn đang ở ranh giới giữa size ${best.code} và ${alt.code}; nếu thích mặc thoải mái hơn có thể cân nhắc size ${alt.idx > best.idx ? alt.code : best.code}.`
    );
  }

  return {
    recommendedSize: best.code,
    recommendedRowLabel: best.row.size,
    recommendedRowMeasurements: best.row,
    alternativeSize: alt ? alt.code : null,
    confidence,
    confidencePercent,
    reasons,
    missingMeasurements,
  };
}

/**
 * Resolves the appropriate SizeChart from MongoDB (product's linked chart, gender preference, or default)
 * and optionally checks real in-stock availability for the recommended size.
 */
export async function consultSize({
  height,
  weight,
  bust,
  waist,
  hips,
  gender,
  fit_preference,
  product_id,
  slug,
  keyword,
  authContext = {},
} = {}) {
  try {
    await ensureDefaultSizeCharts();
  } catch {
    // Allow graceful fallback to DEFAULT_SIZE_CHARTS in disconnected unit tests
  }

  let product = null;
  const prodIdentifier = product_id || slug || keyword || authContext?.currentProductId;
  if (prodIdentifier) {
    product = await resolveActiveProduct(prodIdentifier, authContext).catch(() => null);
  }

  let sizeChart = null;
  if (product?.sizeChartId) {
    sizeChart = await SizeChart.findById(product.sizeChartId).lean().catch(() => null);
  }

  if (!sizeChart) {
    const g = String(gender || "").toLowerCase();
    let preferredCode = null;
    if (/(?:nam|male|men|man)/i.test(g)) preferredCode = "ATELIER-NAM";
    else if (/(?:nữ|nu|female|women|woman)/i.test(g)) preferredCode = "ATELIER-NU";
    else if (/(?:unisex|oversize)/i.test(g)) preferredCode = "ATELIER-UNISEX";

    if (preferredCode) {
      sizeChart =
        (await SizeChart.findOne({ code: preferredCode }).lean().catch(() => null)) ||
        DEFAULT_SIZE_CHARTS.find((c) => c.code === preferredCode);
    }
  }

  if (!sizeChart) {
    sizeChart =
      (await SizeChart.findOne({ isDefault: true }).lean().catch(() => null)) ||
      (await SizeChart.findOne().lean().catch(() => null)) ||
      DEFAULT_SIZE_CHARTS[0];
  }

  const heightCm = normalizeHeightCm(height);
  const weightKg = normalizeWeightKg(weight);

  const evaluation = evaluateSizeChartMatch(sizeChart, {
    heightCm,
    weightKg,
    bustCm: bust,
    waistCm: waist,
    hipsCm: hips,
    fitPreference: fit_preference,
  });

  // Check real product stock for recommended size OR find matching in-stock products
  let productAvailability = null;
  let matchingProducts = [];

  if (product && evaluation.recommendedSize) {
    const variants = await ProductVariant.find({
      product_id: product._id,
      is_active: { $ne: false },
    })
      .lean()
      .catch(() => []);
    const vSum = extractVariantSummary(product, variants);
    const hasExactSize = vSum.available_sizes.includes(evaluation.recommendedSize);
    const hasAltSize = evaluation.alternativeSize
      ? vSum.available_sizes.includes(evaluation.alternativeSize)
      : false;
    productAvailability = {
      product_id: String(product._id),
      product_name: product.name,
      product_slug: product.slug,
      size_guide_tip: product.sizeGuideTip || "",
      fit_description: product.fitDescription || "",
      recommended_size_in_stock: hasExactSize,
      alternative_size_in_stock: hasAltSize,
      available_sizes: vSum.available_sizes,
      available_colors: vSum.available_colors,
    };
  } else if (evaluation.recommendedSize) {
    // Surface up to 4 real in-stock products carrying the recommended size
    try {
      const matchedVariants = await ProductVariant.find({
        is_active: { $ne: false },
        $or: [
          { size: evaluation.recommendedSize, stock: { $gt: 0 } },
          { sizes: { $elemMatch: { size: evaluation.recommendedSize, stock: { $gt: 0 }, is_active: { $ne: false } } } },
        ],
      })
        .select("product_id")
        .limit(20)
        .lean();

      const uniqueProdIds = [...new Set(matchedVariants.map((v) => String(v.product_id)))].slice(0, 4);
      if (uniqueProdIds.length > 0) {
        const prods = await Product.find({ _id: { $in: uniqueProdIds }, is_active: true })
          .select("_id name slug new_price old_price displayProduct thumbnail avgRating reviewCount")
          .lean();
        matchingProducts = prods.map((p) => ({
          id: String(p._id),
          name: p.name,
          slug: p.slug,
          price: Number(p.new_price || 0),
          finalPrice: Number(p.new_price || 0),
          image: p.displayProduct?.[0]?.url || p.displayProduct?.[0] || p.thumbnail || null,
          available_sizes: [evaluation.recommendedSize],
        }));
      }
    } catch {
      // Non-blocking
    }
  }

  return {
    success: true,
    size_chart_code: sizeChart.code,
    size_chart_name: sizeChart.name,
    unit: sizeChart.unit || "cm",
    input_measurements: {
      height_cm: heightCm,
      weight_kg: weightKg,
      bust_cm: bust || null,
      waist_cm: waist || null,
      hips_cm: hips || null,
      gender: gender || null,
      fit_preference: fit_preference || null,
    },
    recommended_size: evaluation.recommendedSize,
    recommended_row_label: evaluation.recommendedRowLabel,
    recommended_row_measurements: evaluation.recommendedRowMeasurements || null,
    alternative_size: evaluation.alternativeSize,
    confidence: evaluation.confidence,
    confidence_percent: evaluation.confidencePercent,
    reasons: evaluation.reasons,
    missing_measurements: evaluation.missingMeasurements,
    product_availability: productAvailability,
    matching_products: matchingProducts,
    needs_more_measurements: evaluation.confidence !== "high",
  };
}
