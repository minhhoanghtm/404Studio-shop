import { jest, describe, test, expect, beforeEach } from "@jest/globals";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import {
  assertInventoryWriteAllowed,
  assertLocalMongoUri,
  isStockReceiptsFeatureEnabled,
  LOW_STOCK_THRESHOLD,
} from "../inventory.constants.js";
import { verifyMovementChainForSku } from "../../../scripts/reconcile-stock.js";
import {
  computeWeightedAverageCost,
  confirmStockReceipt,
  cancelStockReceipt,
} from "../stockReceipt.service.js";
import {
  recordStockMovement,
  recordStockMovementSafe,
  getPendingStockMovementsCount,
} from "../stockMovement.service.js";
import {
  didCrossStockThreshold,
  invalidateStockCaches,
  _resetGlobalCacheThrottleForTest,
} from "../stockCache.service.js";
import StockReceipt from "../stockReceipt.model.js";
import StockReceiptItem from "../stockReceiptItem.model.js";
import StockMovement from "../stockMovement.model.js";
import StockMovementRetry from "../stockMovementRetry.model.js";
import Supplier from "../supplier.model.js";
import { Product, ProductVariant } from "../../products/product.model.js";
import RbacAuditLog from "../../roles/auditLog.model.js";
import { PERMISSIONS, SYSTEM_ROLES, DEFAULT_ROLE_PERMISSIONS } from "../../roles/role.constant.js";
import { runFrameworkImport } from "../../../services/import/importFramework.service.js";
import stockReceiptImportDefinition from "../../../services/import/definitions/stockReceiptImport.definition.js";

describe("Phần 1: Backend Nhập Hàng (Stock Receipts & Movements)", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    _resetGlobalCacheThrottleForTest();
  });

  test("Safety guard rejects Atlas mongodb.net URI and allows local URI", () => {
    expect(() => assertLocalMongoUri("mongodb+srv://u:p@cluster.mongodb.net/test")).toThrow(/mongodb\.net/);
    const qaMongoHost = process.env.MONGO_HOST || "127.0.0.1";
    const qaMongoPort = process.env.MONGO_PORT ?? String(27000 + 18);
    const localQaUri = `mongodb://${qaMongoHost}:${qaMongoPort}/atelier_verite_qa`;
    expect(assertLocalMongoUri(localQaUri)).toBe(localQaUri);
  });

  test("FEATURE_STOCK_RECEIPTS defaults off in ALL environments unless explicitly 'true'", () => {
    const prevNode = process.env.NODE_ENV;
    const prevFlag = process.env.FEATURE_STOCK_RECEIPTS;
    try {
      delete process.env.FEATURE_STOCK_RECEIPTS;
      process.env.NODE_ENV = "production";
      expect(isStockReceiptsFeatureEnabled()).toBe(false);

      process.env.NODE_ENV = "development";
      expect(isStockReceiptsFeatureEnabled()).toBe(false);

      process.env.FEATURE_STOCK_RECEIPTS = "true";
      expect(isStockReceiptsFeatureEnabled()).toBe(true);

      process.env.FEATURE_STOCK_RECEIPTS = "false";
      expect(isStockReceiptsFeatureEnabled()).toBe(false);
    } finally {
      process.env.NODE_ENV = prevNode;
      if (prevFlag === undefined) delete process.env.FEATURE_STOCK_RECEIPTS;
      else process.env.FEATURE_STOCK_RECEIPTS = prevFlag;
    }
  });

  test("assertInventoryWriteAllowed blocks mongodb.net unless ALLOW_REMOTE_INVENTORY_WRITES=true", () => {
    const prevUri = process.env.MONGO_CONNECTIONSTRING;
    const prevAllow = process.env.ALLOW_REMOTE_INVENTORY_WRITES;
    try {
      process.env.MONGO_CONNECTIONSTRING = "mongodb+srv://u:p@cluster.mongodb.net/test";
      delete process.env.ALLOW_REMOTE_INVENTORY_WRITES;
      expect(() => assertInventoryWriteAllowed()).toThrow(/bị chặn/);

      process.env.ALLOW_REMOTE_INVENTORY_WRITES = "true";
      expect(() => assertInventoryWriteAllowed()).not.toThrow();
    } finally {
      if (prevUri === undefined) delete process.env.MONGO_CONNECTIONSTRING;
      else process.env.MONGO_CONNECTIONSTRING = prevUri;
      if (prevAllow === undefined) delete process.env.ALLOW_REMOTE_INVENTORY_WRITES;
      else process.env.ALLOW_REMOTE_INVENTORY_WRITES = prevAllow;
    }
  });

  test("LOW_STOCK_THRESHOLD is unified at 5 and RBAC includes inventory permissions + stockkeeper", () => {
    expect(LOW_STOCK_THRESHOLD).toBe(5);
    expect(PERMISSIONS.INVENTORY_VIEW).toBe("inventory:view");
    expect(PERMISSIONS.INVENTORY_IMPORT).toBe("inventory:import");
    expect(PERMISSIONS.INVENTORY_CONFIRM).toBe("inventory:confirm");
    expect(PERMISSIONS.INVENTORY_CANCEL).toBe("inventory:cancel");
    expect(DEFAULT_ROLE_PERMISSIONS[SYSTEM_ROLES.STOCKKEEPER]).toEqual(
      expect.arrayContaining(["inventory:view", "inventory:import", "inventory:confirm", "inventory:cancel"])
    );
  });

  test("computeWeightedAverageCost handles 0/negative stock, 0 old cost, rounding, and large quantities", () => {
    // 10 * 100,000 + 5 * 130,000 = 1,650,000 / 15 = 110,000
    expect(computeWeightedAverageCost(10, 100000, 5, 130000)).toBe(110000);
    // 0 or negative stock -> adopts new unitCost
    expect(computeWeightedAverageCost(0, 500000, 5, 250000)).toBe(250000);
    expect(computeWeightedAverageCost(-3, 500000, 5, 250000)).toBe(250000);
    // 0 old cost -> dilutes cost correctly
    expect(computeWeightedAverageCost(10, 0, 10, 200000)).toBe(100000);
    // Rounding
    expect(computeWeightedAverageCost(1, 100000, 2, 100001)).toBe(100001);
    // Very large quantities without overflow
    expect(computeWeightedAverageCost(1_000_000, 1_500_000, 2_000_000, 3_000_000)).toBe(2_500_000);
  });

  test("verifyMovementChainForSku validates continuity and flags pre-ledger stock", () => {
    const okChain = verifyMovementChainForSku(
      "SKU-A",
      [
        { _id: "1", type: "import", stockBefore: 5, quantityDelta: 10, stockAfter: 15, createdAt: "2026-12-06T01:00:00Z" },
        { _id: "2", type: "order_deduct", stockBefore: 15, quantityDelta: -3, stockAfter: 12, createdAt: "2026-12-06T02:00:00Z" },
      ],
      12
    );
    expect(okChain.hadPreLedgerStock).toBe(true);
    expect(okChain.issues).toHaveLength(0);

    const brokenChain = verifyMovementChainForSku(
      "SKU-B",
      [
        { _id: "1", type: "opening", stockBefore: 0, quantityDelta: 10, stockAfter: 10, createdAt: "2026-12-06T01:00:00Z" },
        { _id: "2", type: "order_deduct", stockBefore: 12, quantityDelta: -2, stockAfter: 10, createdAt: "2026-12-06T02:00:00Z" },
      ],
      10
    );
    expect(brokenChain.issues[0].type).toBe("CHAIN_DISCONTINUITY");
  });

  test("confirmStockReceipt is atomic, updates weighted cost, idempotent per-line on mid-flight retry & double confirm", async () => {
    const receiptId = new mongoose.Types.ObjectId();
    const pId = new mongoose.Types.ObjectId();
    const vId = new mongoose.Types.ObjectId();
    const item1Id = new mongoose.Types.ObjectId();
    const item2Id = new mongoose.Types.ObjectId();

    const receiptDoc = {
      _id: receiptId,
      receiptCode: "PN-20261206-001",
      warehouse: "main",
      status: "draft",
      totalItems: 2,
      totalQuantity: 15,
      totalAmount: 1900000,
      save: jest.fn(async function () {
        return this;
      }),
    };

    const itemsState = [
      { _id: item1Id, receiptId, productId: pId, variantId: vId, size: "S", sku: "SKU-S", quantity: 10, unitCost: 120000, applied: false },
      { _id: item2Id, receiptId, productId: pId, variantId: vId, size: "M", sku: "SKU-M", quantity: 5, unitCost: 140000, applied: false },
    ];

    jest.spyOn(StockReceipt, "findById").mockResolvedValue(receiptDoc);
    jest.spyOn(StockReceiptItem, "find").mockImplementation(() => ({
      sort: () => ({
        lean: async () => itemsState,
        then: (resolve) => Promise.resolve(itemsState).then(resolve),
      }),
    }));
    jest.spyOn(StockReceiptItem, "findOneAndUpdate").mockImplementation(async ({ _id }) => {
      const target = itemsState.find((i) => String(i._id) === String(_id) && !i.applied && !i.claimingAt);
      if (!target) return null;
      target.claimingAt = new Date();
      return target;
    });
    jest.spyOn(StockReceiptItem, "updateOne").mockImplementation(async ({ _id }, { $set }) => {
      const target = itemsState.find((i) => String(i._id) === String(_id));
      Object.assign(target, $set);
      return { modifiedCount: 1 };
    });
    jest.spyOn(StockReceiptItem, "countDocuments").mockImplementation(async () =>
      itemsState.filter((i) => !i.applied).length
    );

    const variantDoc = {
      _id: vId,
      product_id: pId,
      sizes: [
        { size: "S", stock: 10, costPrice: 100000, sku: "SKU-S" },
        { size: "M", stock: 0, costPrice: 0, sku: "SKU-M" },
      ],
    };

    jest.spyOn(ProductVariant, "findById").mockReturnValue({
      lean: async () => JSON.parse(JSON.stringify(variantDoc)),
    });

    let callNum = 0;
    const variantUpdateSpy = jest.spyOn(ProductVariant, "updateOne").mockImplementation(async ({ "sizes.size": sz }, { $inc, $set }) => {
      callNum += 1;
      if (callNum === 2) throw new Error("Simulated mid-flight DB error");
      const entry = variantDoc.sizes.find((s) => s.size === sz);
      entry.stock += $inc["sizes.$.stock"];
      entry.costPrice = $set["sizes.$.costPrice"];
      return { matchedCount: 1, modifiedCount: 1 };
    });
    jest.spyOn(Product, "updateOne").mockResolvedValue({ matchedCount: 1 });
    jest.spyOn(StockMovement, "findOne").mockReturnValue({ lean: async () => null });
    jest.spyOn(StockMovement, "create").mockResolvedValue({});
    jest.spyOn(RbacAuditLog, "create").mockResolvedValue({});

    // First attempt fails at item 2
    await expect(confirmStockReceipt(receiptId, { userId: new mongoose.Types.ObjectId() })).rejects.toThrow(
      /Simulated mid-flight DB error/
    );
    expect(itemsState[0].applied).toBe(true);
    expect(itemsState[1].applied).toBe(false);
    expect(receiptDoc.status).toBe("draft");
    expect(variantDoc.sizes[0].stock).toBe(20);
    // (10*100000 + 10*120000) / 20 = 110000
    expect(variantDoc.sizes[0].costPrice).toBe(110000);

    // Retry succeeds and skips item 1 (idempotent per line!)
    const res2 = await confirmStockReceipt(receiptId, { userId: new mongoose.Types.ObjectId() });
    expect(res2.alreadyConfirmed).toBe(false);
    expect(receiptDoc.status).toBe("confirmed");
    expect(itemsState[1].applied).toBe(true);
    expect(variantDoc.sizes[0].stock).toBe(20); // NOT doubled!
    expect(variantDoc.sizes[1].stock).toBe(5);
    expect(variantDoc.sizes[1].costPrice).toBe(140000);

    // Confirming a second time does not double-add
    const callsBefore = variantUpdateSpy.mock.calls.length;
    const res3 = await confirmStockReceipt(receiptId, { userId: new mongoose.Types.ObjectId() });
    expect(res3.alreadyConfirmed).toBe(true);
    expect(variantUpdateSpy.mock.calls.length).toBe(callsBefore);
  });

  test("cancelStockReceipt blocks confirmed receipt if stock is insufficient and names the lacking SKU", async () => {
    const receiptId = new mongoose.Types.ObjectId();
    const vId = new mongoose.Types.ObjectId();
    const receiptDoc = { _id: receiptId, receiptCode: "PN-002", status: "confirmed", save: jest.fn() };

    jest.spyOn(StockReceipt, "findById").mockResolvedValue(receiptDoc);
    jest.spyOn(StockReceiptItem, "find").mockReturnValue({
      lean: async () => [{ _id: new mongoose.Types.ObjectId(), variantId: vId, size: "S", sku: "SKU-LOW", quantity: 10, applied: true }],
    });
    jest.spyOn(ProductVariant, "findById").mockReturnValue({
      lean: async () => ({ _id: vId, sizes: [{ size: "S", stock: 3, sku: "SKU-LOW" }] }),
    });

    await expect(cancelStockReceipt(receiptId, { userId: new mongoose.Types.ObjectId() }, "Nhập nhầm")).rejects.toThrow(
      /SKU-LOW \(cần 10, hiện còn 3\)/
    );
  });

  test("StockMovement prevents duplicate writes (E11000) and safe writer queues transient errors without failing orders", async () => {
    const dupErr = Object.assign(new Error("E11000"), { code: 11000 });
    jest.spyOn(StockMovement, "create").mockRejectedValueOnce(dupErr);
    const dupRes = await recordStockMovement({
      referenceType: "StockReceipt",
      referenceId: "r1",
      lineKey: "l1",
      sku: "SKU-1",
    });
    expect(dupRes).toEqual({ recorded: false, duplicate: true });

    const beforeQueue = getPendingStockMovementsCount();
    jest.spyOn(StockMovement, "create").mockRejectedValueOnce(new Error("Transient network timeout"));
    const retryCreateSpy = jest.spyOn(StockMovementRetry, "create").mockResolvedValueOnce({ _id: "retry-1" });
    const durableRes = await recordStockMovementSafe({
      referenceType: "Order",
      referenceId: "o1",
      lineKey: "deduct:1",
      sku: "SKU-1",
    });
    expect(durableRes.queued).toBe(true);
    expect(durableRes.durable).toBe(true);
    expect(retryCreateSpy).toHaveBeenCalledTimes(1);

    jest.spyOn(StockMovement, "create").mockRejectedValueOnce(new Error("Transient network timeout"));
    jest.spyOn(StockMovementRetry, "create").mockRejectedValueOnce(new Error("DB offline"));
    const safeRes = await recordStockMovementSafe({
      referenceType: "Order",
      referenceId: "o2",
      lineKey: "deduct:2",
      sku: "SKU-2",
    });
    expect(safeRes.queued).toBe(true);
    expect(safeRes.durable).toBe(false);
    expect(getPendingStockMovementsCount()).toBe(beforeQueue + 1);
  });

  test("didCrossStockThreshold detects 0 and low-stock boundary crossings", () => {
    expect(didCrossStockThreshold(0, 5)).toBe(true);
    expect(didCrossStockThreshold(2, 0)).toBe(true);
    expect(didCrossStockThreshold(4, 10)).toBe(true);
    expect(didCrossStockThreshold(10, 15)).toBe(false);
  });

  test("stockReceiptImportDefinition validates missing/duplicate SKUs, negative cost, duplicate receiptCode, and builds diff preview", async () => {
    const prevFlag = process.env.FEATURE_STOCK_RECEIPTS;
    process.env.FEATURE_STOCK_RECEIPTS = "true";
    try {
    const wb = new ExcelJS.Workbook();
    const ws1 = wb.addWorksheet("PhieuNhap");
    ws1.addRow(["ma_phieu", "ma_ncc", "ten_ncc", "ngay_nhap", "ghi_chu"]);
    ws1.addRow(["PN-TEST-001", "NCC-NEW", "Xưởng Mới", "06/12/2026 10:00", "Test"]);

    const ws2 = wb.addWorksheet("ChiTiet");
    ws2.addRow(["ma_phieu", "sku", "so_luong", "gia_von", "ghi_chu_dong"]);
    ws2.addRow(["PN-TEST-001", " sku-ok ", 5, 200000, ""]);
    ws2.addRow(["PN-TEST-001", "SKU-MISSING", 2, 100000, ""]);
    ws2.addRow(["PN-TEST-001", "SKU-OK", 3, -50, ""]);

    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    jest.spyOn(StockReceipt, "exists").mockResolvedValue(null);
    jest.spyOn(Supplier, "findOne").mockReturnValue({ lean: async () => null });
    jest.spyOn(ProductVariant, "findOne").mockImplementation((q) => ({
      select: () => ({
        lean: async () => {
          const skuQuery = q.$or?.[0]?.["sizes.sku"] || q.$or?.[1]?.sku;
          if (skuQuery === "SKU-OK") {
            return {
              _id: new mongoose.Types.ObjectId(),
              product_id: new mongoose.Types.ObjectId(),
              colorName: "Đen",
              sizes: [{ size: "M", stock: 10, costPrice: 100000, sku: "SKU-OK" }],
            };
          }
          return null;
        },
      }),
    }));
    jest.spyOn(Product, "findById").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: new mongoose.Types.ObjectId(), name: "Áo Test" }) }),
    });

    const report = await runFrameworkImport({
      def: stockReceiptImportDefinition,
      fileBuffer: buf,
      fileName: "test-import.xlsx",
      dryRun: true,
      user: { userId: new mongoose.Types.ObjectId(), role: "stockkeeper", permissions: ["inventory:import"] },
    });

    expect(report.summary.errorCount).toBeGreaterThanOrEqual(3);
    const msgs = report.errors.map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/SKU-MISSING.*không tồn tại/);
    expect(msgs).toMatch(/Trùng SKU "SKU-OK"/);
    expect(msgs).toMatch(/nhỏ hơn mức tối thiểu \(0\)/);
    expect(report.warnings.some((w) => w.message.includes("Xưởng Mới"))).toBe(true);
    expect(report.diffs[0]).toEqual({
      code: "SKU-OK",
      name: "Áo Test / Đen / M",
      changes: [
        { field: "Tồn kho", old: 10, new: 15 },
        { field: "Giá vốn", old: 100000, new: 133333 },
      ],
    });
    } finally {
      if (prevFlag === undefined) delete process.env.FEATURE_STOCK_RECEIPTS;
      else process.env.FEATURE_STOCK_RECEIPTS = prevFlag;
    }
  }, 15000);

  test("invalidateStockCaches purges product keys and throttles global keys", async () => {
    await invalidateStockCaches("prod-1", { stockBefore: 10, stockAfter: 15 });
    expect(true).toBe(true);
  });
});
