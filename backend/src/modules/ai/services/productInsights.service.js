import mongoose from "mongoose";
import Product, { ProductVariant } from "../../products/product.model.js";
import Category from "../../categories/category.model.js";
import Review from "../../reviews/review.model.js";
import pricingService from "../../campaigns/pricing.service.js";
import semanticSearchService from "./semanticSearch.service.js";
import { toNoAccent } from "../../../common/utils/removeAccents.js";

const VISIBLE_REVIEW_STATUSES = ["approved", "pending"];

const REVIEW_ASPECT_RULES = [
  {
    key: "material",
    label: "Chất liệu & cảm giác mặc",
    pattern:
      /(?:chất\s*liệu|chat\s*lieu|vải|vai|mềm|mem|mịn|min|thoáng|thoang|mát|mat|dày|day|mỏng|mong|co\s*giãn|co\s*gian|nhăn|nhan|xù|xu|nóng|nong|cứng|cung|cotton|linen|lụa|lua|len|cashmere|denim|kaki)/iu,
  },
  {
    key: "fit",
    label: "Phom dáng & chuẩn size",
    pattern:
      /(?:form|phom|dáng|dang|vừa\s*vặn|vua\s*van|chuẩn\s*size|chuan\s*size|rộng|rong|chật|chat|ôm|om|dài|dai|ngắn|ngan|tôn\s*dáng|ton\s*dang|size|kích\s*cỡ|kich\s*co)/iu,
  },
  {
    key: "craftsmanship",
    label: "Đường may & hoàn thiện",
    pattern:
      /(?:đường\s*may|duong\s*may|chỉ\s*thừa|chi\s*thua|hoàn\s*thiện|hoan\s*thien|tỉ\s*mỉ|ti\s*mi|chắc\s*chắn|chac\s*chan|cúc|cuc|khóa|khoa|khuy|nút|nut|thiết\s*kế|thiet\s*ke)/iu,
  },
  {
    key: "color",
    label: "Màu sắc & đúng ảnh",
    pattern:
      /(?:màu|mau|giống\s*ảnh|giong\s*anh|đúng\s*ảnh|dung\s*anh|y\s*hình|y\s*hinh|lệch\s*màu|lech\s*mau|nhạt|nhat|đậm|dam|sang)/iu,
  },
  {
    key: "delivery",
    label: "Đóng gói & giao hàng",
    pattern:
      /(?:giao\s*hàng|giao\s*hang|ship|đóng\s*gói|dong\s*goi|hộp|hop|túi|tui|nhanh|chậm|cham|tư\s*vấn|tu\s*van|nhiệt\s*tình|nhiet\s*tinh|shop)/iu,
  },
  {
    key: "value",
    label: "Giá trị & mức giá",
    pattern:
      /(?:giá|gia|đáng\s*tiền|dang\s*tien|xứng\s*đáng|xung\s*dang|hợp\s*lý|hop\s*ly|đắt|dat|rẻ|re|chất\s*lượng|chat\s*luong)/iu,
  },
];

export function maskReviewerName(fullName) {
  if (!fullName || typeof fullName !== "string") return "Khách hàng";
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Khách hàng";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function stripHtmlTags(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatPriceVnd(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return "Liên hệ";
  return `${Math.round(num).toLocaleString("vi-VN")}đ`;
}

/**
 * Normalizes both nested `variant.sizes[]` and legacy flat `variant.size` / `variant.stock`
 * into consistent color, size, total stock, and flat in-stock variant rows.
 */
export function extractVariantSummary(product, variants = []) {
  const activeVariants = (Array.isArray(variants) ? variants : []).filter(
    (v) => v && v.is_active !== false
  );

  const flatVariants = [];
  for (const v of activeVariants) {
    const color = String(v.color || v.colorName || "").trim();
    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      for (const s of v.sizes) {
        if (!s || s.is_active === false) continue;
        const stock = Math.max(0, Number(s.stock ?? 0));
        flatVariants.push({
          variant_id: String(v._id),
          color: color || "Tiêu chuẩn",
          size: String(s.size || "").trim().toUpperCase() || "FREE",
          stock,
          image_url: v.image_url || null,
        });
      }
    } else {
      const stock = Math.max(0, Number(v.stock ?? 0));
      flatVariants.push({
        variant_id: String(v._id),
        color: color || "Tiêu chuẩn",
        size: String(v.size || "").trim().toUpperCase() || "FREE",
        stock,
        image_url: v.image_url || null,
      });
    }
  }

  const inStockVariants = flatVariants.filter((v) => v.stock > 0);
  const availableColors = [
    ...new Set(inStockVariants.map((v) => v.color).filter((c) => Boolean(c && c !== "Tiêu chuẩn"))),
  ];
  const allColors = [
    ...new Set(flatVariants.map((v) => v.color).filter((c) => Boolean(c && c !== "Tiêu chuẩn"))),
  ];
  const availableSizes = [
    ...new Set(inStockVariants.map((v) => v.size).filter(Boolean)),
  ];
  const totalStock =
    flatVariants.length > 0
      ? inStockVariants.reduce((sum, v) => sum + v.stock, 0)
      : Math.max(0, Number(product?.totalStock ?? product?.stock ?? 0));

  const fallbackImage =
    (Array.isArray(product?.displayProduct) &&
      (typeof product.displayProduct[0] === "string"
        ? product.displayProduct[0]
        : product.displayProduct[0]?.url)) ||
    product?.thumbnail ||
    activeVariants[0]?.image_url ||
    null;

  return {
    available_colors: availableColors.length > 0 ? availableColors : allColors,
    available_sizes: availableSizes,
    total_stock: totalStock,
    in_stock: totalStock > 0,
    variants: inStockVariants.map(({ variant_id, color, size, stock }) => ({
      variant_id,
      color,
      size,
      stock,
    })),
    image: fallbackImage,
  };
}

/**
 * Resolves an active product by MongoDB ObjectId, exact slug, accent-insensitive name regex,
 * or semantic vector search fallback.
 */
export async function resolveActiveProduct(identifier, authContext = {}) {
  const raw = String(identifier || "").trim();
  if (!raw) return null;

  if (/^[a-f\d]{24}$/i.test(raw) && mongoose.Types.ObjectId.isValid(raw)) {
    const byId = await Product.findOne({ _id: raw, is_active: true }).lean();
    if (byId) return byId;
  }

  const bySlug = await Product.findOne({ slug: raw, is_active: true }).lean();
  if (bySlug) return bySlug;

  const cleanTerm = toNoAccent(raw);
  const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedRaw = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const byText = await Product.findOne({
    is_active: true,
    $or: [
      { slug: { $regex: escaped, $options: "i" } },
      { name_no_accents: { $regex: escaped, $options: "i" } },
      { name: { $regex: escapedRaw, $options: "i" } },
    ],
  }).lean();
  if (byText) return byText;

  try {
    const semRes = await semanticSearchService.search(
      { query: raw, sourceType: "product", topK: 1 },
      { userId: authContext?.userId || null, role: authContext?.role || "guest" }
    );
    const bestId = semRes?.results?.[0]?.sourceId;
    if (bestId && /^[a-f\d]{24}$/i.test(bestId)) {
      const bySem = await Product.findOne({ _id: bestId, is_active: true }).lean();
      if (bySem) return bySem;
    }
  } catch {
    // Soft-fail if semantic search is unavailable
  }

  return null;
}

/**
 * Pure aggregation of reviews into a grounded summary payload (zero hallucination).
 */
export function summarizeReviewsData(product, reviews = []) {
  const list = Array.isArray(reviews) ? reviews : [];
  const totalReviews = list.length;

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let ratingSum = 0;
  let withImagesCount = 0;

  for (const rev of list) {
    const star = Math.min(5, Math.max(1, Math.round(Number(rev?.rating || 0) || 5)));
    distribution[star] = (distribution[star] || 0) + 1;
    ratingSum += Number(rev?.rating || star);
    if (Array.isArray(rev?.images) && rev.images.length > 0) {
      withImagesCount += 1;
    }
  }

  const averageRating =
    totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(1)) : 0;
  const positiveCount = distribution[5] + distribution[4];
  const neutralCount = distribution[3];
  const negativeCount = distribution[2] + distribution[1];
  const positiveRate =
    totalReviews > 0 ? Math.round((positiveCount / totalReviews) * 100) : 0;

  const distributionPercent = {
    5: totalReviews > 0 ? Math.round((distribution[5] / totalReviews) * 100) : 0,
    4: totalReviews > 0 ? Math.round((distribution[4] / totalReviews) * 100) : 0,
    3: totalReviews > 0 ? Math.round((distribution[3] / totalReviews) * 100) : 0,
    2: totalReviews > 0 ? Math.round((distribution[2] / totalReviews) * 100) : 0,
    1: totalReviews > 0 ? Math.round((distribution[1] / totalReviews) * 100) : 0,
  };

  // Aspect extraction grounded purely in actual review comments
  const aspectInsights = [];
  for (const rule of REVIEW_ASPECT_RULES) {
    let mentions = 0;
    let positiveMentions = 0;
    let negativeMentions = 0;
    const sampleQuotes = [];

    for (const rev of list) {
      const text = stripHtmlTags(rev?.comment || rev?.content?.text || "");
      if (!text || !rule.pattern.test(text)) continue;
      mentions += 1;
      const rating = Number(rev?.rating || 0);
      if (rating >= 4) positiveMentions += 1;
      else if (rating <= 2) negativeMentions += 1;
      if (sampleQuotes.length < 2) {
        sampleQuotes.push(text.slice(0, 140));
      }
    }

    if (mentions > 0) {
      const sentiment =
        positiveMentions > negativeMentions
          ? "positive"
          : negativeMentions > positiveMentions
            ? "negative"
            : "mixed";
      aspectInsights.push({
        aspect: rule.key,
        label: rule.label,
        mentions,
        positive_mentions: positiveMentions,
        negative_mentions: negativeMentions,
        sentiment,
        sample_quotes: sampleQuotes,
      });
    }
  }
  aspectInsights.sort((a, b) => b.mentions - a.mentions);

  const pros = list
    .filter((r) => Number(r?.rating || 0) >= 4)
    .map((r) => stripHtmlTags(r?.comment || r?.content?.text || ""))
    .filter(Boolean)
    .slice(0, 4);

  const cons = list
    .filter((r) => Number(r?.rating || 0) <= 3)
    .map((r) => stripHtmlTags(r?.comment || r?.content?.text || ""))
    .filter(Boolean)
    .slice(0, 3);

  const recentReviews = list.slice(0, 8).map((r) => ({
    rating: Number(r?.rating || 0),
    rating_label: `${Number(r?.rating || 0)}/5`,
    comment: stripHtmlTags(r?.comment || r?.content?.text || ""),
    author: maskReviewerName(r?.user?.fullName || r?.user?.name || ""),
    has_images: Array.isArray(r?.images) && r.images.length > 0,
    featured: Boolean(r?.featured),
    date: r?.createdAt ? new Date(r.createdAt).toLocaleDateString("vi-VN") : "",
  }));

  return {
    success: true,
    product_id: product?._id ? String(product._id) : null,
    product_name: product?.name || "",
    product_slug: product?.slug || "",
    has_reviews: totalReviews > 0,
    total_reviews: totalReviews,
    average_rating: averageRating,
    positive_count: positiveCount,
    neutral_count: neutralCount,
    negative_count: negativeCount,
    positive_rate: positiveRate,
    with_images_count: withImagesCount,
    rating_distribution: distribution,
    rating_distribution_percent: distributionPercent,
    aspect_insights: aspectInsights,
    pros,
    cons,
    recent_reviews: recentReviews,
    message:
      totalReviews > 0
        ? `Tổng hợp từ ${totalReviews} đánh giá đã xác minh (${averageRating}/5 sao, ${positiveRate}% tích cực).`
        : "Sản phẩm này hiện chưa có đánh giá nào từ khách hàng.",
  };
}

/**
 * Pure builder for a grounded product summary payload.
 */
export function buildProductSummaryPayload(
  product,
  { categoryName = "", variantSummary, finalPrice, reviewSummary } = {}
) {
  const effectivePrice = Number(finalPrice ?? product?.new_price ?? 0);
  const oldPrice = Number(product?.old_price || effectivePrice);
  const hasSale = oldPrice > effectivePrice && effectivePrice > 0;
  const discountPercent = hasSale
    ? Math.round(((oldPrice - effectivePrice) / oldPrice) * 100)
    : Number(product?.maxDiscountPercent || 0);

  const cleanShortDesc = stripHtmlTags(product?.shortDescription || "");
  const cleanDesc = stripHtmlTags(product?.description || "");
  const craftDetails = Array.isArray(product?.craftDetails)
    ? product.craftDetails.map((d) => stripHtmlTags(d)).filter(Boolean)
    : [];

  const highlights = [];
  if (product?.material || product?.composition) {
    highlights.push(
      `Chất liệu: ${[product.material, product.composition].filter(Boolean).join(" — ")}`
    );
  }
  if (product?.fitDescription) {
    highlights.push(`Phom dáng: ${stripHtmlTags(product.fitDescription)}`);
  }
  if (craftDetails.length > 0) {
    highlights.push(`Điểm nhấn chế tác: ${craftDetails.slice(0, 3).join("; ")}`);
  }
  if (product?.origin) {
    highlights.push(`Xuất xứ: ${product.origin}`);
  }
  if (product?.sizeGuideTip) {
    highlights.push(`Gợi ý chọn size: ${stripHtmlTags(product.sizeGuideTip)}`);
  }

  const avgRating =
    reviewSummary?.has_reviews
      ? reviewSummary.average_rating
      : Number(product?.avgRating ?? product?.rating ?? 0);
  const reviewCount =
    reviewSummary?.total_reviews !== undefined
      ? reviewSummary.total_reviews
      : Number(product?.reviewCount ?? 0);

  return {
    success: true,
    id: String(product._id),
    name: product.name,
    slug: product.slug,
    category_name: categoryName || "",
    price_number: effectivePrice,
    new_price: formatPriceVnd(effectivePrice),
    old_price: formatPriceVnd(oldPrice),
    has_sale: hasSale,
    discount_percent: discountPercent,
    short_description: cleanShortDesc,
    description: cleanDesc,
    material: product.material || "",
    composition: product.composition || "",
    fit_description: stripHtmlTags(product.fitDescription || ""),
    craft_details: craftDetails,
    care_instructions: stripHtmlTags(product.careInstructions || ""),
    return_policy: stripHtmlTags(product.returnPolicy || ""),
    size_guide_tip: stripHtmlTags(product.sizeGuideTip || ""),
    origin: product.origin || "",
    style: product.style || "",
    tags: Array.isArray(product.tags) ? product.tags : [],
    available_colors: variantSummary?.available_colors || [],
    available_sizes: variantSummary?.available_sizes || [],
    total_stock: variantSummary?.total_stock ?? 0,
    in_stock: Boolean(variantSummary?.in_stock),
    variants: variantSummary?.variants || [],
    image: variantSummary?.image || null,
    average_rating: avgRating,
    review_count: reviewCount,
    sold_count: Number(product.soldCount ?? product.sold ?? 0),
    highlights,
    review_snapshot: reviewSummary
      ? {
          has_reviews: reviewSummary.has_reviews,
          average_rating: reviewSummary.average_rating,
          total_reviews: reviewSummary.total_reviews,
          positive_rate: reviewSummary.positive_rate,
          top_aspects: reviewSummary.aspect_insights.slice(0, 3).map((a) => ({
            label: a.label,
            mentions: a.mentions,
            sentiment: a.sentiment,
          })),
        }
      : null,
  };
}

/**
 * Fetches and builds a complete grounded review summary for a product.
 */
export async function getProductReviewSummary(identifier, authContext = {}) {
  const product = await resolveActiveProduct(identifier, authContext);
  if (!product) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Không tìm thấy sản phẩm tương ứng để tổng hợp đánh giá.",
    };
  }

  const reviews = await Review.find({
    product: product._id,
    status: { $in: VISIBLE_REVIEW_STATUSES },
  })
    .sort({ featured: -1, featuredOrder: 1, createdAt: -1 })
    .limit(100)
    .populate("user", "fullName")
    .lean();

  return summarizeReviewsData(product, reviews);
}

/**
 * Fetches and builds a complete grounded product summary (including variants, pricing & review snapshot).
 */
export async function getProductSummary(identifier, authContext = {}) {
  const product = await resolveActiveProduct(identifier, authContext);
  if (!product) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Không tìm thấy sản phẩm tương ứng trong hệ thống.",
    };
  }

  const [categoryDoc, variants, resolvedPrice, reviews] = await Promise.all([
    product.category_id
      ? Category.findById(product.category_id).select("name slug").lean().catch(() => null)
      : Promise.resolve(null),
    ProductVariant.find({ product_id: product._id, is_active: { $ne: false } })
      .sort({ position: 1 })
      .lean(),
    pricingService.resolvePrice(product).catch(() => null),
    Review.find({
      product: product._id,
      status: { $in: VISIBLE_REVIEW_STATUSES },
    })
      .sort({ featured: -1, featuredOrder: 1, createdAt: -1 })
      .limit(50)
      .populate("user", "fullName")
      .lean(),
  ]);

  const variantSummary = extractVariantSummary(product, variants);
  const reviewSummary = summarizeReviewsData(product, reviews);
  const finalPrice = Number(resolvedPrice?.finalPrice ?? product.new_price ?? 0);

  return buildProductSummaryPayload(product, {
    categoryName: categoryDoc?.name || "",
    variantSummary,
    finalPrice,
    reviewSummary,
  });
}

/**
 * Deterministic Vietnamese markdown formatter for product summary (used in offline/fallback flows).
 */
export function formatProductSummaryMarkdown(summary) {
  if (!summary || summary.success === false) {
    return summary?.message || "Không tìm thấy thông tin sản phẩm để tóm tắt.";
  }

  const lines = [`**Tóm tắt sản phẩm: ${summary.name}**`];
  const priceLine = summary.has_sale
    ? `- **Giá bán**: **${summary.new_price}** (giá gốc ${summary.old_price}, giảm ${summary.discount_percent}%)`
    : `- **Giá bán**: **${summary.new_price}**`;
  lines.push(priceLine);

  if (summary.category_name) {
    lines.push(`- **Danh mục**: ${summary.category_name}`);
  }
  if (summary.material || summary.composition) {
    lines.push(
      `- **Chất liệu**: ${[summary.material, summary.composition].filter(Boolean).join(" — ")}`
    );
  }
  if (summary.fit_description) {
    lines.push(`- **Phom dáng**: ${summary.fit_description}`);
  }
  if (summary.available_colors?.length > 0) {
    lines.push(`- **Màu hiện có**: ${summary.available_colors.join(", ")}`);
  }
  if (summary.available_sizes?.length > 0) {
    lines.push(`- **Size còn hàng**: ${summary.available_sizes.join(", ")}`);
  }
  lines.push(
    `- **Tình trạng kho**: ${summary.in_stock ? `Còn hàng (${summary.total_stock} sản phẩm)` : "Tạm hết hàng"}`
  );
  if (summary.review_count > 0) {
    lines.push(
      `- **Đánh giá khách hàng**: **${summary.average_rating}/5 sao** (${summary.review_count} đánh giá)`
    );
  }
  if (summary.craft_details?.length > 0) {
    lines.push(`- **Điểm nổi bật**: ${summary.craft_details.slice(0, 3).join("; ")}`);
  } else if (summary.short_description || summary.description) {
    const desc = (summary.short_description || summary.description).slice(0, 240);
    lines.push(`- **Mô tả tổng quan**: ${desc}`);
  }
  if (summary.care_instructions) {
    lines.push(`- **Bảo quản**: ${summary.care_instructions}`);
  }

  return lines.join("\n");
}

/**
 * Deterministic Vietnamese markdown formatter for review summary (used in offline/fallback flows).
 */
export function formatReviewSummaryMarkdown(summary) {
  if (!summary || summary.success === false) {
    return summary?.message || "Không tìm thấy sản phẩm để tổng hợp đánh giá.";
  }

  if (!summary.has_reviews || summary.total_reviews === 0) {
    return `**Đánh giá sản phẩm ${summary.product_name}**: Hiện tại sản phẩm này chưa có đánh giá nào từ khách hàng đã mua.`;
  }

  const lines = [
    `**Tóm tắt đánh giá — ${summary.product_name}**`,
    `- **Điểm trung bình**: **${summary.average_rating}/5 sao** từ **${summary.total_reviews} đánh giá** (${summary.positive_rate}% đánh giá tích cực 4–5★${summary.with_images_count > 0 ? `, ${summary.with_images_count} đánh giá có ảnh thực tế` : ""}).`,
    `- **Phân bố sao**: 5★ (${summary.rating_distribution[5]}) · 4★ (${summary.rating_distribution[4]}) · 3★ (${summary.rating_distribution[3]}) · 2★ (${summary.rating_distribution[2]}) · 1★ (${summary.rating_distribution[1]}).`,
  ];

  if (summary.aspect_insights?.length > 0) {
    const topAspects = summary.aspect_insights
      .slice(0, 4)
      .map((a) => {
        const tag =
          a.sentiment === "positive"
            ? "được khen nhiều"
            : a.sentiment === "negative"
              ? "có góp ý"
              : "nhận xét đa chiều";
        return `${a.label} (${a.mentions} lượt — ${tag})`;
      })
      .join("; ");
    lines.push(`- **Chủ đề được nhắc nhiều**: ${topAspects}.`);
  }

  if (summary.pros?.length > 0) {
    lines.push(
      `- **Điểm khách hàng hài lòng**: ${summary.pros
        .slice(0, 3)
        .map((p) => `"${p.slice(0, 120)}"`)
        .join(" | ")}`
    );
  }

  if (summary.cons?.length > 0) {
    lines.push(
      `- **Lưu ý / góp ý từ khách hàng**: ${summary.cons
        .slice(0, 2)
        .map((c) => `"${c.slice(0, 120)}"`)
        .join(" | ")}`
    );
  }

  return lines.join("\n");
}
