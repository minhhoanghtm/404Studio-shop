import express from "express";
import rateLimit from "express-rate-limit";
import { optionalProtectedRoute } from "../../middlewares/auth.middleware.js";
import {
  aiSearchSchema,
  aiChatSchema,
  aiCompareSchema,
  aiSizeConsultSchema,
  validateAiRequest,
} from "./ai.validator.js";
import {
  semanticSearchController,
  aiChatController,
  reviewSummaryController,
  compareProductsController,
  sizeConsultController,
} from "./ai.controller.js";
import recommendationController from "../recommendations/recommendation.controller.js";
import { getProductRecommendations } from "../products/product.controller.js";

const DISABLE_RATE_LIMIT_FOR_TESTS = process.env.DISABLE_RATE_LIMIT_FOR_TESTS === "true";

const createLimiter = (windowMs, max, message) => {
  if (DISABLE_RATE_LIMIT_FOR_TESTS || process.env.NODE_ENV === "test") {
    return (_req, _res, next) => next();
  }
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, status: 429, message },
  });
};

const customerAiLimiter = createLimiter(
  60 * 1000,
  40,
  "Quá nhiều yêu cầu AI. Vui lòng thử lại sau 1 phút."
);

/**
 * Unified /api/customer-ai router delegating cleanly to existing verified controllers
 * without duplicating any business logic.
 */
const customerAiRouter = express.Router();

customerAiRouter.post(
  "/chat",
  customerAiLimiter,
  optionalProtectedRoute,
  validateAiRequest(aiChatSchema, "body"),
  aiChatController
);

customerAiRouter.post(
  "/search",
  customerAiLimiter,
  optionalProtectedRoute,
  validateAiRequest(aiSearchSchema, "auto"),
  semanticSearchController
);

customerAiRouter.get(
  "/reviews/summary/:productId",
  customerAiLimiter,
  optionalProtectedRoute,
  reviewSummaryController
);

customerAiRouter.post(
  "/compare",
  customerAiLimiter,
  optionalProtectedRoute,
  validateAiRequest(aiCompareSchema, "body"),
  compareProductsController
);

customerAiRouter.post(
  "/size-consult",
  customerAiLimiter,
  optionalProtectedRoute,
  validateAiRequest(aiSizeConsultSchema, "body"),
  sizeConsultController
);

customerAiRouter.get(
  "/recommendations/personalized",
  optionalProtectedRoute,
  recommendationController.getRecommendations
);

customerAiRouter.get(
  "/recommendations/product/:productId",
  optionalProtectedRoute,
  (req, res, next) => {
    req.params.id = req.params.productId;
    return getProductRecommendations(req, res, next);
  }
);

customerAiRouter.get(
  "/recommendations/frequently-bought-together/:productId",
  optionalProtectedRoute,
  recommendationController.getFrequentlyBoughtTogether
);

customerAiRouter.post(
  "/recommendations/cart",
  optionalProtectedRoute,
  recommendationController.getCartRecommendations
);

export default customerAiRouter;
