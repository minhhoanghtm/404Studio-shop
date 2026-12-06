/**
 * Import demo data (tagged isDemo: true) or remove all demo records.
 * Usage:
 *   node --env-file=.env.qa src/scripts/seed-import-demo.js
 *   node --env-file=.env.qa src/scripts/seed-import-demo.js --remove
 */
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import Category from "../modules/categories/category.model.js";
import { validateQaTargetConfig } from "../common/qa/qaIsolationGuard.js";
import { Product, ProductVariant } from "../modules/products/product.model.js";
import SizeChart from "../modules/sizeCharts/sizeChart.model.js";
import { runFrameworkImport } from "../services/import/importFramework.service.js";
import { sizeChartImportDefinition } from "../services/import/definitions/sizeChartImport.definition.js";
import { productImportDefinition } from "../services/import/definitions/productImport.definition.js";

const DEMO_CODES = Array.from({ length: 6 }, (_, i) => `DEMO-0${i + 1}`);

async function main() {
  const target = validateQaTargetConfig();
  await mongoose.connect(String(target.mongoUri));

  if (process.argv.includes("--remove")) {
    const demoProds = await Product.find({ isDemo: true, code: { $in: DEMO_CODES } }).select("_id").lean();
    const ids = demoProds.map((p) => p._id);
    const vRes = ids.length ? await ProductVariant.deleteMany({ product_id: { $in: ids } }) : { deletedCount: 0 };
    const pRes = await Product.deleteMany({ isDemo: true, code: { $in: DEMO_CODES } });
    const sRes = await SizeChart.deleteMany({ isDemo: true, code: { $in: ["DEMO-NU", "DEMO-NAM"] } });
    console.log(
      JSON.stringify({
        removedProducts: pRes.deletedCount,
        removedVariants: vRes.deletedCount,
        removedSizeCharts: sRes.deletedCount,
      })
    );
    await mongoose.disconnect();
    return;
  }

  for (const [slug, name] of [
    ["ao-nu", "Áo nữ"], ["quan-nam", "Quần nam"], ["phu-kien", "Phụ kiện"],
    ["ao-khoac", "Áo khoác"], ["dam-vay", "Đầm váy"],
  ]) {
    await Category.updateOne({ slug }, { $setOnInsert: { name, image: "/images/qa-category-placeholder.jpg" } }, { upsert: true });
  }

  const root = path.resolve(process.cwd(), "..", "docs", "import");
  const sizeBuf = await fs.readFile(path.join(root, "bang-size", "du-lieu-thu-bang-size.xlsx"));
  const prodBuf = await fs.readFile(path.join(root, "san-pham", "du-lieu-thu-san-pham.xlsx"));
  const zipBuf = await fs.readFile(path.join(root, "san-pham", "du-lieu-thu-anh.zip"));

  console.log("--- 1. SizeChart dry-run ---");
  const sizeDry = await runFrameworkImport({
    def: sizeChartImportDefinition,
    fileBuffer: sizeBuf,
    fileName: "du-lieu-thu-bang-size.xlsx",
    dryRun: true,
    updateExisting: true,
  });
  console.log("SizeChart dry-run:", JSON.stringify(sizeDry.summary), "errors:", sizeDry.errors);

  if (sizeDry.errors.length === 0) {
    const sizeReal = await runFrameworkImport({
      def: sizeChartImportDefinition,
      fileBuffer: sizeBuf,
      fileName: "du-lieu-thu-bang-size.xlsx",
      dryRun: false,
      updateExisting: true,
    });
    console.log("SizeChart imported:", JSON.stringify(sizeReal.summary));
  }

  console.log("--- 2. Products dry-run ---");
  const prodDry = await runFrameworkImport({
    def: productImportDefinition,
    fileBuffer: prodBuf,
    fileName: "du-lieu-thu-san-pham.xlsx",
    zipBuffer: zipBuf,
    dryRun: true,
    updateExisting: true,
  });
  console.log("Products dry-run:", JSON.stringify(prodDry.summary), "errors:", prodDry.errors);

  if (prodDry.errors.length === 0) {
    // Mark imported demo products as isDemo: true via context override
    const prodReal = await runFrameworkImport({
      def: {
        ...productImportDefinition,
        processRows: (parsed, ctx) => productImportDefinition.processRows(parsed, { ...ctx, isDemo: true }),
      },
      fileBuffer: prodBuf,
      fileName: "du-lieu-thu-san-pham.xlsx",
      zipBuffer: zipBuf,
      dryRun: false,
      updateExisting: true,
    });
    console.log("Products imported:", JSON.stringify(prodReal.summary), "warnings:", prodReal.warnings);

    // Re-import idempotency check
    const prodRepeat = await runFrameworkImport({
      def: {
        ...productImportDefinition,
        processRows: (parsed, ctx) => productImportDefinition.processRows(parsed, { ...ctx, isDemo: true }),
      },
      fileBuffer: prodBuf,
      fileName: "du-lieu-thu-san-pham.xlsx",
      zipBuffer: zipBuf,
      dryRun: false,
      updateExisting: true,
    });
    console.log("Products re-import (idempotent):", JSON.stringify(prodRepeat.summary));
  }

  // Test error file dry-run
  const errBuf = await fs.readFile(path.join(root, "san-pham", "loi-thu-san-pham.xlsx"));
  const errDry = await runFrameworkImport({
    def: productImportDefinition,
    fileBuffer: errBuf,
    fileName: "loi-thu-san-pham.xlsx",
    dryRun: true,
  });
  console.log("Error-file dry-run:", JSON.stringify(errDry.summary), "first 3 errors:", errDry.errors.slice(0, 3));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(JSON.stringify({ errorCode: String(err.code || err.name || "IMPORT_DEMO_FAILED").replace(/[^A-Za-z0-9_-]/g, "") }));
  process.exit(1);
});
