import * as sizeChartService from "./sizeChart.service.js";

const respondWithCharts = async (res, next, includeUsage) => {
  try {
    const data = await sizeChartService.listSizeCharts({ includeUsage });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const listSizeCharts = (_req, res, next) => respondWithCharts(res, next, false);
export const listAdminSizeCharts = (_req, res, next) => respondWithCharts(res, next, true);

export const getSizeChart = async (req, res, next) => {
  try {
    const data = await sizeChartService.getSizeChartByIdOrCode(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const upsertSizeChart = async (req, res, next) => {
  try {
    const data = await sizeChartService.upsertSizeChart(req.body);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const deleteSizeChart = async (req, res, next) => {
  try {
    await sizeChartService.deleteSizeChart(req.params.id);
    return res.status(200).json({ success: true, message: "Đã xóa bảng size" });
  } catch (error) {
    next(error);
  }
};
