import { Order, OrderItem } from "../../../orders/order.model.js";
import { Product } from "../../../products/product.model.js";
import { AppError } from "../../../../common/exceptions/AppError.js";
import {
  ALLOWED_COLLECTIONS,
  executeSafeReadPipeline,
} from "../safeQueryPlanner.js";
import {
  callStructuredAi,
  logIntelligenceActivity,
  wrapUntrustedBlock,
} from "../aiCore.service.js";
import { AiIntelligenceRecord } from "../aiIntelligenceRecord.model.js";

// Official Order recognized-revenue rule matching Dashboard & adminAiTools:
// delivered AND not refunded AND (COD OR payment_status === 'paid').
const RECOGNIZED_REVENUE_EXPR = {
  $and: [
    { $eq: ["$status", "delivered"] },
    { $ne: ["$payment_status", "refunded"] },
    { $or: [{ $eq: ["$payment_method", "cod"] }, { $eq: ["$payment_status", "paid"] }] },
  ],
};

function isMongoConnectionFailure(err) {
  const name = String(err?.name || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    name.includes("MongoServerSelectionError") ||
    name.includes("MongoNetworkError") ||
    msg.includes("econnrefused") ||
    msg.includes("topology is closed") ||
    msg.includes("buffering timed out")
  );
}

function getVietnamMonthBounds(monthOffset = 0) {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const nowVn = new Date(Date.now() + vnOffsetMs);
  const year = nowVn.getUTCFullYear();
  const month = nowVn.getUTCMonth() + monthOffset;
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - vnOffsetMs);
  const end =
    monthOffset === 0
      ? new Date()
      : new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999) - vnOffsetMs);
  return { start, end };
}

function formatVnd(amount) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount || 0)));
}

function normalizeVietnamese(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
}

function startOfDay(offsetDays = 0) {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const nowVn = new Date(Date.now() + vnOffsetMs);
  return new Date(Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate() + offsetDays, 0, 0, 0, 0) - vnOffsetMs);
}

/**
 * Deterministic verified MongoDB aggregation builders for common business questions
 * so core metrics are always 100% accurate and never hallucinated.
 */
async function tryBuiltInBusinessQuery(question) {
  const q = normalizeVietnamese(question);

  // 0. This month revenue summary OR month-over-month comparison ("Tổng hợp doanh thu tháng này", "So sánh doanh thu tháng này với tháng trước")
  if (
    ((q.includes("thang nay") || q.includes("thang hien tai")) && (q.includes("doanh thu") || q.includes("so sanh"))) ||
    ((q.includes("thang nay") || q.includes("thang hien tai")) && q.includes("thang truoc"))
  ) {
    const isCompare = q.includes("so sanh") || q.includes("thang truoc");
    const curBounds = getVietnamMonthBounds(0);
    const prevBounds = getVietnamMonthBounds(-1);

    const [curAgg, prevAgg, dailyTrend] = await Promise.all([
      executeSafeReadPipeline("orders", [
        { $match: { createdAt: { $gte: curBounds.start, $lte: curBounds.end } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, "$total_price", 0] } },
            recognizedOrders: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, 1, 0] } },
            totalOrders: { $sum: 1 },
            cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
            refundedOrders: { $sum: { $cond: [{ $eq: ["$payment_status", "refunded"] }, 1, 0] } },
          },
        },
      ]),
      executeSafeReadPipeline("orders", [
        { $match: { createdAt: { $gte: prevBounds.start, $lte: prevBounds.end } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, "$total_price", 0] } },
            recognizedOrders: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, 1, 0] } },
            totalOrders: { $sum: 1 },
          },
        },
      ]),
      executeSafeReadPipeline("orders", [
        {
          $match: {
            createdAt: { $gte: curBounds.start, $lte: curBounds.end },
            status: "delivered",
            payment_status: { $ne: "refunded" },
            $or: [{ payment_method: "cod" }, { payment_status: "paid" }],
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%d/%m/%Y", date: "$createdAt", timezone: "Asia/Ho_Chi_Minh" } },
            sortDate: { $min: "$createdAt" },
            revenue: { $sum: "$total_price" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { sortDate: 1 } },
        { $limit: 31 },
      ]),
    ]);

    const c = curAgg.rows?.[0] || { totalRevenue: 0, recognizedOrders: 0, totalOrders: 0, cancelledOrders: 0, refundedOrders: 0 };
    const p = prevAgg.rows?.[0] || { totalRevenue: 0, recognizedOrders: 0, totalOrders: 0 };
    const aov = c.recognizedOrders > 0 ? Math.round(c.totalRevenue / c.recognizedOrders) : 0;
    const prevAov = p.recognizedOrders > 0 ? Math.round(p.totalRevenue / p.recognizedOrders) : 0;
    const growthPct = p.totalRevenue > 0
      ? Number((((c.totalRevenue - p.totalRevenue) / p.totalRevenue) * 100).toFixed(1))
      : c.totalRevenue > 0 ? 100 : 0;

    if (isCompare) {
      return {
        matchedTemplate: "month_over_month_revenue",
        collection: "orders",
        pipeline: curAgg.pipeline,
        rows: [
          { label: "Tháng trước", revenue: p.totalRevenue, orders: p.recognizedOrders, totalOrders: p.totalOrders, aov: prevAov },
          { label: "Tháng này", revenue: c.totalRevenue, orders: c.recognizedOrders, totalOrders: c.totalOrders, aov },
        ],
        summaryMetrics: {
          currentRevenue: c.totalRevenue,
          previousRevenue: p.totalRevenue,
          recognizedOrders: c.recognizedOrders,
          totalOrders: c.totalOrders,
          cancelledOrRefundedExcluded: (c.cancelledOrders || 0) + (c.refundedOrders || 0),
          averageOrderValue: aov,
          growthPercent: growthPct,
        },
        chartType: "bar",
        chartTitle: "So sánh doanh thu tháng này với tháng trước",
      };
    }

    const rows =
      dailyTrend.rows?.length > 0
        ? dailyTrend.rows.map((r) => ({ label: r._id, revenue: r.revenue, orders: r.orders }))
        : c.totalOrders > 0
          ? [{ label: "Tháng này", revenue: c.totalRevenue, orders: c.recognizedOrders, totalOrders: c.totalOrders, aov }]
          : [];

    return {
      matchedTemplate: "this_month_revenue",
      collection: "orders",
      pipeline: curAgg.pipeline,
      rows,
      summaryMetrics: {
        currentRevenue: c.totalRevenue,
        previousRevenue: p.totalRevenue,
        recognizedOrders: c.recognizedOrders,
        totalOrders: c.totalOrders,
        cancelledOrRefundedExcluded: (c.cancelledOrders || 0) + (c.refundedOrders || 0),
        averageOrderValue: aov,
        growthPercent: growthPct,
      },
      chartType: rows.length > 1 ? "area" : "bar",
      chartTitle: "Tổng hợp doanh thu & đơn hàng hợp lệ tháng này",
    };
  }

  // 1. Today's revenue OR today's order count ("Tổng số đơn hàng hôm nay", "Doanh thu hôm nay")
  if (q.includes("hom nay") && (q.includes("doanh thu") || q.includes("ban duoc") || q.includes("don hang") || q.includes("so don"))) {
    const since = startOfDay(0);
    const { rows, pipeline } = await executeSafeReadPipeline("orders", [
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, "$total_price", 0] } },
          recognizedOrders: { $sum: { $cond: [RECOGNIZED_REVENUE_EXPR, 1, 0] } },
          totalOrders: { $sum: 1 },
          pendingOrders: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          deliveredOrders: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } },
          cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
        },
      },
    ]);
    const r = rows?.[0];
    return {
      matchedTemplate: "today_revenue_and_orders",
      collection: "orders",
      pipeline,
      rows: r && r.totalOrders > 0
        ? [
            {
              label: "Hôm nay",
              revenue: r.totalRevenue,
              orders: r.totalOrders,
              recognizedOrders: r.recognizedOrders,
              aov: r.recognizedOrders > 0 ? Math.round(r.totalRevenue / r.recognizedOrders) : 0,
              pendingOrders: r.pendingOrders,
              deliveredOrders: r.deliveredOrders,
              cancelledOrders: r.cancelledOrders,
            },
          ]
        : [],
      chartType: "table",
      chartTitle: "Tổng hợp đơn hàng & doanh thu hôm nay",
    };
  }

  // 2. Peak order hours
  if (q.includes("khung gio") || (q.includes("gio nao") && q.includes("don"))) {
    const since = startOfDay(-30);
    const { rows, pipeline } = await executeSafeReadPipeline("orders", [
      { $match: { createdAt: { $gte: since }, status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: { $hour: { date: "$createdAt", timezone: "Asia/Ho_Chi_Minh" } },
          orders: { $sum: 1 },
          revenue: { $sum: "$total_price" },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 24 },
    ]);
    return {
      matchedTemplate: "peak_hours",
      collection: "orders",
      pipeline,
      rows: rows.map((r) => ({
        label: `${String(r._id).padStart(2, "0")}:00`,
        orders: r.orders,
        revenue: r.revenue,
      })),
      chartType: "bar",
      chartTitle: "Số đơn hàng theo khung giờ (30 ngày gần nhất)",
    };
  }

  // 3. Week vs Last Week revenue comparison
  if (q.includes("tuan nay") && q.includes("tuan truoc")) {
    const thisWeekStart = startOfDay(-6);
    const lastWeekStart = startOfDay(-13);
    const { rows, pipeline } = await executeSafeReadPipeline("orders", [
      { $match: { createdAt: { $gte: lastWeekStart }, status: { $ne: "cancelled" } } },
      {
        $addFields: {
          period: {
            $cond: [{ $gte: ["$createdAt", thisWeekStart] }, "Tuần này (7 ngày)", "Tuần trước (7 ngày)"],
          },
        },
      },
      {
        $group: {
          _id: "$period",
          revenue: { $sum: "$total_price" },
          orders: { $sum: 1 },
        },
      },
    ]);
    return {
      matchedTemplate: "week_over_week",
      collection: "orders",
      pipeline,
      rows: rows.map((r) => ({ label: r._id, revenue: r.revenue, orders: r.orders })),
      chartType: "bar",
      chartTitle: "So sánh doanh thu tuần này vs tuần trước",
    };
  }

  // 4. Top selling products (excluding cancelled/refunded orders)
  if ((q.includes("top") || q.includes("ban chay")) && q.includes("san pham")) {
    const limitMatch = q.match(/top\s*(\d+)/);
    const topLimit = limitMatch ? Math.min(Math.max(Number(limitMatch[1]), 1), 20) : 10;
    const since = q.includes("thang nay") || q.includes("thang hien tai") ? getVietnamMonthBounds(0).start : startOfDay(-30);
    const { rows, pipeline } = await executeSafeReadPipeline("order_items", [
      { $match: { createdAt: { $gte: since } } },
      {
        $lookup: {
          from: "orders",
          localField: "order_id",
          foreignField: "_id",
          as: "orderDoc",
        },
      },
      { $unwind: "$orderDoc" },
      {
        $match: {
          "orderDoc.status": { $ne: "cancelled" },
          "orderDoc.payment_status": { $ne: "refunded" },
        },
      },
      {
        $group: {
          _id: "$product_name",
          unitsSold: { $sum: "$quantity" },
          revenue: { $sum: { $multiply: ["$price", "$quantity"] } },
        },
      },
      { $sort: { unitsSold: -1, revenue: -1 } },
      { $limit: topLimit },
    ]);
    return {
      matchedTemplate: "top_products",
      collection: "order_items",
      pipeline,
      rows: rows.map((r) => ({
        label: r._id || "Sản phẩm",
        unitsSold: r.unitsSold,
        revenue: r.revenue,
      })),
      chartType: "bar",
      chartTitle: `Top ${topLimit} sản phẩm bán chạy (30 ngày)`,
    };
  }

  // 5. Highest cancellation / return rate products
  if (q.includes("hoan hang") || q.includes("ty le huy") || q.includes("huy nhieu")) {
    const { rows, pipeline } = await executeSafeReadPipeline("order_items", [
      {
        $lookup: {
          from: "orders",
          localField: "order_id",
          foreignField: "_id",
          as: "orderDoc",
        },
      },
      { $unwind: "$orderDoc" },
      {
        $group: {
          _id: "$product_name",
          totalOrders: { $sum: 1 },
          cancelledOrRefunded: {
            $sum: {
              $cond: [
                { $or: [{ $eq: ["$orderDoc.status", "cancelled"] }, { $eq: ["$orderDoc.payment_status", "refunded"] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $addFields: {
          cancelRatePercent: {
            $round: [{ $multiply: [{ $divide: ["$cancelledOrRefunded", "$totalOrders"] }, 100] }, 1],
          },
        },
      },
      { $sort: { cancelRatePercent: -1, cancelledOrRefunded: -1 } },
      { $limit: 10 },
    ]);
    return {
      matchedTemplate: "cancel_rate_by_product",
      collection: "order_items",
      pipeline,
      rows: rows.map((r) => ({
        label: r._id || "Sản phẩm",
        totalOrders: r.totalOrders,
        cancelledOrRefunded: r.cancelledOrRefunded,
        cancelRatePercent: r.cancelRatePercent,
      })),
      chartType: "bar",
      chartTitle: "Tỷ lệ hủy/hoàn hàng theo sản phẩm (%)",
    };
  }

  // 6. Top customers
  if (q.includes("khach hang") && (q.includes("nhieu nhat") || q.includes("top"))) {
    const { rows, pipeline } = await executeSafeReadPipeline("orders", [
      { $match: { status: { $ne: "cancelled" }, user_id: { $ne: null } } },
      {
        $group: {
          _id: "$user_id",
          orderCount: { $sum: 1 },
          totalSpent: { $sum: "$total_price" },
        },
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "userDoc",
        },
      },
      {
        $project: {
          _id: 0,
          customerId: "$_id",
          label: { $ifNull: [{ $arrayElemAt: ["$userDoc.fullName", 0] }, "Khách hàng"] },
          orderCount: 1,
          totalSpent: 1,
        },
      },
    ]);
    return {
      matchedTemplate: "top_customers",
      collection: "orders",
      pipeline,
      rows,
      chartType: "table",
      chartTitle: "Khách hàng mua nhiều nhất",
    };
  }

  // 7. 30-day AOV or daily revenue trend
  if (q.includes("trung binh") || q.includes("aov") || (q.includes("30 ngay") && q.includes("doanh thu"))) {
    const since = startOfDay(-29);
    const { rows, pipeline } = await executeSafeReadPipeline("orders", [
      { $match: { createdAt: { $gte: since }, status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Ho_Chi_Minh" } },
          revenue: { $sum: "$total_price" },
          orders: { $sum: 1 },
          aov: { $avg: "$total_price" },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 31 },
    ]);
    return {
      matchedTemplate: "revenue_30d_trend",
      collection: "orders",
      pipeline,
      rows: rows.map((r) => ({
        label: r._id,
        revenue: Math.round(r.revenue),
        orders: r.orders,
        aov: Math.round(r.aov),
      })),
      chartType: "area",
      chartTitle: "Xu hướng doanh thu & AOV 30 ngày gần nhất",
    };
  }

  // 8. Revenue / Profit by category (excluding cancelled and refunded orders)
  if (q.includes("danh muc") && (q.includes("loi nhuan") || q.includes("doanh thu"))) {
    const { rows, pipeline } = await executeSafeReadPipeline("order_items", [
      {
        $lookup: {
          from: "orders",
          localField: "order_id",
          foreignField: "_id",
          as: "orderDoc",
        },
      },
      { $unwind: "$orderDoc" },
      {
        $match: {
          "orderDoc.status": { $ne: "cancelled" },
          "orderDoc.payment_status": { $ne: "refunded" },
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "product_id",
          foreignField: "_id",
          as: "prod",
        },
      },
      { $unwind: { path: "$prod", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "categories",
          localField: "prod.category_id",
          foreignField: "_id",
          as: "cat",
        },
      },
      {
        $group: {
          _id: { $ifNull: [{ $arrayElemAt: ["$cat.name", 0] }, "Khác"] },
          revenue: { $sum: { $multiply: ["$price", "$quantity"] } },
          units: { $sum: "$quantity" },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 12 },
    ]);
    return {
      matchedTemplate: "revenue_by_category",
      collection: "order_items",
      pipeline,
      rows: rows.map((r) => ({ label: r._id, revenue: r.revenue, units: r.units })),
      chartType: "pie",
      chartTitle: "Cơ cấu doanh thu theo danh mục",
    };
  }

  return null;
}

/**
 * Module 2: AI Business Data Analyst (Natural Language -> Safe MongoDB Aggregation -> Answer + Chart)
 */
export async function runBusinessAnalystQuery({ question, provider = "auto", authContext = {} }) {
  const startedAt = Date.now();
  if (typeof question !== "string" || question.trim().length < 3 || question.trim().length > 800) {
    const validationErr = new AppError("Câu hỏi phân tích không hợp lệ (cần từ 3 đến 800 ký tự).", 400);
    validationErr.provider = "validation";
    throw validationErr;
  }
  const cleanQuestion = question.trim();
  const safeQ = wrapUntrustedBlock("question", cleanQuestion, 800);

  let execution;
  let plannerProvider = "deterministic";
  let plannerModel = "mongo-planner";

  try {
    execution = await tryBuiltInBusinessQuery(cleanQuestion);

    // If no built-in template matched, ask LLM to plan a safe MongoDB Aggregation Pipeline
    if (!execution) {
      const schemaSummary = Object.entries(ALLOWED_COLLECTIONS).map(([name, cfg]) => ({
        collection: name,
        fields: cfg.fields,
      }));

      const planRes = await callStructuredAi({
        systemPrompt: [
          "Bạn là MongoDB Aggregation Query Planner chỉ đọc cho hệ thống thương mại điện tử.",
          "Chuyển câu hỏi của Admin thành 1 MongoDB Aggregation Pipeline an toàn (KHÔNG dùng SQL, KHÔNG dùng $where/$function/$out/$merge).",
          "Trả về DUY NHẤT JSON hợp lệ:",
          JSON.stringify({
            collection: "orders | order_items | products | categories | reviews | users",
            pipeline: [{ $match: {} }, { $limit: 20 }],
            chartType: "line | bar | pie | area | table",
            chartTitle: "Tiêu đề biểu đồ tiếng Việt",
          }),
        ].join("\n"),
        userPrompt: `ALLOWED_SCHEMA: ${JSON.stringify(schemaSummary)}\n\nADMIN_QUESTION: ${safeQ.block}`,
        mode: "analytics",
        requestedProvider: provider,
        authContext,
      });

      plannerProvider = planRes.provider;
      plannerModel = planRes.model;

      if (planRes.ok && planRes.parsed?.collection && Array.isArray(planRes.parsed?.pipeline)) {
        try {
          const res = await executeSafeReadPipeline(planRes.parsed.collection, planRes.parsed.pipeline);
          execution = {
            matchedTemplate: "llm_planned_pipeline",
            collection: res.collection,
            pipeline: res.pipeline,
            rows: res.rows,
            chartType: ["line", "bar", "pie", "area", "table"].includes(planRes.parsed.chartType)
              ? planRes.parsed.chartType
              : "table",
            chartTitle: planRes.parsed.chartTitle || "Kết quả phân tích dữ liệu",
          };
        } catch (validationErr) {
          // Safe fallback to general 30-day revenue summary if LLM pipeline was rejected by security validator
          const since = startOfDay(-29);
          const fallbackRes = await executeSafeReadPipeline("orders", [
            { $match: { createdAt: { $gte: since }, status: { $ne: "cancelled" } } },
            {
              $group: {
                _id: "$status",
                orders: { $sum: 1 },
                revenue: { $sum: "$total_price" },
              },
            },
          ]);
          execution = {
            matchedTemplate: "safe_fallback_summary",
            collection: fallbackRes.collection,
            pipeline: fallbackRes.pipeline,
            rows: fallbackRes.rows.map((r) => ({ label: r._id, orders: r.orders, revenue: r.revenue })),
            chartType: "bar",
            chartTitle: "Tổng hợp đơn hàng 30 ngày gần nhất",
            plannerSecurityNote: validationErr.message,
          };
        }
      } else {
        // Fallback when LLM is unavailable: return real store KPI snapshot from MongoDB
        const [orderCount, productCount, recentRevenue] = await Promise.all([
          Order.countDocuments({ status: { $ne: "cancelled" } }),
          Product.countDocuments({ is_active: true }),
          OrderItem.aggregate([
            { $group: { _id: "$product_name", unitsSold: { $sum: "$quantity" }, revenue: { $sum: { $multiply: ["$price", "$quantity"] } } } },
            { $sort: { revenue: -1 } },
            { $limit: 8 },
          ]),
        ]);
        execution = {
          matchedTemplate: "db_snapshot_fallback",
          collection: "order_items",
          pipeline: [{ $group: { _id: "$product_name" } }, { $limit: 8 }],
          rows: recentRevenue.map((r) => ({ label: r._id || "Sản phẩm", unitsSold: r.unitsSold, revenue: r.revenue })),
          chartType: "bar",
          chartTitle: `Tổng quan sản phẩm (${orderCount} đơn hợp lệ, ${productCount} SP hoạt động)`,
        };
      }
    }
  } catch (err) {
    if (isMongoConnectionFailure(err)) {
      const dbErr = new AppError("Mất kết nối cơ sở dữ liệu MongoDB. Không thể truy vấn số liệu thực tế.", 503);
      dbErr.code = "MONGODB_UNAVAILABLE";
      dbErr.provider = "mongodb";
      throw dbErr;
    }
    throw err;
  }

  const insufficientData = !execution.rows || execution.rows.length === 0;

  // Synthesize Vietnamese Markdown explanation strictly grounded in execution.rows
  let answer = "";
  let synthProvider = plannerProvider;
  let synthModel = plannerModel;
  let providerWarning = null;

  if (insufficientData) {
    answer = `### Chưa đủ dữ liệu trong MongoDB\n\nHệ thống đã thực thi truy vấn chỉ đọc trên tập dữ liệu \`${execution.collection}\` cho câu hỏi **"${cleanQuestion}"**, nhưng hiện tại **không có bản ghi phù hợp** để tính toán. Hệ thống không tự tạo số liệu giả định.`;
  } else {
    const synthRes = await callStructuredAi({
      systemPrompt: [
        "Bạn là chuyên gia phân tích dữ liệu kinh doanh thương mại điện tử.",
        "Trả lời bằng 100% tiếng Việt Markdown (tiêu đề, gạch đầu dòng, định dạng tiền tệ VND).",
        "TUYỆT ĐỐI CHỈ sử dụng con số có trong QUERY_ROWS và SUMMARY_METRICS. KHÔNG bịa thêm bất kỳ số liệu nào.",
        "Trả về JSON: {\"answerMarkdown\": \"...\", \"recommendedChart\": \"line|bar|pie|area|table\"}",
      ].join("\n"),
      userPrompt: `QUESTION: ${safeQ.block}\nCOLLECTION: ${execution.collection}\nSUMMARY_METRICS: ${JSON.stringify(execution.summaryMetrics || null)}\nQUERY_ROWS: ${JSON.stringify(execution.rows.slice(0, 30))}`,
      mode: "analytics",
      requestedProvider: provider,
      authContext,
    });

    if (!synthRes.ok && synthRes.error) {
      providerWarning = synthRes.error;
    }

    if (synthRes.ok && synthRes.parsed?.answerMarkdown) {
      answer = synthRes.parsed.answerMarkdown;
      synthProvider = synthRes.provider;
      synthModel = synthRes.model;
      if (["line", "bar", "pie", "area", "table"].includes(synthRes.parsed.recommendedChart)) {
        execution.chartType = synthRes.parsed.recommendedChart;
      }
    } else if (synthRes.ok && synthRes.rawText) {
      answer = synthRes.rawText;
      synthProvider = synthRes.provider;
      synthModel = synthRes.model;
    } else if (execution.summaryMetrics) {
      const m = execution.summaryMetrics;
      const trendWord = m.growthPercent >= 0 ? `tăng ${m.growthPercent}%` : `giảm ${Math.abs(m.growthPercent)}%`;
      answer = [
        `### ${execution.chartTitle}`,
        "",
        `- **Doanh thu ghi nhận tháng này:** **${formatVnd(m.currentRevenue)}**`,
        `- **Số đơn hàng hợp lệ ghi nhận doanh thu:** **${m.recognizedOrders}** / ${m.totalOrders} tổng đơn (đã loại trừ ${m.cancelledOrRefundedExcluded} đơn hủy/hoàn tiền)`,
        `- **Giá trị đơn trung bình (AOV):** **${formatVnd(m.averageOrderValue)}**`,
        `- **So với tháng trước (${formatVnd(m.previousRevenue)}):** ${trendWord}`,
      ].join("\n");
    } else {
      // Deterministic Markdown table summary directly from real MongoDB rows
      const cols = Object.keys(execution.rows[0] || {});
      const header = `| ${cols.join(" | ")} |`;
      const sep = `| ${cols.map(() => "---").join(" | ")} |`;
      const body = execution.rows
        .slice(0, 15)
        .map((row) => `| ${cols.map((c) => String(row[c] ?? "")).join(" | ")} |`)
        .join("\n");
      answer = `### ${execution.chartTitle}\n\nTìm thấy **${execution.rows.length}** dòng dữ liệu thực tế từ MongoDB:\n\n${header}\n${sep}\n${body}`;
    }
  }

  const executionTimeMs = Date.now() - startedAt;

  const result = {
    question: cleanQuestion,
    answer,
    collection: execution.collection,
    matchedTemplate: execution.matchedTemplate,
    summaryMetrics: execution.summaryMetrics || null,
    chartType: execution.chartType,
    chartTitle: execution.chartTitle,
    rows: execution.rows,
    recordCount: execution.rows.length,
    insufficientData,
    provider: synthProvider,
    model: synthModel,
    providerWarning,
    executionTimeMs,
  };

  await logIntelligenceActivity({
    module: "business_analyst",
    adminId: authContext.userId,
    adminEmail: authContext.email,
    adminRole: authContext.role,
    targetType: execution.collection,
    summary: `Phân tích: "${cleanQuestion.slice(0, 120)}" (${execution.rows.length} dòng · ${executionTimeMs}ms)`,
    payload: { question: cleanQuestion, collection: execution.collection, chartType: execution.chartType, recordCount: execution.rows.length, executionTimeMs },
    provider: synthProvider,
    model: synthModel,
    confidence: insufficientData ? "low" : "high",
  });

  return result;
}

export async function getBusinessAnalystHistory(limit = 15) {
  return AiIntelligenceRecord.find({ module: "business_analyst" })
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) || 15, 50))
    .lean();
}
