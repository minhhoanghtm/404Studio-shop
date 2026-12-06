import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { assertLocalMongoUri } from "../modules/inventory/inventory.constants.js";
import { ProductVariant } from "../modules/products/product.model.js";
import StockMovement from "../modules/inventory/stockMovement.model.js";
import { normalizeSkuValue } from "../modules/products/sku.helper.js";

export function verifyMovementChainForSku(sku, movements, currentStock) {
  const sorted = [...movements].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    if (tA !== tB) return tA - tB;
    return String(a._id || "").localeCompare(String(b._id || ""));
  });

  const issues = [];
  const first = sorted[0];
  const hadPreLedgerStock = Boolean(first && first.type !== "opening" && Number(first.stockBefore || 0) > 0);

  for (let i = 0; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const before = Number(curr.stockBefore || 0);
    const delta = Number(curr.quantityDelta || 0);
    const after = Number(curr.stockAfter || 0);

    if (before + delta !== after) {
      issues.push({
        type: "ARITHMETIC_MISMATCH",
        movementId: String(curr._id || i),
        message: `${before} + (${delta}) !== ${after}`,
      });
    }
    if (i > 0) {
      const prevAfter = Number(sorted[i - 1].stockAfter || 0);
      if (prevAfter !== before) {
        issues.push({
          type: "CHAIN_DISCONTINUITY",
          movementId: String(curr._id || i),
          message: `prev.stockAfter (${prevAfter}) !== curr.stockBefore (${before})`,
        });
      }
    }
  }

  const last = sorted[sorted.length - 1];
  const lastAfter = last ? Number(last.stockAfter || 0) : null;
  if (currentStock !== null && lastAfter !== null && currentStock !== lastAfter) {
    issues.push({
      type: "FINAL_STOCK_MISMATCH",
      message: `last.stockAfter (${lastAfter}) !== currentStock (${currentStock})`,
    });
  }

  return {
    sku,
    movementCount: sorted.length,
    hadPreLedgerStock,
    initialStockBefore: first ? Number(first.stockBefore || 0) : null,
    lastStockAfter: lastAfter,
    currentStock,
    issues,
  };
}

async function main() {
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  assertLocalMongoUri(uri);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  console.log("DB:", JSON.stringify({ database: mongoose.connection.name, host: mongoose.connection.host }));

  const [movements, variants] = await Promise.all([
    StockMovement.find({}).select("_id sku type stockBefore quantityDelta stockAfter createdAt").lean(),
    ProductVariant.find({}).select("_id sku sizes stock").lean(),
  ]);

  const stockBySku = new Map();
  for (const v of variants) {
    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      for (const s of v.sizes) {
        const k = normalizeSkuValue(s.sku);
        if (k) stockBySku.set(k, Number(s.stock || 0));
      }
    } else if (v.sku) {
      stockBySku.set(normalizeSkuValue(v.sku), Number(v.stock || 0));
    }
  }

  const bySku = new Map();
  for (const m of movements) {
    const k = normalizeSkuValue(m.sku);
    if (!bySku.has(k)) bySku.set(k, []);
    bySku.get(k).push(m);
  }

  const reports = [];
  for (const [sku, list] of bySku.entries()) {
    reports.push(verifyMovementChainForSku(sku, list, stockBySku.get(sku) ?? null));
  }

  const preLedgerSkus = reports.filter((r) => r.hadPreLedgerStock);
  const broken = reports.filter((r) => r.issues.length > 0);

  console.log(`Đã đối chiếu chuỗi biến động cho ${reports.length} SKU.`);
  console.log(`SKU có tồn kho trước khi có sổ (chưa có opening): ${preLedgerSkus.length}`);
  if (preLedgerSkus.length > 0) {
    console.table(preLedgerSkus.map((r) => ({ sku: r.sku, initialStockBefore: r.initialStockBefore, currentStock: r.currentStock })));
  }
  console.log(`SKU bị đứt đoạn / lệch chuỗi: ${broken.length}`);
  if (broken.length > 0) {
    console.table(broken.map((r) => ({ sku: r.sku, issues: r.issues.map((i) => i.message).join("; ") })));
  }

  await mongoose.disconnect();
}

const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());
if (isCli && process.argv[1]?.includes("reconcile-stock")) {
  main().catch(async (err) => {
    console.error("Reconcile stock error:", err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
