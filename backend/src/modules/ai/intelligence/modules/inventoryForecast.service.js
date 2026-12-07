import { Product, ProductVariant } from "../../../products/product.model.js";
import { OrderItem } from "../../../orders/order.model.js";
import StockReceiptItem from "../../../inventory/stockReceiptItem.model.js";
import {
  callStructuredAi,
  logIntelligenceActivity,
  readIntelligenceCache,
  writeIntelligenceCache,
} from "../aiCore.service.js";

function computeVariantStock(variant) {
  if (!variant || variant.is_active === false) return 0;
  if (Array.isArray(variant.sizes) && variant.sizes.length > 0) {
    return variant.sizes.reduce(
      (sum, s) => sum + (s.is_active === false ? 0 : Math.max(0, Number(s.stock || 0))),
      0
    );
  }
  return Math.max(0, Number(variant.stock || 0));
}

function getEffectiveStock(product, variants = []) {
  if (variants.length > 0) {
    const vStock = variants.reduce((s, v) => s + computeVariantStock(v), 0);
    if (vStock > 0 || product.stock === undefined || product.stock === null) return vStock;
  }
  return Math.max(0, Number(product.totalStock ?? product.stock ?? 0));
}

/**
 * Module 3: AI Inventory Forecasting (7 / 14 / 30 days)
 * Strictly backed by MongoDB sales history, stock receipts, and variant stock.
 */
export async function getInventoryForecast({ leadTimeDays = 7, forceRefresh = false, authContext = {} } = {}) {
  const cacheKey = `ai:intelligence:inventory-forecast:${leadTimeDays}`;
  if (!forceRefresh) {
    const cached = await readIntelligenceCache(cacheKey);
    if (cached) return { ...cached, fromCache: true };
  }

  const now = new Date();
  const days90Ago = new Date(now.getTime() - 90 * 86400_000);
  const days30Ago = new Date(now.getTime() - 30 * 86400_000);
  const days7Ago = new Date(now.getTime() - 7 * 86400_000);

  const [products, variants, salesAgg, receiptAgg] = await Promise.all([
    Product.find({ is_active: true })
      .populate("category_id", "name slug")
      .select("_id name slug category_id new_price stock totalStock sold soldCount createdAt")
      .lean(),
    ProductVariant.find({ is_active: { $ne: false } })
      .select("product_id stock sizes is_active")
      .lean(),
    OrderItem.aggregate([
      { $match: { createdAt: { $gte: days90Ago } } },
      {
        $lookup: {
          from: "orders",
          localField: "order_id",
          foreignField: "_id",
          as: "orderDoc",
        },
      },
      { $unwind: "$orderDoc" },
      { $match: { "orderDoc.status": { $ne: "cancelled" } } },
      {
        $group: {
          _id: { $toString: "$product_id" },
          qty90d: { $sum: "$quantity" },
          qty30d: {
            $sum: { $cond: [{ $gte: ["$createdAt", days30Ago] }, "$quantity", 0] },
          },
          qty7d: {
            $sum: { $cond: [{ $gte: ["$createdAt", days7Ago] }, "$quantity", 0] },
          },
          orderCount: { $sum: 1 },
          promoQty: {
            $sum: { $cond: [{ $ne: ["$campaign_id", null] }, "$quantity", 0] },
          },
        },
      },
    ]),
    StockReceiptItem.aggregate([
      { $match: { applied: true } },
      {
        $group: {
          _id: { $toString: "$productId" },
          lastRestockAt: { $max: "$appliedAt" },
          avgUnitCost: { $avg: "$unitCost" },
          restockEvents: { $sum: 1 },
        },
      },
    ]).catch(() => []),
  ]);

  const variantMap = new Map();
  for (const v of variants) {
    const key = String(v.product_id);
    if (!variantMap.has(key)) variantMap.set(key, []);
    variantMap.get(key).push(v);
  }

  const salesMap = new Map(salesAgg.map((s) => [String(s._id), s]));
  const receiptMap = new Map(receiptAgg.map((r) => [String(r._id), r]));

  const items = products.map((product) => {
    const pid = String(product._id);
    const currentStock = getEffectiveStock(product, variantMap.get(pid) || []);
    const sales = salesMap.get(pid) || { qty90d: 0, qty30d: 0, qty7d: 0, orderCount: 0, promoQty: 0 };
    const receipt = receiptMap.get(pid) || null;

    const rate7d = sales.qty7d / 7;
    const rate30d = sales.qty30d / 30;
    const rate90d = sales.qty90d / 90;
    // Weighted velocity prioritizing recent 30d while smoothing with 90d
    const dailyVelocity = Number((rate30d * 0.6 + rate7d * 0.25 + rate90d * 0.15).toFixed(3));

    const demandTrendPct =
      rate30d > 0 ? Math.round(((rate7d - rate30d) / rate30d) * 100) : rate7d > 0 ? 100 : 0;
    const anomalyDetected = Math.abs(demandTrendPct) >= 60 && sales.qty7d >= 3;

    const forecast7d = Math.max(0, Math.round(currentStock - dailyVelocity * 7));
    const forecast14d = Math.max(0, Math.round(currentStock - dailyVelocity * 14));
    const forecast30d = Math.max(0, Math.round(currentStock - dailyVelocity * 30));

    const daysUntilStockout =
      dailyVelocity > 0 ? Math.round((currentStock / dailyVelocity) * 10) / 10 : null;
    const estimatedStockoutDate =
      daysUntilStockout !== null && daysUntilStockout <= 90
        ? new Date(now.getTime() + daysUntilStockout * 86400_000).toISOString().slice(0, 10)
        : null;

    // Target 30 days cover + lead time safety stock
    const targetStock = Math.ceil(dailyVelocity * (30 + Number(leadTimeDays)));
    const suggestedRestockQty = dailyVelocity > 0 ? Math.max(0, targetStock - currentStock) : 0;

    // Confidence strictly tied to historical data points
    const dataPointsUsed = sales.orderCount;
    const confidence =
      dataPointsUsed >= 10 ? "high" : dataPointsUsed >= 3 ? "medium" : "low";

    const isSlowMoving = currentStock >= 10 && sales.qty30d <= 1;
    const clearanceCandidate = currentStock >= 20 && sales.qty90d <= 2;

    let severity = "Normal";
    let reason = "Tồn kho đang ở mức ổn định so với tốc độ tiêu thụ.";
    if (currentStock <= 0) {
      severity = "Critical";
      reason = "Sản phẩm đã hết hàng hoàn toàn (tồn = 0).";
    } else if (daysUntilStockout !== null && daysUntilStockout <= Number(leadTimeDays)) {
      severity = "Critical";
      reason = `Dự kiến hết hàng sau ${daysUntilStockout} ngày (ngắn hơn thời gian nhập ${leadTimeDays} ngày).`;
    } else if (daysUntilStockout !== null && daysUntilStockout <= 14) {
      severity = "Warning";
      reason = `Tồn kho chỉ đủ đáp ứng khoảng ${daysUntilStockout} ngày với tốc độ ${dailyVelocity}/ngày.`;
    } else if (anomalyDetected) {
      severity = "Warning";
      reason = `Biến động nhu cầu bất thường (${demandTrendPct > 0 ? "+" : ""}${demandTrendPct}% trong 7 ngày so với trung bình 30 ngày).`;
    } else if (clearanceCandidate) {
      severity = "Warning";
      reason = `Tồn kho cao (${currentStock} SP) nhưng chỉ bán ${sales.qty90d} SP trong 90 ngày — nên cân nhắc xả kho.`;
    } else if (dataPointsUsed < 3) {
      reason = `Dữ liệu bán hàng lịch sử còn ít (${dataPointsUsed} đơn trong 90 ngày), độ tin cậy dự báo thấp.`;
    }

    return {
      productId: pid,
      name: product.name,
      slug: product.slug,
      category: product.category_id?.name || "Chưa phân loại",
      price: product.new_price,
      currentStock,
      dailyVelocity,
      qty7d: sales.qty7d,
      qty30d: sales.qty30d,
      qty90d: sales.qty90d,
      promoSharePct: sales.qty90d > 0 ? Math.round((sales.promoQty / sales.qty90d) * 100) : 0,
      forecast7d,
      forecast14d,
      forecast30d,
      daysUntilStockout,
      estimatedStockoutDate,
      suggestedRestockQty,
      demandTrendPct,
      anomalyDetected,
      isSlowMoving,
      clearanceCandidate,
      severity,
      confidence,
      dataPointsUsed,
      lastRestockAt: receipt?.lastRestockAt || null,
      reason,
    };
  });

  const severityRank = { Critical: 0, Warning: 1, Normal: 2 };
  items.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.currentStock - b.currentStock);

  const restockList = items.filter((i) => i.severity === "Critical" || i.suggestedRestockQty > 0).slice(0, 20);
  const slowMovingList = items.filter((i) => i.isSlowMoving).sort((a, b) => b.currentStock - a.currentStock).slice(0, 20);
  const anomalyList = items.filter((i) => i.anomalyDetected).slice(0, 15);

  const totalCurrentStock = items.reduce((s, i) => s + i.currentStock, 0);
  const projectionCurve = [
    { label: "Hiện tại", stock: totalCurrentStock },
    { label: "+7 ngày", stock: items.reduce((s, i) => s + i.forecast7d, 0) },
    { label: "+14 ngày", stock: items.reduce((s, i) => s + i.forecast14d, 0) },
    { label: "+30 ngày", stock: items.reduce((s, i) => s + i.forecast30d, 0) },
  ];

  const totalDataPoints = salesAgg.reduce((s, r) => s + r.orderCount, 0);
  const overallConfidence = totalDataPoints >= 30 ? "high" : totalDataPoints >= 10 ? "medium" : "low";

  // Optional AI executive commentary strictly grounded in computed numbers
  const aiSummaryRes = await callStructuredAi({
    systemPrompt:
      "Bạn là chuyên gia quản trị chuỗi cung ứng thời trang. Viết nhận xét tóm tắt dự báo tồn kho bằng 3 gạch đầu dòng tiếng Việt Markdown dựa DUY NHẤT trên số liệu được cung cấp. Trả về JSON {\"executiveSummary\": \"...\"}.",
    userPrompt: JSON.stringify({
      totalActiveProducts: items.length,
      criticalCount: items.filter((i) => i.severity === "Critical").length,
      warningCount: items.filter((i) => i.severity === "Warning").length,
      slowMovingCount: slowMovingList.length,
      anomalyCount: anomalyList.length,
      overallConfidence,
      totalDataPoints,
      topCritical: restockList.slice(0, 5).map((i) => ({ name: i.name, stock: i.currentStock, daysLeft: i.daysUntilStockout, restock: i.suggestedRestockQty })),
    }),
    mode: "analytics",
    authContext,
    retries: 0,
    timeoutMs: 15000,
  });

  const result = {
    generatedAt: now.toISOString(),
    leadTimeDays: Number(leadTimeDays),
    overallConfidence,
    totalDataPointsUsed: totalDataPoints,
    summary: {
      totalActiveProducts: items.length,
      totalCurrentStock,
      criticalCount: items.filter((i) => i.severity === "Critical").length,
      warningCount: items.filter((i) => i.severity === "Warning").length,
      normalCount: items.filter((i) => i.severity === "Normal").length,
      slowMovingCount: slowMovingList.length,
      anomalyCount: anomalyList.length,
    },
    executiveSummary:
      aiSummaryRes.parsed?.executiveSummary ||
      (totalDataPoints < 5
        ? `Dữ liệu đơn hàng trong 90 ngày còn ít (${totalDataPoints} dòng đơn hàng), độ tin cậy dự báo ở mức thấp. Vui lòng theo dõi thêm lịch sử bán hàng thực tế.`
        : `Hệ thống phân tích ${items.length} sản phẩm đang hoạt động dựa trên ${totalDataPoints} lượt bán trong 90 ngày: có ${items.filter((i) => i.severity === "Critical").length} sản phẩm mức Critical cần nhập gấp và ${slowMovingList.length} sản phẩm bán chậm cần xả kho.`),
    projectionCurve,
    restockList,
    slowMovingList,
    anomalyList,
    items: items.slice(0, 60),
    provider: aiSummaryRes.provider,
    model: aiSummaryRes.model,
  };

  await writeIntelligenceCache(cacheKey, result, 300);
  await logIntelligenceActivity({
    module: "inventory_forecast",
    adminId: authContext.userId,
    adminEmail: authContext.email,
    adminRole: authContext.role,
    summary: `Dự báo tồn kho ${items.length} SP (${result.summary.criticalCount} Critical, ${result.summary.warningCount} Warning)`,
    payload: result.summary,
    provider: aiSummaryRes.provider,
    model: aiSummaryRes.model,
    confidence: overallConfidence,
    riskLevel: result.summary.criticalCount > 0 ? "High" : result.summary.warningCount > 0 ? "Medium" : "Low",
  });

  return result;
}
