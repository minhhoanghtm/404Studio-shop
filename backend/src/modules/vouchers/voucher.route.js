import { requireFeature } from "../../middlewares/featureGuard.middleware.js";
import express from "express";
import {
  getPublicVouchers,
  getBestForCart,
  getEligibleProducts,
  unsaveVoucher,
  getHomepagePublicVouchers,
  claimVoucher,
  getUserWallet,
  checkVoucherByCode,
  validateVoucher,
  getAdminVouchers,
  createVoucher,
  updateVoucher,
  deleteVoucher,
  toggleVoucherStatus,
  getDashboardStats,
} from "./voucher.controller.js";
import {
  protectedRoute,
  optionalProtectedRoute,
  noAdmin,
} from "../../middlewares/auth.middleware.js";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";
import {
  claimRateLimiter,
  validateVoucherRateLimiter,
} from "../../middlewares/rateLimit.middleware.js";

const voucherRouter = express.Router();

// Public / Client Voucher APIs
voucherRouter.get(
  "/",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  optionalProtectedRoute,
  getPublicVouchers
);
voucherRouter.get(
  "/public",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  getHomepagePublicVouchers
);
voucherRouter.post(
  "/claim",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  protectedRoute,
  noAdmin,
  claimRateLimiter,
  claimVoucher
);
voucherRouter.get(
  "/check",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  optionalProtectedRoute,
  validateVoucherRateLimiter,
  checkVoucherByCode
);
voucherRouter.get("/best-for-cart", requireFeature("enableVoucher"), optionalProtectedRoute, validateVoucherRateLimiter, getBestForCart);
voucherRouter.get("/:id/eligible-products", requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"), getEligibleProducts);
voucherRouter.post("/:id/save", requireFeature("enableVoucher"), protectedRoute, noAdmin, claimRateLimiter, claimVoucher);
voucherRouter.delete("/:id/save", requireFeature("enableVoucher"), protectedRoute, noAdmin, claimRateLimiter, unsaveVoucher);
voucherRouter.get(
  "/wallet",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  protectedRoute,
  getUserWallet
);
voucherRouter.post(
  "/validate",
  requireFeature("enableVoucher", "Tính năng mã giảm giá hiện đang tạm tắt"),
  optionalProtectedRoute,
  validateVoucherRateLimiter,
  validateVoucher
);

// Admin Voucher APIs (protected by RBAC coupon:manage)
voucherRouter.get("/admin/stats", authenticate, authorize("coupon:manage"), getDashboardStats);
voucherRouter.get("/admin", authenticate, authorize("coupon:manage"), getAdminVouchers);
voucherRouter.post("/admin", authenticate, authorize("coupon:manage"), createVoucher);
voucherRouter.put("/admin/:id", authenticate, authorize("coupon:manage"), updateVoucher);
voucherRouter.delete("/admin/:id", authenticate, authorize("coupon:manage"), deleteVoucher);
voucherRouter.patch("/admin/:id/status", authenticate, authorize("coupon:manage"), toggleVoucherStatus);

export default voucherRouter;
