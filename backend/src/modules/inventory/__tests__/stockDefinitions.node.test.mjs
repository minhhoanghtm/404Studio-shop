import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  LOW_STOCK_THRESHOLD,
  summarizeInventoryMetrics,
} from "../stockDefinitions.js";
import { getInventorySummary, getLowStockProducts } from "../../ai/services/adminAiTools.service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../../../..");
const require = createRequire(path.join(backendRoot, "package.json"));
const dotenv = require("dotenv");
const mongoose = require("mongoose");

const envPath = path.join(backendRoot, ".env.qa");
if (fs.existsSync(envPath)) dotenv.config({ path: envPath, override: true });

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING points to Atlas.");
}

test("Single Source of Truth: stockDefinitions, getInventorySummary, and getLowStockProducts agree on QA seed", async () => {
  assert.equal(LOW_STOCK_THRESHOLD, 5);
  await mongoose.connect(rawMongo);
  try {
    const summary = await getInventorySummary();
    const lowStock = await getLowStockProducts();

    assert.equal(summary.lowStockThreshold, 5);
    assert.equal(summary.outOfStockCount, lowStock.summary.outOfStockCount);
    assert.equal(summary.lowStockCount, lowStock.summary.lowStockCount);
    assert.equal(summary.totalActiveProducts, lowStock.summary.totalActiveProducts);
    assert.equal(summary.totalProducts, lowStock.summary.totalProducts);
    assert.ok(summary.totalProducts > summary.totalActiveProducts, "Inactive products must be distinguished from total");
    assert.ok(summary.outOfStockCount >= 3, "At least 3 active OOS products in QA seed");
    assert.ok(summary.stockMismatchCount >= 1, "At least 1 intentional stock mismatch product in QA seed");
  } finally {
    await mongoose.disconnect();
  }
});
