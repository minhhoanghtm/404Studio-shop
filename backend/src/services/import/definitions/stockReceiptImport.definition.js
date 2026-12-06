import Supplier from "../../../modules/inventory/supplier.model.js";
import StockReceipt from "../../../modules/inventory/stockReceipt.model.js";
import {
  computeWeightedAverageCost,
  createManualStockReceipt,
  findVariantAndSizeBySku,
  generateReceiptCode,
} from "../../../modules/inventory/stockReceipt.service.js";
import { normalizeSkuValue } from "../../../modules/products/sku.helper.js";
import { isStockReceiptsFeatureEnabled } from "../../../modules/inventory/inventory.constants.js";
import { registerImportDefinition } from "../importFramework.service.js";

const MAX_FUTURE_DAYS = 1;

export const stockReceiptImportDefinition = {
  key: "stock-receipts",
  title: "Nhập hàng bằng Excel",
  permission: "inventory:import",
  maxRows: 1000,
  sheets: [
    {
      name: "PhieuNhap",
      required: true,
      columns: [
        {
          key: "ma_phieu",
          label: "Mã phiếu",
          type: "string",
          required: false,
          width: 20,
          example: "VD-PN-20261206-001",
          comment: "Để trống hệ thống tự sinh PN-yyyymmdd-xxx. Nếu nhập sẵn, mã phải chưa tồn tại.",
        },
        {
          key: "ma_ncc",
          label: "Mã NCC",
          type: "string",
          required: false,
          width: 18,
          example: "NCC-LUA",
          comment: "Mã nhà cung cấp (tùy chọn). Nếu chưa có sẽ tự tạo khi xác nhận.",
        },
        {
          key: "ten_ncc",
          label: "Tên nhà cung cấp",
          type: "string",
          required: true,
          width: 32,
          example: "Xưởng Lụa Bảo Lộc",
          comment: "Bắt buộc. Nếu nhà cung cấp chưa tồn tại, hệ thống sẽ tạo mới.",
        },
        {
          key: "ngay_nhap",
          label: "Ngày nhập",
          type: "date",
          required: true,
          width: 22,
          example: "06/12/2026 09:00",
          comment: "Định dạng dd/mm/yyyy hh:mm.",
        },
        {
          key: "ghi_chu",
          label: "Ghi chú",
          type: "text",
          required: false,
          width: 34,
          example: "Lô hàng đầu mùa",
          comment: "Ghi chú chung cho phiếu nhập.",
        },
      ],
    },
    {
      name: "ChiTiet",
      required: true,
      columns: [
        {
          key: "ma_phieu",
          label: "Mã phiếu",
          type: "string",
          required: false,
          width: 20,
          example: "VD-PN-20261206-001",
          comment: "Khớp với ma_phieu ở sheet PhieuNhap (có thể bỏ trống nếu file chỉ có 1 phiếu).",
        },
        {
          key: "sku",
          label: "Mã SKU",
          type: "string",
          required: true,
          width: 24,
          example: "ASML-TRANG-M",
          comment: "Mã SKU biến thể size (tự động trim + viết hoa).",
        },
        {
          key: "so_luong",
          label: "Số lượng",
          type: "integer",
          required: true,
          min: 1,
          width: 14,
          example: 10,
          comment: "Số nguyên dương >= 1.",
        },
        {
          key: "gia_von",
          label: "Giá vốn (VNĐ)",
          type: "number",
          required: true,
          min: 0,
          width: 18,
          example: 450000,
          comment: "Đơn giá nhập >= 0 (VNĐ).",
        },
        {
          key: "ghi_chu_dong",
          label: "Ghi chú dòng",
          type: "text",
          required: false,
          width: 28,
          example: "Kiểm đủ tem mác",
          comment: "Ghi chú riêng cho dòng hàng.",
        },
      ],
    },
  ],

  async validateCrossSheet(parsed, ctx) {
    if (!isStockReceiptsFeatureEnabled()) {
      ctx.errors.push({
        sheet: "PhieuNhap",
        row: 1,
        column: "",
        message: "Chức năng nhập hàng (FEATURE_STOCK_RECEIPTS) hiện đang tắt",
        suggestion: "Bật FEATURE_STOCK_RECEIPTS=true để sử dụng.",
      });
      return;
    }

    if (ctx.confirmImmediately) {
      const perms = ctx.user?.permissions || [];
      if (ctx.user?.role !== "admin" && !perms.includes("inventory:confirm")) {
        ctx.errors.push({
          sheet: "PhieuNhap",
          row: 1,
          column: "",
          message: "Bạn không có quyền inventory:confirm để chọn 'Nhập và cộng kho ngay'",
          suggestion: "Bỏ chọn 'Nhập và cộng kho ngay' để tạo phiếu nháp.",
        });
        return;
      }
    }

    const headers = parsed.PhieuNhap || [];
    const details = parsed.ChiTiet || [];

    if (headers.length === 0) {
      ctx.errors.push({
        sheet: "PhieuNhap",
        row: 2,
        column: "ten_ncc",
        message: "Sheet PhieuNhap phải có ít nhất 1 phiếu",
        suggestion: "Điền thông tin phiếu nhập ở dòng 2.",
      });
      return;
    }
    if (details.length === 0) {
      ctx.errors.push({
        sheet: "ChiTiet",
        row: 2,
        column: "sku",
        message: "Sheet ChiTiet phải có ít nhất 1 dòng hàng",
        suggestion: "Nhập ít nhất 1 dòng SKU, số lượng và giá vốn.",
      });
      return;
    }

    const receiptMap = new Map();
    const maxFutureMs = Date.now() + MAX_FUTURE_DAYS * 24 * 60 * 60 * 1000;

    for (let i = 0; i < headers.length; i += 1) {
      const h = headers[i];
      const codeKey = normalizeSkuValue(h.ma_phieu) || (headers.length === 1 ? "__SINGLE__" : `ROW_${h.__row}`);
      if (receiptMap.has(codeKey)) {
        ctx.errors.push({
          sheet: "PhieuNhap",
          row: h.__row,
          column: "ma_phieu",
          message: `Trùng mã phiếu "${codeKey}" trong sheet PhieuNhap`,
          suggestion: "Mỗi phiếu chỉ khai báo 1 dòng trong PhieuNhap.",
        });
        continue;
      }

      if (h.ma_phieu) {
        const exists = await StockReceipt.exists({ receiptCode: normalizeSkuValue(h.ma_phieu) });
        if (exists) {
          ctx.errors.push({
            sheet: "PhieuNhap",
            row: h.__row,
            column: "ma_phieu",
            message: `Mã phiếu "${normalizeSkuValue(h.ma_phieu)}" đã tồn tại trong hệ thống (chặn nhập lại)`,
            suggestion: "Đổi mã phiếu mới hoặc để trống để hệ thống tự sinh.",
          });
        }
      }

      if (h.ngay_nhap instanceof Date && h.ngay_nhap.getTime() > maxFutureMs) {
        ctx.warnings.push({
          sheet: "PhieuNhap",
          row: h.__row,
          column: "ngay_nhap",
          message: `Ngày nhập (${h.ngay_nhap.toLocaleDateString("vi-VN")}) ở tương lai xa hơn 1 ngày.`,
        });
      }

      const supCode = normalizeSkuValue(h.ma_ncc);
      const supName = String(h.ten_ncc || "").trim();
      let existingSupplier = null;
      if (supCode) {
        existingSupplier = await Supplier.findOne({ code: supCode }).lean();
      } else if (supName) {
        existingSupplier = await Supplier.findOne({ name: supName }).lean();
      }
      if (!existingSupplier && supName) {
        ctx.warnings.push({
          sheet: "PhieuNhap",
          row: h.__row,
          column: "ten_ncc",
          message: `Nhà cung cấp "${supName}" chưa có — sẽ tự tạo mới khi xác nhận.`,
        });
      }

      receiptMap.set(codeKey, {
        header: h,
        receiptCode: normalizeSkuValue(h.ma_phieu) || "",
        supplierId: existingSupplier?._id || null,
        supplierCode: existingSupplier?.code || supCode,
        supplierName: existingSupplier?.name || supName,
        items: [],
        seenSkus: new Set(),
      });
    }

    const singleGroup = headers.length === 1 ? receiptMap.values().next().value : null;

    for (const d of details) {
      const detailCode = normalizeSkuValue(d.ma_phieu);
      const group = detailCode ? receiptMap.get(detailCode) : singleGroup;
      if (!group) {
        ctx.errors.push({
          sheet: "ChiTiet",
          row: d.__row,
          column: "ma_phieu",
          message: `Không tìm thấy phiếu "${detailCode || "(trống)"}" tương ứng trong sheet PhieuNhap`,
          suggestion: "Kiểm tra lại cột ma_phieu giữa 2 sheet.",
        });
        continue;
      }

      const sku = normalizeSkuValue(d.sku);
      if (!sku) {
        ctx.errors.push({
          sheet: "ChiTiet",
          row: d.__row,
          column: "sku",
          message: "Thiếu mã SKU",
          suggestion: "Nhập mã SKU hợp lệ.",
        });
        continue;
      }

      if (group.seenSkus.has(sku)) {
        ctx.errors.push({
          sheet: "ChiTiet",
          row: d.__row,
          column: "sku",
          message: `Trùng SKU "${sku}" trong cùng phiếu nhập`,
          suggestion: "Gộp số lượng vào 1 dòng duy nhất cho mỗi SKU trong 1 phiếu.",
        });
        continue;
      }
      group.seenSkus.add(sku);

      const resolved = await findVariantAndSizeBySku(sku);
      if (!resolved) {
        ctx.errors.push({
          sheet: "ChiTiet",
          row: d.__row,
          column: "sku",
          message: `SKU "${sku}" không tồn tại trong hệ thống`,
          suggestion: "Kiểm tra lại mã SKU hoặc tạo biến thể sản phẩm trước khi nhập hàng.",
        });
        continue;
      }

      const qty = Number(d.so_luong);
      const unitCost = Number(d.gia_von);
      if (!Number.isInteger(qty) || qty < 1 || !Number.isFinite(unitCost) || unitCost < 0) {
        continue; // Already caught by per-cell validation
      }

      group.items.push({
        sku,
        quantity: qty,
        unitCost,
        note: String(d.ghi_chu_dong || "").trim(),
        resolved,
      });
    }

    for (const group of receiptMap.values()) {
      if (group.items.length === 0) {
        ctx.errors.push({
          sheet: "PhieuNhap",
          row: group.header.__row,
          column: "ma_phieu",
          message: `Phiếu "${group.receiptCode || group.header.__row}" không có dòng chi tiết hợp lệ nào`,
          suggestion: "Thêm ít nhất 1 dòng ở sheet ChiTiet.",
        });
      }
    }

    ctx.receiptGroups = Array.from(receiptMap.values());
  },

  async processRows(_parsed, ctx) {
    const groups = ctx.receiptGroups || [];
    const diffs = [];
    const previewItems = [];
    let created = 0;

    for (const group of groups) {
      const code = group.receiptCode || (await generateReceiptCode(group.header.ngay_nhap || new Date()));

      for (const it of group.items) {
        const curStock = it.resolved.currentStock;
        const curCost = it.resolved.currentCost;
        const nextStock = curStock + it.quantity;
        const nextCost = computeWeightedAverageCost(curStock, curCost, it.quantity, it.unitCost);

        diffs.push({
          code: it.sku,
          name: `${it.resolved.product?.name || ""} / ${it.resolved.variant?.colorName || it.resolved.variant?.color || ""} / ${it.resolved.size}`,
          changes: [
            { field: "Tồn kho", old: curStock, new: nextStock },
            { field: "Giá vốn", old: curCost, new: nextCost },
          ],
        });
      }

      if (ctx.dryRun) {
        previewItems.push({
          receiptCode: code,
          supplierName: group.supplierName,
          itemCount: group.items.length,
          totalQuantity: group.items.reduce((s, x) => s + x.quantity, 0),
        });
        created += 1;
        continue;
      }

      const res = await createManualStockReceipt(
        {
          receiptCode: code,
          supplierId: group.supplierId,
          supplierCode: group.supplierCode,
          supplierName: group.supplierName,
          importDate: group.header.ngay_nhap || new Date(),
          note: group.header.ghi_chu || "",
          items: group.items.map((x) => ({ sku: x.sku, quantity: x.quantity, unitCost: x.unitCost, note: x.note })),
          confirmImmediately: Boolean(ctx.confirmImmediately),
        },
        ctx.user
      );

      previewItems.push({
        receiptId: String(res.receipt._id),
        receiptCode: res.receipt.receiptCode,
        status: res.receipt.status,
      });
      created += 1;
    }

    return {
      created,
      updated: 0,
      skipped: 0,
      diffs,
      previewItems,
    };
  },
};

registerImportDefinition(stockReceiptImportDefinition);
export default stockReceiptImportDefinition;
