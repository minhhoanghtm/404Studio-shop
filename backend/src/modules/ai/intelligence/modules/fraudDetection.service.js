import mongoose from "mongoose";
import { Order, OrderItem } from "../../../orders/order.model.js";
import { AppError } from "../../../../common/exceptions/AppError.js";
import { AiIntelligenceRecord } from "../aiIntelligenceRecord.model.js";
import {
  callStructuredAi,
  logIntelligenceActivity,
} from "../aiCore.service.js";

function classifyRiskLevel(score) {
  if (score >= 75) return "Critical";
  if (score >= 50) return "High";
  if (score >= 25) return "Medium";
  return "Low";
}

function isAddressSuspicious(addr) {
  if (!addr) return true;
  const detail = String(addr.address_detail || "").trim();
  const city = String(addr.city || "").trim();
  const phone = String(addr.phone || "").trim();
  if (detail.length < 6 || !city || !phone) return true;
  if (/^(test|abc|123|asdf|xxx|aaa)/i.test(detail)) return true;
  if (/^(\d)\1{7,}$/.test(phone)) return true;
  return false;
}

/**
 * Module 5: AI Fraud Detection
 * Analyzes real Orders & OrderItems across 8 fraud/anomaly signals.
 * Never auto-cancels orders or locks user accounts; Admin reviews & decides.
 */
export async function scanOrdersForFraud({
  riskFilter = "all",
  limit = 40,
  authContext = {},
} = {}) {
  const recentOrders = await Order.find({})
    .populate("user_id", "fullName email role createdAt")
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) * 3, 150))
    .lean();

  if (recentOrders.length === 0) {
    return {
      scannedCount: 0,
      summary: { Critical: 0, High: 0, Medium: 0, Low: 0 },
      orders: [],
      alertHistory: [],
    };
  }

  const orderIds = recentOrders.map((o) => o._id);
  const allItems = await OrderItem.find({ order_id: { $in: orderIds } })
    .select("order_id quantity price product_name")
    .lean();

  const itemsByOrder = new Map();
  for (const item of allItems) {
    const key = String(item.order_id);
    if (!itemsByOrder.has(key)) itemsByOrder.set(key, []);
    itemsByOrder.get(key).push(item);
  }

  // Compute baseline store AOV and grouping indices across orders
  const nonCancelled = recentOrders.filter((o) => o.status !== "cancelled");
  const avgOrderValue =
    nonCancelled.length > 0
      ? nonCancelled.reduce((s, o) => s + Number(o.total_price || 0), 0) / nonCancelled.length
      : 0;

  const phoneToUsers = new Map();
  const addressToOrders = new Map();
  const userOrderStats = new Map();
  const voucherUsageByIdentity = new Map();

  for (const o of recentOrders) {
    const uid = o.user_id?._id ? String(o.user_id._id) : o.guest_email || `guest:${o.shipping_address?.phone || o._id}`;
    const phone = String(o.shipping_address?.phone || "").trim();
    const addrKey = `${String(o.shipping_address?.address_detail || "").trim().toLowerCase()}|${String(o.shipping_address?.city || "").trim().toLowerCase()}`;

    if (phone) {
      if (!phoneToUsers.has(phone)) phoneToUsers.set(phone, new Set());
      phoneToUsers.get(phone).add(uid);
    }
    if (addrKey.length > 5) {
      if (!addressToOrders.has(addrKey)) addressToOrders.set(addrKey, []);
      addressToOrders.get(addrKey).push(o);
    }
    if (!userOrderStats.has(uid)) {
      userOrderStats.set(uid, { total: 0, cancelled: 0, timestamps: [] });
    }
    const stat = userOrderStats.get(uid);
    stat.total += 1;
    if (o.status === "cancelled") stat.cancelled += 1;
    stat.timestamps.push(new Date(o.createdAt).getTime());

    if (o.voucher_code) {
      const vKey = `${phone || uid}:${o.voucher_code}`;
      voucherUsageByIdentity.set(vKey, (voucherUsageByIdentity.get(vKey) || 0) + 1);
    }
  }

  // Fetch existing admin review statuses from AiIntelligenceRecord
  const existingReviews = await AiIntelligenceRecord.find({
    module: "fraud_detection",
    targetId: { $in: orderIds.map(String) },
  })
    .sort({ createdAt: -1 })
    .lean();
  const reviewMap = new Map();
  for (const r of existingReviews) {
    if (!reviewMap.has(r.targetId)) reviewMap.set(r.targetId, r);
  }

  const scoredOrders = recentOrders.map((order) => {
    const oid = String(order._id);
    const items = itemsByOrder.get(oid) || [];
    const totalQty = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
    const uid = order.user_id?._id ? String(order.user_id._id) : order.guest_email || `guest:${order.shipping_address?.phone || oid}`;
    const phone = String(order.shipping_address?.phone || "").trim();
    const addrKey = `${String(order.shipping_address?.address_detail || "").trim().toLowerCase()}|${String(order.shipping_address?.city || "").trim().toLowerCase()}`;

    const signals = [];
    let score = 0;

    // 1. Unusually large quantity
    if (totalQty >= 10) {
      score += 22;
      signals.push({ code: "HIGH_QUANTITY", weight: 22, detail: `Số lượng đặt lớn bất thường (${totalQty} sản phẩm/đơn).` });
    } else if (totalQty >= 6) {
      score += 10;
      signals.push({ code: "ELEVATED_QUANTITY", weight: 10, detail: `Số lượng sản phẩm cao hơn trung bình (${totalQty} SP).` });
    }

    // 2. Order value far above store AOV
    if (avgOrderValue > 0 && order.total_price >= avgOrderValue * 3) {
      score += 20;
      signals.push({
        code: "HIGH_ORDER_VALUE",
        weight: 20,
        detail: `Giá trị đơn (${Number(order.total_price).toLocaleString("vi-VN")}₫) cao gấp ${(order.total_price / avgOrderValue).toFixed(1)} lần AOV cửa hàng.`,
      });
    }

    // 3. Suspicious/incomplete shipping address
    if (isAddressSuspicious(order.shipping_address)) {
      score += 18;
      signals.push({ code: "SUSPICIOUS_ADDRESS", weight: 18, detail: "Địa chỉ hoặc số điện thoại giao hàng không đầy đủ / có dấu hiệu bất thường." });
    }

    // 4. Duplicate shipping address across multiple recent orders
    const sameAddrOrders = addressToOrders.get(addrKey) || [];
    if (sameAddrOrders.length >= 4) {
      score += 14;
      signals.push({ code: "DUPLICATE_SHIPPING_INFO", weight: 14, detail: `Cùng địa chỉ giao hàng xuất hiện trong ${sameAddrOrders.length} đơn gần đây.` });
    }

    // 5. High cancellation history
    const uStat = userOrderStats.get(uid) || { total: 1, cancelled: 0, timestamps: [] };
    const cancelRate = uStat.total >= 2 ? uStat.cancelled / uStat.total : 0;
    if (uStat.cancelled >= 2 && cancelRate >= 0.5) {
      score += 22;
      signals.push({
        code: "HIGH_CANCEL_HISTORY",
        weight: 22,
        detail: `Tài khoản có tỷ lệ hủy đơn cao (${uStat.cancelled}/${uStat.total} đơn — ${Math.round(cancelRate * 100)}%).`,
      });
    }

    // 6. Burst order frequency (3+ orders within 2 hours)
    const orderTs = new Date(order.createdAt).getTime();
    const burstCount = uStat.timestamps.filter((t) => Math.abs(t - orderTs) <= 2 * 3600_000).length;
    if (burstCount >= 3) {
      score += 18;
      signals.push({ code: "BURST_FREQUENCY", weight: 18, detail: `Đặt liên tiếp ${burstCount} đơn hàng trong vòng 2 giờ.` });
    }

    // 7. Multiple accounts linked by same phone
    const linkedUsers = phone ? phoneToUsers.get(phone)?.size || 0 : 0;
    if (linkedUsers >= 2) {
      score += 20;
      signals.push({ code: "LINKED_ACCOUNTS", weight: 20, detail: `Số điện thoại ${phone} liên kết với ${linkedUsers} tài khoản khác nhau.` });
    }

    // 8. Voucher abuse
    if (order.voucher_code) {
      const vCount = voucherUsageByIdentity.get(`${phone || uid}:${order.voucher_code}`) || 0;
      if (vCount >= 2) {
        score += 18;
        signals.push({ code: "VOUCHER_ABUSE", weight: 18, detail: `Mã giảm giá "${order.voucher_code}" được dùng lặp lại ${vCount} lần từ cùng thông tin giao hàng.` });
      }
    }

    const riskScore = Math.min(100, score);
    const riskLevel = classifyRiskLevel(riskScore);

    let recommendedAction = "Theo dõi bình thường, xử lý đơn theo quy trình tiêu chuẩn.";
    if (riskLevel === "Critical") {
      recommendedAction = "Gọi điện xác minh trực tiếp khách hàng trước khi đóng gói/giao hàng; cân nhắc yêu cầu đặt cọc nếu là COD.";
    } else if (riskLevel === "High") {
      recommendedAction = "Kiểm tra lại lịch sử đơn & địa chỉ giao hàng trước khi xác nhận xuất kho.";
    } else if (riskLevel === "Medium") {
      recommendedAction = "Xác nhận lại thông tin giao hàng hoặc mã giảm giá trước khi bàn giao vận chuyển.";
    }

    const reviewRec = reviewMap.get(oid);

    return {
      orderId: oid,
      customerName: order.shipping_address?.full_name || order.user_id?.fullName || "Khách vãng lai",
      customerPhone: phone,
      customerEmail: order.user_id?.email || order.guest_email || null,
      status: order.status,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      totalPrice: order.total_price,
      totalQuantity: totalQty,
      voucherCode: order.voucher_code || null,
      createdAt: order.createdAt,
      riskScore,
      riskLevel,
      signals,
      recommendedAction,
      reviewStatus: reviewRec?.status || "unreviewed",
      reviewNote: reviewRec?.note || "",
    };
  });

  scoredOrders.sort((a, b) => b.riskScore - a.riskScore);

  const summary = {
    Critical: scoredOrders.filter((o) => o.riskLevel === "Critical").length,
    High: scoredOrders.filter((o) => o.riskLevel === "High").length,
    Medium: scoredOrders.filter((o) => o.riskLevel === "Medium").length,
    Low: scoredOrders.filter((o) => o.riskLevel === "Low").length,
  };

  const filtered =
    riskFilter && riskFilter !== "all"
      ? scoredOrders.filter((o) => o.riskLevel.toLowerCase() === String(riskFilter).toLowerCase())
      : scoredOrders;

  const alertHistory = await AiIntelligenceRecord.find({ module: "fraud_detection" })
    .sort({ createdAt: -1 })
    .limit(15)
    .lean();

  // Optional brief AI risk commentary for High/Critical alerts
  let aiInsight = null;
  const highRiskSample = scoredOrders.filter((o) => ["Critical", "High"].includes(o.riskLevel)).slice(0, 5);
  if (highRiskSample.length > 0) {
    const aiRes = await callStructuredAi({
      systemPrompt:
        "Bạn là chuyên gia phòng chống gian lận TMĐT. Tóm tắt ngắn gọn rủi ro gian lận hiện tại trong 2 câu tiếng Việt dựa trên dữ liệu cung cấp. Trả về JSON {\"insight\": \"...\"}.",
      userPrompt: JSON.stringify({ summary, topAlerts: highRiskSample.map((o) => ({ orderId: o.orderId, riskScore: o.riskScore, signals: o.signals.map((s) => s.code) })) }),
      mode: "analytics",
      authContext,
      retries: 0,
      timeoutMs: 12000,
    });
    aiInsight = aiRes.parsed?.insight || null;
  }

  return {
    scannedCount: scoredOrders.length,
    baselineAov: Math.round(avgOrderValue),
    summary,
    aiInsight,
    orders: filtered.slice(0, Number(limit) || 40),
    alertHistory,
  };
}

/**
 * Record Admin-confirmed review decision on a flagged order (NEVER auto-cancels or locks).
 */
export async function reviewFraudAlert({ orderId, decision, note = "", authContext = {} }) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError("Mã đơn hàng không hợp lệ", 400);
  }
  const order = await Order.findById(orderId).select("_id status total_price").lean();
  if (!order) {
    throw new AppError("Không tìm thấy đơn hàng", 404);
  }

  const mappedStatus = decision === "clear" ? "cleared" : decision === "flag" ? "flagged" : "reviewed";

  const record = await logIntelligenceActivity({
    module: "fraud_detection",
    adminId: authContext.userId,
    adminEmail: authContext.email,
    adminRole: authContext.role,
    targetId: String(order._id),
    targetType: "Order",
    summary: `Admin xác nhận đánh giá gian lận đơn #${String(order._id).slice(-6)}: ${mappedStatus}`,
    status: mappedStatus,
    note,
    riskLevel: mappedStatus === "flagged" ? "High" : "Low",
    actionLevel: 2,
  });

  return {
    orderId: String(order._id),
    reviewStatus: mappedStatus,
    note,
    recordId: record?._id ? String(record._id) : null,
  };
}
