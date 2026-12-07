import express from "express";
import {
  createCheckoutReservation,
  getReservationDetail,
  releaseReservation,
  checkAvailability,
} from "./inventory.controller.js";
import {
  adjustSkuStockManualController,
  cancelStockReceiptController,
  confirmStockReceiptController,
  createStockReceiptController,
  createSupplierController,
  deleteSupplierController,
  exportStockMovementsController,
  getInventoryConfigController,
  getStockReceiptDetailController,
  listStockMovementsController,
  listStockReceiptsController,
  listSuppliersController,
  searchSkusController,
  updateSupplierController,
} from "./stockReceipt.controller.js";
import { optionalProtectedRoute } from "../../middlewares/auth.middleware.js";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";
import { requireStockReceiptsFeature } from "./inventory.constants.js";

const inventoryRouter = express.Router();

inventoryRouter.get("/availability", checkAvailability);
inventoryRouter.post("/reservations", optionalProtectedRoute, createCheckoutReservation);
inventoryRouter.get("/reservations/:id", optionalProtectedRoute, getReservationDetail);
inventoryRouter.post("/reservations/:id/release", optionalProtectedRoute, releaseReservation);
inventoryRouter.post("/reservations/:id/cancel", optionalProtectedRoute, releaseReservation);

export const checkoutReservationRouter = express.Router();
checkoutReservationRouter.post("/reservations", optionalProtectedRoute, createCheckoutReservation);
checkoutReservationRouter.get("/reservations/:id", optionalProtectedRoute, getReservationDetail);
checkoutReservationRouter.post("/reservations/:id/cancel", optionalProtectedRoute, releaseReservation);

export const adminInventoryRouter = express.Router();
adminInventoryRouter.use(authenticate);
adminInventoryRouter.get("/config", getInventoryConfigController);
adminInventoryRouter.use(requireStockReceiptsFeature);

adminInventoryRouter.get("/skus", authorize("inventory:view"), searchSkusController);
adminInventoryRouter.get("/stock-receipts", authorize("inventory:view"), listStockReceiptsController);
adminInventoryRouter.get("/stock-receipts/:id", authorize("inventory:view"), getStockReceiptDetailController);
adminInventoryRouter.post("/stock-receipts", authorize("inventory:import"), createStockReceiptController);
adminInventoryRouter.post("/stock-receipts/:id/confirm", authorize("inventory:confirm"), confirmStockReceiptController);
adminInventoryRouter.post("/stock-receipts/:id/cancel", authorize("inventory:cancel"), cancelStockReceiptController);

adminInventoryRouter.get("/suppliers", authorize("inventory:view"), listSuppliersController);
adminInventoryRouter.post("/suppliers", authorize("inventory:import"), createSupplierController);
adminInventoryRouter.put("/suppliers/:id", authorize("inventory:import"), updateSupplierController);
adminInventoryRouter.delete("/suppliers/:id", authorize("inventory:cancel"), deleteSupplierController);

adminInventoryRouter.get("/stock-movements", authorize("inventory:view"), listStockMovementsController);
adminInventoryRouter.get("/stock-movements/export", authorize("inventory:view"), exportStockMovementsController);
adminInventoryRouter.post("/stock-adjustments", authorize("inventory:cancel"), adjustSkuStockManualController);

export default inventoryRouter;
