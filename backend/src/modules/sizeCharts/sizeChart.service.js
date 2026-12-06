import SizeChart from "./sizeChart.model.js";
import { Product } from "../products/product.model.js";
import { AppError } from "../../common/exceptions/AppError.js";

export const DEFAULT_SIZE_CHARTS = [
  {
    code: "ATELIER-NU",
    name: "Bảng Size Chuẩn Nữ Atelier Vérité",
    unit: "cm",
    isDefault: true,
    rows: [
      { size: "XS (34)", bust: "80 - 84", waist: "60 - 64", hips: "86 - 90", height: "155 - 162" },
      { size: "S (36)", bust: "84 - 88", waist: "64 - 68", hips: "90 - 94", height: "158 - 165" },
      { size: "M (38)", bust: "88 - 92", waist: "68 - 72", hips: "94 - 98", height: "162 - 170" },
      { size: "L (40)", bust: "92 - 96", waist: "72 - 76", hips: "98 - 102", height: "165 - 175" },
      { size: "XL (42)", bust: "96 - 100", waist: "76 - 80", hips: "102 - 106", height: "168 - 178" },
    ],
  },
  {
    code: "ATELIER-NAM",
    name: "Bảng Size Chuẩn Nam Atelier Vérité",
    unit: "cm",
    isDefault: false,
    rows: [
      { size: "S (46)", bust: "90 - 94", waist: "74 - 78", hips: "90 - 94", height: "165 - 172" },
      { size: "M (48)", bust: "94 - 98", waist: "78 - 82", hips: "94 - 98", height: "170 - 177" },
      { size: "L (50)", bust: "98 - 102", waist: "82 - 86", hips: "98 - 102", height: "174 - 182" },
      { size: "XL (52)", bust: "102 - 106", waist: "86 - 90", hips: "102 - 106", height: "178 - 186" },
    ],
  },
  {
    code: "ATELIER-UNISEX",
    name: "Bảng Size Unisex / Oversized",
    unit: "cm",
    isDefault: false,
    rows: [
      { size: "S", bust: "88 - 94", waist: "70 - 76", hips: "90 - 96", height: "160 - 170" },
      { size: "M", bust: "94 - 100", waist: "76 - 82", hips: "96 - 102", height: "168 - 176" },
      { size: "L", bust: "100 - 106", waist: "82 - 88", hips: "102 - 108", height: "174 - 183" },
      { size: "FREE", bust: "80 - 106", waist: "60 - 88", hips: "86 - 108", height: "155 - 185" },
    ],
  },
];

export async function ensureDefaultSizeCharts() {
  const count = await SizeChart.countDocuments();
  if (count === 0) {
    await SizeChart.insertMany(DEFAULT_SIZE_CHARTS);
  }
}

export async function listSizeCharts({ includeUsage = false } = {}) {
  await ensureDefaultSizeCharts();
  const charts = await SizeChart.find().sort({ isDefault: -1, createdAt: 1 }).lean();
  if (!includeUsage || !charts.length) return charts;
  const used = await Product.distinct("sizeChartId", { sizeChartId: { $in: charts.map(({ _id }) => _id) } });
  const usedIds = new Set(used.map(String));
  return charts.map((chart) => ({ ...chart, inUse: usedIds.has(String(chart._id)) }));
}

export async function getSizeChartByIdOrCode(idOrCode) {
  await ensureDefaultSizeCharts();
  if (!idOrCode) {
    return SizeChart.findOne({ isDefault: true }).lean() || SizeChart.findOne().lean();
  }
  const byCode = await SizeChart.findOne({ code: String(idOrCode).trim().toUpperCase() }).lean();
  if (byCode) return byCode;
  if (/^[0-9a-fA-F]{24}$/.test(String(idOrCode))) {
    const byId = await SizeChart.findById(idOrCode).lean();
    if (byId) return byId;
  }
  return SizeChart.findOne({ isDefault: true }).lean();
}

export async function upsertSizeChart(payload) {
  const code = String(payload?.code || "").trim().toUpperCase();
  const name = String(payload?.name || "").trim();
  if (!code || !name) throw new AppError("Mã và tên bảng size là bắt buộc", 400);
  const unit = String(payload?.unit || "cm").trim() || "cm";
  const rows = Array.isArray(payload?.rows) ? payload.rows : [];
  const doc = await SizeChart.findOneAndUpdate(
    { code },
    {
      $set: {
        code,
        name,
        unit,
        rows,
        ...(payload.isDefault !== undefined ? { isDefault: Boolean(payload.isDefault) } : {}),
        ...(payload.isDemo !== undefined ? { isDemo: Boolean(payload.isDemo) } : {}),
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true }
  ).lean();
  return doc;
}

export async function deleteSizeChart(id) {
  if (await Product.exists({ sizeChartId: id })) {
    throw new AppError("Bảng size đang được sản phẩm sử dụng. Hãy đổi hoặc bỏ bảng size trên sản phẩm trước khi xóa.", 409);
  }
  const deleted = await SizeChart.findByIdAndDelete(id).lean();
  if (!deleted) throw new AppError("Không tìm thấy bảng size", 404);
  return deleted;
}
