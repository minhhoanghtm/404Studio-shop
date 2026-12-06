/**
 * Creates 2 complete, standalone Excel files ready for immediate Admin UI import
 * (using valid HTTPS image URLs so no ZIP file is required):
 *   1. docs/import/bang-size/bang-size-hoan-chinh.xlsx
 *   2. docs/import/san-pham/san-pham-hoan-chinh.xlsx
 *
 * Also validates both files via runFrameworkImport (dryRun: true) to ensure 0 errors.
 */
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { generateTemplateWorkbookBuffer, runFrameworkImport } from "../services/import/importFramework.service.js";
import { sizeChartImportDefinition } from "../services/import/definitions/sizeChartImport.definition.js";
import { productImportDefinition } from "../services/import/definitions/productImport.definition.js";

dotenv.config();

const DOCS_IMPORT_ROOT = path.resolve(process.cwd(), "..", "docs", "import");

async function buildWorkbookFromData(def, sheetRowsMap) {
  const buf = await generateTemplateWorkbookBuffer(def, { exampleRows: {} });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  for (const sheetDef of def.sheets) {
    const ws = wb.getWorksheet(sheetDef.name);
    if (!ws) continue;
    while (ws.rowCount > 1) ws.spliceRows(2, 1);
    const rows = sheetRowsMap[sheetDef.name] || [];
    for (const r of rows) {
      ws.addRow(sheetDef.columns.map((c) => (r[c.key] !== undefined ? r[c.key] : "")));
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function main() {
  const mongoUri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri) {
    await mongoose.connect(mongoUri);
  }

  const bsDir = path.join(DOCS_IMPORT_ROOT, "bang-size");
  const spDir = path.join(DOCS_IMPORT_ROOT, "san-pham");
  await fs.mkdir(bsDir, { recursive: true });
  await fs.mkdir(spDir, { recursive: true });

  // 1. Complete Size Chart file
  const sizeChartRows = {
    BangSize: [
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "XS", nguc: "80 - 84", eo: "60 - 64", mong: "86 - 90", chieu_cao: "152 - 158", don_vi: "cm", ghi_chu: "Phom chuẩn Châu Á" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "S", nguc: "84 - 88", eo: "64 - 68", mong: "90 - 94", chieu_cao: "158 - 165", don_vi: "cm", ghi_chu: "Phom chuẩn Châu Á" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "M", nguc: "88 - 92", eo: "68 - 72", mong: "94 - 98", chieu_cao: "162 - 170", don_vi: "cm", ghi_chu: "Phom chuẩn Châu Á" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "L", nguc: "92 - 96", eo: "72 - 76", mong: "98 - 102", chieu_cao: "165 - 175", don_vi: "cm", ghi_chu: "Phom chuẩn Châu Á" },
      { ma_bang_size: "ATELIER-NAM-STD", ten: "Bảng Size Nam Atelier Chuẩn", kich_co: "M", nguc: "94 - 98", eo: "78 - 82", mong: "94 - 98", chieu_cao: "168 - 175", don_vi: "cm", ghi_chu: "May đo Tailored Fit" },
      { ma_bang_size: "ATELIER-NAM-STD", ten: "Bảng Size Nam Atelier Chuẩn", kich_co: "L", nguc: "98 - 102", eo: "82 - 86", mong: "98 - 102", chieu_cao: "174 - 182", don_vi: "cm", ghi_chu: "May đo Tailored Fit" },
      { ma_bang_size: "ATELIER-NAM-STD", ten: "Bảng Size Nam Atelier Chuẩn", kich_co: "XL", nguc: "102 - 106", eo: "86 - 90", mong: "102 - 106", chieu_cao: "178 - 186", don_vi: "cm", ghi_chu: "May đo Tailored Fit" },
    ],
  };

  const sizeBuf = await buildWorkbookFromData(sizeChartImportDefinition, sizeChartRows);
  const sizePath = path.join(bsDir, "bang-size-hoan-chinh.xlsx");
  await fs.writeFile(sizePath, sizeBuf);

  // 2. Complete Products file (HTTPS URLs + all sheets + all columns)
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 86400_000);
  const fmtDate = (d) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

  const productRows = {
    SanPham: [
      {
        ma_san_pham: "AV-IMP-01",
        ten: "Áo Sơ Mi Lụa Cổ Đức Atelier",
        thuong_hieu: "Atelier Vérité",
        danh_muc: "ao-nu",
        gioi_tinh: "Nữ",
        loai: "don_mau",
        mo_ta_ngan: "Sơ mi lụa tơ tằm 30-momme mềm mịn, đường cắt tinh giản thanh lịch.",
        chi_tiet_che_tac: "Đường may Pháp giấu chỉ|Cúc xà cừ tự nhiên|Cổ áo dựng mex Nhật",
        phom_dang: "Suông nhẹ (Relaxed Tailored)",
        chat_lieu: "Lụa tơ tằm Bảo Lộc 30-momme",
        thanh_phan: "100% Natural Mulberry Silk",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Giặt tay nước lạnh hoặc giặt khô nhẹ; không vắt xoắn.",
        chinh_sach_doi_tra: "Đổi size miễn phí trong 07 ngày với sản phẩm còn nguyên tem mác.",
        goi_y_chon_size: "Chọn đúng size thường mặc; muốn mặc rộng thoải mái có thể tăng 1 size.",
        ma_bang_size: "ATELIER-NU-STD",
        tags: "silk|so-mi|new-arrival",
        trang_thai: "dang_ban",
        gia_goc: 2600000,
        gia_ban: 2250000,
        size_ton_kho: "XS:4|S:8|M:12|L:6",
        anh: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=1200&q=85|https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=1200&q=85",
      },
      {
        ma_san_pham: "AV-IMP-02",
        ten: "Thắt Lưng Da Bê Khóa Đồng Đúc",
        thuong_hieu: "Atelier Vérité",
        danh_muc: "phu-kien",
        gioi_tinh: "Unisex",
        loai: "don_mau",
        mo_ta_ngan: "Phụ kiện da bê thuộc thảo mộc Ý kết hợp khóa đồng đúc nguyên khối.",
        chi_tiet_che_tac: "Sơn cạnh 5 lớp thủ công|Khóa đồng nguyên khối mạ mờ",
        phom_dang: "Bản 2.8cm cổ điển",
        chat_lieu: "Da bê thuộc thảo mộc",
        thanh_phan: "100% Italian Calfskin",
        xuat_xu: "Ý",
        huong_dan_bao_quan: "Tránh ẩm ướt, dưỡng da định kỳ mỗi 6 tháng.",
        chinh_sach_doi_tra: "",
        goi_y_chon_size: "Một kích cỡ điều chỉnh linh hoạt (FREE).",
        ma_bang_size: "",
        tags: "phu-kien|leather|belt",
        trang_thai: "dang_ban",
        gia_goc: 1950000,
        gia_ban: 1750000,
        size_ton_kho: "FREE:25",
        anh: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=1200&q=85",
      },
      {
        ma_san_pham: "AV-IMP-03",
        ten: "Áo Khoác Trench Wool Cashmere",
        thuong_hieu: "Atelier Vérité",
        danh_muc: "ao-khoac",
        gioi_tinh: "Nữ",
        loai: "nhieu_mau",
        mo_ta_ngan: "Áo khoác dáng dài pha len cashmere giữ ấm nhẹ nhàng, phom vai kiến trúc.",
        chi_tiet_che_tac: "Khâu tay đường viền cổ|Lót lụa habotai chống tĩnh điện|Cúc sừng tự nhiên",
        phom_dang: "Dáng dài qua gối, đai thắt eo",
        chat_lieu: "Len Merino & Cashmere",
        thanh_phan: "85% Merino Wool, 15% Cashmere",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Chỉ giặt khô chuyên nghiệp; treo bằng móc gỗ bản rộng.",
        chinh_sach_doi_tra: "Hỗ trợ đổi size miễn phí trong 07 ngày tại hệ thống salon.",
        goi_y_chon_size: "Ưu tiên chọn theo số đo vòng ngực.",
        ma_bang_size: "ATELIER-NU-STD",
        tags: "outerwear|cashmere|trench",
        trang_thai: "dang_ban",
      },
      {
        ma_san_pham: "AV-IMP-04",
        ten: "Quần Tây Len Tailored Nam",
        thuong_hieu: "Atelier Vérité",
        danh_muc: "quan-nam",
        gioi_tinh: "Nam",
        loai: "nhieu_mau",
        mo_ta_ngan: "Quần tây nam may đo chuẩn xác, ống đứng thanh lịch phù hợp công sở và sự kiện.",
        chi_tiet_che_tac: "Cạp quần 2 lớp chống cuộn|Ly trước sắc nét",
        phom_dang: "Tailored Straight Fit",
        chat_lieu: "Len Super 120s",
        thanh_phan: "100% Virgin Wool",
        xuat_xu: "Việt Nam",
        huong_dan_bao_quan: "Giặt khô, là hơi ở nhiệt độ trung bình.",
        chinh_sach_doi_tra: "Miễn phí lên gấu quần tại cửa hàng.",
        goi_y_chon_size: "Chọn theo vòng eo thực tế.",
        ma_bang_size: "ATELIER-NAM-STD",
        tags: "menswear|trousers|wool",
        trang_thai: "dang_ban",
      },
    ],
    Mau: [
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", ten_mau: "Đen Tuyền", ma_hex: "#1A1A17", gia_goc: 5800000, gia_ban: 5200000, gia_sale: 4490000, ngay_bat_dau_sale: fmtDate(now), ngay_ket_thuc_sale: fmtDate(in14Days), mac_dinh: "co" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "BE", ten_mau: "Be Champagne", ma_hex: "#C8B89A", gia_goc: 5800000, gia_ban: 5500000, gia_sale: "", ngay_bat_dau_sale: "", ngay_ket_thuc_sale: "", mac_dinh: "khong" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "XAM", ten_mau: "Xám Anthracite", ma_hex: "#4B4E53", gia_goc: 2900000, gia_ban: 2650000, gia_sale: "", ngay_bat_dau_sale: "", ngay_ket_thuc_sale: "", mac_dinh: "co" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "NAVY", ten_mau: "Xanh Navy", ma_hex: "#1C2838", gia_goc: 3100000, gia_ban: 2850000, gia_sale: 2390000, ngay_bat_dau_sale: fmtDate(now), ngay_ket_thuc_sale: fmtDate(in14Days), mac_dinh: "khong" },
    ],
    TonKho: [
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", kich_co: "S", so_luong: 6, sku: "AV-IMP-03-DEN-S" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", kich_co: "M", so_luong: 10, sku: "AV-IMP-03-DEN-M" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", kich_co: "L", so_luong: 0, sku: "AV-IMP-03-DEN-L" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "BE", kich_co: "S", so_luong: 5, sku: "AV-IMP-03-BE-S" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "BE", kich_co: "M", so_luong: 7, sku: "AV-IMP-03-BE-M" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "XAM", kich_co: "M", so_luong: 9, sku: "AV-IMP-04-XAM-M" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "XAM", kich_co: "L", so_luong: 11, sku: "AV-IMP-04-XAM-L" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "NAVY", kich_co: "M", so_luong: 4, sku: "AV-IMP-04-NAVY-M" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "NAVY", kich_co: "L", so_luong: 6, sku: "AV-IMP-04-NAVY-L" },
    ],
    AnhMau: [
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", duong_dan_anh: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=1200&q=85", loai_anh: "gallery", thu_tu: 1, alt: "Áo Khoác Trench Đen Tuyền" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "DEN", duong_dan_anh: "https://images.unsplash.com/photo-1548624313-0396c75e4b1a?w=1200&q=85", loai_anh: "chi_tiet", thu_tu: 2, alt: "Chi tiết chất liệu Đen Tuyền" },
      { ma_san_pham: "AV-IMP-03", ma_mau: "BE", duong_dan_anh: "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=1200&q=85", loai_anh: "gallery", thu_tu: 1, alt: "Áo Khoác Trench Be Champagne" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "XAM", duong_dan_anh: "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=1200&q=85", loai_anh: "gallery", thu_tu: 1, alt: "Quần Tây Len Xám" },
      { ma_san_pham: "AV-IMP-04", ma_mau: "NAVY", duong_dan_anh: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&q=85", loai_anh: "gallery", thu_tu: 1, alt: "Quần Tây Len Xanh Navy" },
    ],
    BangSize: [
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "XS", nguc: "80 - 84", eo: "60 - 64", mong: "86 - 90", chieu_cao: "152 - 158", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "S", nguc: "84 - 88", eo: "64 - 68", mong: "90 - 94", chieu_cao: "158 - 165", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "M", nguc: "88 - 92", eo: "68 - 72", mong: "94 - 98", chieu_cao: "162 - 170", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NU-STD", ten: "Bảng Size Nữ Atelier Chuẩn", kich_co: "L", nguc: "92 - 96", eo: "72 - 76", mong: "98 - 102", chieu_cao: "165 - 175", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NAM-STD", ten: "Bảng Size Nam Atelier Chuẩn", kich_co: "M", nguc: "94 - 98", eo: "78 - 82", mong: "94 - 98", chieu_cao: "168 - 175", don_vi: "cm" },
      { ma_bang_size: "ATELIER-NAM-STD", ten: "Bảng Size Nam Atelier Chuẩn", kich_co: "L", nguc: "98 - 102", eo: "82 - 86", mong: "98 - 102", chieu_cao: "174 - 182", don_vi: "cm" },
    ],
  };

  const prodBuf = await buildWorkbookFromData(productImportDefinition, productRows);
  const prodPath = path.join(spDir, "san-pham-hoan-chinh.xlsx");
  await fs.writeFile(prodPath, prodBuf);

  // Verify both via dry-run
  if (mongoose.connection.readyState === 1) {
    const sizeDry = await runFrameworkImport({
      def: sizeChartImportDefinition,
      fileBuffer: sizeBuf,
      fileName: "bang-size-hoan-chinh.xlsx",
      dryRun: true,
    });
    const prodDry = await runFrameworkImport({
      def: productImportDefinition,
      fileBuffer: prodBuf,
      fileName: "san-pham-hoan-chinh.xlsx",
      dryRun: true,
    });
    console.log("SIZE_DRY_RUN:", JSON.stringify(sizeDry.summary));
    if (sizeDry.errors?.length) console.log("SIZE_ERRORS:", JSON.stringify(sizeDry.errors));
    console.log("PROD_DRY_RUN:", JSON.stringify(prodDry.summary));
    if (prodDry.errors?.length) console.log("PROD_ERRORS:", JSON.stringify(prodDry.errors));
    await mongoose.disconnect();
  }

  console.log("CREATED:", sizePath);
  console.log("CREATED:", prodPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
