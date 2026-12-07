/**
 * Generates Excel import templates, realistic Vietnamese 6-product demo dataset (1 row = 1 product),
 * intentional-error dataset, and offline Sharp-rendered 1200x1600 product image ZIP
 * strictly aligned with the AdminProductEditPage / ProductForm fields.
 *
 * Usage (from backend/):
 *   node src/scripts/generate-import-template.js
 */
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import AdmZip from "adm-zip";
import ExcelJS from "exceljs";
import mongoose from "mongoose";
import Category from "../modules/categories/category.model.js";
import SizeChart from "../modules/sizeCharts/sizeChart.model.js";
import { generateTemplateWorkbookBuffer } from "../services/import/importFramework.service.js";
import { productImportDefinition } from "../services/import/definitions/productImport.definition.js";
import { sizeChartImportDefinition } from "../services/import/definitions/sizeChartImport.definition.js";

dotenv.config();

const DOCS_IMPORT_ROOT = path.resolve(process.cwd(), "..", "docs", "import");

async function renderDemoImage(bgHex, title, subtitle, isDetail = false) {
  const safeTitle = String(title).replace(/[<>&"]/g, "");
  const safeSub = String(subtitle).replace(/[<>&"]/g, "");
  const accent = isDetail ? "#D4AF37" : "#FAF8F3";
  const svg = `<svg width="1200" height="1600" xmlns="http://www.w3.org/2000/svg">
    <rect width="1200" height="1600" fill="${bgHex}"/>
    <rect x="60" y="60" width="1080" height="1480" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="3"/>
    ${isDetail ? `<circle cx="600" cy="700" r="260" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="4" stroke-dasharray="14 10"/>` : `<rect x="260" y="340" width="680" height="720" rx="18" fill="${accent}" fill-opacity="0.1"/>`}
    <text x="600" y="1220" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#FAF8F3">${safeTitle}</text>
    <text x="600" y="1290" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" fill="${accent}">${safeSub}</text>
    <text x="600" y="1360" text-anchor="middle" font-family="monospace" font-size="22" fill="#FAF8F3" fill-opacity="0.7">${isDetail ? "CHI TIẾT CHẤT LIỆU · 1200×1600" : "ATELIER VÉRITÉ · DEMO"}</text>
  </svg>`;
  return await sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer();
}

async function buildWorkbookFromData(def, sheetRowsMap, referenceData = null) {
  const buf = await generateTemplateWorkbookBuffer(def, { exampleRows: {}, referenceData });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  for (const sheetDef of def.sheets) {
    const ws = wb.getWorksheet(sheetDef.name);
    if (!ws) continue;
    while (ws.rowCount > 1) ws.spliceRows(2, 1);
    const rows = sheetRowsMap[sheetDef.name] || [];
    for (const r of rows) {
      const added = ws.addRow(sheetDef.columns.map((c) => (r[c.key] !== undefined ? r[c.key] : "")));
      added.alignment = { vertical: "top", wrapText: true };
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function main() {
  const mongoUri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI;
  let catSlugs = ["ao-nu", "ao-nam", "quan-nam", "dam-vay", "phu-kien", "ao-khoac"];
  let chartCodes = ["ATELIER-NU", "ATELIER-NAM", "ATELIER-UNISEX"];
  if (mongoUri) {
    await mongoose.connect(mongoUri);
    const [cats, charts] = await Promise.all([
      Category.find().select("slug").lean(),
      SizeChart.find().select("code").lean(),
    ]);
    if (cats.length) catSlugs = cats.map((c) => c.slug).filter(Boolean);
    if (charts.length) chartCodes = charts.map((c) => c.code).filter(Boolean);
  }

  const pickCat = (preferred) => (catSlugs.includes(preferred) ? preferred : catSlugs[0]);
  const referenceData = {
    danh_muc_slug: catSlugs,
    ma_bang_size: chartCodes,
    gioi_tinh: ["Nam", "Nữ", "Unisex"],
    trang_thai: ["Bật", "Tắt"],
  };

  const spDir = path.join(DOCS_IMPORT_ROOT, "san-pham");
  const bsDir = path.join(DOCS_IMPORT_ROOT, "bang-size");
  await fs.mkdir(spDir, { recursive: true });
  await fs.mkdir(bsDir, { recursive: true });

  // 1. Templates (mau-san-pham.xlsx has VD- example rows & hidden DanhMuc sheet)
  const prodTpl = await generateTemplateWorkbookBuffer(productImportDefinition, { referenceData });
  await fs.writeFile(path.join(spDir, "mau-san-pham.xlsx"), Buffer.from(prodTpl));

  if (!process.argv.includes("--products-only")) {
    const sizeTpl = await generateTemplateWorkbookBuffer(sizeChartImportDefinition);
    await fs.writeFile(path.join(bsDir, "mau-bang-size.xlsx"), Buffer.from(sizeTpl));
  }

  // 2. Build Demo ZIP images using Sharp (1200x1600)
  const zip = new AdmZip();
  const imgSpecs = [
    ["demo01-trang-1.jpg", "#D9D4CA", "Áo Thun Basic Demo", "Trắng Ngà · Chính diện", false],
    ["demo01-trang-2.jpg", "#C7C0B3", "Áo Thun Basic Demo", "Trắng Ngà · Dáng sau", false],
    ["demo01-trang-3.jpg", "#B3AC9F", "Áo Thun Basic Demo", "Trắng Ngà · Cận vải cotton", true],
    ["demo01-xanh-1.jpg", "#1B263B", "Áo Thun Basic Demo", "Xanh Navy · Chính diện", false],
    ["demo01-xanh-2.jpg", "#253552", "Áo Thun Basic Demo", "Xanh Navy · Bo cổ", true],
    ["demo02-quantay-1.jpg", "#2C2C30", "Quần Tây Len Demo", "Tiêu chuẩn · Chính diện", false],
    ["demo02-quantay-2.jpg", "#3C3C42", "Quần Tây Len Demo", "Tiêu chuẩn · Cạp quần", true],
    ["demo02-quantay-3.jpg", "#1F1F24", "Quần Tây Len Demo", "Tiêu chuẩn · Toàn thân", false],
    ["demo03-tui-1.jpg", "#4A3728", "Túi Da Bê Demo", "Tiêu chuẩn · Chính diện", false],
    ["demo03-tui-2.jpg", "#5E4634", "Túi Da Bê Demo", "Tiêu chuẩn · Khóa đồng", true],
    ["demo03-tui-3.jpg", "#38291E", "Túi Da Bê Demo", "Tiêu chuẩn · Nội thất", true],
    ["demo04-den-1.jpg", "#18181A", "Áo Khoác Trench Demo", "Đen · Chính diện", false],
    ["demo04-den-2.jpg", "#28282C", "Áo Khoác Trench Demo", "Đen · Ve áo", true],
    ["demo04-reu-1.jpg", "#2E3B2E", "Áo Khoác Trench Demo", "Xanh Rêu · Chính diện", false],
    ["demo04-be-1.jpg", "#9A8B74", "Áo Khoác Trench Demo", "Be · Chính diện", false],
    ["demo05-tat-1.jpg", "#4E2A33", "Đầm Nhung Tạm Ẩn", "Tiêu chuẩn · Chính diện", false],
    ["demo05-tat-2.jpg", "#613540", "Đầm Nhung Tạm Ẩn", "Tiêu chuẩn · Chất liệu", true],
    ["demo05-tat-3.jpg", "#3B1E26", "Đầm Nhung Tạm Ẩn", "Tiêu chuẩn · Dáng đầm", false],
    ["demo06-feat-1.jpg", "#1A1A17", "Vest Couture Tiêu Biểu", "Đen Noir · Chính diện", false],
    ["demo06-feat-2.jpg", "#2B2B26", "Vest Couture Tiêu Biểu", "Đen Noir · Khuy sừng", true],
    ["demo06-feat-3.jpg", "#7A6A52", "Vest Couture Tiêu Biểu", "Vàng Champagne · Chính diện", false],
  ];
  for (const [name, hex, title, sub, isDetail] of imgSpecs) {
    zip.addFile(name, await renderDemoImage(hex, title, sub, isDetail));
  }
  zip.writeZip(path.join(spDir, "du-lieu-thu-anh.zip"));

  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 86400_000);
  const fmtDate = (d) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

  const prodDemoRows = {
    SanPham: [
      {
        ma_san_pham: "DEMO-01",
        ten: "Áo Thun Basic Cotton Supima (Demo 2 Mẫu)",
        danh_muc: pickCat("ao-nu"),
        gioi_tinh: "Unisex",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 950000,
        gia_ban: 790000,
        can_nang_kg: 0.35,
        dang_mo_ban: "Có",
        noi_bat: "Không",
        mo_ta_chi_tiet: "Áo thun cotton Supima 240gsm dệt kim mịn mát, phom dáng cân đối mặc hàng ngày.",
        anh_san_pham: "demo01-trang-1.jpg | demo01-trang-2.jpg | demo01-xanh-1.jpg",
        ma_bang_size: "DEMO-NU",
        xuat_xu: "Việt Nam",
        chat_lieu_chinh: "Cotton Supima 240gsm",
        thanh_phan: "100% Supima Cotton",
        mo_ta_phom_dang: "Regular Fit tôn vai, không ôm sát",
        chi_tiet_che_tac: "Bo cổ dệt gân chống giãn\nĐường may vai gia cố 2 kim\nXử lý bề mặt chống xù lông",
        huong_dan_bao_quan: "Giặt máy chế độ nhẹ dưới 30°C\nKhông dùng thuốc tẩy\nPhơi trong bóng râm",
        goi_y_chon_size_doi_tra: "Chọn đúng size thường mặc; đổi size miễn phí trong 07 ngày.",
        chinh_sach_doi_tra: "Đổi size trong 07 ngày khi sản phẩm còn tem mác.",
        tags: "demo|basic|cotton",
        bien_the: [
          "Trắng Ngà (#FAF8F3) ; 790000 ; Bật ; M:25:DEMO01-TRANG-M, L:30:DEMO01-TRANG-L ; demo01-trang-1.jpg | demo01-trang-2.jpg | demo01-trang-3.jpg",
          `Xanh Navy (#1B263B) ; 850000 ; Bật ; M:18:DEMO01-XANH-M, L:12:DEMO01-XANH-L ; demo01-xanh-1.jpg | demo01-xanh-2.jpg ; 720000 | ${fmtDate(now)} | ${fmtDate(in14Days)}`,
        ].join("\n"),
        tong_ton_kho: 85,
      },
      {
        ma_san_pham: "DEMO-02",
        ten: "Quần Tây Len Tailored (Demo 1 Mẫu Tiêu Chuẩn)",
        danh_muc: pickCat("quan-nam"),
        gioi_tinh: "Nam",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 2900000,
        gia_ban: 2550000,
        can_nang_kg: 0.55,
        dang_mo_ban: "Có",
        noi_bat: "Không",
        mo_ta_chi_tiet: "Quần tây len Super 120s may đo chuẩn xác, ống đứng thanh lịch.",
        anh_san_pham: "demo02-quantay-1.jpg | demo02-quantay-2.jpg | demo02-quantay-3.jpg",
        ma_bang_size: "DEMO-NAM",
        xuat_xu: "Việt Nam",
        chat_lieu_chinh: "Len Super 120s",
        thanh_phan: "100% Virgin Wool",
        mo_ta_phom_dang: "Tailored Straight Fit",
        chi_tiet_che_tac: "Cạp quần 2 lớp chống cuộn|Ly trước sắc nét",
        huong_dan_bao_quan: "Giặt khô chuyên nghiệp|Là hơi ở nhiệt độ trung bình",
        goi_y_chon_size_doi_tra: "Miễn phí lên gấu quần tại Salon Atelier.",
        chinh_sach_doi_tra: "Đổi size trong 07 ngày; hỗ trợ lên gấu theo nhu cầu.",
        tags: "demo|menswear|trousers",
        bien_the: "M:10:DEMO02-M, L:8:DEMO02-L",
        tong_ton_kho: 18,
      },
      {
        ma_san_pham: "DEMO-03",
        ten: "Túi Xách Da Bê Khóa Đồng (Demo Size FREE)",
        danh_muc: pickCat("phu-kien"),
        gioi_tinh: "Unisex",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 6500000,
        gia_ban: 5900000,
        can_nang_kg: 0.85,
        dang_mo_ban: "Có",
        noi_bat: "Không",
        mo_ta_chi_tiet: "Túi xách da bê thuộc thảo mộc Ý kết hợp khóa đồng đúc thủ công.",
        anh_san_pham: "demo03-tui-1.jpg | demo03-tui-2.jpg | demo03-tui-3.jpg",
        ma_bang_size: "",
        xuat_xu: "Ý",
        chat_lieu_chinh: "Da bê thuộc thảo mộc",
        thanh_phan: "100% Italian Calfskin",
        mo_ta_phom_dang: "Kích thước 26 x 18 x 9 cm",
        chi_tiet_che_tac: "Sơn cạnh 5 lớp thủ công|Khóa đồng nguyên khối mạ mờ",
        huong_dan_bao_quan: "Tránh ẩm ướt|Dưỡng da định kỳ 6 tháng",
        goi_y_chon_size_doi_tra: "Một kích cỡ tiêu chuẩn (FREE).",
        chinh_sach_doi_tra: "Đổi trả trong 07 ngày khi túi chưa qua sử dụng.",
        tags: "demo|phu-kien|bag",
        bien_the: "FREE:15",
        tong_ton_kho: 15,
      },
      {
        ma_san_pham: "DEMO-04",
        ten: "Áo Khoác Trench Dáng Dài (Demo 3 Mẫu Có Size Hết Hàng)",
        danh_muc: pickCat("ao-khoac"),
        gioi_tinh: "Nữ",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 5800000,
        gia_ban: 5200000,
        can_nang_kg: 1.15,
        dang_mo_ban: "Có",
        noi_bat: "Không",
        mo_ta_chi_tiet: "Áo khoác Trench dáng dài chống thấm nhẹ, gồm 3 phối màu thanh lịch.",
        anh_san_pham: "demo04-den-1.jpg | demo04-reu-1.jpg | demo04-be-1.jpg",
        ma_bang_size: "DEMO-NU",
        xuat_xu: "Việt Nam",
        chat_lieu_chinh: "Gabardine Cotton",
        thanh_phan: "65% Organic Cotton, 35% Recycled Poly",
        mo_ta_phom_dang: "Dáng dài qua gối kèm đai eo",
        chi_tiet_che_tac: "Cúc sừng tự nhiên|Lớp lót lụa habotai",
        huong_dan_bao_quan: "Giặt khô nhẹ|Treo móc gỗ bản rộng",
        goi_y_chon_size_doi_tra: "Ưu tiên chọn theo số đo vòng ngực.",
        chinh_sach_doi_tra: "Đổi size trong 07 ngày nếu áo khoác còn nguyên nhãn.",
        tags: "demo|outerwear|trench",
        bien_the: [
          "Đen Tuyền (#1A1A17) ; 5200000 ; Bật ; S:5:DEMO04-DEN-S, M:0:DEMO04-DEN-M ; demo04-den-1.jpg | demo04-den-2.jpg",
          "Xanh Rêu (#3B4D3B) ; 5200000 ; Bật ; M:7:DEMO04-REU-M ; demo04-reu-1.jpg",
          "Be ; 5400000 ; Bật ; S:4:DEMO04-BE-S ; demo04-be-1.jpg",
        ].join("\n"),
        tong_ton_kho: 16,
      },
      {
        ma_san_pham: "DEMO-05",
        ten: "Đầm Nhung Tạm Ngừng Mở Bán (Demo Tắt Mở Bán)",
        danh_muc: pickCat("dam-vay"),
        gioi_tinh: "Nữ",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 4200000,
        gia_ban: 3800000,
        can_nang_kg: 0.65,
        dang_mo_ban: "Không",
        noi_bat: "Không",
        mo_ta_chi_tiet: "Sản phẩm thử nghiệm trạng thái Tắt mở bán (is_active = false).",
        anh_san_pham: "demo05-tat-1.jpg | demo05-tat-2.jpg | demo05-tat-3.jpg",
        ma_bang_size: "DEMO-NU",
        xuat_xu: "Việt Nam",
        chat_lieu_chinh: "Nhung lụa",
        thanh_phan: "82% Viscose, 18% Silk",
        mo_ta_phom_dang: "Ôm nhẹ tôn dáng",
        chi_tiet_che_tac: "Xếp nếp thủ công phần eo",
        huong_dan_bao_quan: "Chỉ giặt khô",
        goi_y_chon_size_doi_tra: "Đổi size trong 07 ngày.",
        chinh_sach_doi_tra: "Đổi size trong 07 ngày cho sản phẩm còn nguyên tem.",
        tags: "demo|hidden",
        bien_the: "M:6",
        tong_ton_kho: 6,
      },
      {
        ma_san_pham: "DEMO-06",
        ten: "Áo Vest Couture Độc Bản (Demo Tiêu Biểu)",
        danh_muc: pickCat("ao-nu"),
        gioi_tinh: "Nữ",
        thuong_hieu: "ATELIER VÉRITÉ",
        gia_niem_yet: 7800000,
        gia_ban: 6900000,
        can_nang_kg: 0.9,
        dang_mo_ban: "Có",
        noi_bat: "Có",
        mo_ta_chi_tiet: "Thiết kế Haute Couture tiêu biểu thuộc bộ sưu tập Runway Atelier Vérité.",
        anh_san_pham: "demo06-feat-1.jpg | demo06-feat-2.jpg | demo06-feat-3.jpg",
        ma_bang_size: "DEMO-NU",
        xuat_xu: "Pháp & Việt Nam",
        chat_lieu_chinh: "Len Cashmere dệt Ý",
        thanh_phan: "90% Virgin Wool, 10% Cashmere",
        mo_ta_phom_dang: "Dựng vai kiến trúc Pháp",
        chi_tiet_che_tac: "Khâu tay hoàn toàn phần ve áo\nLót lụa tơ tằm nguyên bản",
        huong_dan_bao_quan: "Giặt khô cao cấp\nBảo quản túi vải thở",
        goi_y_chon_size_doi_tra: "Hỗ trợ chỉnh sửa số đo miễn phí tại Salon.",
        chinh_sach_doi_tra: "Đổi trả theo chính sách riêng của sản phẩm couture.",
        tags: "demo|featured|runway",
        bien_the: [
          "Đen Noir (#1A1A17) ; 6900000 ; Bật ; S:3:DEMO06-DEN-S, M:5:DEMO06-DEN-M ; demo06-feat-1.jpg | demo06-feat-2.jpg",
          "Vàng Champagne (#D4AF37) ; 7200000 ; Bật ; M:2:DEMO06-VANG-M ; demo06-feat-3.jpg",
        ].join("\n"),
        tong_ton_kho: 10,
      },
    ],
    BangSize: [
      { ma_bang_size: "DEMO-NU", kich_co: "S", nguc: "84 - 88", eo: "64 - 68", mong: "90 - 94", chieu_cao: "158 - 165", don_vi: "cm" },
      { ma_bang_size: "DEMO-NU", kich_co: "M", nguc: "88 - 92", eo: "68 - 72", mong: "94 - 98", chieu_cao: "162 - 170", don_vi: "cm" },
      { ma_bang_size: "DEMO-NU", kich_co: "L", nguc: "92 - 96", eo: "72 - 76", mong: "98 - 102", chieu_cao: "165 - 175", don_vi: "cm" },
      { ma_bang_size: "DEMO-NAM", kich_co: "M", nguc: "94 - 98", eo: "78 - 82", mong: "94 - 98", chieu_cao: "170 - 177", don_vi: "cm" },
      { ma_bang_size: "DEMO-NAM", kich_co: "L", nguc: "98 - 102", eo: "82 - 86", mong: "98 - 102", chieu_cao: "174 - 182", don_vi: "cm" },
    ],
  };
  await fs.writeFile(
    path.join(spDir, "du-lieu-thu-san-pham.xlsx"),
    await buildWorkbookFromData(productImportDefinition, prodDemoRows, referenceData)
  );

  // 4. Intentional error file (duplicate code, abnormal price, duplicate SKU, missing image)
  const prodErrorRows = {
    SanPham: [
      {
        ma_san_pham: "ERR-01",
        ten: "SP Lỗi 1",
        danh_muc: pickCat("ao-nu"),
        gia_niem_yet: 1000000,
        gia_ban: 800000,
        anh_san_pham: "",
        bien_the: "Đen (#111111) ; 100000 ; Bật ; M:5:ERR-DUP ; demo04-den-1.jpg\nTrắng (#FFFFFF) ; 800000 ; Bật ; M:5:ERR-DUP ; ",
      },
      {
        ma_san_pham: "ERR-01",
        ten: "SP Lỗi Trùng Mã",
        danh_muc: pickCat("ao-nu"),
        gia_niem_yet: 1000000,
        gia_ban: 800000,
        anh_san_pham: "demo04-den-1.jpg",
        bien_the: "M:5",
      },
    ],
  };
  await fs.writeFile(
    path.join(spDir, "loi-thu-san-pham.xlsx"),
    await buildWorkbookFromData(productImportDefinition, prodErrorRows, referenceData)
  );

  if (mongoose.connection.readyState === 1) await mongoose.disconnect();
  console.log("Generated 1-row-per-product templates, 6-product demo dataset, ZIP, and error dataset in docs/import/san-pham/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
