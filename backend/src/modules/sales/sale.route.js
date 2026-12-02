import express from "express";
import {
  getActiveSale,
  listAdminSales,
  getAdminSaleById,
  createSale,
  updateSale,
  disableSale,
  deleteSale,
} from "./sale.controller.js";
import {
  validateCreateSale,
  validateUpdateSale,
} from "./sale.validator.js";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";

export const saleRouter = express.Router();
export const adminSaleRouter = express.Router();

// Public routes
saleRouter.get("/active", getActiveSale);

// Admin / Staff routes
adminSaleRouter.use(authenticate, authorize("coupon:manage"));
adminSaleRouter.get("/", listAdminSales);
adminSaleRouter.get("/:id", getAdminSaleById);
adminSaleRouter.post("/", validateCreateSale, createSale);
adminSaleRouter.put("/:id", validateUpdateSale, updateSale);
adminSaleRouter.patch("/:id", validateUpdateSale, updateSale);
adminSaleRouter.patch("/:id/disable", disableSale);
adminSaleRouter.delete("/:id", deleteSale);

export default saleRouter;
