import crypto from "node:crypto";
import ExcelJS from "exceljs";
import Category from "../../../modules/categories/category.model.js";
import SizeChart from "../../../modules/sizeCharts/sizeChart.model.js";
import { upsertSizeChart } from "../../../modules/sizeCharts/sizeChart.service.js";
import { Product, ProductVariant, recomputeProductAggregates } from "../../../modules/products/product.model.js";
import { normalizeVariantColorKey, slugifyProductName } from "../../../modules/products/productAdminForm.service.js";
import { toNoAccent } from "../../../common/utils/removeAccents.js";
import getRedisConnection from "../../../configs/redis.js";
import {
  generateTemplateWorkbookBuffer,
  parseBooleanCell,
  parseVietnameseDate,
  registerImportDefinition,
} from "../importFramework.service.js";
import { downloadSafeImage, neutralizeFormula, processImportedImageBuffer } from "../importSecurity.js";

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MAX_PRODUCTS_PER_FILE = 300;

const COLOR_HEX_MAP = new Map([
  ["trang", "#FAF8F3"],
  ["trang nga", "#FAF8F3"],
  ["ivory", "#FAF8F3"],
  ["den", "#1A1A17"],
  ["den tuyen", "#1A1A17"],
  ["noir", "#1A1A17"],
  ["xanh", "#2563EB"],
  ["xanh duong", "#2563EB"],
  ["xanh navy", "#1B263B"],
  ["navy", "#1B263B"],
  ["xanh reu", "#3B4D3B"],
  ["reu", "#3B4D3B"],
  ["be", "#D9CEB8"],
  ["beige", "#D9CEB8"],
  ["kem", "#EFE7D6"],
  ["champagne", "#EFE7D6"],
  ["nau", "#8B5A2B"],
  ["nau dat", "#8B5A2B"],
  ["camel", "#8B5A2B"],
  ["xam", "#6B7280"],
  ["xam tro", "#6B7280"],
  ["anthracite", "#4B4E53"],
  ["do", "#8B1E2B"],
  ["do ruou", "#7F1D1D"],
  ["bordeaux", "#7F1D1D"],
  ["hong", "#E5A9B4"],
  ["vang", "#D4AF37"],
  ["tim", "#6D4C7D"],
  ["tieu chuan", "#1E1E24"],
]);

function inferColorHex(colorName) {
  const norm = toNoAccent(String(colorName || ""))
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (COLOR_HEX_MAP.has(norm)) return COLOR_HEX_MAP.get(norm);
  for (const [k, hex] of COLOR_HEX_MAP.entries()) {
    if (norm.includes(k)) return hex;
  }
  return null;
}

function parseMultiLinesOrPipe(val) {
  return String(val || "")
    .split(/\r?\n|\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function toSkuToken(val, fallback = "VAR") {
  const clean = toNoAccent(String(val || ""))
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || fallback;
}

function fmtViDate(d) {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}/${dt.getFullYear()} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

/**
 * Parse `bien_the` cell (1 line per variant):
 *   Full format: `Màu (#Hex) ; Đơn giá ; Trạng thái ; Size1:Tồn1:SKU1, Size2:Tồn2:SKU2 ; ảnh1 | ảnh2 [; gia_sale | bat_dau | ket_thuc]`
 *   Shorthand (no `;`): `S:10, M:20` or `FREE:15` -> single default variant "Tiêu chuẩn"
 */
export function parseVariantsCell(rawValue, productCode, productPrice) {
  const raw = String(rawValue || "").trim();
  if (!raw) return { variants: [], errors: [], warnings: [] };

  const lines = raw
    .split(/\r?\n|\|\|/)
    .map((l) => l.trim())
    .filter(Boolean);

  const variants = [];
  const errors = [];
  const warnings = [];
  const seenColorKeys = new Set();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const parts = line.split(";").map((p) => p.trim());

    let colorName = "Tiêu chuẩn";
    let colorHexRaw = "";
    let donGiaRaw = "";
    let statusRaw = "Bật";
    let sizesRaw = "";
    let imagesRaw = "";
    let saleRaw = "";

    if (parts.length === 1) {
      // Shorthand: "S:10, M:20" or "FREE:15"
      sizesRaw = parts[0];
    } else {
      const colorPart = parts[0] || "Tiêu chuẩn";
      const hexMatch = colorPart.match(/^(.*?)\s*\((#[0-9a-fA-F]{3,6})\)\s*$/);
      if (hexMatch) {
        colorName = hexMatch[1].trim() || "Tiêu chuẩn";
        colorHexRaw = hexMatch[2].trim();
      } else {
        colorName = colorPart.trim() || "Tiêu chuẩn";
      }
      donGiaRaw = parts[1] ?? "";
      statusRaw = parts[2] ?? "Bật";
      sizesRaw = parts[3] ?? "";
      imagesRaw = parts[4] ?? "";
      saleRaw = parts[5] ?? "";
    }

    const colorKey = normalizeVariantColorKey(colorName) || "tieuchuan";
    const importColorCode = toSkuToken(colorName, "TIEU_CHUAN");
    if (seenColorKeys.has(colorKey)) {
      errors.push({ column: "bien_the", message: `Trùng màu "${colorName}" trong ô bien_the`, suggestion: "Mỗi màu chỉ khai báo 1 dòng." });
      continue;
    }
    seenColorKeys.add(colorKey);

    let colorHex = colorHexRaw;
    if (colorHex && !HEX_RE.test(colorHex)) {
      errors.push({ column: "bien_the", message: `Mã hex "${colorHex}" của màu "${colorName}" không hợp lệ`, suggestion: "Dùng dạng #RRGGBB (VD: #FAF8F3)." });
    } else if (!colorHex) {
      const inferred = inferColorHex(colorName);
      if (inferred) {
        colorHex = inferred;
      } else {
        colorHex = "#1E1E24";
        warnings.push({ column: "bien_the", message: `Không tự suy được ma_hex cho màu "${colorName}", tạm dùng màu mặc định.` });
      }
    }

    let donGia = productPrice;
    if (donGiaRaw !== "") {
      const num = Number(donGiaRaw.replace(/,/g, ""));
      if (!Number.isFinite(num) || num < 0) {
        errors.push({ column: "bien_the", message: `Đơn giá "${donGiaRaw}" của màu "${colorName}" không hợp lệ`, suggestion: "Nhập số >= 0 hoặc để trống." });
      } else {
        donGia = num;
      }
    }

    const isActive = statusRaw === "" ? true : parseBooleanCell(statusRaw, null);
    if (isActive === null) {
      errors.push({ column: "bien_the", message: `Trạng thái "${statusRaw}" của màu "${colorName}" không hợp lệ`, suggestion: "Dùng Bật/Tắt, Có/Không, 1/0." });
    }

    const sizeEntries = sizesRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (sizeEntries.length === 0) {
      errors.push({ column: "bien_the", message: `Mẫu "${colorName}" chưa có thông tin size:tồn_kho`, suggestion: "VD: S:10, M:20 hoặc FREE:15." });
    }

    const sizes = [];
    const seenSizes = new Set();
    for (const entry of sizeEntries) {
      const segs = entry.split(":").map((x) => x.trim());
      const sz = (segs[0] || "FREE").toUpperCase();
      const stockNum = Number(segs[1]);
      if (!sz || !Number.isInteger(stockNum) || stockNum < 0) {
        errors.push({ column: "bien_the", message: `Size/tồn kho "${entry}" của màu "${colorName}" không hợp lệ`, suggestion: "Định dạng đúng: SIZE:SỐ_NGUYÊN (VD: M:10 hoặc FREE:15)." });
        continue;
      }
      if (seenSizes.has(sz)) {
        errors.push({ column: "bien_the", message: `Trùng size "${sz}" trong mẫu "${colorName}"`, suggestion: "Mỗi (màu, size) chỉ khai báo 1 lần." });
        continue;
      }
      seenSizes.add(sz);
      const sku = segs[2]
        ? segs[2].toUpperCase()
        : `${toSkuToken(productCode)}-${importColorCode}-${toSkuToken(sz)}`;
      sizes.push({ size: sz, stock: stockNum, sku, is_active: true });
    }

    let salePrice = null;
    let saleStartAt = null;
    let saleEndAt = null;
    if (saleRaw) {
      const saleSegs = saleRaw.split("|").map((x) => x.trim());
      if (saleSegs[0]) {
        const spNum = Number(saleSegs[0].replace(/,/g, ""));
        if (!Number.isFinite(spNum) || spNum <= 0 || spNum >= donGia) {
          errors.push({ column: "bien_the", message: `Giá sale "${saleSegs[0]}" của màu "${colorName}" phải > 0 và < đơn giá (${donGia})`, suggestion: "Kiểm tra lại gia_sale." });
        } else {
          salePrice = spNum;
        }
      }
      if (saleSegs[1]) {
        saleStartAt = parseVietnameseDate(saleSegs[1]);
        if (!saleStartAt) errors.push({ column: "bien_the", message: `Ngày bắt đầu sale "${saleSegs[1]}" sai định dạng dd/mm/yyyy hh:mm` });
      }
      if (saleSegs[2]) {
        saleEndAt = parseVietnameseDate(saleSegs[2]);
        if (!saleEndAt) errors.push({ column: "bien_the", message: `Ngày kết thúc sale "${saleSegs[2]}" sai định dạng dd/mm/yyyy hh:mm` });
      }
      if (saleStartAt && saleEndAt && saleEndAt <= saleStartAt) {
        errors.push({ column: "bien_the", message: `sale_ket_thuc phải sau sale_bat_dau cho màu "${colorName}"` });
      }
    }

    const imageRefs = parseMultiLinesOrPipe(imagesRaw);
    variants.push({
      colorName,
      colorHex,
      colorKey,
      importColorCode,
      isDefault: i === 0 && colorKey === "tieuchuan" ? true : i === 0,
      is_active: isActive !== false,
      position: i,
      price: donGia,
      salePrice,
      saleStartAt,
      saleEndAt,
      sizes,
      imageRefs,
    });
  }

  return { variants, errors, warnings };
}

/**
 * Format a product's variants into the 1-row `bien_the` string for lossless round-trip export.
 */
export function formatVariantsForOneRowCell(variants = []) {
  if (!Array.isArray(variants) || variants.length === 0) return "";
  return variants
    .map((v) => {
      const colorName = v.colorName || v.color || "Tiêu chuẩn";
      const hex = v.colorHex || v.color_code || "";
      const colorLabel = hex ? `${colorName} (${hex})` : colorName;
      const priceStr = v.price != null ? String(Number(v.price)) : "";
      const statusStr = v.is_active === false ? "Tắt" : "Bật";
      const sizeStr = Array.isArray(v.sizes) && v.sizes.length > 0
        ? v.sizes.map((s) => `${s.size}:${Number(s.stock ?? 0)}${s.sku ? `:${s.sku}` : ""}`).join(", ")
        : `${v.size || "FREE"}:${Number(v.stock ?? 0)}${v.sku ? `:${v.sku}` : ""}`;
      const imgs = Array.isArray(v.images) && v.images.length > 0
        ? v.images.map((im) => (typeof im === "string" ? im : im.url)).filter(Boolean)
        : v.image_url ? [v.image_url] : [];
      const imgStr = imgs.join(" | ");
      const base = `${colorLabel} ; ${priceStr} ; ${statusStr} ; ${sizeStr} ; ${imgStr}`;
      if (v.salePrice != null && Number(v.salePrice) > 0) {
        return `${base} ; ${v.salePrice} | ${fmtViDate(v.saleStartAt)} | ${fmtViDate(v.saleEndAt)}`;
      }
      return base;
    })
    .join("\n");
}

async function resolveImageAsset(ref, ctx, sheetName, rowNum, colName, label) {
  const raw = String(ref || "").trim();
  if (!raw) throw new Error("Thiếu đường dẫn ảnh");
  if (/^https?:\/\//i.test(raw)) {
    const buf = await downloadSafeImage(raw);
    const hash = crypto.createHash("sha1").update(buf).digest("hex");
    if (ctx.reusedImageByHash?.has(hash)) return { ...ctx.reusedImageByHash.get(hash), alt: label };
    const processed = await processImportedImageBuffer(buf);
    if (processed.lowRes) {
      ctx.warnings.push({
        sheet: sheetName,
        row: rowNum,
        column: colName,
        message: `Ảnh "${raw}" độ phân giải thấp, đã bật chế độ hiển thị contain.`,
      });
    }
    return { ...processed, alt: label };
  }
  const key = raw.replace(/\\/g, "/").toLowerCase();
  const baseKey = key.split("/").pop();
  const zipBuf = ctx.zipImages?.get(key) || ctx.zipImages?.get(baseKey);
  if (!zipBuf) {
    throw new Error(`Không tìm thấy ảnh "${raw}" trong file ZIP đính kèm`);
  }
  const hash = crypto.createHash("sha1").update(zipBuf).digest("hex");
  if (ctx.reusedImageByHash?.has(hash)) return { ...ctx.reusedImageByHash.get(hash), alt: label };
  const processed = await processImportedImageBuffer(zipBuf);
  if (processed.lowRes) {
    ctx.warnings.push({
      sheet: sheetName,
      row: rowNum,
      column: colName,
      message: `Ảnh "${raw}" độ phân giải thấp, đã bật chế độ hiển thị contain.`,
    });
  }
  return { ...processed, alt: label };
}

export const productImportDefinition = registerImportDefinition({
  key: "products",
  title: "Import Sản Phẩm Chuẩn Form Admin (1 Dòng / 1 Sản Phẩm)",
  permission: "product:create",
  maxRows: 5000,
  sheets: [
    {
      name: "SanPham",
      required: true,
      columns: [
        { key: "ma_san_pham", label: "Mã sản phẩm", required: true, type: "string", width: 18, example: "VD-SP-01", comment: "Mã duy nhất của sản phẩm (1 dòng = 1 sản phẩm, tối đa 300 SP/file)" },
        { key: "ten", label: "Tên sản phẩm", required: true, type: "string", width: 32, example: "VD Áo Thun Basic Cotton" },
        { key: "danh_muc", label: "Danh mục", required: true, type: "string", width: 20, example: "ao-nu", refFormula: "DanhMuc!$A$2:$A$200", comment: "Slug hoặc tên danh mục đang có trong DB" },
        { key: "gioi_tinh", label: "Giới tính", required: false, type: "string", width: 12, enumValues: ["Nam", "Nữ", "Unisex"], example: "Unisex" },
        { key: "thuong_hieu", label: "Thương hiệu", required: false, type: "string", width: 18, example: "ATELIER VÉRITÉ" },
        { key: "gia_niem_yet", label: "Giá niêm yết", required: false, type: "number", min: 0, width: 16, numberFormat: "#,##0", example: 950000 },
        { key: "gia_ban", label: "Giá bán", required: true, type: "number", min: 0, width: 16, numberFormat: "#,##0", example: 790000 },
        { key: "can_nang_kg", label: "Cân nặng (kg)", required: false, type: "number", min: 0, width: 14, example: 0.35 },
        { key: "dang_mo_ban", label: "Đang mở bán", required: false, type: "string", width: 14, example: "Có", comment: "Có/Không, x/trống, TRUE/FALSE, 1/0" },
        { key: "noi_bat", label: "Sản phẩm tiêu biểu", required: false, type: "string", width: 16, example: "Không", comment: "Có/Không, x/trống, TRUE/FALSE, 1/0" },
        { key: "mo_ta_chi_tiet", label: "Mô tả chi tiết", required: false, type: "text", width: 38, example: "Thiết kế phom suông chuẩn Atelier." },
        { key: "anh_san_pham", label: "Ảnh chính & Thư viện", required: false, type: "text", width: 42, example: "vd-1.jpg | vd-2.jpg | vd-3.jpg", comment: "Gộp tất cả ảnh sản phẩm vào 1 ô, ngăn bằng | hoặc xuống dòng (Alt+Enter). Ảnh đầu tiên là Ảnh chính." },
        { key: "ma_bang_size", label: "Mã bảng size", required: false, type: "string", width: 18, example: "ATELIER-NU", refFormula: "DanhMuc!$B$2:$B$200" },
        { key: "xuat_xu", label: "Xuất xứ", required: false, type: "text", width: 18, example: "Việt Nam" },
        { key: "chat_lieu_chinh", label: "Chất liệu chính", required: false, type: "text", width: 22, example: "Cotton Supima 240gsm" },
        { key: "thanh_phan", label: "Thành phần", required: false, type: "text", width: 24, example: "100% Cotton" },
        { key: "mo_ta_phom_dang", label: "Mô tả phom dáng", required: false, type: "text", width: 26, example: "Regular Fit tôn vai" },
        { key: "chi_tiet_che_tac", label: "Chi tiết chế tác", required: false, type: "text", width: 32, example: "Bo cổ dệt gân|Đường may giấu chỉ", comment: "Mỗi ý 1 dòng (Alt+Enter) hoặc ngăn bằng |" },
        { key: "huong_dan_bao_quan", label: "Hướng dẫn bảo quản", required: false, type: "text", width: 32, example: "Giặt nhẹ 30°C|Phơi bóng râm", comment: "Mỗi ý 1 dòng (Alt+Enter) hoặc ngăn bằng |" },
        { key: "goi_y_chon_size_doi_tra", label: "Gợi ý size / đổi trả", required: false, type: "text", width: 30, example: "Đổi size miễn phí trong 07 ngày" },
        { key: "chinh_sach_doi_tra", label: "Chính sách đổi trả riêng", required: false, type: "text", width: 30, example: "Đổi trả trong 07 ngày nếu còn tem mác" },
        { key: "tags", label: "Tags", required: false, type: "string", width: 22, example: "basic|cotton" },
        { key: "bien_the", label: "Biến thể (Màu, Size, Tồn, Giá, Ảnh)", required: false, type: "text", width: 64, example: "Trắng (#FAF8F3) ; 790000 ; Bật ; M:20:VD-TRANG-M, L:15:VD-TRANG-L ; vd-1.jpg | vd-2.jpg\nXanh Navy (#1B263B) ; 850000 ; Bật ; M:10:VD-XANH-M ; vd-3.jpg", comment: "Mỗi dòng (Alt+Enter) là 1 mẫu màu: Màu (#Hex) ; Đơn giá ; Trạng thái ; Size:Tồn:SKU, ... ; ảnh1 | ảnh2. Sản phẩm 1 mẫu có thể ghi gọn: S:10, M:20" },
        { key: "tong_ton_kho", label: "Tổng tồn kho (chỉ đọc)", required: false, type: "string", width: 16, example: "", comment: "Tự động tính từ các biến thể khi Xuất Excel, không cần nhập khi Import." },
      ],
    },
    {
      name: "BangSize",
      required: false,
      columns: [
        { key: "ma_bang_size", label: "Mã bảng size", required: true, type: "string", width: 18, example: "VD-SIZE" },
        { key: "kich_co", label: "Kích cỡ", required: true, type: "string", width: 12, example: "M" },
        { key: "nguc", label: "Ngực", required: false, type: "string", width: 14, example: "88 - 92" },
        { key: "eo", label: "Eo", required: false, type: "string", width: 14, example: "68 - 72" },
        { key: "mong", label: "Mông", required: false, type: "string", width: 14, example: "94 - 98" },
        { key: "chieu_cao", label: "Chiều cao", required: false, type: "string", width: 14, example: "162 - 170" },
        { key: "don_vi", label: "Đơn vị", required: false, type: "string", width: 10, enumValues: ["cm", "inch"], example: "cm" },
      ],
    },
  ],

  async validateCrossSheet(parsed, ctx) {
    const spRows = parsed.SanPham || [];
    const bsRows = parsed.BangSize || [];

    const codes = spRows.map((r) => String(r.ma_san_pham || "").trim().toUpperCase()).filter(Boolean);
    const existingProducts = codes.length
      ? await Product.find({ code: { $in: codes } }).select("_id code old_price new_price").lean()
      : [];
    ctx.existingByCode = new Map(existingProducts.map((p) => [String(p.code).toUpperCase(), p]));
    const existingVariants = existingProducts.length
      ? await ProductVariant.find({ product_id: { $in: existingProducts.map((p) => p._id) } })
          .select("product_id importColorCode color_key colorName color images sizes price is_active")
          .lean()
      : [];
    ctx.existingVariants = existingVariants;

    if (spRows.length > MAX_PRODUCTS_PER_FILE) {
      ctx.errors.push({
        sheet: "SanPham",
        row: MAX_PRODUCTS_PER_FILE + 1,
        column: "ma_san_pham",
        message: `Vượt quá giới hạn ${MAX_PRODUCTS_PER_FILE} sản phẩm mỗi file (tìm thấy ${spRows.length})`,
        suggestion: `Chia nhỏ file tối đa ${MAX_PRODUCTS_PER_FILE} sản phẩm.`,
      });
    }

    const allCats = await Category.find().select("_id name slug").lean();
    const catLookup = new Map();
    for (const c of allCats) {
      if (c.slug) catLookup.set(c.slug.toLowerCase(), c._id);
      if (c.name) catLookup.set(toNoAccent(c.name).toLowerCase(), c._id);
      catLookup.set(String(c._id), c._id);
    }

    const dbCharts = await SizeChart.find().select("_id code").lean();
    const chartCodes = new Set(dbCharts.map((c) => c.code.toUpperCase()));
    for (const r of bsRows) {
      if (r.ma_bang_size) chartCodes.add(String(r.ma_bang_size).trim().toUpperCase());
    }

    const spMap = new Map();
    const seenSkusInFile = new Map();
    let hasAbnormalPrice = false;
    ctx.parsedVariantsByCode = new Map();

    for (const sp of spRows) {
      const code = String(sp.ma_san_pham || "").trim().toUpperCase();
      if (!code) continue;
      if (spMap.has(code)) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "ma_san_pham",
          message: `Trùng mã sản phẩm "${code}" trong sheet SanPham`,
          suggestion: "Mỗi sản phẩm chỉ được xuất hiện đúng 1 dòng trong sheet SanPham.",
        });
      }
      spMap.set(code, sp);

      for (const field of ["dang_mo_ban", "noi_bat"]) {
        if (sp[field] !== "" && sp[field] !== undefined && parseBooleanCell(sp[field], null) === null) {
          ctx.errors.push({
            sheet: "SanPham",
            row: sp.__row,
            column: field,
            message: `Giá trị ${field} không hợp lệ`,
            suggestion: "Dùng Có/Không, x/trống, TRUE/FALSE hoặc 1/0.",
          });
        }
      }

      const catKey = toNoAccent(String(sp.danh_muc || "")).trim().toLowerCase();
      if (!catLookup.has(catKey) && !catLookup.has(String(sp.danh_muc || "").trim().toLowerCase())) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "danh_muc",
          message: `Danh mục "${sp.danh_muc}" không tồn tại trong hệ thống`,
          suggestion: "Chọn từ dropdown DanhMuc hoặc tạo danh mục trước.",
        });
      }

      if (sp.ma_bang_size && !chartCodes.has(String(sp.ma_bang_size).trim().toUpperCase())) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "ma_bang_size",
          message: `Mã bảng size "${sp.ma_bang_size}" chưa tồn tại`,
          suggestion: "Khai báo ở sheet BangSize hoặc dùng mã đã có.",
        });
      }

      const existingProduct = ctx.existingByCode.get(code);
      const giaBan = Number(sp.gia_ban || 0);
      const giaNiemYet =
        sp.gia_niem_yet !== "" && sp.gia_niem_yet !== undefined
          ? Number(sp.gia_niem_yet)
          : Number(existingProduct?.old_price ?? giaBan);
      if (giaBan > giaNiemYet) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "gia_ban",
          message: `Giá bán (${giaBan}) không được lớn hơn giá niêm yết (${giaNiemYet})`,
          suggestion: "Đặt gia_ban <= gia_niem_yet.",
        });
      }

      const productImgs = parseMultiLinesOrPipe(sp.anh_san_pham);
      const { variants, errors: varErrs, warnings: varWarns } = parseVariantsCell(sp.bien_the, code, giaBan);
      for (const ve of varErrs) {
        ctx.errors.push({ sheet: "SanPham", row: sp.__row, column: ve.column || "bien_the", message: ve.message, suggestion: ve.suggestion });
      }
      for (const vw of varWarns) {
        ctx.warnings.push({ sheet: "SanPham", row: sp.__row, column: vw.column || "bien_the", message: vw.message });
      }

      if (variants.length === 0 && !existingProduct) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "bien_the",
          message: `Sản phẩm "${code}" chưa có biến thể / tồn kho trong cột bien_the`,
          suggestion: "Nhập ít nhất 1 dòng biến thể (VD: S:10, M:20 hoặc Trắng (#FAF8F3) ; 790000 ; Bật ; M:20 ; anh.jpg).",
        });
      }

      const priorVariants = existingProduct
        ? existingVariants.filter((v) => String(v.product_id) === String(existingProduct._id))
        : [];
      if (ctx.fullSync && existingProduct && variants.length === 0) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "bien_the",
          message: `Đồng bộ đầy đủ cần ít nhất 1 biến thể/size cho sản phẩm "${code}"`,
          suggestion: "Nhập bien_the hoặc tắt Đồng bộ đầy đủ.",
        });
      }

      let totalImagesCount = productImgs.length;
      for (const v of variants) {
        if (v.price > giaNiemYet) {
          ctx.errors.push({
            sheet: "SanPham",
            row: sp.__row,
            column: "bien_the",
            message: `Đơn giá mẫu "${v.colorName}" (${v.price}) không được lớn hơn giá niêm yết (${giaNiemYet})`,
            suggestion: "Đặt đơn giá mẫu <= gia_niem_yet.",
          });
        }
        if (giaBan > 0 && Math.abs(v.price - giaBan) / giaBan > 0.5) {
          hasAbnormalPrice = true;
          ctx.warnings.push({
            sheet: "SanPham",
            row: sp.__row,
            column: "bien_the",
            type: "abnormal_price",
            message: `Giá mẫu bất thường: mẫu "${v.colorName}" (${v.price.toLocaleString("vi-VN")}đ) lệch quá 50% so với giá sản phẩm (${giaBan.toLocaleString("vi-VN")}đ)`,
          });
        }

        const effectiveImgs = v.imageRefs.length > 0 ? v.imageRefs : productImgs;
        totalImagesCount += v.imageRefs.length;
        const prior = priorVariants.find(
          (pv) => pv.importColorCode === v.importColorCode || normalizeVariantColorKey(pv.colorName || pv.color) === v.colorKey
        );
        if (effectiveImgs.length === 0 && !prior?.images?.length) {
          ctx.errors.push({
            sheet: "SanPham",
            row: sp.__row,
            column: "anh_san_pham",
            message: `Mẫu "${code}/${v.colorName}" chưa có ảnh nào (cần ở anh_san_pham hoặc trong bien_the)`,
            suggestion: "Thêm ít nhất 1 URL/tên file ảnh.",
          });
        }

        for (const s of v.sizes) {
          const normSku = String(s.sku || "").trim().toUpperCase();
          s.sku = normSku;
          if (seenSkusInFile.has(normSku)) {
            ctx.errors.push({
              sheet: "SanPham",
              row: sp.__row,
              column: "bien_the",
              message: `Trùng SKU "${normSku}" trong file (đã dùng ở dòng ${seenSkusInFile.get(normSku)})`,
              suggestion: "SKU phải duy nhất toàn hệ thống.",
            });
          } else {
            seenSkusInFile.set(normSku, sp.__row);
          }
        }
      }

      if (totalImagesCount === 0 && !existingProduct) {
        ctx.errors.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "anh_san_pham",
          message: `Sản phẩm "${code}" chưa có ảnh nào`,
          suggestion: "Thêm ảnh vào cột anh_san_pham (hoặc trong bien_the), ngăn cách bằng |.",
        });
      } else if (totalImagesCount > 0 && totalImagesCount < 3) {
        ctx.warnings.push({
          sheet: "SanPham",
          row: sp.__row,
          column: "anh_san_pham",
          message: `Sản phẩm "${code}" mới có ${totalImagesCount} ảnh (khuyến nghị 3-4 ảnh).`,
        });
      }

      ctx.parsedVariantsByCode.set(code, variants);
    }

    if (!ctx.dryRun && hasAbnormalPrice && !ctx.confirmAbnormalPrices) {
      ctx.errors.push({
        sheet: "SanPham",
        row: 1,
        column: "bien_the",
        message: "Có mẫu có giá bất thường (lệch >50% so với giá sản phẩm). Vui lòng tick xác nhận giá bất thường trước khi nhập.",
        suggestion: "Xác nhận lại ở bước Kiểm tra.",
      });
    }

    if (seenSkusInFile.size > 0) {
      const allSkuList = Array.from(seenSkusInFile.keys());
      const updatingProdIds = new Set(existingProducts.map((p) => String(p._id)));
      const collisions = await ProductVariant.find({
        $or: [{ sku: { $in: allSkuList } }, { "sizes.sku": { $in: allSkuList } }],
      })
        .select("product_id sku sizes.sku")
        .lean();
      for (const c of collisions) {
        if (updatingProdIds.has(String(c.product_id))) continue;
        const matchedSkus = [c.sku, ...(c.sizes || []).map((s) => s.sku)]
          .map((s) => String(s || "").trim().toUpperCase())
          .filter((s) => s && seenSkusInFile.has(s));
        for (const dupSku of matchedSkus) {
          ctx.errors.push({
            sheet: "SanPham",
            row: seenSkusInFile.get(dupSku),
            column: "bien_the",
            message: `SKU "${dupSku}" đã tồn tại ở sản phẩm khác trong hệ thống`,
            suggestion: "Đổi mã SKU khác để đảm bảo duy nhất toàn hệ thống.",
          });
        }
      }
    }

    ctx.catLookup = catLookup;
    ctx.hasAbnormalPrice = hasAbnormalPrice;
  },

  async processRows(parsed, ctx) {
    const spRows = parsed.SanPham || [];
    const bsRows = parsed.BangSize || [];

    const chartMap = new Map();
    const existingCharts = await SizeChart.find().select("_id code").lean();
    for (const c of existingCharts) chartMap.set(c.code.toUpperCase(), c._id);

    if (!ctx.dryRun && bsRows.length > 0) {
      const byChart = new Map();
      for (const r of bsRows) {
        const code = String(r.ma_bang_size || "").trim().toUpperCase();
        if (!code) continue;
        if (!byChart.has(code)) byChart.set(code, { code, name: `Bảng size ${code}`, unit: r.don_vi || "cm", rows: [] });
        byChart.get(code).rows.push({
          size: String(r.kich_co || "").trim().toUpperCase(),
          bust: String(r.nguc || ""),
          waist: String(r.eo || ""),
          hips: String(r.mong || ""),
          height: String(r.chieu_cao || ""),
        });
      }
      for (const [code, payload] of byChart.entries()) {
        const saved = await upsertSizeChart({ ...payload, isDemo: ctx.isDemo || code.startsWith("DEMO-") });
        chartMap.set(code, saved._id);
      }
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const previewItems = [];
    const diffs = [];

    for (let idx = 0; idx < spRows.length; idx += 1) {
      const sp = spRows[idx];
      const spCode = String(sp.ma_san_pham || "").trim().toUpperCase();
      if (typeof ctx.onProgress === "function") {
        ctx.onProgress(idx + 1, spRows.length, `Đang xử lý ${spCode}`);
      }

      const existing = await Product.findOne({ code: spCode }).lean();
      const existingVars = existing ? await ProductVariant.find({ product_id: existing._id }).lean() : [];
      ctx.reusedImageByHash = new Map(
        existingVars.flatMap((v) => v.images || []).filter((image) => image.hash).map((image) => [image.hash, image])
      );
      if (existing && !ctx.updateExisting) {
        skipped += 1;
        continue;
      }

      const parsedVars = ctx.parsedVariantsByCode?.get(spCode) || parseVariantsCell(sp.bien_the, spCode, Number(sp.gia_ban || 0)).variants;
      const giaBan = Number(sp.gia_ban || 0);
      const giaNiemYet =
        sp.gia_niem_yet !== "" && sp.gia_niem_yet !== undefined
          ? Number(sp.gia_niem_yet)
          : Number(existing?.old_price ?? giaBan);
      const isOpen = sp.dang_mo_ban === "" ? true : parseBooleanCell(sp.dang_mo_ban, existing?.is_active ?? true);
      const isFeatured = sp.noi_bat === "" ? false : parseBooleanCell(sp.noi_bat, existing?.is_featured ?? false);
      const weight =
        sp.can_nang_kg !== "" && sp.can_nang_kg !== undefined ? Number(sp.can_nang_kg) : Number(existing?.weight ?? 0.5);

      const totalStockPreview = parsedVars.length
        ? parsedVars.reduce((s, v) => s + v.sizes.reduce((ss, sz) => ss + Number(sz.stock || 0), 0), 0)
        : Number(existing?.totalStock ?? existing?.stock ?? 0);

      if (existing) {
        updated += 1;
        const changes = [];
        if (existing.name !== sp.ten) changes.push({ field: "ten", old: existing.name, new: sp.ten });
        if (Number(existing.new_price) !== giaBan) changes.push({ field: "gia_ban", old: existing.new_price, new: giaBan });
        if (Number(existing.old_price) !== giaNiemYet) changes.push({ field: "gia_niem_yet", old: existing.old_price, new: giaNiemYet });
        if (Boolean(existing.is_active) !== isOpen) changes.push({ field: "dang_mo_ban", old: existing.is_active ? "Có" : "Không", new: isOpen ? "Có" : "Không" });
        if (Boolean(existing.is_featured) !== isFeatured) changes.push({ field: "noi_bat", old: existing.is_featured ? "Có" : "Không", new: isFeatured ? "Có" : "Không" });
        if (Number(existing.weight) !== weight) changes.push({ field: "can_nang_kg", old: existing.weight, new: weight });
        if (Number(existing.totalStock ?? existing.stock) !== totalStockPreview) {
          changes.push({ field: "tong_ton_kho", old: existing.totalStock ?? existing.stock, new: totalStockPreview });
        }
        for (const [column, field] of [
          ["thuong_hieu", "brand"],
          ["gioi_tinh", "gender"],
          ["mo_ta_chi_tiet", "description"],
          ["xuat_xu", "origin"],
          ["chat_lieu_chinh", "material"],
          ["thanh_phan", "composition"],
          ["mo_ta_phom_dang", "fitDescription"],
          ["goi_y_chon_size_doi_tra", "sizeGuideTip"],
          ["chinh_sach_doi_tra", "returnPolicy"],
        ]) {
          if (sp[column] !== "" && sp[column] !== undefined && String(existing[field] ?? "") !== String(sp[column])) {
            changes.push({ field: column, old: existing[field] ?? "", new: sp[column] });
          }
        }
        if (changes.length > 0) diffs.push({ code: spCode, name: sp.ten, changes });
      } else {
        created += 1;
      }

      previewItems.push({
        code: spCode,
        name: sp.ten,
        action: existing ? (ctx.fullSync ? "Đồng bộ đầy đủ" : "Cập nhật") : "Tạo mới",
        variantsCount: parsedVars.length || existingVars.length || 1,
        totalStock: totalStockPreview,
      });

      if (ctx.dryRun) continue;

      const catKey = toNoAccent(String(sp.danh_muc || "")).trim().toLowerCase();
      const categoryId = ctx.catLookup.get(catKey) || ctx.catLookup.get(String(sp.danh_muc || "").trim().toLowerCase());
      const sizeChartId = sp.ma_bang_size ? chartMap.get(String(sp.ma_bang_size).trim().toUpperCase()) || null : existing?.sizeChartId ?? null;
      const optional = (value, previous, fallback = "") => (value !== "" && value !== undefined && value !== null ? value : previous ?? fallback);

      const productImgRefs = parseMultiLinesOrPipe(sp.anh_san_pham);
      const sharedUrls = [];
      for (const [idxImg, ref] of productImgRefs.entries()) {
        const asset = await resolveImageAsset(ref, ctx, "SanPham", sp.__row, "anh_san_pham", sp.ten);
        sharedUrls.push({ ...asset, kind: "gallery", order: idxImg });
      }

      const resolvedVariants = [];
      for (const v of parsedVars) {
        const images = [];
        for (const [iImg, ref] of v.imageRefs.entries()) {
          const asset = await resolveImageAsset(ref, ctx, "SanPham", sp.__row, "bien_the", `${sp.ten} - ${v.colorName}`);
          images.push({ ...asset, kind: "gallery", order: iImg });
        }
        if (images.length === 0 && sharedUrls.length > 0) {
          images.push(...sharedUrls);
        }
        resolvedVariants.push({
          ...v,
          oldPrice: giaNiemYet,
          images,
        });
      }

      const defVar = resolvedVariants.find((v) => v.isDefault) || resolvedVariants[0];
      const displayProduct = sharedUrls.length > 0
        ? sharedUrls.map((i) => i.url)
        : defVar?.images?.length
        ? defVar.images.map((i) => i.url)
        : existing?.displayProduct || [];

      const productPayload = {
        code: spCode,
        name: sp.ten,
        name_no_accents: toNoAccent(sp.ten),
        brand: optional(sp.thuong_hieu, existing?.brand, "ATELIER VÉRITÉ"),
        category_id: categoryId,
        gender: optional(sp.gioi_tinh, existing?.gender, "Unisex"),
        productType: resolvedVariants.length <= 1 ? "single" : "multi",
        status: isOpen ? "active" : "hidden",
        is_active: isOpen,
        is_featured: isFeatured,
        weight,
        description: optional(sp.mo_ta_chi_tiet, existing?.description),
        shortDescription: optional(sp.mo_ta_chi_tiet, existing?.shortDescription),
        craftDetails: sp.chi_tiet_che_tac ? parseMultiLinesOrPipe(sp.chi_tiet_che_tac) : existing?.craftDetails || [],
        fitDescription: optional(sp.mo_ta_phom_dang, existing?.fitDescription),
        material: optional(sp.chat_lieu_chinh, existing?.material),
        composition: optional(sp.thanh_phan, existing?.composition),
        origin: optional(sp.xuat_xu, existing?.origin),
        careInstructions: sp.huong_dan_bao_quan ? parseMultiLinesOrPipe(sp.huong_dan_bao_quan).join("\n") : existing?.careInstructions || "",
        sizeGuideTip: optional(sp.goi_y_chon_size_doi_tra, existing?.sizeGuideTip),
        returnPolicy: optional(sp.chinh_sach_doi_tra, existing?.returnPolicy),
        sizeChartId,
        tags: sp.tags ? parseMultiLinesOrPipe(sp.tags) : existing?.tags || [],
        old_price: giaNiemYet,
        new_price: giaBan,
        displayProduct,
        image: displayProduct[0] || "",
        isDemo: Boolean(existing?.isDemo || ctx.isDemo || spCode.startsWith("DEMO-")),
      };

      let savedProduct;
      if (existing) {
        savedProduct = await Product.findByIdAndUpdate(
          existing._id,
          { $set: productPayload },
          { returnDocument: "after" }
        );
      } else {
        const baseSlug = slugifyProductName(sp.ten);
        let slug = baseSlug;
        let n = 1;
        while (await Product.exists({ slug })) {
          n += 1;
          slug = `${baseSlug}-${n}`;
        }
        savedProduct = await Product.create({ ...productPayload, slug });
      }

      const currentVars = existingVars;
      const existingByColorKey = new Map();
      for (const ev of currentVars) {
        if (ev.importColorCode) existingByColorKey.set(ev.importColorCode, ev);
        if (ev.color_key) existingByColorKey.set(ev.color_key, ev);
        const normName = normalizeVariantColorKey(ev.colorName || ev.color);
        if (normName) existingByColorKey.set(normName, ev);
      }
      const importedColorKeys = new Set();

      for (const rv of resolvedVariants) {
        importedColorKeys.add(rv.colorKey);
        const matchVar = existingByColorKey.get(rv.importColorCode) || existingByColorKey.get(rv.colorKey);
        let mergedSizes = rv.sizes;
        if (matchVar && Array.isArray(matchVar.sizes)) {
          const newSizeMap = new Map(rv.sizes.map((s) => [s.size, s]));
          const preservedSizes = [];
          for (const oldSz of matchVar.sizes) {
            if (!newSizeMap.has(oldSz.size)) {
              preservedSizes.push(ctx.fullSync ? { ...oldSz, stock: 0, is_active: false } : oldSz);
            }
          }
          mergedSizes = [...rv.sizes, ...preservedSizes];
        }

        const vTotalStock = mergedSizes.reduce((s, item) => s + Number(item.stock || 0), 0);
        const variantDoc = {
          product_id: savedProduct._id,
          color: rv.colorName,
          colorName: rv.colorName,
          color_code: rv.colorHex,
          colorHex: rv.colorHex,
          color_key: rv.colorKey,
          importColorCode: rv.importColorCode,
          isDefault: ctx.fullSync || !existing ? rv.isDefault : matchVar?.isDefault ?? (currentVars.length === 0 && rv.isDefault),
          is_active: rv.is_active,
          position: rv.position,
          price: rv.price,
          oldPrice: rv.oldPrice,
          salePrice: rv.salePrice,
          saleStartAt: rv.saleStartAt,
          saleEndAt: rv.saleEndAt,
          images: rv.images.length ? rv.images : matchVar?.images || [],
          image_url: rv.images[0]?.url || matchVar?.image_url || "",
          sizes: mergedSizes,
          size: mergedSizes[0]?.size || "FREE",
          stock: vTotalStock,
          sku: mergedSizes[0]?.sku || `${spCode}-${rv.colorKey.toUpperCase()}`,
        };

        if (matchVar) {
          const existingVarDoc = await ProductVariant.findById(matchVar._id);
          if (existingVarDoc) {
            Object.assign(existingVarDoc, variantDoc);
            await existingVarDoc.save();
          } else {
            await ProductVariant.create(variantDoc);
          }
        } else {
          await ProductVariant.create(variantDoc);
        }
      }

      if (ctx.fullSync) {
        for (const ev of currentVars) {
          const k = ev.color_key || normalizeVariantColorKey(ev.colorName || ev.color);
          if (!importedColorKeys.has(k)) {
            const evDoc = await ProductVariant.findById(ev._id);
            if (evDoc) {
              evDoc.is_active = false;
              evDoc.stock = 0;
              evDoc.sizes = (evDoc.sizes || []).map((s) => ({
                ...(typeof s.toObject === "function" ? s.toObject() : s),
                stock: 0,
                is_active: false,
              }));
              await evDoc.save();
            }
          }
        }
      }

      await recomputeProductAggregates(savedProduct._id);
    }

    return {
      created,
      updated,
      skipped,
      previewItems,
      diffs,
      requiresAbnormalPriceConfirm: Boolean(ctx.hasAbnormalPrice),
    };
  },

  async invalidateCache() {
    const redis = getRedisConnection();
    if (!redis) return;
    const keys = await redis.keys("products:*");
    if (keys.length) await redis.del(...keys);
  },
});

/**
 * Export products in the exact 1-row-per-product format compatible with `productImportDefinition`.
 */
export async function exportProductsToOneRowWorkbookBuffer({ products = [], categories = [], sizeCharts = [] }) {
  const catById = new Map();
  for (const c of categories) {
    if (c._id) catById.set(String(c._id), c.slug || c.name);
  }
  const chartById = new Map();
  for (const sc of sizeCharts) {
    if (sc._id) chartById.set(String(sc._id), sc.code);
  }

  const referenceData = {
    danh_muc_slug: categories.map((c) => c.slug || c.name).filter(Boolean),
    ma_bang_size: sizeCharts.map((sc) => sc.code).filter(Boolean),
    gioi_tinh: ["Nam", "Nữ", "Unisex"],
    trang_thai: ["Bật", "Tắt"],
  };

  const tplBuf = await generateTemplateWorkbookBuffer(productImportDefinition, { exampleRows: {}, referenceData });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(tplBuf);

  const ws = wb.getWorksheet("SanPham");
  if (ws) {
    while (ws.rowCount > 1) ws.spliceRows(2, 1);
    const cols = productImportDefinition.sheets[0].columns;
    for (const p of products) {
      const catSlug =
        (typeof p.category_id === "object" && p.category_id?.slug) ||
        catById.get(String(p.category_id)) ||
        "";
      const chartCode =
        (typeof p.sizeChartId === "object" && p.sizeChartId?.code) ||
        chartById.get(String(p.sizeChartId)) ||
        "";
      const imgs = Array.isArray(p.displayProduct) && p.displayProduct.length > 0
        ? p.displayProduct
        : p.image
        ? [p.image]
        : [];
      const rowData = {
        ma_san_pham: neutralizeFormula(p.code || `AV-${String(p._id).toUpperCase()}`),
        ten: neutralizeFormula(p.name || ""),
        danh_muc: neutralizeFormula(catSlug),
        gioi_tinh: p.gender || "Unisex",
        thuong_hieu: neutralizeFormula(p.brand || "ATELIER VÉRITÉ"),
        gia_niem_yet: Number(p.old_price ?? p.new_price ?? 0),
        gia_ban: Number(p.new_price ?? 0),
        can_nang_kg: Number(p.weight ?? 0.5),
        dang_mo_ban: p.is_active === false ? "Không" : "Có",
        noi_bat: p.is_featured ? "Có" : "Không",
        mo_ta_chi_tiet: neutralizeFormula(p.description || ""),
        anh_san_pham: imgs.join(" | "),
        ma_bang_size: neutralizeFormula(chartCode),
        xuat_xu: neutralizeFormula(p.origin || ""),
        chat_lieu_chinh: neutralizeFormula(p.chat_lieu_chinh || p.material || ""),
        thanh_phan: neutralizeFormula(p.composition || ""),
        mo_ta_phom_dang: neutralizeFormula(p.fitDescription || ""),
        chi_tiet_che_tac: Array.isArray(p.craftDetails) ? p.craftDetails.join("\n") : neutralizeFormula(p.craftDetails || ""),
        huong_dan_bao_quan: neutralizeFormula(p.careInstructions || ""),
        goi_y_chon_size_doi_tra: neutralizeFormula(p.sizeGuideTip || ""),
        chinh_sach_doi_tra: neutralizeFormula(p.returnPolicy || ""),
        tags: Array.isArray(p.tags) ? p.tags.join(" | ") : "",
        bien_the: formatVariantsForOneRowCell(p.variants || []),
        tong_ton_kho: Number(p.totalStock ?? p.stock ?? 0),
      };
      const added = ws.addRow(cols.map((c) => rowData[c.key] ?? ""));
      added.alignment = { vertical: "top", wrapText: true };
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export default productImportDefinition;
