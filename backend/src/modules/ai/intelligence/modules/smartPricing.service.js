import { Product, ProductVariant } from "../../../products/product.model.js";
import { OrderItem } from "../../../orders/order.model.js";
import StockReceiptItem from "../../../inventory/stockReceiptItem.model.js";
import Campaign from "../../../campaigns/campaign.model.js";
import {
  callStructuredAi,
  logIntelligenceActivity,
  readIntelligenceCache,
  writeIntelligenceCache,
} from "../aiCore.service.js";

function computeVariantStockAndCost(variants = []) {
  let stock = 0;
  const costs = [];
  for (const v of variants) {
    if (v.is_active === false) continue;
    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      for (const s of v.sizes) {
        if (s.is_active === false) continue;
        stock += Math.max(0, Number(s.stock || 0));
        if (Number(s.costPrice) > 0) costs.push(Number(s.costPrice));
      }
    } else {
      stock += Math.max(0, Number(v.stock || 0));
    }
  }
  const avgCost = costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : 0;
  return { stock, avgCost };
}

/**
 * Module 7: AI Smart Pricing & Promotion Engine
 * Advisory only: NEVER modifies prices or launches campaigns automatically.
 * Enforces admin-defined minimum profit margin floor.
 */
export async function getSmartPricingRecommendations({
  minMarginPercent = 20,
  forceRefresh = false,
  authContext = {},
} = {}) {
  const minMargin = Math.min(Math.max(Number(minMarginPercent) || 20, 5), 80);
  const cacheKey = `ai:intelligence:smart-pricing:${minMargin}`;
  if (!forceRefresh) {
    const cached = await readIntelligenceCache(cacheKey);
    if (cached) return { ...cached, fromCache: true };
  }

  const now = new Date();
  const days60Ago = new Date(now.getTime() - 60 * 86400_000);

  const [products, variants, receiptCosts, salesAgg, coPurchasePairs, campaigns] = await Promise.all([
    Product.find({ is_active: true })
      .populate("category_id", "name slug")
      .select("_id name slug category_id old_price new_price salePrice stock totalStock sold soldCount")
      .lean(),
    ProductVariant.find({ is_active: { $ne: false } })
      .select("product_id stock sizes is_active price salePrice")
      .lean(),
    StockReceiptItem.aggregate([
      { $match: { applied: true, unitCost: { $gt: 0 } } },
      { $group: { _id: { $toString: "$productId" }, avgReceiptCost: { $avg: "$unitCost" } } },
    ]).catch(() => []),
    OrderItem.aggregate([
      { $match: { createdAt: { $gte: days60Ago } } },
      {
        $lookup: { from: "orders", localField: "order_id", foreignField: "_id", as: "orderDoc" },
      },
      { $unwind: "$orderDoc" },
      { $match: { "orderDoc.status": { $ne: "cancelled" } } },
      {
        $group: {
          _id: { $toString: "$product_id" },
          qty60d: { $sum: "$quantity" },
          revenue60d: { $sum: { $multiply: ["$price", "$quantity"] } },
          avgSoldPrice: { $avg: "$price" },
        },
      },
    ]),
    // Co-purchased product pairs for combo suggestions
    OrderItem.aggregate([
      { $match: { createdAt: { $gte: days60Ago } } },
      { $group: { _id: "$order_id", products: { $addToSet: { id: { $toString: "$product_id" }, name: "$product_name", price: "$price" } } } },
      { $match: { "products.1": { $exists: true } } },
      { $limit: 300 },
    ]),
    Campaign.find({}).select("name type status discountRule startAt endAt").sort({ createdAt: -1 }).limit(10).lean().catch(() => []),
  ]);

  const variantMap = new Map();
  for (const v of variants) {
    const key = String(v.product_id);
    if (!variantMap.has(key)) variantMap.set(key, []);
    variantMap.get(key).push(v);
  }
  const receiptCostMap = new Map(receiptCosts.map((r) => [String(r._id), r.avgReceiptCost]));
  const salesMap = new Map(salesAgg.map((s) => [String(s._id), s]));

  const proposals = [];

  for (const product of products) {
    const pid = String(product._id);
    const { stock: vStock, avgCost: vCost } = computeVariantStockAndCost(variantMap.get(pid) || []);
    const currentStock = vStock > 0 ? vStock : Math.max(0, Number(product.totalStock ?? product.stock ?? 0));
    const currentPrice = Number(product.salePrice || product.new_price || 0);
    if (currentPrice <= 0) continue;

    const receiptCost = receiptCostMap.get(pid) || 0;
    const knownCost = receiptCost > 0 ? receiptCost : vCost > 0 ? vCost : 0;
    const costEstimated = knownCost <= 0;
    // When costPrice isn't recorded in DB yet, flag explicitly and assume conservative 55% cost ratio ONLY for floor guard
    const unitCost = knownCost > 0 ? Math.round(knownCost) : Math.round(currentPrice * 0.55);

    const sales = salesMap.get(pid) || { qty60d: 0, revenue60d: 0, avgSoldPrice: currentPrice };
    const monthlyVelocity = sales.qty60d / 2;
    const currentMarginPct = Math.round(((currentPrice - unitCost) / currentPrice) * 100);

    // Minimum safe selling price that strictly preserves minMargin%
    const minSafePrice = Math.ceil(unitCost / (1 - minMargin / 100));

    let strategy = "HOLD";
    let proposedPrice = currentPrice;
    let discountPercent = 0;
    let rationale = "Biên lợi nhuận và tốc độ bán đang cân bằng.";
    let riskNote = "Rủi ro thấp.";
    let expectedDemandMultiplier = 1.0;

    if (currentStock >= 20 && monthlyVelocity <= 1.5) {
      // Clearance candidate
      strategy = "CLEARANCE";
      const targetDiscount = currentStock >= 40 ? 25 : 15;
      const rawDiscounted = Math.round((currentPrice * (1 - targetDiscount / 100)) / 1000) * 1000;
      proposedPrice = Math.max(minSafePrice, rawDiscounted);
      discountPercent = Math.max(0, Math.round(((currentPrice - proposedPrice) / currentPrice) * 100));
      expectedDemandMultiplier = discountPercent >= 15 ? 1.8 : 1.3;
      rationale = `Tồn kho cao (${currentStock} SP) nhưng tốc độ bán chậm (${sales.qty60d} SP / 60 ngày). Giảm ${discountPercent}% giúp giải phóng vốn mà vẫn giữ biên lợi nhuận >= ${minMargin}%.`;
      riskNote = costEstimated
        ? "Chưa có giá vốn thực tế trong DB (đang ước tính bảo thủ 55%); hãy cập nhật giá nhập trước khi áp dụng."
        : "Theo dõi biên lợi nhuận thực tế sau chi phí vận chuyển/voucher.";
    } else if (monthlyVelocity >= 5 && currentStock >= 15 && currentMarginPct >= minMargin + 10) {
      // Flash Sale candidate
      strategy = "FLASH_SALE";
      const rawDiscounted = Math.round((currentPrice * 0.9) / 1000) * 1000;
      proposedPrice = Math.max(minSafePrice, rawDiscounted);
      discountPercent = Math.max(0, Math.round(((currentPrice - proposedPrice) / currentPrice) * 100));
      expectedDemandMultiplier = 1.45;
      rationale = `Sản phẩm có sức mua tốt (${sales.qty60d} SP / 60 ngày) và tồn kho dồi dào (${currentStock} SP). Phù hợp chạy Flash Sale ngắn hạn -${discountPercent}% để kéo traffic.`;
      riskNote = "Giới hạn khung giờ Flash Sale để tránh giảm giá trị thương hiệu.";
    } else if (monthlyVelocity >= 8 && currentStock > 0 && currentStock <= 10) {
      // High demand, scarce stock -> slight price optimization up
      strategy = "OPTIMIZE_UP";
      proposedPrice = Math.round((currentPrice * 1.05) / 1000) * 1000;
      expectedDemandMultiplier = 0.92;
      rationale = `Nhu cầu cao (${sales.qty60d} SP / 60 ngày) nhưng tồn kho còn ít (${currentStock} SP). Tăng nhẹ 5% giúp tối ưu lợi nhuận trước đợt nhập mới.`;
      riskNote = "Cần kiểm tra phản ứng khách hàng so với sản phẩm cùng phân khúc.";
    }

    const proposedMarginPct = Math.round(((proposedPrice - unitCost) / proposedPrice) * 100);
    const baselineMonthlyUnits = Math.max(1, Math.round(monthlyVelocity));
    const projectedMonthlyUnits = Math.max(1, Math.round(baselineMonthlyUnits * expectedDemandMultiplier));

    const currentProjectedRevenue = baselineMonthlyUnits * currentPrice;
    const currentProjectedProfit = baselineMonthlyUnits * (currentPrice - unitCost);
    const proposedProjectedRevenue = projectedMonthlyUnits * proposedPrice;
    const proposedProjectedProfit = projectedMonthlyUnits * (proposedPrice - unitCost);

    proposals.push({
      productId: pid,
      name: product.name,
      slug: product.slug,
      category: product.category_id?.name || "Chưa phân loại",
      currentStock,
      qty60d: sales.qty60d,
      unitCost,
      costEstimated,
      currentPrice,
      currentMarginPct,
      minSafePrice,
      strategy,
      proposedPrice,
      discountPercent,
      proposedMarginPct,
      comparison: {
        currentMonthlyRevenue: currentProjectedRevenue,
        currentMonthlyProfit: currentProjectedProfit,
        proposedMonthlyRevenue: proposedProjectedRevenue,
        proposedMonthlyProfit: proposedProjectedProfit,
        profitDelta: proposedProjectedProfit - currentProjectedProfit,
      },
      rationale,
      riskNote,
    });
  }

  // Build combo bundles from co-purchased pairs
  const pairCounts = new Map();
  for (const row of coPurchasePairs) {
    const prods = row.products || [];
    for (let i = 0; i < prods.length; i += 1) {
      for (let j = i + 1; j < prods.length; j += 1) {
        const a = prods[i];
        const b = prods[j];
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        const existing = pairCounts.get(key) || {
          pair: a.id < b.id ? [a, b] : [b, a],
          coPurchaseCount: 0,
        };
        existing.coPurchaseCount += 1;
        pairCounts.set(key, existing);
      }
    }
  }

  const comboBundles = Array.from(pairCounts.values())
    .sort((a, b) => b.coPurchaseCount - a.coPurchaseCount)
    .slice(0, 8)
    .map((entry) => {
      const [p1, p2] = entry.pair;
      const combinedPrice = Number(p1.price || 0) + Number(p2.price || 0);
      const suggestedComboDiscount = 10;
      const comboPrice = Math.round((combinedPrice * (1 - suggestedComboDiscount / 100)) / 1000) * 1000;
      return {
        products: [
          { id: p1.id, name: p1.name || "Sản phẩm A", price: Number(p1.price || 0) },
          { id: p2.id, name: p2.name || "Sản phẩm B", price: Number(p2.price || 0) },
        ],
        coPurchaseCount: entry.coPurchaseCount,
        combinedPrice,
        suggestedComboDiscount,
        comboPrice,
        rationale: `Đã được mua cùng nhau trong ${entry.coPurchaseCount} đơn hàng gần đây.`,
      };
    });

  const priorityOrder = { CLEARANCE: 0, FLASH_SALE: 1, OPTIMIZE_UP: 2, HOLD: 3 };
  proposals.sort((a, b) => priorityOrder[a.strategy] - priorityOrder[b.strategy] || b.currentStock - a.currentStock);

  const clearanceCandidates = proposals.filter((p) => p.strategy === "CLEARANCE").slice(0, 15);
  const flashSaleCandidates = proposals.filter((p) => p.strategy === "FLASH_SALE").slice(0, 15);

  const aiSummaryRes = await callStructuredAi({
    systemPrompt:
      "Bạn là chuyên gia chiến lược định giá thời trang. Viết 3 điểm khuyến nghị ngắn gọn bằng tiếng Việt Markdown dựa DUY NHẤT trên số liệu cung cấp. Trả về JSON {\"strategySummary\": \"...\"}.",
    userPrompt: JSON.stringify({
      minMarginPercent: minMargin,
      clearanceCount: clearanceCandidates.length,
      flashSaleCount: flashSaleCandidates.length,
      comboCount: comboBundles.length,
      recentCampaignCount: campaigns.length,
    }),
    mode: "analytics",
    authContext,
    retries: 0,
    timeoutMs: 12000,
  });

  const result = {
    generatedAt: now.toISOString(),
    minMarginPercent: minMargin,
    summary: {
      totalAnalyzed: proposals.length,
      clearanceCount: clearanceCandidates.length,
      flashSaleCount: flashSaleCandidates.length,
      optimizeUpCount: proposals.filter((p) => p.strategy === "OPTIMIZE_UP").length,
      comboCount: comboBundles.length,
    },
    strategySummary:
      aiSummaryRes.parsed?.strategySummary ||
      `Đã phân tích ${proposals.length} sản phẩm với sàn lợi nhuận tối thiểu ${minMargin}%: tìm thấy ${clearanceCandidates.length} sản phẩm phù hợp xả kho, ${flashSaleCandidates.length} ứng viên Flash Sale và ${comboBundles.length} cặp sản phẩm hay mua kèm.`,
    proposals: proposals.slice(0, 30),
    clearanceCandidates,
    flashSaleCandidates,
    comboBundles,
    recentCampaigns: campaigns,
    provider: aiSummaryRes.provider,
    model: aiSummaryRes.model,
  };

  await writeIntelligenceCache(cacheKey, result, 300);
  await logIntelligenceActivity({
    module: "smart_pricing",
    adminId: authContext.userId,
    adminEmail: authContext.email,
    adminRole: authContext.role,
    summary: `Phân tích định giá ${proposals.length} SP (sàn LN ${minMargin}%): ${clearanceCandidates.length} xả kho, ${flashSaleCandidates.length} Flash Sale`,
    payload: result.summary,
    provider: aiSummaryRes.provider,
    model: aiSummaryRes.model,
    confidence: "high",
  });

  return result;
}
