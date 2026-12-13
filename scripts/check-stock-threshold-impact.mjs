import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.resolve("backend/package.json"));
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: "backend/.env.qa", override: true });
await mongoose.connect(process.env.MONGO_CONNECTIONSTRING);
const { default: Product, ProductVariant } = await import("../backend/src/modules/products/product.model.js");
const { summarizeInventoryMetrics } = await import("../backend/src/modules/inventory/stockDefinitions.js");

const all = await Product.find({}).select("_id stock totalStock is_active").lean();
const vars = await ProductVariant.find({ is_active: { $ne: false } }).select("product_id stock sizes is_active").lean();
const map = new Map();
for (const v of vars) {
  const k = String(v.product_id);
  if (!map.has(k)) map.set(k, []);
  map.get(k).push(v);
}

const m5 = summarizeInventoryMetrics(all, map, 5);
const m19 = summarizeInventoryMetrics(all, map, 19);
console.log(JSON.stringify({ threshold5: m5, threshold19: m19, shiftedFromLowToNormal: m19.lowStockCount - m5.lowStockCount }, null, 2));
await mongoose.disconnect();
