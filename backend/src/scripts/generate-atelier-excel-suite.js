/**
 * Generates the 2 Atelier Vérité Product Import Excel workbooks strictly aligned
 * with `productImportDefinition` (`backend/src/services/import/definitions/productImport.definition.js`):
 *   1. docs/import/san-pham/atelier-verite-import-template.xlsx
 *   2. docs/import/san-pham/atelier-verite-san-pham-mau-day-du.xlsx
 *
 * Includes:
 *   - Exact backend sheets: SanPham, Mau, TonKho, AnhMau, BangSize
 *   - Validation sheet (Excel formulas checking duplicates, missing required fields, negative/non-int stock, URLs, cross-sheet links)
 *   - MappingHeThong sheet (full column-to-DB field mapping)
 *   - HuongDan & ThamChieu sheets (from framework template)
 *   - Atelier Vérité styling (Warm Ivory #FAF8F3, Champagne Gold #D4AF37, Deep Navy #1B263B)
 *   - AutoFilter, frozen header rows, Excel Data Validation dropdowns
 *
 * Validates the sample file via `runFrameworkImport(..., { dryRun: true })` against MongoDB.
 */
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import Category from "../modules/categories/category.model.js";
import { generateTemplateWorkbookBuffer, runFrameworkImport } from "../services/import/importFramework.service.js";
import { productImportDefinition } from "../services/import/definitions/productImport.definition.js";

dotenv.config();

const OUT_DIR = path.resolve(process.cwd(), "..", "docs", "import", "san-pham");

const COLORS = {
  navy: "FF1B263B",
  champagne: "FFD4AF37",
  champagneSoft: "FFF5EDD6",
  ivory: "FFFAF8F3",
  ivoryAlt: "FFF4F0E6",
  border: "FFD6CFC0",
  ink: "FF1A1A17",
  muted: "FF5C584F",
};

const MAPPING_ROWS = [
  ["SanPham", "ma_san_pham", "Product.code", "String (duy nhất)", "Bắt buộc", "Mã định danh sản phẩm; dùng để upsert & liên kết các sheet"],
  ["SanPham", "ten", "Product.name + slug", "String", "Bắt buộc", "Tên hiển thị trên cửa hàng; tự sinh slug"],
  ["SanPham", "thuong_hieu", "Product.brand", "String", "Không", "Mặc định Atelier Vérité"],
  ["SanPham", "danh_muc", "Product.category_id", "Slug / Tên danh mục", "Bắt buộc", "Phải tồn tại trong Category DB"],
  ["SanPham", "gioi_tinh", "Product.gender", "Nam | Nữ | Unisex", "Không", "Phân loại giới tính"],
  ["SanPham", "loai", "Product.productType", "don_mau | nhieu_mau", "Bắt buộc", "don_mau = 1 mẫu Tiêu chuẩn; nhieu_mau = dùng Mau/TonKho/AnhMau"],
  ["SanPham", "mo_ta_ngan", "Product.shortDescription", "Text", "Bắt buộc", "Mô tả ngắn trang chi tiết"],
  ["SanPham", "chi_tiet_che_tac", "Product.craftDetails[]", "String (ngăn cách |)", "Không", "Danh sách điểm nhấn chế tác"],
  ["SanPham", "phom_dang", "Product.fitDescription", "Text", "Không", "Mô tả phom dáng (Khối 01)"],
  ["SanPham", "chat_lieu", "Product.material", "Text", "Không", "Chất liệu chính (Khối 02)"],
  ["SanPham", "thanh_phan", "Product.composition", "Text", "Không", "Thành phần vải chi tiết"],
  ["SanPham", "xuat_xu", "Product.origin", "Text", "Không", "Xuất xứ chế tác"],
  ["SanPham", "huong_dan_bao_quan", "Product.careInstructions[]", "Text (ngăn cách |)", "Không", "Hướng dẫn giặt ủi & bảo quản"],
  ["SanPham", "chinh_sach_doi_tra", "Product.returnPolicy", "Text", "Không", "Chính sách đổi trả riêng (để trống = mặc định shop)"],
  ["SanPham", "goi_y_chon_size", "Product.sizeGuideTip", "Text", "Không", "Gợi ý chọn size"],
  ["SanPham", "ma_bang_size", "Product.sizeChartId", "SizeChart.code", "Không", "Liên kết bảng size (Sheet BangSize hoặc DB)"],
  ["SanPham", "tags", "Product.tags[]", "String (ngăn cách |)", "Không", "Từ khóa tìm kiếm"],
  ["SanPham", "trang_thai", "Product.status", "nhap | dang_ban | an", "Không", "Trạng thái hiển thị (mặc định dang_ban)"],
  ["SanPham", "gia_goc..anh", "ProductVariant (đơn mẫu)", "Number / Date / Pipe", "Khi don_mau", "Chỉ nhập khi loai = don_mau"],
  ["Mau", "ma_san_pham", "ProductVariant.product_id", "String", "Bắt buộc", "Khớp SanPham.ma_san_pham (loai = nhieu_mau)"],
  ["Mau", "ma_mau", "ProductVariant.color_key", "String", "Bắt buộc", "Mã màu duy nhất trong 1 sản phẩm"],
  ["Mau", "ten_mau", "ProductVariant.colorName", "String", "Bắt buộc", "Tên màu hiển thị"],
  ["Mau", "ma_hex", "ProductVariant.colorHex", "#RRGGBB", "Không", "Mã màu hex hiển thị chấm màu"],
  ["Mau", "gia_goc", "ProductVariant.oldPrice", "Number >= 0", "Không", "Giá niêm yết gốc"],
  ["Mau", "gia_ban", "ProductVariant.price", "Number >= 0", "Bắt buộc", "Giá bán thường"],
  ["Mau", "gia_sale", "ProductVariant.salePrice", "Number < gia_ban", "Không", "Giá khuyến mãi (tùy chọn)"],
  ["Mau", "sale_bat_dau / sale_ket_thuc", "ProductVariant.saleStartAt / EndAt", "DD/MM/YYYY HH:mm", "Không", "Thời gian hiệu lực sale"],
  ["Mau", "mau_mac_dinh", "ProductVariant.isDefault", "x / co / true", "Không", "Đánh dấu mẫu mặc định"],
  ["TonKho", "ma_san_pham + ma_mau", "ProductVariant", "String", "Bắt buộc", "Khớp dòng tương ứng trong sheet Mau"],
  ["TonKho", "kich_co", "ProductVariant.sizes[].size", "String", "Bắt buộc", "VD: XS, S, M, L, XL, FREE (không gộp nhiều size)"],
  ["TonKho", "so_luong", "ProductVariant.sizes[].stock", "Integer >= 0", "Bắt buộc", "Số nguyên tồn kho"],
  ["TonKho", "sku", "ProductVariant.sizes[].sku", "String", "Khuyến nghị", "Mã SKU duy nhất theo (mẫu, size)"],
  ["AnhMau", "ma_san_pham + ma_mau", "ProductVariant.images[]", "String", "Bắt buộc", "Mỗi mẫu có ít nhất 1 ảnh"],
  ["AnhMau", "thu_tu", "images[].order", "Integer >= 0", "Không", "Thứ tự hiển thị ảnh"],
  ["AnhMau", "duong_dan_anh", "images[].url", "HTTPS URL / ZIP file", "Bắt buộc", "URL https:// hợp lệ hoặc tên file trong ZIP"],
  ["AnhMau", "loai_anh", "images[].kind", "gallery | chi_tiet", "Không", "Loại ảnh (mặc định gallery)"],
  ["AnhMau", "mo_ta_alt", "images[].alt", "String", "Không", "Mô tả alt SEO"],
  ["BangSize", "ma_bang_size..don_vi", "SizeChart", "String", "Không", "Tự động upsert bảng size liên kết qua ma_bang_size"],
];

function styleDataSheet(ws, colCount) {
  ws.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: colCount },
  };
  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.navy } };
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.ivory } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: COLORS.champagne } },
      bottom: { style: "medium", color: { argb: COLORS.champagne } },
      left: { style: "thin", color: { argb: COLORS.border } },
      right: { style: "thin", color: { argb: COLORS.border } },
    };
  });

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const bg = r % 2 === 0 ? COLORS.ivory : COLORS.ivoryAlt;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber > colCount) return;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.font = { name: "Calibri", size: 10.5, color: { argb: COLORS.ink } };
      cell.alignment = { vertical: "middle", wrapText: false };
      cell.border = {
        bottom: { style: "thin", color: { argb: COLORS.border } },
        left: { style: "thin", color: { argb: COLORS.border } },
        right: { style: "thin", color: { argb: COLORS.border } },
      };
    });
  }
}

function addDropdownValidations(wb, categorySlugs) {
  const sp = wb.getWorksheet("SanPham");
  if (sp) {
    const catList = categorySlugs.length ? `"${categorySlugs.slice(0, 20).join(",")}"` : '"ao-nu,ao-nam,quan-nam,dam-vay,phu-kien,ao-khoac"';
    for (let r = 2; r <= 505; r++) {
      sp.getCell(`D${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [catList] };
      sp.getCell(`E${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"Nam,Nữ,Unisex"'] };
      sp.getCell(`F${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"don_mau,nhieu_mau"'] };
      sp.getCell(`R${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"nhap,dang_ban,an"'] };
    }
  }
  const anh = wb.getWorksheet("AnhMau");
  if (anh) {
    for (let r = 2; r <= 2005; r++) {
      anh.getCell(`E${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"gallery,chi_tiet"'] };
    }
  }
  const bs = wb.getWorksheet("BangSize");
  if (bs) {
    for (let r = 2; r <= 205; r++) {
      bs.getCell(`G${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"cm,inch"'] };
    }
  }
}

function addValidationSheet(wb, maxCheckRows = 30) {
  const existing = wb.getWorksheet("Validation");
  if (existing) wb.removeWorksheet(existing.id);

  const ws = wb.addWorksheet("Validation");
  ws.columns = [
    { header: "Sheet kiểm tra", key: "sheet", width: 16 },
    { header: "Dòng", key: "row", width: 8 },
    { header: "Mã đối tượng", key: "code", width: 22 },
    { header: "Trạng thái", key: "status", width: 14 },
    { header: "Chi tiết lỗi phát hiện (công thức tự động)", key: "msg", width: 65 },
  ];

  // SanPham checks (rows 2..maxCheckRows)
  for (let r = 2; r <= maxCheckRows; r++) {
    const cond = `OR(AND(SanPham!A${r}<>"",COUNTIF(SanPham!A:A,SanPham!A${r})>1),AND(SanPham!A${r}<>"",OR(SanPham!B${r}="",SanPham!D${r}="",SanPham!F${r}="",SanPham!G${r}="")),AND(SanPham!F${r}="don_mau",OR(SanPham!T${r}="",NOT(ISNUMBER(SanPham!T${r})),SanPham!T${r}<0,SanPham!Y${r}="")),AND(SanPham!F${r}="nhieu_mau",COUNTIF(Mau!A:A,SanPham!A${r})=0))`;
    const msgFormula = `IF(SanPham!A${r}="","",IF(COUNTIF(SanPham!A:A,SanPham!A${r})>1,"Trùng mã sản phẩm; ","")&IF(SanPham!B${r}="","Thiếu tên sản phẩm; ","")&IF(SanPham!D${r}="","Thiếu danh mục; ","")&IF(SanPham!G${r}="","Thiếu mô tả ngắn; ","")&IF(AND(SanPham!F${r}="don_mau",OR(SanPham!T${r}="",SanPham!Y${r}="")),"Đơn mẫu thiếu giá bán hoặc ảnh; ","")&IF(AND(SanPham!F${r}="nhieu_mau",COUNTIF(Mau!A:A,SanPham!A${r})=0),"Nhiều mẫu nhưng chưa có dòng trong sheet Mau; ",""))`;
    ws.addRow([
      "SanPham",
      r,
      { formula: `IF(SanPham!A${r}="","(trống)",SanPham!A${r})` },
      { formula: `IF(SanPham!A${r}="","TRỐNG",IF(${cond},"LỖI","HỢP LỆ"))` },
      { formula: msgFormula },
    ]);
  }

  // Mau checks
  for (let r = 2; r <= maxCheckRows; r++) {
    const cond = `OR(AND(Mau!A${r}<>"",COUNTIF(SanPham!A:A,Mau!A${r})=0),AND(Mau!A${r}<>"",COUNTIFS(Mau!A:A,Mau!A${r},Mau!B:B,Mau!B${r})>1),AND(Mau!A${r}<>"",OR(Mau!B${r}="",Mau!C${r}="",Mau!F${r}="",NOT(ISNUMBER(Mau!F${r})),Mau!F${r}<0)))`;
    const msgFormula = `IF(Mau!A${r}="","",IF(COUNTIF(SanPham!A:A,Mau!A${r})=0,"Mã sản phẩm không tồn tại ở SanPham; ","")&IF(COUNTIFS(Mau!A:A,Mau!A${r},Mau!B:B,Mau!B${r})>1,"Trùng mã màu trong sản phẩm; ","")&IF(OR(Mau!B${r}="",Mau!C${r}=""),"Thiếu mã màu hoặc tên màu; ","")&IF(OR(Mau!F${r}="",NOT(ISNUMBER(Mau!F${r})),Mau!F${r}<0),"Giá bán không hợp lệ; ",""))`;
    ws.addRow([
      "Mau",
      r,
      { formula: `IF(Mau!A${r}="","(trống)",Mau!A${r}&"/"&Mau!B${r})` },
      { formula: `IF(Mau!A${r}="","TRỐNG",IF(${cond},"LỖI","HỢP LỆ"))` },
      { formula: msgFormula },
    ]);
  }

  // TonKho checks
  for (let r = 2; r <= maxCheckRows; r++) {
    const cond = `OR(AND(TonKho!A${r}<>"",COUNTIFS(Mau!A:A,TonKho!A${r},Mau!B:B,TonKho!B${r})=0),AND(TonKho!A${r}<>"",COUNTIFS(TonKho!A:A,TonKho!A${r},TonKho!B:B,TonKho!B${r},TonKho!C:C,TonKho!C${r})>1),AND(TonKho!E${r}<>"",COUNTIF(TonKho!E:E,TonKho!E${r})>1),AND(TonKho!A${r}<>"",OR(TonKho!C${r}="",NOT(ISNUMBER(TonKho!D${r})),TonKho!D${r}<0,INT(TonKho!D${r})<>TonKho!D${r})))`;
    const msgFormula = `IF(TonKho!A${r}="","",IF(COUNTIFS(Mau!A:A,TonKho!A${r},Mau!B:B,TonKho!B${r})=0,"Không khớp (ma_san_pham, ma_mau) ở Mau; ","")&IF(COUNTIFS(TonKho!A:A,TonKho!A${r},TonKho!B:B,TonKho!B${r},TonKho!C:C,TonKho!C${r})>1,"Trùng size trong cùng mẫu; ","")&IF(AND(TonKho!E${r}<>"",COUNTIF(TonKho!E:E,TonKho!E${r})>1),"Trùng mã SKU; ","")&IF(OR(NOT(ISNUMBER(TonKho!D${r})),TonKho!D${r}<0,INT(TonKho!D${r})<>TonKho!D${r}),"Tồn kho phải là số nguyên >= 0; ",""))`;
    ws.addRow([
      "TonKho",
      r,
      { formula: `IF(TonKho!A${r}="","(trống)",TonKho!A${r}&"/"&TonKho!B${r}&"/"&TonKho!C${r})` },
      { formula: `IF(TonKho!A${r}="","TRỐNG",IF(${cond},"LỖI","HỢP LỆ"))` },
      { formula: msgFormula },
    ]);
  }

  // AnhMau checks
  for (let r = 2; r <= maxCheckRows; r++) {
    const cond = `OR(AND(AnhMau!A${r}<>"",COUNTIFS(Mau!A:A,AnhMau!A${r},Mau!B:B,AnhMau!B${r})=0),AND(AnhMau!A${r}<>"",AnhMau!D${r}=""),AND(LEFT(AnhMau!D${r},4)="http",LEFT(AnhMau!D${r},8)<>"https://"))`;
    const msgFormula = `IF(AnhMau!A${r}="","",IF(COUNTIFS(Mau!A:A,AnhMau!A${r},Mau!B:B,AnhMau!B${r})=0,"Không khớp mẫu ở Mau; ","")&IF(AnhMau!D${r}="","Thiếu đường dẫn ảnh; ","")&IF(AND(LEFT(AnhMau!D${r},4)="http",LEFT(AnhMau!D${r},8)<>"https://"),"URL ảnh phải dùng https://; ",""))`;
    ws.addRow([
      "AnhMau",
      r,
      { formula: `IF(AnhMau!A${r}="","(trống)",AnhMau!A${r}&"/"&AnhMau!B${r})` },
      { formula: `IF(AnhMau!A${r}="","TRỐNG",IF(${cond},"LỖI","HỢP LỆ"))` },
      { formula: msgFormula },
    ]);
  }

  styleDataSheet(ws, 5);
}

function addMappingSheet(wb) {
  const existing = wb.getWorksheet("MappingHeThong");
  if (existing) wb.removeWorksheet(existing.id);

  const ws = wb.addWorksheet("MappingHeThong");
  ws.columns = [
    { header: "Sheet Excel", key: "sheet", width: 16 },
    { header: "Cột Excel (key)", key: "col", width: 26 },
    { header: "Trường Backend / DB", key: "db", width: 32 },
    { header: "Kiểu dữ liệu", key: "type", width: 22 },
    { header: "Bắt buộc", key: "req", width: 14 },
    { header: "Ghi chú tương thích", key: "note", width: 52 },
  ];
  for (const row of MAPPING_ROWS) {
    ws.addRow(row);
  }
  styleDataSheet(ws, 6);
}

async function buildWorkbook(def, sheetRowsMap, categorySlugs, clearExample = false) {
  const buf = await generateTemplateWorkbookBuffer(def, {
    referenceData: {
      danh_muc_slug: categorySlugs,
      gioi_tinh: ["Nam", "Nữ", "Unisex"],
      loai: ["don_mau", "nhieu_mau"],
      trang_thai: ["nhap", "dang_ban", "an"],
    },
  });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);

  for (const sheetDef of def.sheets) {
    const ws = wb.getWorksheet(sheetDef.name);
    if (!ws) continue;
    if (clearExample || (sheetRowsMap && sheetRowsMap[sheetDef.name])) {
      while (ws.rowCount > 1) ws.spliceRows(2, 1);
    }
    const rows = sheetRowsMap?.[sheetDef.name] || [];
    for (const r of rows) {
      ws.addRow(sheetDef.columns.map((c) => (r[c.key] !== undefined ? r[c.key] : "")));
    }
    styleDataSheet(ws, sheetDef.columns.length);
  }

  addValidationSheet(wb, 25);
  addMappingSheet(wb);
  addDropdownValidations(wb, categorySlugs);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function main() {
  const mongoUri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("Missing MONGO_CONNECTIONSTRING / MONGO_URI");
  }
  await mongoose.connect(mongoUri);
  await fs.mkdir(OUT_DIR, { recursive: true });

  const cats = await Category.find().select("slug").lean();
  const categorySlugs = cats.map((c) => c.slug).filter(Boolean);

  // 1. Blank Template Workbook
  const templateBuf = await buildWorkbook(productImportDefinition, null, categorySlugs, true);
  const templatePath = path.join(OUT_DIR, "atelier-verite-import-template.xlsx");
  await fs.writeFile(templatePath, templateBuf);

  // 2. Full Sample Data Workbook (includes Ao Thun Basic 3 colors + Dam Lua 2 colors + Ao So Mi 1 color)
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 86400_000);
  const fmtDate = (d) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

  const sampleRows = {
    SanPham: [
      {
        ma_san_pham: "AV-ATB-01",
        ten: "Áo Thun Basic Cotton Supima",
        thuong_hieu: "Atelier Vérité",
        danh_muc: categorySlugs.includes("ao-thun") ? "ao-thun" : categorySlugs[0] || "ao-nu",
        gioi_tinh: "Unisex",
        loai: "nhieu_mau",
        mo_ta_ngan: "Áo thun cotton Supima dệt kim mịn mát, phom dáng cân đối mặc hàng ngày.",
        chi_tiet_che_tac: "Vải cotton Supima 240gsm|Bo cổ dệt gân giữ phom|Đường may vai gia cố",
        phom_dang: "Regular Fit tôn vai",
        chat_lieu: "100% Cotton Supima",
        thanh_phan: "100% Supima Cotton",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Giặt máy chế độ nhẹ dưới 30°C|Không dùng thuốc tẩy|Phơi trong bóng râm",
        chinh_sach_doi_tra: "Đổi size miễn phí trong 07 ngày với sản phẩm còn nguyên tem mác.",
        goi_y_chon_size: "Chọn đúng size thường mặc; thích mặc rộng chọn tăng 1 size.",
        ma_bang_size: "ATELIER-UNI-01",
        tags: "basic|cotton|t-shirt",
        trang_thai: "dang_ban",
      },
      {
        ma_san_pham: "AV-DAM-02",
        ten: "Đầm Lụa Xếp Ly Kiến Trúc",
        thuong_hieu: "Atelier Vérité",
        danh_muc: categorySlugs.includes("dam-vay") ? "dam-vay" : categorySlugs[0] || "ao-nu",
        gioi_tinh: "Nữ",
        loai: "nhieu_mau",
        mo_ta_ngan: "Đầm midi xếp ly nhiệt đối xứng tạo độ rủ mềm mại cho tiệc tối và sự kiện.",
        chi_tiet_che_tac: "Xếp ly nhiệt 120 nếp|Lót lụa habotai thoáng nhẹ|Khóa kéo giấu sau lưng",
        phom_dang: "Chiết eo chữ A",
        chat_lieu: "Lụa Crepe cao cấp",
        thanh_phan: "100% Silk Crepe",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Giặt khô chuyên nghiệp|Treo móc đệm vai",
        chinh_sach_doi_tra: "Hỗ trợ lên gấu miễn phí tại Salon Atelier.",
        goi_y_chon_size: "Ưu tiên đo vòng eo để chọn size chính xác.",
        ma_bang_size: "ATELIER-NU-01",
        tags: "silk|dress|couture",
        trang_thai: "dang_ban",
      },
      {
        ma_san_pham: "AV-SOMI-03",
        ten: "Áo Sơ Mi Lụa Cổ Đức (Đơn Mẫu)",
        thuong_hieu: "Atelier Vérité",
        danh_muc: categorySlugs.includes("ao-nu") ? "ao-nu" : categorySlugs[0] || "ao-nu",
        gioi_tinh: "Nữ",
        loai: "don_mau",
        mo_ta_ngan: "Sơ mi lụa tơ tằm 30-momme tối giản chỉ 1 phiên bản Tiêu chuẩn.",
        chi_tiet_che_tac: "Đường may Pháp giấu chỉ|Cúc xà cừ tự nhiên",
        phom_dang: "Suông nhẹ công sở",
        chat_lieu: "Lụa tơ tằm Bảo Lộc",
        thanh_phan: "100% Mulberry Silk",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Giặt tay nước lạnh|Không vắt xoắn",
        chinh_sach_doi_tra: "",
        goi_y_chon_size: "Phom chuẩn Châu Á.",
        ma_bang_size: "ATELIER-NU-01",
        tags: "silk|office",
        trang_thai: "dang_ban",
        gia_goc: 2600000,
        gia_ban: 2250000,
        gia_sale: "",
        sale_bat_dau: "",
        sale_ket_thuc: "",
        size_ton_kho: "S:8|M:12|L:5",
        anh: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=1200&q=85|https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=1200&q=85",
      },
    ],
    Mau: [
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", ten_mau: "Trắng Ngà", ma_hex: "#FAF8F3", gia_goc: 890000, gia_ban: 750000, gia_sale: "", sale_bat_dau: "", sale_ket_thuc: "", mau_mac_dinh: "x" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "XANH", ten_mau: "Xanh Navy", ma_hex: "#1B263B", gia_goc: 890000, gia_ban: 750000, gia_sale: 650000, sale_bat_dau: fmtDate(now), sale_ket_thuc: fmtDate(in14Days), mau_mac_dinh: "" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "DEN", ten_mau: "Đen Tuyền", ma_hex: "#1A1A17", gia_goc: 950000, gia_ban: 790000, gia_sale: "", sale_bat_dau: "", sale_ket_thuc: "", mau_mac_dinh: "" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", ten_mau: "Đen Tuyền", ma_hex: "#1A1A17", gia_goc: 4200000, gia_ban: 3800000, gia_sale: 3290000, sale_bat_dau: fmtDate(now), sale_ket_thuc: fmtDate(in14Days), mau_mac_dinh: "x" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "KEM", ten_mau: "Kem Champagne", ma_hex: "#D6C6A8", gia_goc: 4200000, gia_ban: 3950000, gia_sale: "", sale_bat_dau: "", sale_ket_thuc: "", mau_mac_dinh: "" },
    ],
    TonKho: [
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", kich_co: "S", so_luong: 50, sku: "ATB-TRANG-S" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", kich_co: "M", so_luong: 100, sku: "ATB-TRANG-M" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", kich_co: "L", so_luong: 120, sku: "ATB-TRANG-L" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", kich_co: "XL", so_luong: 30, sku: "ATB-TRANG-XL" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "XANH", kich_co: "S", so_luong: 40, sku: "ATB-XANH-S" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "XANH", kich_co: "M", so_luong: 80, sku: "ATB-XANH-M" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "XANH", kich_co: "L", so_luong: 60, sku: "ATB-XANH-L" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "DEN", kich_co: "S", so_luong: 20, sku: "ATB-DEN-S" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "DEN", kich_co: "M", so_luong: 50, sku: "ATB-DEN-M" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", kich_co: "S", so_luong: 8, sku: "DAM-DEN-S" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", kich_co: "M", so_luong: 12, sku: "DAM-DEN-M" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", kich_co: "L", so_luong: 0, sku: "DAM-DEN-L" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "KEM", kich_co: "S", so_luong: 5, sku: "DAM-KEM-S" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "KEM", kich_co: "M", so_luong: 9, sku: "DAM-KEM-M" },
    ],
    AnhMau: [
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", thu_tu: 1, duong_dan_anh: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=1200&q=85", loai_anh: "gallery", mo_ta_alt: "Áo Thun Basic Trắng - Chính diện" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "TRANG", thu_tu: 2, duong_dan_anh: "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=1200&q=85", loai_anh: "chi_tiet", mo_ta_alt: "Áo Thun Basic Trắng - Chi tiết vải" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "XANH", thu_tu: 1, duong_dan_anh: "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=1200&q=85", loai_anh: "gallery", mo_ta_alt: "Áo Thun Basic Xanh Navy" },
      { ma_san_pham: "AV-ATB-01", ma_mau: "DEN", thu_tu: 1, duong_dan_anh: "https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=1200&q=85", loai_anh: "gallery", mo_ta_alt: "Áo Thun Basic Đen Tuyền" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", thu_tu: 1, duong_dan_anh: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=1200&q=85", loai_anh: "gallery", mo_ta_alt: "Đầm Lụa Đen Tuyền - Chính diện" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "DEN", thu_tu: 2, duong_dan_anh: "https://images.unsplash.com/photo-1566174053879-31528523f8ae?w=1200&q=85", loai_anh: "chi_tiet", mo_ta_alt: "Đầm Lụa Đen Tuyền - Cận nếp ly" },
      { ma_san_pham: "AV-DAM-02", ma_mau: "KEM", thu_tu: 1, duong_dan_anh: "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=1200&q=85", loai_anh: "gallery", mo_ta_alt: "Đầm Lụa Kem Champagne" },
    ],
    BangSize: [
      { ma_bang_size: "ATELIER-UNI-01", kich_co: "S", nguc: "88 - 92", eo: "72 - 76", mong: "90 - 94", chieu_cao: "160 - 168", don_vi: "cm" },
      { ma_bang_size: "ATELIER-UNI-01", kich_co: "M", nguc: "92 - 96", eo: "76 - 80", mong: "94 - 98", chieu_cao: "166 - 174", don_vi: "cm" },
      { ma_bang_size: "ATELIER-UNI-01", kich_co: "L", nguc: "96 - 100", eo: "80 - 84", mong: "98 - 102", chieu_cao: "172 - 180", don_vi: "cm" },
      { ma_bang_size: "ATELIER-UNI-01", kich_co: "XL", nguc: "100 - 106", eo: "84 - 90", mong: "102 - 108", chieu_cao: "176 - 185", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-01", kich_co: "S", nguc: "84 - 88", eo: "64 - 68", mong: "90 - 94", chieu_cao: "158 - 165", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-01", kich_co: "M", nguc: "88 - 92", eo: "68 - 72", mong: "94 - 98", chieu_cao: "162 - 170", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-01", kich_co: "L", nguc: "92 - 96", eo: "72 - 76", mong: "98 - 102", chieu_cao: "165 - 175", don_vi: "cm" },
    ],
  };

  const sampleBuf = await buildWorkbook(productImportDefinition, sampleRows, categorySlugs, true);
  const samplePath = path.join(OUT_DIR, "atelier-verite-san-pham-mau-day-du.xlsx");
  await fs.writeFile(samplePath, sampleBuf);

  const dry = await runFrameworkImport({
    def: productImportDefinition,
    fileBuffer: sampleBuf,
    fileName: "atelier-verite-san-pham-mau-day-du.xlsx",
    dryRun: true,
  });

  console.log("SAMPLE_DRY_RUN:", JSON.stringify(dry.summary));
  if (dry.errors?.length) console.log("SAMPLE_ERRORS:", JSON.stringify(dry.errors));
  console.log("TEMPLATE:", templatePath);
  console.log("SAMPLE:", samplePath);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
