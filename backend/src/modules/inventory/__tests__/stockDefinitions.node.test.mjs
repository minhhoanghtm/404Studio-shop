import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOW_STOCK_THRESHOLD,
  summarizeInventoryMetrics,
} from "../stockDefinitions.js";

test("stockDefinitions: summarizeInventoryMetrics computes active/inactive/low/OOS/mismatch consistently without DB", () => {
  assert.equal(LOW_STOCK_THRESHOLD, 5);
  const sampleProducts = [
    { _id: "1", is_active: true, stock: 0, totalStock: 0 },
    { _id: "2", is_active: true, stock: 5, totalStock: 5 },
    { _id: "3", is_active: true, stock: 6, totalStock: 6 },
    { _id: "4", is_active: false, stock: 0, totalStock: 0 },
  ];
  const variantMap = new Map([
    ["1", [{ sizes: [{ size: "S", stock: 0 }] }]],
    ["2", [{ sizes: [{ size: "M", stock: 5 }] }]],
    ["3", [{ sizes: [{ size: "L", stock: 6 }] }]],
    ["4", [{ sizes: [{ size: "S", stock: 0 }] }]],
  ]);
  const summary = summarizeInventoryMetrics(sampleProducts, variantMap, LOW_STOCK_THRESHOLD);
  assert.equal(summary.totalProducts, 4);
  assert.equal(summary.totalActiveProducts, 3);
  assert.equal(summary.outOfStockCount, 1);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.lowStockThreshold, 5);
});
