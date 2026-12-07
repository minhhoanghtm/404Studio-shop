import { successResponse } from "../../../common/responses/index.js";
import { AiIntelligenceRecord } from "./aiIntelligenceRecord.model.js";
import AdminAiUsageLog from "../models/adminAiUsageLog.model.js";
import AdminAiSettings from "../models/adminAiSettings.model.js";
import providerRegistry from "../providers/ProviderRegistry.js";
import { generateProductContent } from "./modules/productContent.service.js";
import {
  runBusinessAnalystQuery,
  getBusinessAnalystHistory,
} from "./modules/businessAnalyst.service.js";
import { getInventoryForecast } from "./modules/inventoryForecast.service.js";
import {
  listSupportConversations,
  analyzeSupportConversation,
  sendApprovedSupportReply,
} from "./modules/supportAssistant.service.js";
import {
  scanOrdersForFraud,
  reviewFraudAlert,
} from "./modules/fraudDetection.service.js";
import {
  listModeratedReviews,
  analyzeSingleReview,
  applyReviewModerationAction,
} from "./modules/reviewModeration.service.js";
import { getSmartPricingRecommendations } from "./modules/smartPricing.service.js";

function buildAuthContext(req) {
  return {
    userId: req.user?.userId || req.user?._id,
    role: req.user?.role || "admin",
    email: req.user?.email || "admin@atelier.local",
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || "unknown",
  };
}

/**
 * Overview Dashboard: real KPIs, provider health, recent AI history, alerts across modules.
 */
export const getIntelligenceOverviewController = async (req, res, next) => {
  try {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      recentActivity,
      moduleCounts,
      usageAgg,
      settings,
      providers,
      inventorySnap,
      fraudSnap,
      reviewSnap,
      supportList,
    ] = await Promise.all([
      AiIntelligenceRecord.find({}).sort({ createdAt: -1 }).limit(20).lean(),
      AiIntelligenceRecord.aggregate([
        { $group: { _id: "$module", count: { $sum: 1 }, lastRunAt: { $max: "$createdAt" } } },
      ]),
      AdminAiUsageLog.aggregate([
        { $match: { createdAt: { $gte: startOfMonth } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalInputTokens: { $sum: "$inputTokens" },
            totalOutputTokens: { $sum: "$outputTokens" },
            totalCostUsd: { $sum: "$costUsd" },
          },
        },
      ]),
      AdminAiSettings.getSettings().catch(() => null),
      providerRegistry.getProvidersStatus().catch(() => []),
      getInventoryForecast({ authContext: buildAuthContext(req) }).catch(() => null),
      scanOrdersForFraud({ limit: 25, authContext: buildAuthContext(req) }).catch(() => null),
      listModeratedReviews({ limit: 25 }).catch(() => null),
      listSupportConversations({ limit: 15 }).catch(() => []),
    ]);

    const providerList = Array.isArray(providers) ? providers : [];
    const safeSupportList = Array.isArray(supportList) ? supportList : [];
    const safeModuleCounts = Array.isArray(moduleCounts) ? moduleCounts : [];
    const safeRecentActivity = Array.isArray(recentActivity) ? recentActivity : [];

    const usage = usageAgg?.[0] || {
      totalRequests: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCostUsd: 0,
    };

    const alerts = [];
    if (inventorySnap?.summary?.criticalCount > 0) {
      alerts.push({
        module: "inventory",
        severity: "Critical",
        title: `${inventorySnap.summary.criticalCount} sản phẩm sắp/đã hết hàng`,
        detail: "Cần xem kế hoạch nhập bổ sung tại Inventory AI.",
      });
    }
    if ((fraudSnap?.summary?.Critical || 0) + (fraudSnap?.summary?.High || 0) > 0) {
      alerts.push({
        module: "fraud",
        severity: fraudSnap.summary.Critical > 0 ? "Critical" : "High",
        title: `${(fraudSnap.summary.Critical || 0) + (fraudSnap.summary.High || 0)} đơn hàng có dấu hiệu rủi ro cao`,
        detail: "Cần quản trị viên xác minh tại Fraud Detection.",
      });
    }
    if ((reviewSnap?.stats?.highRiskQueue || 0) > 0) {
      alerts.push({
        module: "moderation",
        severity: "High",
        title: `${reviewSnap.stats.highRiskQueue} đánh giá vào hàng chờ kiểm duyệt ưu tiên`,
        detail: "Kiểm tra nội dung spam/độc hại tại Review Moderation.",
      });
    }
    const waitingSupport = safeSupportList.filter((c) => c && c.status === "waiting_admin").length;
    if (waitingSupport > 0) {
      alerts.push({
        module: "support",
        severity: "Medium",
        title: `${waitingSupport} hội thoại đang chờ Admin phản hồi`,
        detail: "Sử dụng Hỗ trợ CSKH AI để tóm tắt và soạn phản hồi.",
      });
    }

    return successResponse(
      res,
      {
        generatedAt: new Date().toISOString(),
        alerts,
        kpis: {
          activeProviders: providerList.filter((p) => p && (p.status === "CONNECTED" || p.status === "CONFIGURED_UNVERIFIED")).length,
          monthlyRequests: usage.totalRequests,
          monthlyTokens: (usage.totalInputTokens || 0) + (usage.totalOutputTokens || 0),
          monthlyCostUsd: Number((usage.totalCostUsd || 0).toFixed(4)),
          monthlyBudgetUsd: settings?.monthlyBudgetUsd || 10,
          criticalInventory: inventorySnap?.summary?.criticalCount || 0,
          highRiskOrders: (fraudSnap?.summary?.Critical || 0) + (fraudSnap?.summary?.High || 0),
          priorityReviews: reviewSnap?.stats?.highRiskQueue || 0,
          waitingSupportCount: waitingSupport,
        },
        moduleUsage: safeModuleCounts,
        providers: providerList.filter((p) => p && ["openrouter", "gemini", "openai", "claude", "deepseek"].includes(p.id)),
        recentActivity: safeRecentActivity,
      },
      "Lấy tổng quan Trung tâm Trí tuệ AI thành công"
    );
  } catch (error) {
    next(error);
  }
};

// Module 1
export const productContentGenerateController = async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const parsedPrice =
      body.price !== undefined && body.price !== "" && body.price !== null
        ? Number(body.price)
        : null;
    const data = await generateProductContent({
      ...body,
      price: Number.isFinite(parsedPrice) ? parsedPrice : null,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Tạo nội dung sản phẩm & SEO thành công");
  } catch (error) {
    next(error);
  }
};

// Module 2
export const businessAnalystQueryController = async (req, res, next) => {
  try {
    const data = await runBusinessAnalystQuery({
      question: req.body.question,
      provider: req.body.provider,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Phân tích dữ liệu kinh doanh thành công");
  } catch (error) {
    if (error && typeof error === "object" && !error.provider && req.body?.provider && req.body.provider !== "auto") {
      error.provider = req.body.provider;
    }
    next(error);
  }
};

export const businessAnalystHistoryController = async (req, res, next) => {
  try {
    const data = await getBusinessAnalystHistory(req.query.limit);
    return successResponse(res, data, "Lấy lịch sử phân tích thành công");
  } catch (error) {
    next(error);
  }
};

// Module 3
export const inventoryForecastController = async (req, res, next) => {
  try {
    const data = await getInventoryForecast({
      leadTimeDays: Number(req.query.leadTimeDays) || 7,
      forceRefresh: req.query.refresh === "true",
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Lấy dự báo tồn kho thành công");
  } catch (error) {
    next(error);
  }
};

// Module 4
export const supportConversationsController = async (req, res, next) => {
  try {
    const data = await listSupportConversations({
      status: req.query.status,
      limit: req.query.limit,
    });
    return successResponse(res, data, "Lấy danh sách hội thoại hỗ trợ thành công");
  } catch (error) {
    next(error);
  }
};

export const supportAnalyzeController = async (req, res, next) => {
  try {
    const data = await analyzeSupportConversation({
      conversationId: req.params.id,
      regenerate: Boolean(req.body?.regenerate),
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Phân tích hội thoại CSKH thành công");
  } catch (error) {
    next(error);
  }
};

export const supportSendReplyController = async (req, res, next) => {
  try {
    const data = await sendApprovedSupportReply({
      conversationId: req.params.id,
      content: req.body.content,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Đã gửi phản hồi tới khách hàng");
  } catch (error) {
    next(error);
  }
};

// Module 5
export const fraudMonitorController = async (req, res, next) => {
  try {
    const data = await scanOrdersForFraud({
      riskFilter: req.query.riskLevel || "all",
      limit: Number(req.query.limit) || 40,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Quét rủi ro gian lận đơn hàng thành công");
  } catch (error) {
    next(error);
  }
};

export const fraudReviewController = async (req, res, next) => {
  try {
    const data = await reviewFraudAlert({
      orderId: req.params.id,
      decision: req.body.decision,
      note: req.body.note,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Đã lưu xác nhận kiểm tra đơn hàng");
  } catch (error) {
    next(error);
  }
};

// Module 6
export const moderationReviewsController = async (req, res, next) => {
  try {
    const data = await listModeratedReviews({
      filter: req.query.filter || "all",
      limit: Number(req.query.limit) || 40,
    });
    return successResponse(res, data, "Lấy danh sách kiểm duyệt đánh giá thành công");
  } catch (error) {
    next(error);
  }
};

export const moderationAnalyzeController = async (req, res, next) => {
  try {
    const data = await analyzeSingleReview({
      reviewId: req.params.id,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Phân tích chi tiết đánh giá thành công");
  } catch (error) {
    next(error);
  }
};

export const moderationActionController = async (req, res, next) => {
  try {
    const data = await applyReviewModerationAction({
      reviewId: req.params.id,
      action: req.body.action,
      reason: req.body.reason,
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Đã cập nhật trạng thái kiểm duyệt đánh giá");
  } catch (error) {
    next(error);
  }
};

// Module 7
export const smartPricingController = async (req, res, next) => {
  try {
    const data = await getSmartPricingRecommendations({
      minMarginPercent: Number(req.query.minMargin) || 20,
      forceRefresh: req.query.refresh === "true",
      authContext: buildAuthContext(req),
    });
    return successResponse(res, data, "Lấy đề xuất định giá & khuyến mãi thành công");
  } catch (error) {
    next(error);
  }
};
