import { getProductSummary, formatPriceVnd } from "./productInsights.service.js";

/**
 * Pure comparison builder operating strictly on grounded product summary objects.
 * Never fabricates missing database specifications.
 */
export function buildGroundedComparison(summaries = [], { need = "" } = {}) {
  const items = summaries.filter((s) => s && s.success);
  if (items.length < 2) {
    return {
      success: false,
      code: "INSUFFICIENT_PRODUCTS",
      message: "Cần ít nhất 2 sản phẩm hợp lệ trong hệ thống để thực hiện so sánh.",
    };
  }

  const normalizedProducts = items.map((s) => {
    const pros = [];
    const cons = [];

    if (s.has_sale && s.discount_percent > 0) {
      pros.push(`Đang ưu đãi giảm ${s.discount_percent}% (${s.new_price})`);
    }
    if (s.material) {
      pros.push(`Chất liệu: ${s.material}`);
    }
    if (s.craft_details?.length > 0) {
      pros.push(`Chế tác nổi bật: ${s.craft_details[0]}`);
    }
    if (s.review_count > 0 && s.average_rating >= 4.5) {
      pros.push(`Đánh giá cao ${s.average_rating}/5 sao (${s.review_count} đánh giá)`);
    }
    if (s.available_sizes?.length >= 3) {
      pros.push(`Đa dạng size còn hàng (${s.available_sizes.join(", ")})`);
    }

    if (!s.in_stock || s.total_stock === 0) {
      cons.push("Hiện tạm hết hàng");
    } else if (s.total_stock <= 3) {
      cons.push(`Tồn kho thấp (chỉ còn ${s.total_stock} sản phẩm)`);
    }
    if (s.review_count === 0) {
      cons.push("Chưa có đánh giá thực tế từ khách hàng");
    } else if (s.average_rating > 0 && s.average_rating < 4.0) {
      cons.push(`Điểm đánh giá ở mức trung bình (${s.average_rating}/5 sao)`);
    }
    if (s.available_colors?.length <= 1) {
      cons.push("Ít lựa chọn màu sắc");
    }

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      image: s.image,
      brand: "Atelier Vérité",
      category: s.category_name || "Chưa phân loại",
      priceNumber: s.price_number,
      priceFormatted: s.new_price,
      oldPriceFormatted: s.old_price,
      hasSale: s.has_sale,
      discountPercent: s.discount_percent,
      material: [s.material, s.composition].filter(Boolean).join(" — ") || "Chưa cập nhật trong hệ thống",
      fit: s.fit_description || "Chưa cập nhật",
      colors: s.available_colors || [],
      sizes: s.available_sizes || [],
      highlights: s.craft_details?.length > 0 ? s.craft_details.slice(0, 3) : s.highlights?.slice(0, 3) || [],
      rating: s.average_rating || 0,
      reviewCount: s.review_count || 0,
      soldCount: s.sold_count || 0,
      totalStock: s.total_stock ?? 0,
      inStock: Boolean(s.in_stock),
      careInstructions: s.care_instructions || "Chưa cập nhật",
      pros,
      cons,
    };
  });

  const makeRow = (key, label, extractor) => {
    const values = normalizedProducts.map(extractor);
    const uniqueNormalized = new Set(values.map((v) => String(v || "").trim().toLowerCase()));
    return {
      key,
      label,
      values,
      hasDifference: uniqueNormalized.size > 1,
    };
  };

  const comparisonMatrix = [
    makeRow("price", "Giá bán hiện tại", (p) =>
      p.hasSale ? `${p.priceFormatted} (-${p.discountPercent}%)` : p.priceFormatted
    ),
    makeRow("brand", "Thương hiệu", (p) => p.brand),
    makeRow("category", "Danh mục", (p) => p.category),
    makeRow("material", "Chất liệu", (p) => p.material),
    makeRow("fit", "Phom dáng", (p) => p.fit),
    makeRow("colors", "Màu sắc còn hàng", (p) => (p.colors.length > 0 ? p.colors.join(", ") : "Tiêu chuẩn")),
    makeRow("sizes", "Kích thước còn hàng", (p) => (p.sizes.length > 0 ? p.sizes.join(", ") : "Đang cập nhật")),
    makeRow("highlights", "Đặc điểm nổi bật", (p) =>
      p.highlights.length > 0 ? p.highlights.join(" · ") : "Theo thiết kế tiêu chuẩn"
    ),
    makeRow("rating", "Đánh giá khách hàng", (p) =>
      p.reviewCount > 0 ? `${p.rating}/5 sao (${p.reviewCount} đánh giá)` : "Chưa có đánh giá"
    ),
    makeRow("stock", "Tình trạng tồn kho", (p) =>
      p.inStock ? `Còn hàng (${p.totalStock} sản phẩm)` : "Tạm hết hàng"
    ),
    makeRow("care", "Bảo quản", (p) => p.careInstructions),
  ];

  // Grounded verdicts
  const inStockList = normalizedProducts.filter((p) => p.inStock);
  const pool = inStockList.length > 0 ? inStockList : normalizedProducts;

  const sortedByPrice = [...pool].sort((a, b) => a.priceNumber - b.priceNumber);
  const lowestPriceItem = sortedByPrice[0];
  const highestPriceItem = sortedByPrice[sortedByPrice.length - 1];
  const priceSpread = Math.max(0, highestPriceItem.priceNumber - lowestPriceItem.priceNumber);

  const bestForBudget = {
    productId: lowestPriceItem.id,
    productName: lowestPriceItem.name,
    reason:
      priceSpread > 0
        ? `Mức giá tốt nhất (${lowestPriceItem.priceFormatted}), tiết kiệm ${formatPriceVnd(priceSpread)} so với mẫu giá cao nhất.`
        : `Các sản phẩm có cùng mức giá (${lowestPriceItem.priceFormatted}).`,
  };

  // Best quality/price ONLY when grounded data differentiates rating or discount/craftsmanship
  const reviewedPool = pool.filter((p) => p.reviewCount > 0);
  let bestValueQuality = null;
  if (reviewedPool.length > 0) {
    const scored = [...reviewedPool].sort((a, b) => {
      const scoreA = a.rating * 20 + (a.hasSale ? a.discountPercent * 0.5 : 0) + Math.min(10, a.reviewCount);
      const scoreB = b.rating * 20 + (b.hasSale ? b.discountPercent * 0.5 : 0) + Math.min(10, b.reviewCount);
      return scoreB - scoreA || a.priceNumber - b.priceNumber;
    });
    const winner = scored[0];
    bestValueQuality = {
      productId: winner.id,
      productName: winner.name,
      reason: `Đạt ${winner.rating}/5 sao từ ${winner.reviewCount} đánh giá thực tế với mức giá ${winner.priceFormatted}${winner.hasSale ? ` (đang giảm ${winner.discountPercent}%)` : ""}.`,
    };
  } else {
    bestValueQuality = {
      productId: null,
      productName: null,
      reason:
        "Các sản phẩm đang so sánh chưa đủ dữ liệu đánh giá khách hàng để kết luận vượt trội về tỷ lệ chất lượng/giá; quý khách nên cân nhắc theo chất liệu và phom dáng.",
    };
  }

  // Need-based recommendation if customer supplied a specific usage/need
  let bestForNeed = null;
  const trimmedNeed = String(need || "").trim();
  if (trimmedNeed) {
    const needTokens = trimmedNeed
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const rankedByNeed = [...pool]
      .map((p) => {
        const hay = `${p.name} ${p.category} ${p.material} ${p.fit} ${p.highlights.join(" ")}`.toLowerCase();
        const hits = needTokens.filter((t) => hay.includes(t)).length;
        return { p, hits };
      })
      .sort((a, b) => b.hits - a.hits || b.p.rating - a.p.rating);

    const top = rankedByNeed[0];
    bestForNeed = {
      need: trimmedNeed,
      productId: top.p.id,
      productName: top.p.name,
      reason:
        top.hits > 0
          ? `Khớp tốt nhất với nhu cầu "${trimmedNeed}" dựa trên danh mục, chất liệu (${top.p.material}) và phom dáng thực tế.`
          : `Chưa có thông số chuyên biệt cho "${trimmedNeed}", tạm đề xuất ${top.p.name} vì còn hàng và có thông số cân bằng nhất.`,
    };
  }

  // Final balanced recommendation
  const topOverall =
    (bestForNeed?.productId && pool.find((p) => p.id === bestForNeed.productId)) ||
    (bestValueQuality?.productId && pool.find((p) => p.id === bestValueQuality.productId)) ||
    lowestPriceItem;

  const finalRecommendation = {
    productId: topOverall.id,
    productName: topOverall.name,
    summary: `Nếu ưu tiên tối ưu ngân sách, chọn **${lowestPriceItem.name}** (${lowestPriceItem.priceFormatted}). ${
      bestValueQuality?.productName && bestValueQuality.productName !== lowestPriceItem.name
        ? `Nếu ưu tiên điểm đánh giá đã được khách hàng kiểm chứng, chọn **${bestValueQuality.productName}** (${bestValueQuality.reason}).`
        : `Tổng thể cân bằng nhất hiện tại là **${topOverall.name}** (${topOverall.priceFormatted}, ${topOverall.inStock ? `còn ${topOverall.totalStock} sản phẩm` : "tạm hết hàng"}).`
    }`,
  };

  return {
    success: true,
    comparedCount: normalizedProducts.length,
    products: normalizedProducts,
    comparisonMatrix,
    verdicts: {
      bestForBudget,
      bestValueQuality,
      bestForNeed,
      finalRecommendation,
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Fetches 2–3 real active products from MongoDB and produces a grounded AI comparison payload.
 */
export async function compareProducts(productIds = [], { need = "", authContext = {} } = {}) {
  const uniqueIds = [...new Set((Array.isArray(productIds) ? productIds : []).map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 3);
  if (uniqueIds.length < 2) {
    return {
      success: false,
      code: "INVALID_PRODUCT_COUNT",
      message: "Vui lòng chọn từ 2 đến 3 sản phẩm khác nhau để so sánh.",
    };
  }

  const summaries = await Promise.all(
    uniqueIds.map((id) => getProductSummary(id, authContext).catch(() => ({ success: false })))
  );

  return buildGroundedComparison(summaries, { need });
}
