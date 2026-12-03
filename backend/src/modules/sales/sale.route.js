import express from "express";
import { getSalePage, listSaleReminders, saveSaleReminder } from "./salePage.service.js";
import { protectedRoute } from "../../middlewares/auth.middleware.js";
import {
  getActiveSale,
  getSaleCatalog,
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
saleRouter.get("/", async (req, res, next) => {
  try { res.json({ success: true, data: await getSalePage(req.query) }); }
  catch (error) { next(error); }
});
saleRouter.get("/active", getActiveSale);
saleRouter.get("/catalog", getSaleCatalog);
saleRouter.get("/reminders", protectedRoute, async (req, res, next) => {
  try { res.json({ success: true, data: await listSaleReminders(req.user.userId) }); }
  catch (error) { next(error); }
});
saleRouter.post("/:id/reminder", protectedRoute, async (req, res, next) => {
  try {
    const saved = await saveSaleReminder(req.user.userId, req.params.id);
    if (!saved) return res.status(404).json({ success: false, message: "Đợt sale này không còn nhận nhắc nhở" });
    return res.status(200).json({ success: true });
  } catch (error) { next(error); }
});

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
