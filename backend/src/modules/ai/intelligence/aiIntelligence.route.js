import { Router } from "express";
import validate from "../../../middlewares/validateZod.js";
import { authenticate, authorize } from "../../../middlewares/rbac.middleware.js";
import { createAiChatLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import {
  productContentSchema,
  analystQuerySchema,
  supportAnalyzeSchema,
  supportSendReplySchema,
  fraudReviewSchema,
  reviewActionSchema,
  idParamSchema,
} from "./aiIntelligence.validator.js";
import {
  getIntelligenceOverviewController,
  productContentGenerateController,
  businessAnalystQueryController,
  businessAnalystHistoryController,
  inventoryForecastController,
  supportConversationsController,
  supportAnalyzeController,
  supportSendReplyController,
  fraudMonitorController,
  fraudReviewController,
  moderationReviewsController,
  moderationAnalyzeController,
  moderationActionController,
  smartPricingController,
} from "./aiIntelligence.controller.js";

const aiIntelligenceRouter = Router();
const aiRateLimiter = createAiChatLimiter({ windowMs: 60 * 1000, max: 60 });

// Overview
aiIntelligenceRouter.get(
  "/overview",
  authenticate,
  authorize("dashboard:view", "report:view"),
  getIntelligenceOverviewController
);

// Module 1: Product Content & SEO Generator
aiIntelligenceRouter.post(
  "/product-content/generate",
  aiRateLimiter,
  authenticate,
  authorize("product:create", "product:update", "product:view"),
  validate(productContentSchema),
  productContentGenerateController
);

// Module 2: Business Data Analyst (Read-only MongoDB Aggregation)
aiIntelligenceRouter.post(
  "/analyst/query",
  aiRateLimiter,
  authenticate,
  authorize("dashboard:view", "report:view"),
  validate(analystQuerySchema),
  businessAnalystQueryController
);
aiIntelligenceRouter.get(
  "/analyst/history",
  authenticate,
  authorize("dashboard:view", "report:view"),
  businessAnalystHistoryController
);

// Module 3: Inventory Forecasting
aiIntelligenceRouter.get(
  "/inventory/forecast",
  authenticate,
  authorize("inventory:view", "product:view", "dashboard:view"),
  inventoryForecastController
);

// Module 4: Customer Support Assistant
aiIntelligenceRouter.get(
  "/support/conversations",
  authenticate,
  authorize("chat:reply", "dashboard:view"),
  supportConversationsController
);
aiIntelligenceRouter.post(
  "/support/conversations/:id/analyze",
  aiRateLimiter,
  authenticate,
  authorize("chat:reply", "dashboard:view"),
  validate(supportAnalyzeSchema),
  supportAnalyzeController
);
aiIntelligenceRouter.post(
  "/support/conversations/:id/send-reply",
  authenticate,
  authorize("chat:reply"),
  validate(supportSendReplySchema),
  supportSendReplyController
);

// Module 5: Fraud Detection
aiIntelligenceRouter.get(
  "/fraud/monitor",
  authenticate,
  authorize("order:view", "dashboard:view"),
  fraudMonitorController
);
aiIntelligenceRouter.post(
  "/fraud/orders/:id/review",
  authenticate,
  authorize("order:update", "order:view"),
  validate(fraudReviewSchema),
  fraudReviewController
);

// Module 6: Review & Comment Moderation
aiIntelligenceRouter.get(
  "/moderation/reviews",
  authenticate,
  authorize("product:view", "dashboard:view"),
  moderationReviewsController
);
aiIntelligenceRouter.post(
  "/moderation/reviews/:id/analyze",
  aiRateLimiter,
  authenticate,
  authorize("product:view", "dashboard:view"),
  validate(idParamSchema),
  moderationAnalyzeController
);
aiIntelligenceRouter.post(
  "/moderation/reviews/:id/action",
  authenticate,
  authorize("product:update", "content:manage"),
  validate(reviewActionSchema),
  moderationActionController
);

// Module 7: Smart Pricing & Promotion
aiIntelligenceRouter.get(
  "/pricing/recommendations",
  authenticate,
  authorize("dashboard:view", "product:view", "coupon:manage"),
  smartPricingController
);

export default aiIntelligenceRouter;
