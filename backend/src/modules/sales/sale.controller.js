import saleService from "./sale.service.js";
import { successResponse } from "../../common/responses/index.js";

export const getActiveSale = async (req, res, next) => {
  try {
    const data = await saleService.getActiveSale();
    return successResponse(
      res,
      data,
      "Lấy chương trình sale đang diễn ra thành công"
    );
  } catch (error) {
    next(error);
  }
};

export const getSaleCatalog = async (_req, res, next) => {
  try {
    return successResponse(res, await saleService.getActiveSale(new Date(), { catalog: true }));
  } catch (error) {
    next(error);
  }
};

export const listAdminSales = async (req, res, next) => {
  try {
    const data = await saleService.listAdminSales(req.query);
    return successResponse(
      res,
      data,
      "Lấy danh sách chương trình sale thành công"
    );
  } catch (error) {
    next(error);
  }
};

export const getAdminSaleById = async (req, res, next) => {
  try {
    const data = await saleService.getAdminSaleById(req.params.id);
    return successResponse(
      res,
      data,
      "Lấy chi tiết chương trình sale thành công"
    );
  } catch (error) {
    next(error);
  }
};

export const createSale = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const data = await saleService.createSale(userId, req.body);
    return successResponse(res, data, "Tạo chương trình sale thành công", 201);
  } catch (error) {
    next(error);
  }
};

export const updateSale = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const data = await saleService.updateSale(userId, req.params.id, req.body);
    return successResponse(
      res,
      data,
      "Cập nhật chương trình sale thành công"
    );
  } catch (error) {
    next(error);
  }
};

export const disableSale = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const data = await saleService.disableSale(userId, req.params.id);
    return successResponse(res, data, "Đã tắt chương trình sale thành công");
  } catch (error) {
    next(error);
  }
};

export const deleteSale = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const data = await saleService.deleteSale(userId, req.params.id);
    return successResponse(
      res,
      data,
      "Đã xóa chương trình sale thành công"
    );
  } catch (error) {
    next(error);
  }
};
