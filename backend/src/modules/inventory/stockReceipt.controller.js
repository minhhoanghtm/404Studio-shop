import { successResponse } from "../../common/responses/index.js";
import * as stockReceiptService from "./stockReceipt.service.js";

import {
  getActiveMongoUri,
  isRemoteAtlasUri,
  isStockReceiptsFeatureEnabled,
  LOW_STOCK_THRESHOLD,
} from "./inventory.constants.js";

export const getInventoryConfigController = async (_req, res) => {
  return successResponse(
    res,
    {
      enabled: isStockReceiptsFeatureEnabled(),
      remoteDatabase: isRemoteAtlasUri(getActiveMongoUri()),
      allowRemoteWrites: process.env.ALLOW_REMOTE_INVENTORY_WRITES === "true",
      lowStockThreshold: LOW_STOCK_THRESHOLD,
      environment: process.env.APP_ENV || process.env.NODE_ENV || "development",
    },
    "Lấy cấu hình kho thành công"
  );
};
const getReqMeta = (req) => ({
  ip: req.ip || req.headers["x-forwarded-for"] || "unknown",
  userAgent: req.headers["user-agent"] || "unknown",
});

export const searchSkusController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.searchSkusForReceipt(req.query.q || "", Number(req.query.limit) || 20);
    return successResponse(res, data, "Tìm kiếm SKU thành công");
  } catch (error) {
    next(error);
  }
};

export const listStockReceiptsController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.listStockReceipts(req.query);
    return successResponse(res, data, "Lấy danh sách phiếu nhập kho thành công");
  } catch (error) {
    next(error);
  }
};

export const getStockReceiptDetailController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.getStockReceiptDetail(req.params.id);
    return successResponse(res, data, "Lấy chi tiết phiếu nhập kho thành công");
  } catch (error) {
    next(error);
  }
};

export const createStockReceiptController = async (req, res, next) => {
  try {
    const confirmImmediately = Boolean(req.body?.confirmImmediately);
    if (confirmImmediately) {
      const userPerms = req.user?.permissions || [];
      if (req.user?.role !== "admin" && !userPerms.includes("inventory:confirm")) {
        return res.status(403).json({ success: false, message: "Bạn không có quyền xác nhận nhập kho ngay" });
      }
    }
    const data = await stockReceiptService.createManualStockReceipt(req.body, req.user, getReqMeta(req));
    return successResponse(res, data, "Tạo phiếu nhập kho thành công", 201);
  } catch (error) {
    next(error);
  }
};

export const confirmStockReceiptController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.confirmStockReceipt(req.params.id, req.user, getReqMeta(req));
    const msg = data.alreadyConfirmed
      ? "Phiếu nhập đã được xác nhận trước đó"
      : "Xác nhận phiếu nhập và cập nhật tồn kho thành công";
    return successResponse(res, data, msg);
  } catch (error) {
    next(error);
  }
};

export const cancelStockReceiptController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.cancelStockReceipt(
      req.params.id,
      req.user,
      req.body?.reason || "",
      getReqMeta(req)
    );
    return successResponse(res, data, "Hủy phiếu nhập kho thành công");
  } catch (error) {
    next(error);
  }
};

export const listSuppliersController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.listSuppliers(req.query);
    return successResponse(res, data, "Lấy danh sách nhà cung cấp thành công");
  } catch (error) {
    next(error);
  }
};

export const createSupplierController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.createSupplier(req.body);
    return successResponse(res, data, "Tạo nhà cung cấp thành công", 201);
  } catch (error) {
    next(error);
  }
};

export const updateSupplierController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.updateSupplier(req.params.id, req.body);
    return successResponse(res, data, "Cập nhật nhà cung cấp thành công");
  } catch (error) {
    next(error);
  }
};

export const deleteSupplierController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.deleteSupplier(req.params.id);
    return successResponse(res, data, "Xóa nhà cung cấp thành công");
  } catch (error) {
    next(error);
  }
};

export const listStockMovementsController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.listStockMovements(req.query);
    return successResponse(res, data, "Lấy sổ biến động kho thành công");
  } catch (error) {
    next(error);
  }
};

export const exportStockMovementsController = async (req, res, next) => {
  try {
    const buf = await stockReceiptService.exportStockMovementsExcel(req.query);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="so-bien-dong-kho.xlsx"');
    return res.send(Buffer.from(buf));
  } catch (error) {
    next(error);
  }
};

export const adjustSkuStockManualController = async (req, res, next) => {
  try {
    const data = await stockReceiptService.adjustSkuStockManual(req.body, req.user, getReqMeta(req));
    return successResponse(res, data, "Điều chỉnh tồn kho thành công");
  } catch (error) {
    next(error);
  }
};
