import express from "express";
import recommendationController from "./recommendation.controller.js";
import { optionalProtectedRoute } from "../../middlewares/auth.middleware.js";

const recommendationRouter = express.Router();

// GET /api/recommendations?limit=12
recommendationRouter.get("/", optionalProtectedRoute, recommendationController.getRecommendations);
recommendationRouter.get("/personalized", optionalProtectedRoute, recommendationController.getRecommendations);
recommendationRouter.get("/home-feed", optionalProtectedRoute, recommendationController.getHomeFeed);
recommendationRouter.get(
  "/frequently-bought-together/:productId",
  optionalProtectedRoute,
  recommendationController.getFrequentlyBoughtTogether
);
recommendationRouter.get("/cart", optionalProtectedRoute, recommendationController.getCartRecommendations);
recommendationRouter.post("/cart", optionalProtectedRoute, recommendationController.getCartRecommendations);

export default recommendationRouter;
