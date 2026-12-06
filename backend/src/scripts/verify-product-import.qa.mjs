import assert from "node:assert/strict";
import fs from "node:fs/promises";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { validateQaTargetConfig } from "../common/qa/qaIsolationGuard.js";
import { Product, ProductVariant } from "../modules/products/product.model.js";
import Category from "../modules/categories/category.model.js";
import SizeChart from "../modules/sizeCharts/sizeChart.model.js";
import { runFrameworkImport } from "../services/import/importFramework.service.js";
import { productImportDefinition } from "../services/import/definitions/productImport.definition.js";

const codes = Array.from({ length: 6 }, (_, i) => `DEMO-0${i + 1}`);
const root = new URL("../../../docs/import/san-pham/", import.meta.url);
const workbookBuffer = await fs.readFile(new URL("du-lieu-thu-san-pham.xlsx", root));
const zipBuffer = await fs.readFile(new URL("du-lieu-thu-anh.zip", root));
const errorBuffer = await fs.readFile(new URL("loi-thu-san-pham.xlsx", root));
const target = validateQaTargetConfig();
await mongoose.connect(String(target.mongoUri));

async function verifyStoredDemo() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(workbookBuffer);
  const sheet = wb.getWorksheet("SanPham");
  const headers = Array.from({ length: sheet.columnCount }, (_, index) =>
    String(sheet.getRow(1).getCell(index + 1).value || "").replace(/\*$/, "")
  );
  const expected = new Map();
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = Object.fromEntries(headers.map((key, index) => [key, row.getCell(index + 1).value]));
    expected.set(values.ma_san_pham, values);
  });
  const products = await Product.find({ code: { $in: codes } }).lean();
  assert.equal(products.length, 6);
  const allVariants = await ProductVariant.find({ product_id: { $in: products.map((p) => p._id) } }).lean();
  const categories = await Category.find({ _id: { $in: products.map((p) => p.category_id) } }).lean();
  const charts = await SizeChart.find({ _id: { $in: products.map((p) => p.sizeChartId).filter(Boolean) } }).lean();
  const catById = new Map(categories.map((c) => [String(c._id), c.slug]));
  const chartById = new Map(charts.map((c) => [String(c._id), c.code]));
  for (const product of products) {
    const row = expected.get(product.code);
    assert.ok(row);
    assert.equal(product.isDemo, true);
    assert.equal(product.name, row.ten);
    assert.equal(catById.get(String(product.category_id)), row.danh_muc);
    assert.equal(product.old_price, Number(row.gia_niem_yet));
    assert.equal(product.new_price, Number(row.gia_ban));
    assert.equal(product.weight, Number(row.can_nang_kg));
    assert.equal(product.is_active, row.dang_mo_ban === "Có");
    assert.equal(product.is_featured, row.noi_bat === "Có");
    assert.equal(product.description, row.mo_ta_chi_tiet);
    assert.equal(product.origin, row.xuat_xu);
    assert.equal(product.material, row.chat_lieu_chinh);
    assert.equal(product.composition, row.thanh_phan);
    assert.equal(product.fitDescription, row.mo_ta_phom_dang);
    assert.ok(product.craftDetails.length);
    assert.ok(product.careInstructions);
    assert.equal(product.sizeGuideTip, row.goi_y_chon_size_doi_tra);
    assert.equal(product.returnPolicy, row.chinh_sach_doi_tra);
    if (row.ma_bang_size) assert.equal(chartById.get(String(product.sizeChartId)), row.ma_bang_size);
    else assert.equal(product.sizeChartId, null);
    assert.ok(product.displayProduct.length);
    const variants = allVariants.filter((v) => String(v.product_id) === String(product._id));
    assert.ok(variants.length >= 1);
    assert.equal(new Set(variants.map((v) => v.importColorCode)).size, variants.length);
    for (const variant of variants) {
      assert.ok(variant.images.length);
      assert.ok(variant.image_url);
      assert.ok(variant.sizes.length);
      assert.ok(variant.sizes.every((size) => size.sku && Number.isInteger(size.stock) && size.stock >= 0));
      assert.equal(variant.stock, variant.sizes.reduce((sum, size) => sum + size.stock, 0));
    }
  }
  return { products: products.length, variants: allVariants.length };
}

function makePartialWorkbook() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("SanPham");
  ws.addRow(["ma_san_pham*", "ten*", "danh_muc*", "gia_ban*", "mo_ta_chi_tiet", "noi_bat"]);
  ws.addRow(["DEMO-01", "Áo Thun Basic Cotton Supima (Demo 2 Mẫu)", "ao-nu", 790000, "QA partial update", "x"]);
  return wb.xlsx.writeBuffer().then(Buffer.from);
}

function makeFullSyncWorkbook() {
  const wb = new ExcelJS.Workbook();
  const sp = wb.addWorksheet("SanPham");
  sp.addRow(["ma_san_pham*", "ten*", "danh_muc*", "gia_ban*", "bien_the"]);
  sp.addRow([
    "DEMO-01",
    "Áo Thun Basic Cotton Supima (Demo 2 Mẫu)",
    "ao-nu",
    790000,
    "Trắng Ngà (#FAF8F3) ; 790000 ; Bật ; M:4:DEMO01-TRANG-M ; demo01-trang-1.jpg",
  ]);
  return wb.xlsx.writeBuffer().then(Buffer.from);
}

const importFile = (fileBuffer, extra = {}) => runFrameworkImport({
  def: productImportDefinition, fileBuffer, fileName: "qa-product-import.xlsx",
  zipBuffer, dryRun: false, user: null, ...extra,
});

const initial = await verifyStoredDemo();
try {
  const partialBuffer = await makePartialWorkbook();
  const partialDry = await runFrameworkImport({ def: productImportDefinition, fileBuffer: partialBuffer, dryRun: true, user: null });
  assert.equal(partialDry.summary.errorCount, 0);
  await importFile(partialBuffer);
  const partial = await Product.findOne({ code: "DEMO-01" }).lean();
  assert.equal(partial.description, "QA partial update");
  assert.equal(partial.is_featured, true);
  assert.ok(partial.returnPolicy);
  assert.equal(await ProductVariant.countDocuments({ product_id: partial._id }), 2);

  const fullBuffer = await makeFullSyncWorkbook();
  const fullDry = await runFrameworkImport({ def: productImportDefinition, fileBuffer: fullBuffer, dryRun: true, fullSync: true, user: null });
  assert.equal(fullDry.summary.errorCount, 0);
  await importFile(fullBuffer, { fullSync: true });
  const variants = await ProductVariant.find({ product_id: partial._id }).lean();
  const omitted = variants.find((v) => v.importColorCode === "XANH-NAVY" || v.importColorCode === "XANH");
  assert.equal(omitted.is_active, false);
  assert.ok(omitted.sizes.every((size) => size.stock === 0 && size.is_active === false));
  const included = variants.find((v) => v.importColorCode === "TRANG-NGA" || v.importColorCode === "TRANG");
  assert.equal(included.sizes.find((size) => size.size === "L").is_active, false);
  assert.equal(included.sizes.find((size) => size.size === "L").stock, 0);
  assert.equal(included.sizes.find((size) => size.size === "M").stock, 4);

  const errorDry = await runFrameworkImport({ def: productImportDefinition, fileBuffer: errorBuffer, dryRun: true, user: null });
  assert.ok(errorDry.summary.errorCount >= 3);
  assert.equal(errorDry.requiresAbnormalPriceConfirm, true);
  console.log(JSON.stringify({ qa: true, initial, partialUpdate: "passed", fullSync: "passed", errorFileErrors: errorDry.summary.errorCount }));
} finally {
  const restore = await importFile(workbookBuffer, { fullSync: true });
  assert.equal(restore.summary.errorCount, 0);
  await verifyStoredDemo();
  await mongoose.disconnect();
}
