import { successResponse } from "../../common/responses/index.js";
import * as outfitService from "./outfit.service.js";

export const listOutfitsController = async (req, res, next) => {
  try {
    const data = await outfitService.listOutfits(req.query);
    return successResponse(res, data, "Lấy danh sách bộ phối đồ thành công");
  } catch (error) {
    next(error);
  }
};

export const getOutfitByIdController = async (req, res, next) => {
  try {
    const data = await outfitService.getOutfitById(req.params.id);
    return successResponse(res, data, "Lấy chi tiết bộ phối đồ thành công");
  } catch (error) {
    next(error);
  }
};

export const createOutfitController = async (req, res, next) => {
  try {
    const data = await outfitService.createOutfit(req.body);
    return successResponse(res, data, "Tạo bộ phối đồ thành công", 201);
  } catch (error) {
    next(error);
  }
};

export const updateOutfitController = async (req, res, next) => {
  try {
    const data = await outfitService.updateOutfit(req.params.id, req.body);
    return successResponse(res, data, "Cập nhật bộ phối đồ thành công");
  } catch (error) {
    next(error);
  }
};

export const toggleOutfitStatusController = async (req, res, next) => {
  try {
    const data = await outfitService.toggleOutfitStatus(req.params.id);
    return successResponse(res, data, "Cập nhật trạng thái bộ phối đồ thành công");
  } catch (error) {
    next(error);
  }
};

export const deleteOutfitController = async (req, res, next) => {
  try {
    const data = await outfitService.deleteOutfit(req.params.id);
    return successResponse(res, data, "Xóa bộ phối đồ thành công");
  } catch (error) {
    next(error);
  }
};
