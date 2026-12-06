import SizeChart from "../../../modules/sizeCharts/sizeChart.model.js";
import { upsertSizeChart } from "../../../modules/sizeCharts/sizeChart.service.js";
import { registerImportDefinition } from "../importFramework.service.js";

export const sizeChartImportDefinition = registerImportDefinition({
  key: "size-charts",
  title: "Import Bảng Size",
  permission: "product:create",
  sheets: [
    {
      name: "BangSize",
      required: true,
      columns: [
        { key: "ma_bang_size", label: "Mã bảng size", required: true, type: "string", width: 20, example: "VD-SIZE-NU", comment: "Mã duy nhất cho bảng size (VD: ATELIER-NU)" },
        { key: "ten", label: "Tên bảng size", required: false, type: "string", width: 30, example: "Bảng Size Nữ Chuẩn", comment: "Tên hiển thị trên modal hướng dẫn chọn size" },
        { key: "kich_co", label: "Kích cỡ", required: true, type: "string", width: 14, example: "M (38)", comment: "Tên size (XS, S, M, L, XL, FREE...)" },
        { key: "nguc", label: "Vòng ngực", required: false, type: "string", width: 16, example: "88 - 92", comment: "Số đo vòng ngực" },
        { key: "eo", label: "Vòng eo", required: false, type: "string", width: 16, example: "68 - 72", comment: "Số đo vòng eo" },
        { key: "mong", label: "Vòng mông", required: false, type: "string", width: 16, example: "94 - 98", comment: "Số đo vòng mông" },
        { key: "chieu_cao", label: "Chiều cao", required: false, type: "string", width: 16, example: "162 - 170", comment: "Chiều cao gợi ý" },
        { key: "don_vi", label: "Đơn vị", required: false, type: "string", width: 10, example: "cm", enumValues: ["cm", "inch"], comment: "Đơn vị đo (mặc định cm)" },
      ],
    },
  ],
  async validateCrossSheet(parsed, ctx) {
    const rows = parsed.BangSize || [];
    const seen = new Set();
    for (const r of rows) {
      const key = `${String(r.ma_bang_size).trim().toUpperCase()}::${String(r.kich_co).trim().toUpperCase()}`;
      if (seen.has(key)) {
        ctx.errors.push({
          sheet: "BangSize",
          row: r.__row,
          column: "kich_co",
          message: `Trùng kích cỡ "${r.kich_co}" trong bảng "${r.ma_bang_size}"`,
          suggestion: "Mỗi (ma_bang_size, kich_co) chỉ được có 1 dòng.",
        });
      }
      seen.add(key);
    }
  },
  async processRows(parsed, ctx) {
    const rows = parsed.BangSize || [];
    const grouped = new Map();
    for (const r of rows) {
      const code = String(r.ma_bang_size).trim().toUpperCase();
      if (!grouped.has(code)) {
        grouped.set(code, {
          code,
          name: r.ten || code,
          unit: r.don_vi || "cm",
          rows: [],
        });
      }
      const entry = grouped.get(code);
      if (r.ten && entry.name === code) entry.name = r.ten;
      entry.rows.push({
        size: String(r.kich_co).trim(),
        bust: String(r.nguc || ""),
        waist: String(r.eo || ""),
        hips: String(r.mong || ""),
        height: String(r.chieu_cao || ""),
      });
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const previewItems = [];

    for (const [code, payload] of grouped.entries()) {
      const exists = await SizeChart.findOne({ code }).lean();
      if (exists && !ctx.updateExisting) {
        skipped += 1;
        continue;
      }
      if (exists) updated += 1;
      else created += 1;
      previewItems.push({ code, name: payload.name, rowsCount: payload.rows.length, action: exists ? "update" : "create" });
      if (!ctx.dryRun) {
        await upsertSizeChart(payload);
      }
    }

    return { created, updated, skipped, previewItems };
  },
});
