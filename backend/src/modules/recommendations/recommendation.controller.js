import recommendationService from "./recommendation.service.js";
import {
  getHomeFeedRecommendations,
  getFrequentlyBoughtTogether,
  getCartRecommendations,
} from "../products/productRecommendations.service.js";
import { successResponse } from "../../common/responses/index.js";

class RecommendationController {
  async getRecommendations(req, res, next) {
    try {
      const userId = req.user?.userId || req.user?.id || null;
      const anonymousId = req.query.anonymous_id || req.headers["x-anonymous-id"] || null;
      const limit = req.query.limit || 12;

      const result = await recommendationService.getRecommendations({
        userId,
        anonymousId,
        limit,
      });

      return successResponse(res, result, "Lấy danh sách đề xuất sản phẩm thành công");
    } catch (error) {
      console.error("[RecommendationController] Fallback do lỗi:", error?.message);
      return successResponse(
        res,
        { mode: "empty", products: [] },
        "Lấy danh sách đề xuất sản phẩm thành công (fallback)"
      );
    }
  }

  async getHomeFeed(req, res) {
    try {
      const limit = Number(req.query.limit) || 20;
      const result = await getHomeFeedRecommendations({ req, limit });
      return successResponse(res, result, "Lấy danh sách gợi ý trang chủ thành công");
    } catch (error) {
      console.error("[RecommendationController] HomeFeed fallback do lỗi:", error?.message);
      return successResponse(
        res,
        { mode: "guest", products: [] },
        "Lấy danh sách gợi ý trang chủ thành công (fallback)"
      );
    }
  }

  async getFrequentlyBoughtTogether(req, res) {
    try {
      const { productId } = req.params;
      const limit = Number(req.query.limit) || 4;
      const result = await getFrequentlyBoughtTogether(productId, { limit });
      return successResponse(res, result, "Lấy danh sách sản phẩm thường được mua cùng thành công");
    } catch (error) {
      console.error("[RecommendationController] FBT fallback do lỗi:", error?.message);
      return successResponse(
        res,
        { mode: "empty", products: [] },
        "Lấy danh sách sản phẩm thường được mua cùng thành công (fallback)"
      );
    }
  }

  async getCartRecommendations(req, res) {
    try {
      const userId = req.user?.userId || req.user?.id || null;
      const rawIds =
        req.body?.productIds ||
        (typeof req.query.productIds === "string"
          ? req.query.productIds.split(",").filter(Boolean)
          : []);
      const cartSubtotal = Number(req.body?.subtotal ?? req.query.subtotal ?? 0);
      const limit = Number(req.body?.limit ?? req.query.limit ?? 6);
      const result = await getCartRecommendations({
        cartProductIds: rawIds,
        cartSubtotal,
        userId,
        limit,
      });
      return successResponse(res, result, "Lấy gợi ý hoàn thiện giỏ hàng thành công");
    } catch (error) {
      console.error("[RecommendationController] CartRec fallback do lỗi:", error?.message);
      return successResponse(
        res,
        { mode: "empty", products: [], voucherNudge: null },
        "Lấy gợi ý hoàn thiện giỏ hàng thành công (fallback)"
      );
    }
  }
}

export default new RecommendationController();
