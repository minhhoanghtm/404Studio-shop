import express from "express";
import authRouter from "../modules/auth/auth.route.js";
import userRouter from "../modules/users/user.route.js";
import categoryRouter from "../modules/categories/category.route.js";
import { productRouter, productVariantRouter } from "../modules/products/product.route.js";
import { sizeChartRouter, adminSizeChartRouter } from "../modules/sizeCharts/sizeChart.route.js";
import sizeRecommendationRouter from "../modules/sizeRecommendations/sizeRecommendation.route.js";
import importRouter from "../services/import/import.route.js";
import reviewRouter, { adminReviewRouter } from "../modules/reviews/review.route.js";
import { cartRouter, cartItemRouter } from "../modules/carts/cart.route.js";
import { orderRouter, orderItemRouter } from "../modules/orders/order.route.js";
import paymentRouter from "../modules/payments/payment.route.js";
import uploadRouter from "../modules/uploads/upload.route.js";
import voucherRouter from "../modules/vouchers/voucher.route.js";
import { getUserWallet } from "../modules/vouchers/voucher.controller.js";
import websiteSettingsRouter from "../modules/websiteSettings/websiteSettings.route.js";
import bannerRouter from "../modules/banners/banner.route.js";
import outfitRouter from "../modules/outfits/outfit.route.js";
import { campaignRouter, adminCampaignRouter } from "../modules/campaigns/campaign.route.js";
import { saleRouter, adminSaleRouter } from "../modules/sales/sale.route.js";
import favoriteRouter from "../modules/favorites/favorite.route.js";
import { pageRouter, adminPageRouter, lookbookRouter } from "../modules/pages/page.route.js";
import { pageSectionRouter, adminPageSectionRouter } from "../modules/pageSections/pageSection.routes.js";
import {
  adminCommunicationRouter,
  customerCommunicationRouter,
} from "../modules/communication/communication.route.js";
import roleRouter from "../modules/roles/role.route.js";
import { protectedRoute, optionalProtectedRoute, adminOnly, noAdmin, customerOnly } from "../middlewares/auth.middleware.js";
import { authenticate, authorize } from "../middlewares/rbac.middleware.js";
import { authGlobalLimiter } from "../middlewares/rateLimiter.middleware.js";
import shippingRouter from "../modules/shipping/shipping.routes.js";
import trackingRouter from "../modules/tracking/tracking.route.js";
import privacyRouter from "../modules/tracking/privacy.route.js";
import searchHistoryRouter from "../modules/tracking/searchHistory.route.js";
import recommendationRouter from "../modules/recommendations/recommendation.route.js";
import experimentRouter from "../modules/recommendations/experiments/experiment.route.js";
import aiRouter from "../modules/ai/ai.route.js";
import customerAiRouter from "../modules/ai/customerAi.route.js";
import internalAiRouter from "../modules/ai/internalAi.route.js";
import adminAiRouter from "../modules/ai/adminAi.route.js";
import inventoryRouter, { adminInventoryRouter, checkoutReservationRouter } from "../modules/inventory/inventory.route.js";
import loyaltyRouter from "../modules/loyalty/loyalty.route.js";
import supportTicketRouter from "../modules/support/supportTicket.route.js";
import appointmentRouter from "../modules/appointments/appointment.route.js";
import {
  collectionsRouter,
  journalRouter,
  supportInfoRouter,
} from "../modules/editorial/editorial.route.js";
import mongoose from "mongoose";
import { getRedisConnection } from "../configs/redis.js";
import { checkCloudinaryHealth } from "../configs/cloudinary.config.js";

const rootRouter = express.Router();
rootRouter.get("/me/vouchers", protectedRoute, getUserWallet);

// Health check endpoints (Liveness & Readiness Probes)
rootRouter.get("/health/liveness", (req, res) => {
  res.status(200).json({
    status: "UP",
    uptime: process.uptime(),
    timestamp: new Date()
  });
});

rootRouter.get("/health/readiness", async (req, res) => {
  try {
    const mongoStatus = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    let redisStatus = "disconnected";
    try {
      const redisClient = getRedisConnection();
      redisStatus = redisClient.status === "ready" || redisClient.status === "connect" ? "connected" : "disconnected";
    } catch (redisErr) {
      // Ignore redis retrieval errors
    }
    
    // Core readiness requires MongoDB
    const isReady = mongoStatus === "connected";
    res.status(isReady ? 200 : 503).json({
      status: isReady ? "READY" : "NOT_READY",
      services: {
        mongodb: mongoStatus,
        redis: redisStatus
      },
      timestamp: new Date()
    });
  } catch (error) {
    res.status(503).json({ status: "NOT_READY", message: error.message });
  }
});

rootRouter.get("/health", async (req, res) => {
  try {
    const mongoStatus = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    let redisStatus = "disconnected";
    try {
      const redisClient = getRedisConnection();
      redisStatus = redisClient.status === "ready" || redisClient.status === "connect" ? "connected" : "disconnected";
    } catch (redisErr) {
      // Ignore redis retrieval errors
    }
    
    const isHealthy = mongoStatus === "connected";
    const cloudinaryHealth = await checkCloudinaryHealth();
    res.status(isHealthy ? 200 : 500).json({
      status: isHealthy ? "OK" : "DEGRADED",
      services: {
        mongodb: mongoStatus,
        redis: redisStatus,
        cloudinary: cloudinaryHealth.status,
      },
      timestamp: new Date()
    });
  } catch (error) {
    res.status(500).json({ status: "ERROR", message: error.message });
  }
});

// Public routes
rootRouter.use("/auth", authGlobalLimiter, authRouter);
rootRouter.use("/categories", categoryRouter);
rootRouter.use("/products", productRouter);
rootRouter.use("/product_variants", productVariantRouter);
rootRouter.use("/size-charts", sizeChartRouter);
rootRouter.use("/size-recommendations", sizeRecommendationRouter);
rootRouter.use("/admin/size-charts", adminSizeChartRouter);
rootRouter.use("/admin/import", importRouter);
rootRouter.use("/admin/products/import", (req, res, next) => {
  req.url = `/products${req.url === "/" ? "" : req.url}`;
  return importRouter(req, res, next);
});
rootRouter.use("/reviews", reviewRouter);
rootRouter.use("/upload", uploadRouter);
rootRouter.use("/settings", websiteSettingsRouter);
rootRouter.use("/banners", bannerRouter);
rootRouter.use("/outfits", outfitRouter);
rootRouter.use("/campaigns", campaignRouter);
rootRouter.use("/sales", saleRouter);
rootRouter.use("/pages", pageRouter);
rootRouter.use("/lookbooks", lookbookRouter);
rootRouter.use("/page-sections", pageSectionRouter);
rootRouter.use("/admin", roleRouter);
rootRouter.use("/admin/pages", authenticate, authorize("content:manage"), adminPageRouter);
rootRouter.use("/admin/page-sections", authenticate, authorize("content:manage"), adminPageSectionRouter);
rootRouter.use("/admin/campaigns", authenticate, authorize("coupon:manage"), adminCampaignRouter);
rootRouter.use("/admin/sales", adminSaleRouter);
rootRouter.use("/admin/reviews", adminReviewRouter);

// Tracking, Recommendations & Vector AI routes
rootRouter.use("/events", trackingRouter);
rootRouter.use("/tracking", trackingRouter); // Backward-compatible alias
rootRouter.use("/privacy", privacyRouter);
rootRouter.use("/search", searchHistoryRouter);
rootRouter.use("/recommendations", recommendationRouter);
rootRouter.use("/experiments", experimentRouter);
rootRouter.use("/ai", aiRouter);
rootRouter.use("/customer-ai", customerAiRouter);
rootRouter.use("/admin/ai", adminAiRouter);
rootRouter.use("/ai/admin", adminAiRouter);
// Not mounted behind the public /ai route. It is HMAC-authenticated service traffic only.
rootRouter.use("/internal/ai", internalAiRouter);
rootRouter.use("/inventory", inventoryRouter);
rootRouter.use("/admin/inventory", adminInventoryRouter);
rootRouter.use("/checkout", checkoutReservationRouter);

// Private routes
rootRouter.use("/user", protectedRoute, userRouter);
rootRouter.use("/cart", protectedRoute, customerOnly, cartRouter);
rootRouter.use("/cart_items", protectedRoute, customerOnly, cartItemRouter);
rootRouter.use("/favorites", protectedRoute, favoriteRouter);
rootRouter.use("/order", optionalProtectedRoute, orderRouter);
rootRouter.use("/order_items", protectedRoute, orderItemRouter);
rootRouter.use("/payments", paymentRouter);
rootRouter.use("/vouchers", voucherRouter);

// Communication domain routes.
rootRouter.use("/admin", adminCommunicationRouter);
rootRouter.use("/chat", customerCommunicationRouter);

// Shipping domain routes
rootRouter.use("/shipping", shippingRouter);
rootRouter.use("/loyalty", loyaltyRouter);
rootRouter.use("/collections", collectionsRouter);
rootRouter.use("/journal", journalRouter);
rootRouter.use("/support", supportInfoRouter);
rootRouter.use("/support", supportTicketRouter);
rootRouter.use("/appointments", optionalProtectedRoute, appointmentRouter);

export default rootRouter;
