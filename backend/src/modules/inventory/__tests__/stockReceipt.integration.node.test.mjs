import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { assertLocalMongoUri } from "../inventory.constants.js";
import Supplier from "../supplier.model.js";
import StockReceipt from "../stockReceipt.model.js";
import StockReceiptItem from "../stockReceiptItem.model.js";
import StockMovement from "../stockMovement.model.js";
import { Product, ProductVariant } from "../../products/product.model.js";
import Category from "../../categories/category.model.js";
import {
  cancelStockReceipt,
  confirmStockReceipt,
  createManualStockReceipt,
} from "../stockReceipt.service.js";
import { deductStock } from "../../products/commands/stock.command.js";
import { runFrameworkImport } from "../../../services/import/importFramework.service.js";
import stockReceiptImportDefinition from "../../../services/import/definitions/stockReceiptImport.definition.js";

const qaMongoHost = process.env.MONGO_HOST || "127.0.0.1";
const qaMongoPort = process.env.MONGO_PORT ?? String(27000 + 18);
const baseUri = process.env.MONGO_CONNECTIONSTRING || `mongodb://${qaMongoHost}:${qaMongoPort}/atelier_verite_qa`;
const LOCAL_URI = (() => {
  try {
    const u = new URL(baseUri);
    u.pathname = `/atelier_verite_stock_int_${Date.now()}_qa`;
    return u.toString();
  } catch {
    return baseUri;
  }
})();

async function canConnectLocal() {
  try {
    assertLocalMongoUri(LOCAL_URI);
    await mongoose.connect(LOCAL_URI, { serverSelectionTimeoutMS: 2000 });
    return true;
  } catch {
    return false;
  }
}

test("Real MongoDB Integration: Stock Receipts, Concurrency, Idempotency & Indexes", async (t) => {
  const connected = await canConnectLocal();
  if (!connected) {
    t.skip("Local MongoDB (127.0.0.1:27018) not available");
    return;
  }

  const prevFlag = process.env.FEATURE_STOCK_RECEIPTS;
  process.env.FEATURE_STOCK_RECEIPTS = "true";

  const db = mongoose.connection.db;
  const suffix = Date.now();
  let cat, prod, variant;

  try {
    // 1. Verify autoIndex: false did not auto-create inventory collections before createIndexes()
    await db.dropDatabase();
    const colsBefore = (await db.listCollections().toArray()).map((c) => c.name);
    assert.equal(colsBefore.includes("stockmovements"), false);

    await Promise.all([
      Supplier.createIndexes(),
      StockReceipt.createIndexes(),
      StockReceiptItem.createIndexes(),
      StockMovement.createIndexes(),
    ]);

    cat = await Category.create({ name: `Cat-${suffix}`, slug: `cat-${suffix}`, image: "/qa-placeholder.jpg" });
    prod = await Product.create({
      code: `IT-${suffix}`,
      name: `Integration Coat ${suffix}`,
      slug: `integration-coat-${suffix}`,
      category_id: cat._id,
      old_price: 2000000,
      new_price: 1500000,
      stock: 15,
      totalStock: 15,
      isDemo: true,
    });
    variant = await ProductVariant.create({
      product_id: prod._id,
      color: "Đen",
      colorName: "Đen",
      image_url: "https://example.com/coat.jpg",
      sizes: [
        { size: "S", stock: 10, costPrice: 100000, sku: `IT-${suffix}-S` },
        { size: "M", stock: 5, costPrice: 200000, sku: `IT-${suffix}-M` },
      ],
    });

    const actor = { userId: new mongoose.Types.ObjectId(), email: "qa@local.test", role: "admin" };

    // 2. Confirm receipt: stock + weighted average costPrice + parallel double-confirm safety
    const { receipt: r1 } = await createManualStockReceipt(
      {
        receiptCode: `PN-IT-${suffix}-1`,
        supplierName: `NCC-${suffix}`,
        items: [
          { sku: `IT-${suffix}-S`, quantity: 10, unitCost: 120000 },
          { sku: `IT-${suffix}-M`, quantity: 5, unitCost: 260000 },
        ],
        isDemo: true,
      },
      actor
    );

    const [c1, c2] = await Promise.all([
      confirmStockReceipt(r1._id, actor),
      confirmStockReceipt(r1._id, actor),
    ]);
    assert.ok(c1.receipt.status === "confirmed" || c2.receipt.status === "confirmed");

    // Sequential re-confirm
    const c3 = await confirmStockReceipt(r1._id, actor);
    assert.equal(c3.alreadyConfirmed, true);

    const vAfter1 = await ProductVariant.findById(variant._id).lean();
    const sEntry = vAfter1.sizes.find((s) => s.size === "S");
    const mEntry = vAfter1.sizes.find((s) => s.size === "M");
    assert.equal(sEntry.stock, 20);
    assert.equal(sEntry.costPrice, 110000); // (10*100000 + 10*120000)/20
    assert.equal(mEntry.stock, 10);
    assert.equal(mEntry.costPrice, 230000); // (5*200000 + 5*260000)/10
    assert.equal(vAfter1.stock, 30);

    // 3. Unique index blocks duplicate StockMovement (referenceType, referenceId, lineKey)
    await assert.rejects(
      () =>
        StockMovement.create({
          productId: prod._id,
          variantId: variant._id,
          size: "S",
          sku: `IT-${suffix}-S`,
          type: "import",
          quantityDelta: 1,
          stockBefore: 20,
          stockAfter: 21,
          referenceType: "StockReceipt",
          referenceId: String(r1._id),
          lineKey: String(c1.items[0]._id),
        }),
      (err) => err.code === 11000
    );

    // 4. Mid-flight failure simulation & safe retry
    const { receipt: r2, items: r2Items } = await createManualStockReceipt(
      {
        receiptCode: `PN-IT-${suffix}-2`,
        supplierName: `NCC-${suffix}`,
        items: [
          { sku: `IT-${suffix}-S`, quantity: 2, unitCost: 110000 },
          { sku: `IT-${suffix}-M`, quantity: 2, unitCost: 230000 },
        ],
        isDemo: true,
      },
      actor
    );
    // Simulate line 2 temporarily having invalid variantId so confirm fails after line 1
    const origLine2Var = r2Items[1].variantId;
    await StockReceiptItem.updateOne({ _id: r2Items[1]._id }, { $set: { variantId: new mongoose.Types.ObjectId() } });
    await assert.rejects(() => confirmStockReceipt(r2._id, actor));

    const midItem1 = await StockReceiptItem.findById(r2Items[0]._id).lean();
    assert.equal(midItem1.applied, true);
    await StockReceiptItem.updateOne({ _id: r2Items[1]._id }, { $set: { variantId: origLine2Var } });

    await confirmStockReceipt(r2._id, actor);
    const vAfter2 = await ProductVariant.findById(variant._id).lean();
    assert.equal(vAfter2.sizes.find((s) => s.size === "S").stock, 22); // 20 + 2 (NOT +4!)
    assert.equal(vAfter2.sizes.find((s) => s.size === "M").stock, 12); // 10 + 2

    // 5. Concurrent confirmStockReceipt + deductStock
    const { receipt: r3 } = await createManualStockReceipt(
      {
        receiptCode: `PN-IT-${suffix}-3`,
        supplierName: `NCC-${suffix}`,
        items: [{ sku: `IT-${suffix}-S`, quantity: 8, unitCost: 110000 }],
        isDemo: true,
      },
      actor
    );

    await Promise.all([
      confirmStockReceipt(r3._id, actor),
      deductStock(
        [{ product_id: prod._id, variant_id: variant._id, size: "S", quantity: 3 }],
        null,
        { orderId: new mongoose.Types.ObjectId() }
      ),
    ]);

    const vAfter3 = await ProductVariant.findById(variant._id).lean();
    assert.equal(vAfter3.sizes.find((s) => s.size === "S").stock, 27); // 22 + 8 - 3

    // 6. Cancel confirmed receipt: succeeds when sufficient (r2), blocks when insufficient (r3)
    const cancelR2 = await cancelStockReceipt(r2._id, actor, "Hoàn tác r2");
    assert.equal(cancelR2.receipt.status, "cancelled");
    const vAfterCancelR2 = await ProductVariant.findById(variant._id).lean();
    assert.equal(vAfterCancelR2.sizes.find((s) => s.size === "S").stock, 25); // 27 - 2

    await deductStock(
      [{ product_id: prod._id, variant_id: variant._id, size: "S", quantity: 22 }],
      null,
      { orderId: new mongoose.Types.ObjectId() }
    );
    await assert.rejects(
      () => cancelStockReceipt(r3._id, actor, "Thiếu tồn"),
      (err) => new RegExp(`IT-${suffix}-S`).test(err.message)
    );

    // 7. Re-importing same receiptCode via Excel import is blocked
    const wb = new ExcelJS.Workbook();
    const ws1 = wb.addWorksheet("PhieuNhap");
    ws1.addRow(["ma_phieu", "ma_ncc", "ten_ncc", "ngay_nhap", "ghi_chu"]);
    ws1.addRow([`PN-IT-${suffix}-1`, "", `NCC-${suffix}`, "06/12/2026 10:00", ""]);
    const ws2 = wb.addWorksheet("ChiTiet");
    ws2.addRow(["ma_phieu", "sku", "so_luong", "gia_von", "ghi_chu_dong"]);
    ws2.addRow([`PN-IT-${suffix}-1`, `IT-${suffix}-S`, 1, 100000, ""]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const dupImport = await runFrameworkImport({
      def: stockReceiptImportDefinition,
      fileBuffer: buf,
      fileName: "dup.xlsx",
      dryRun: true,
      user: { ...actor, permissions: ["inventory:import"] },
    });
    assert.ok(dupImport.errors.some((e) => e.message.includes("đã tồn tại")));

    // 8. Stale claim recovery:
    // Case A: crashed after claimingAt (expired > 2m ago), BEFORE $inc
    // Case B: crashed AFTER $inc + StockMovement, BEFORE applied=true (expired > 2m ago)
    const { receipt: rStale, items: rStaleItems } = await createManualStockReceipt(
      {
        receiptCode: `PN-IT-${suffix}-STALE`,
        supplierName: `NCC-${suffix}`,
        items: [
          { sku: `IT-${suffix}-S`, quantity: 4, unitCost: 110000 },
          { sku: `IT-${suffix}-M`, quantity: 6, unitCost: 230000 },
        ],
        isDemo: true,
      },
      actor
    );
    const expiredClaim = new Date(Date.now() - 3 * 60 * 1000);
    // Simulate Case A on line 1 (claimingAt expired, no $inc yet)
    await StockReceiptItem.updateOne({ _id: rStaleItems[0]._id }, { $set: { claimingAt: expiredClaim } });

    // Simulate Case B on line 2 (claimingAt expired, $inc + StockMovement already happened, applied still false)
    const beforeM = (await ProductVariant.findById(variant._id).lean()).sizes.find((s) => s.size === "M").stock;
    await ProductVariant.updateOne(
      { _id: variant._id, "sizes.size": "M" },
      { $inc: { "sizes.$.stock": 6, stock: 6 } }
    );
    await StockMovement.create({
      productId: prod._id,
      variantId: variant._id,
      size: "M",
      sku: `IT-${suffix}-M`,
      type: "import",
      quantityDelta: 6,
      stockBefore: beforeM,
      stockAfter: beforeM + 6,
      unitCost: 230000,
      referenceType: "StockReceipt",
      referenceId: String(rStale._id),
      lineKey: String(rStaleItems[1]._id),
    });
    await StockReceiptItem.updateOne({ _id: rStaleItems[1]._id }, { $set: { claimingAt: expiredClaim } });

    const beforeS = (await ProductVariant.findById(variant._id).lean()).sizes.find((s) => s.size === "S").stock;
    await confirmStockReceipt(rStale._id, actor);

    const vAfterStale = await ProductVariant.findById(variant._id).lean();
    assert.equal(vAfterStale.sizes.find((s) => s.size === "S").stock, beforeS + 4); // Case A recovered +4
    assert.equal(vAfterStale.sizes.find((s) => s.size === "M").stock, beforeM + 6); // Case B NOT double-added!
  } finally {
    await db.dropDatabase().catch(() => {});
    if (prevFlag === undefined) delete process.env.FEATURE_STOCK_RECEIPTS;
    else process.env.FEATURE_STOCK_RECEIPTS = prevFlag;
    await mongoose.disconnect().catch(() => {});
  }
});
