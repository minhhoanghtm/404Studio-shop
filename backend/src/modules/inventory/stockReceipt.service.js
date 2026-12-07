import crypto from "node:crypto";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import Supplier from "./supplier.model.js";
import StockReceipt from "./stockReceipt.model.js";
import StockReceiptItem from "./stockReceiptItem.model.js";
import StockMovement from "./stockMovement.model.js";
import { Product, ProductVariant } from "../products/product.model.js";
import { normalizeSkuValue } from "../products/sku.helper.js";
import { recordStockMovement } from "./stockMovement.service.js";
import { invalidateStockCaches } from "./stockCache.service.js";
import { assertInventoryWriteAllowed, DEFAULT_WAREHOUSE } from "./inventory.constants.js";
import { AppError } from "../../common/exceptions/AppError.js";
import RbacAuditLog from "../roles/auditLog.model.js";

export function computeWeightedAverageCost(currentStock, currentCost, addedQty, unitCost) {
  const safeStock = Math.max(0, Number(currentStock || 0));
  const safeCost = Math.max(0, Number(currentCost || 0));
  const qty = Math.max(0, Number(addedQty || 0));
  const newCost = Math.max(0, Number(unitCost || 0));
  if (safeStock + qty <= 0) return Math.round(newCost);
  return Math.round((safeStock * safeCost + qty * newCost) / (safeStock + qty));
}

export async function generateReceiptCode(date = new Date()) {
  const dt = new Date(date);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  const prefix = `PN-${y}${m}${d}`;

  for (let i = 0; i < 10; i += 1) {
    const suffix = String(Math.floor(100 + Math.random() * 900));
    const candidate = `${prefix}-${suffix}`;
    const exists = await StockReceipt.exists({ receiptCode: candidate });
    if (!exists) return candidate;
  }
  return `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

async function writeInventoryAuditLog({ actor, action, targetId, details = {}, reqMeta = {} }) {
  try {
    const actorId = actor?.userId || actor?._id;
    if (!actorId) return;
    await RbacAuditLog.create({
      actorId,
      actorEmail: actor?.email || "system@local",
      actorRole: actor?.role || "admin",
      action,
      targetId: String(targetId || ""),
      targetType: "system",
      details,
      ipAddress: reqMeta.ip || "unknown",
      userAgent: reqMeta.userAgent || "unknown",
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function findVariantAndSizeBySku(rawSku) {
  const sku = normalizeSkuValue(rawSku);
  if (!sku) return null;

  const variant = await ProductVariant.findOne({
    $or: [{ "sizes.sku": sku }, { sku }],
  })
    .select("_id product_id color colorName size sizes stock sku is_active")
    .lean();

  if (!variant) return null;

  const product = await Product.findById(variant.product_id)
    .select("_id name slug code stock totalStock")
    .lean();

  const sizeEntry = Array.isArray(variant.sizes)
    ? variant.sizes.find((s) => normalizeSkuValue(s.sku) === sku) ||
      (normalizeSkuValue(variant.sku) === sku ? variant.sizes[0] : null)
    : null;

  return {
    sku,
    product,
    variant,
    sizeEntry,
    size: sizeEntry ? sizeEntry.size : variant.size || "FREE",
    currentStock: sizeEntry ? Number(sizeEntry.stock || 0) : Number(variant.stock || 0),
    currentCost: sizeEntry ? Number(sizeEntry.costPrice || 0) : 0,
  };
}

export async function searchSkusForReceipt(q = "", limit = 20) {
  const term = String(q || "").trim();
  const filter = term
    ? {
        $or: [
          { "sizes.sku": { $regex: term, $options: "i" } },
          { sku: { $regex: term, $options: "i" } },
          { colorName: { $regex: term, $options: "i" } },
        ],
      }
    : {};

  const variants = await ProductVariant.find(filter)
    .select("_id product_id color colorName size sizes stock sku")
    .limit(limit)
    .lean();

  const productIds = [...new Set(variants.map((v) => v.product_id).filter(Boolean))];
  const products = await Product.find({ _id: { $in: productIds } })
    .select("_id name code")
    .lean();
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const rows = [];
  for (const v of variants) {
    const prod = productMap.get(String(v.product_id));
    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      for (const s of v.sizes) {
        if (!term || String(s.sku || "").toUpperCase().includes(term.toUpperCase()) || String(prod?.name || "").toLowerCase().includes(term.toLowerCase())) {
          rows.push({
            sku: s.sku,
            productId: String(v.product_id),
            variantId: String(v._id),
            productName: prod?.name || "",
            colorName: v.colorName || v.color || "",
            size: s.size,
            currentStock: Number(s.stock || 0),
            currentCost: Number(s.costPrice || 0),
          });
        }
      }
    } else if (v.sku) {
      rows.push({
        sku: v.sku,
        productId: String(v.product_id),
        variantId: String(v._id),
        productName: prod?.name || "",
        colorName: v.colorName || v.color || "",
        size: v.size || "FREE",
        currentStock: Number(v.stock || 0),
        currentCost: 0,
      });
    }
  }
  return rows.slice(0, limit);
}

export async function createManualStockReceipt(payload, actor, reqMeta = {}) {
  assertInventoryWriteAllowed();
  const {
    receiptCode: rawCode,
    supplierId,
    supplierCode,
    supplierName,
    importDate,
    note = "",
    items = [],
    confirmImmediately = false,
    isDemo = false,
  } = payload || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError("Phiếu nhập phải có ít nhất 1 dòng SKU", 400);
  }

  let supplier = null;
  if (supplierId && mongoose.isValidObjectId(supplierId)) {
    supplier = await Supplier.findById(supplierId).lean();
    if (!supplier) throw new AppError("Nhà cung cấp không tồn tại", 404);
  } else if (supplierCode) {
    supplier = await Supplier.findOne({ code: normalizeSkuValue(supplierCode) }).lean();
  }

  const finalSupplierName = supplier?.name || String(supplierName || "").trim();
  if (!finalSupplierName) {
    throw new AppError("Vui lòng chọn hoặc nhập tên nhà cung cấp", 400);
  }

  if (!supplier && finalSupplierName) {
    const newCode = normalizeSkuValue(supplierCode) || `NCC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    supplier = await Supplier.create({
      code: newCode,
      name: finalSupplierName,
      isDemo: Boolean(isDemo),
    });
  }

  const receiptCode = normalizeSkuValue(rawCode) || (await generateReceiptCode(importDate || new Date()));
  if (await StockReceipt.exists({ receiptCode })) {
    throw new AppError(`Mã phiếu "${receiptCode}" đã tồn tại`, 409);
  }

  const seenSkus = new Set();
  const resolvedItems = [];
  for (const row of items) {
    const sku = normalizeSkuValue(row.sku);
    const qty = Number(row.quantity);
    const unitCost = Number(row.unitCost);
    if (!sku) throw new AppError("SKU không được để trống", 400);
    if (seenSkus.has(sku)) throw new AppError(`Trùng SKU "${sku}" trong cùng phiếu nhập`, 400);
    seenSkus.add(sku);
    if (!Number.isInteger(qty) || qty < 1) throw new AppError(`Số lượng của SKU "${sku}" phải là số nguyên >= 1`, 400);
    if (!Number.isFinite(unitCost) || unitCost < 0) throw new AppError(`Giá vốn của SKU "${sku}" không được âm`, 400);

    const found = await findVariantAndSizeBySku(sku);
    if (!found) throw new AppError(`Không tìm thấy biến thể với SKU "${sku}"`, 404);

    resolvedItems.push({
      productId: found.product._id,
      variantId: found.variant._id,
      size: found.size,
      sku,
      productName: found.product?.name || "",
      colorName: found.variant?.colorName || found.variant?.color || "",
      quantity: qty,
      unitCost,
      lineTotal: Math.round(qty * unitCost),
      applied: false,
      note: String(row.note || "").trim(),
      isDemo: Boolean(isDemo),
    });
  }

  const totalItems = resolvedItems.length;
  const totalQuantity = resolvedItems.reduce((s, r) => s + r.quantity, 0);
  const totalAmount = resolvedItems.reduce((s, r) => s + r.lineTotal, 0);

  const receipt = await StockReceipt.create({
    receiptCode,
    warehouse: DEFAULT_WAREHOUSE,
    supplierId: supplier?._id || null,
    supplierCode: supplier?.code || "",
    supplierName: finalSupplierName,
    importDate: importDate ? new Date(importDate) : new Date(),
    status: "draft",
    totalItems,
    totalQuantity,
    totalAmount,
    note: String(note || "").trim(),
    createdBy: actor?.userId || actor?._id || null,
    isDemo: Boolean(isDemo),
  });

  const itemDocs = await StockReceiptItem.insertMany(
    resolvedItems.map((it) => ({ ...it, receiptId: receipt._id }))
  );

  await writeInventoryAuditLog({
    actor,
    action: "STOCK_RECEIPT_CREATE",
    targetId: receipt._id,
    details: { receiptCode, totalItems, totalQuantity, totalAmount },
    reqMeta,
  });

  if (confirmImmediately) {
    return await confirmStockReceipt(receipt._id, actor, reqMeta);
  }

  return { receipt, items: itemDocs };
}

const LINE_CLAIM_STALE_MS = 2 * 60 * 1000;

export async function confirmStockReceipt(receiptId, actor, reqMeta = {}) {
  assertInventoryWriteAllowed();
  const receipt = await StockReceipt.findById(receiptId);
  if (!receipt) throw new AppError("Không tìm thấy phiếu nhập kho", 404);
  if (receipt.status === "cancelled") {
    throw new AppError("Phiếu nhập đã bị hủy, không thể xác nhận", 400);
  }

  const items = await StockReceiptItem.find({ receiptId: receipt._id }).sort({ _id: 1 });
  if (receipt.status === "confirmed" && items.every((it) => it.applied)) {
    return { receipt, items, alreadyConfirmed: true };
  }

  for (const item of items) {
    if (item.applied) continue;

    const staleCutoff = new Date(Date.now() - LINE_CLAIM_STALE_MS);
    const claimed = await StockReceiptItem.findOneAndUpdate(
      {
        _id: item._id,
        applied: { $ne: true },
        $or: [{ claimingAt: null }, { claimingAt: { $exists: false } }, { claimingAt: { $lt: staleCutoff } }],
      },
      { $set: { claimingAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!claimed) continue;

    let stockUpdated = false;
    try {
      // Source-of-truth recovery: if a prior worker crashed AFTER $inc + StockMovement but BEFORE marking applied=true
      const existingMove = await StockMovement.findOne({
        referenceType: "StockReceipt",
        referenceId: String(receipt._id),
        lineKey: String(item._id),
      }).lean();

      if (existingMove) {
        await StockReceiptItem.updateOne(
          { _id: item._id },
          {
            $set: {
              applied: true,
              claimingAt: null,
              appliedAt: existingMove.createdAt || new Date(),
              stockBefore: existingMove.stockBefore,
              stockAfter: existingMove.stockAfter,
            },
          }
        );
        continue;
      }

      const variant = await ProductVariant.findById(item.variantId).lean();
      if (!variant) {
        throw new AppError(`Biến thể của SKU "${item.sku}" không còn tồn tại`, 404);
      }

      const hasSizes = Array.isArray(variant.sizes) && variant.sizes.length > 0;
      const sizeEntry = hasSizes
        ? variant.sizes.find((s) => s.size === item.size) ||
          variant.sizes.find((s) => normalizeSkuValue(s.sku) === item.sku)
        : null;

      const stockBefore = sizeEntry ? Number(sizeEntry.stock || 0) : Number(variant.stock || 0);
      const costBefore = sizeEntry ? Number(sizeEntry.costPrice || 0) : 0;
      const costAfter = computeWeightedAverageCost(stockBefore, costBefore, item.quantity, item.unitCost);
      const stockAfter = stockBefore + item.quantity;

      if (hasSizes && sizeEntry) {
        const upd = await ProductVariant.updateOne(
          { _id: item.variantId, "sizes.size": sizeEntry.size },
          {
            $inc: { "sizes.$.stock": item.quantity, stock: item.quantity },
            $set: { "sizes.$.costPrice": costAfter },
          }
        );
        if (upd.matchedCount === 0) {
          throw new AppError(`Không cập nhật được tồn kho cho SKU "${item.sku}"`, 500);
        }
      } else {
        await ProductVariant.updateOne(
          { _id: item.variantId },
          { $inc: { stock: item.quantity } }
        );
      }
      stockUpdated = true;

      await Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity, totalStock: item.quantity } }
      );

      await recordStockMovement({
        productId: item.productId,
        variantId: item.variantId,
        size: item.size,
        sku: item.sku,
        warehouse: receipt.warehouse || DEFAULT_WAREHOUSE,
        type: "import",
        quantityDelta: item.quantity,
        stockBefore,
        stockAfter,
        unitCost: item.unitCost,
        referenceType: "StockReceipt",
        referenceId: String(receipt._id),
        lineKey: String(item._id),
        actorId: actor?.userId || actor?._id || null,
        note: `Nhập kho phiếu ${receipt.receiptCode}`,
        isDemo: Boolean(receipt.isDemo),
      });

      await StockReceiptItem.updateOne(
        { _id: item._id },
        {
          $set: {
            applied: true,
            claimingAt: null,
            appliedAt: new Date(),
            stockBefore,
            stockAfter,
            costBefore,
            costAfter,
          },
        }
      );

      await invalidateStockCaches(item.productId, { stockBefore, stockAfter });
    } catch (err) {
      if (!stockUpdated) {
        await StockReceiptItem.updateOne({ _id: item._id }, { $set: { claimingAt: null } }).catch(() => {});
      }
      throw err;
    }
  }

  const remainingUnapplied = await StockReceiptItem.countDocuments({
    receiptId: receipt._id,
    applied: { $ne: true },
  });
  if (remainingUnapplied > 0) {
    throw new AppError("Chưa thể hoàn tất xác nhận toàn bộ dòng phiếu nhập", 500);
  }

  receipt.status = "confirmed";
  receipt.confirmedBy = actor?.userId || actor?._id || null;
  receipt.confirmedAt = new Date();
  await receipt.save();

  const finalItems = await StockReceiptItem.find({ receiptId: receipt._id }).sort({ _id: 1 }).lean();

  await writeInventoryAuditLog({
    actor,
    action: "STOCK_RECEIPT_CONFIRM",
    targetId: receipt._id,
    details: {
      receiptCode: receipt.receiptCode,
      totalItems: receipt.totalItems,
      totalQuantity: receipt.totalQuantity,
      totalAmount: receipt.totalAmount,
    },
    reqMeta,
  });

  return { receipt, items: finalItems, alreadyConfirmed: false };
}

export async function cancelStockReceipt(receiptId, actor, reason = "", reqMeta = {}) {
  assertInventoryWriteAllowed();
  const receipt = await StockReceipt.findById(receiptId);
  if (!receipt) throw new AppError("Không tìm thấy phiếu nhập kho", 404);
  if (receipt.status === "cancelled") {
    return { receipt, alreadyCancelled: true };
  }

  if (receipt.status === "draft") {
    receipt.status = "cancelled";
    receipt.cancelledBy = actor?.userId || actor?._id || null;
    receipt.cancelledAt = new Date();
    receipt.cancelReason = String(reason || "").trim();
    await receipt.save();

    await writeInventoryAuditLog({
      actor,
      action: "STOCK_RECEIPT_CANCEL_DRAFT",
      targetId: receipt._id,
      details: { receiptCode: receipt.receiptCode, reason: receipt.cancelReason },
      reqMeta,
    });
    return { receipt, alreadyCancelled: false };
  }

  // Confirmed receipt -> reverse applied items only if current stock is sufficient
  const items = await StockReceiptItem.find({ receiptId: receipt._id, applied: true }).lean();
  const insufficient = [];

  for (const item of items) {
    const variant = await ProductVariant.findById(item.variantId).lean();
    const sizeEntry = variant?.sizes?.find((s) => s.size === item.size);
    const currentStock = sizeEntry ? Number(sizeEntry.stock || 0) : Number(variant?.stock || 0);
    if (currentStock < item.quantity) {
      insufficient.push({
        sku: item.sku,
        required: item.quantity,
        available: currentStock,
      });
    }
  }

  if (insufficient.length > 0) {
    const detailText = insufficient
      .map((x) => `${x.sku} (cần ${x.required}, hiện còn ${x.available})`)
      .join("; ");
    throw new AppError(`Không đủ tồn kho để hủy phiếu: ${detailText}`, 400);
  }

  for (const item of items) {
    const existingCancelMove = await StockMovement.exists({
      referenceType: "StockReceipt",
      referenceId: String(receipt._id),
      lineKey: `cancel:${item._id}`,
    });
    if (existingCancelMove) continue;

    const variant = await ProductVariant.findById(item.variantId).lean();
    const hasSizes = Array.isArray(variant?.sizes) && variant.sizes.length > 0;
    const sizeEntry = hasSizes ? variant.sizes.find((s) => s.size === item.size) : null;
    const stockBefore = sizeEntry ? Number(sizeEntry.stock || 0) : Number(variant?.stock || 0);

    if (hasSizes && sizeEntry) {
      const upd = await ProductVariant.updateOne(
        {
          _id: item.variantId,
          sizes: { $elemMatch: { size: item.size, stock: { $gte: item.quantity } } },
        },
        { $inc: { "sizes.$.stock": -item.quantity, stock: -item.quantity } }
      );
      if (upd.modifiedCount === 0) {
        throw new AppError(`Không đủ tồn kho để hoàn tác SKU "${item.sku}"`, 400);
      }
    } else {
      const upd = await ProductVariant.updateOne(
        { _id: item.variantId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      );
      if (upd.modifiedCount === 0) {
        throw new AppError(`Không đủ tồn kho để hoàn tác SKU "${item.sku}"`, 400);
      }
    }

    await Product.updateOne(
      { _id: item.productId },
      { $inc: { stock: -item.quantity, totalStock: -item.quantity } }
    );

    const stockAfter = stockBefore - item.quantity;

    await recordStockMovement({
      productId: item.productId,
      variantId: item.variantId,
      size: item.size,
      sku: item.sku,
      warehouse: receipt.warehouse || DEFAULT_WAREHOUSE,
      type: "receipt_cancel",
      quantityDelta: -item.quantity,
      stockBefore,
      stockAfter,
      unitCost: item.unitCost,
      referenceType: "StockReceipt",
      referenceId: String(receipt._id),
      lineKey: `cancel:${item._id}`,
      actorId: actor?.userId || actor?._id || null,
      note: `Hủy phiếu nhập ${receipt.receiptCode}${reason ? `: ${reason}` : ""} (không tính lại giá vốn)`,
      isDemo: Boolean(receipt.isDemo),
    });

    await invalidateStockCaches(item.productId, { stockBefore, stockAfter });
  }

  receipt.status = "cancelled";
  receipt.cancelledBy = actor?.userId || actor?._id || null;
  receipt.cancelledAt = new Date();
  receipt.cancelReason = String(reason || "").trim();
  await receipt.save();

  await writeInventoryAuditLog({
    actor,
    action: "STOCK_RECEIPT_CANCEL_CONFIRMED",
    targetId: receipt._id,
    details: { receiptCode: receipt.receiptCode, reason: receipt.cancelReason },
    reqMeta,
  });

  return { receipt, alreadyCancelled: false };
}

export async function adjustSkuStockManual({ sku: rawSku, newStock, reason }, actor, reqMeta = {}) {
  assertInventoryWriteAllowed();
  const sku = normalizeSkuValue(rawSku);
  const targetQty = Number(newStock);
  const cleanReason = String(reason || "").trim();
  if (!sku) throw new AppError("SKU là bắt buộc", 400);
  if (!Number.isInteger(targetQty) || targetQty < 0) {
    throw new AppError("Tồn kho mới phải là số nguyên >= 0", 400);
  }
  if (!cleanReason) {
    throw new AppError("Vui lòng nhập lý do điều chỉnh tồn kho", 400);
  }

  const found = await findVariantAndSizeBySku(sku);
  if (!found) throw new AppError(`Không tìm thấy SKU "${sku}"`, 404);

  const stockBefore = found.currentStock;
  const delta = targetQty - stockBefore;
  if (delta === 0) return { sku, stockBefore, stockAfter: stockBefore, delta: 0 };

  if (found.sizeEntry) {
    await ProductVariant.updateOne(
      { _id: found.variant._id, "sizes.size": found.size },
      { $inc: { "sizes.$.stock": delta, stock: delta } }
    );
  } else {
    await ProductVariant.updateOne({ _id: found.variant._id }, { $inc: { stock: delta } });
  }

  await Product.updateOne(
    { _id: found.product._id },
    { $inc: { stock: delta, totalStock: delta } }
  );

  const refId = `ADJ-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  await recordStockMovement({
    productId: found.product._id,
    variantId: found.variant._id,
    size: found.size,
    sku,
    warehouse: DEFAULT_WAREHOUSE,
    type: "manual_adjust",
    quantityDelta: delta,
    stockBefore,
    stockAfter: targetQty,
    unitCost: found.currentCost || 0,
    referenceType: "ManualAdjust",
    referenceId: refId,
    lineKey: sku,
    actorId: actor?.userId || actor?._id || null,
    note: cleanReason,
  });

  await invalidateStockCaches(found.product._id, { stockBefore, stockAfter: targetQty });

  await writeInventoryAuditLog({
    actor,
    action: "STOCK_MANUAL_ADJUST",
    targetId: found.variant._id,
    details: { sku, stockBefore, stockAfter: targetQty, delta, reason: cleanReason },
    reqMeta,
  });

  return { sku, stockBefore, stockAfter: targetQty, delta };
}

export async function listStockReceipts({ status, supplierId, fromDate, toDate, q, page = 1, limit = 20 } = {}) {
  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (supplierId && mongoose.isValidObjectId(supplierId)) filter.supplierId = supplierId;
  if (fromDate || toDate) {
    filter.importDate = {};
    if (fromDate) filter.importDate.$gte = new Date(fromDate);
    if (toDate) filter.importDate.$lte = new Date(toDate);
  }
  if (q && String(q).trim()) {
    const term = String(q).trim();
    filter.$or = [
      { receiptCode: { $regex: term, $options: "i" } },
      { supplierName: { $regex: term, $options: "i" } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const [receipts, total] = await Promise.all([
    StockReceipt.find(filter)
      .populate("supplierId", "code name phone")
      .populate("createdBy", "fullName email")
      .populate("confirmedBy", "fullName email")
      .sort({ importDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    StockReceipt.countDocuments(filter),
  ]);

  return { receipts, total, page: pageNum, limit: limitNum };
}

export async function getStockReceiptDetail(receiptId) {
  const receipt = await StockReceipt.findById(receiptId)
    .populate("supplierId", "code name phone email address")
    .populate("createdBy", "fullName email")
    .populate("confirmedBy", "fullName email")
    .populate("cancelledBy", "fullName email")
    .lean();
  if (!receipt) throw new AppError("Không tìm thấy phiếu nhập kho", 404);

  const items = await StockReceiptItem.find({ receiptId: receipt._id }).sort({ _id: 1 }).lean();

  // For draft receipts, attach current live stock/cost preview
  const enrichedItems = [];
  for (const it of items) {
    if (receipt.status === "draft") {
      const live = await findVariantAndSizeBySku(it.sku);
      const curStock = live ? live.currentStock : 0;
      const curCost = live ? live.currentCost : 0;
      enrichedItems.push({
        ...it,
        currentStock: curStock,
        projectedStock: curStock + it.quantity,
        currentCost: curCost,
        projectedCost: computeWeightedAverageCost(curStock, curCost, it.quantity, it.unitCost),
      });
    } else {
      enrichedItems.push(it);
    }
  }

  return { receipt, items: enrichedItems };
}

export async function listSuppliers({ q, isActive } = {}) {
  const filter = {};
  if (isActive !== undefined && isActive !== "all") {
    filter.isActive = isActive === true || isActive === "true";
  }
  if (q && String(q).trim()) {
    const term = String(q).trim();
    filter.$or = [
      { code: { $regex: term, $options: "i" } },
      { name: { $regex: term, $options: "i" } },
      { phone: { $regex: term, $options: "i" } },
    ];
  }
  return await Supplier.find(filter).sort({ name: 1 }).lean();
}

export async function createSupplier(data) {
  assertInventoryWriteAllowed();
  const name = String(data?.name || "").trim();
  if (!name) throw new AppError("Tên nhà cung cấp là bắt buộc", 400);
  const code = normalizeSkuValue(data?.code) || `NCC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  if (await Supplier.exists({ code })) {
    throw new AppError(`Mã nhà cung cấp "${code}" đã tồn tại`, 409);
  }
  return await Supplier.create({
    code,
    name,
    phone: String(data?.phone || "").trim(),
    email: String(data?.email || "").trim().toLowerCase(),
    address: String(data?.address || "").trim(),
    taxCode: String(data?.taxCode || "").trim(),
    note: String(data?.note || "").trim(),
    isActive: data?.isActive !== false,
    isDemo: Boolean(data?.isDemo),
  });
}

export async function updateSupplier(id, data) {
  assertInventoryWriteAllowed();
  const supplier = await Supplier.findById(id);
  if (!supplier) throw new AppError("Không tìm thấy nhà cung cấp", 404);
  if (data.code !== undefined) {
    const newCode = normalizeSkuValue(data.code);
    if (!newCode) throw new AppError("Mã nhà cung cấp không được để trống", 400);
    const conflict = await Supplier.exists({ code: newCode, _id: { $ne: id } });
    if (conflict) throw new AppError(`Mã nhà cung cấp "${newCode}" đã tồn tại`, 409);
    supplier.code = newCode;
  }
  for (const field of ["name", "phone", "email", "address", "taxCode", "note"]) {
    if (data[field] !== undefined) supplier[field] = String(data[field] || "").trim();
  }
  if (data.isActive !== undefined) supplier.isActive = Boolean(data.isActive);
  return await supplier.save();
}

export async function deleteSupplier(id) {
  assertInventoryWriteAllowed();
  const usedInReceipt = await StockReceipt.exists({ supplierId: id });
  if (usedInReceipt) {
    const updated = await Supplier.findByIdAndUpdate(id, { $set: { isActive: false } }, { returnDocument: "after" });
    if (!updated) throw new AppError("Không tìm thấy nhà cung cấp", 404);
    return { deactivated: true, supplier: updated };
  }
  const deleted = await Supplier.findByIdAndDelete(id);
  if (!deleted) throw new AppError("Không tìm thấy nhà cung cấp", 404);
  return { deleted: true };
}

export async function listStockMovements({ sku, type, productId, fromDate, toDate, page = 1, limit = 30 } = {}) {
  const filter = {};
  if (sku && String(sku).trim()) filter.sku = { $regex: normalizeSkuValue(sku), $options: "i" };
  if (type && type !== "all") filter.type = type;
  if (productId && mongoose.isValidObjectId(productId)) filter.productId = productId;
  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = new Date(fromDate);
    if (toDate) filter.createdAt.$lte = new Date(toDate);
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));
  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .populate("productId", "name code")
      .populate("actorId", "fullName email")
      .sort({ createdAt: -1, _id: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  return { movements, total, page: pageNum, limit: limitNum };
}

export async function exportStockMovementsExcel(query = {}) {
  const { movements } = await listStockMovements({ ...query, page: 1, limit: 200 });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("SoBienDongKho");
  ws.columns = [
    { header: "Thời gian", key: "createdAt", width: 22 },
    { header: "SKU", key: "sku", width: 22 },
    { header: "Sản phẩm", key: "productName", width: 32 },
    { header: "Size", key: "size", width: 10 },
    { header: "Loại", key: "type", width: 16 },
    { header: "Thay đổi", key: "delta", width: 12 },
    { header: "Tồn trước", key: "before", width: 12 },
    { header: "Tồn sau", key: "after", width: 12 },
    { header: "Giá vốn", key: "unitCost", width: 14 },
    { header: "Chứng từ", key: "ref", width: 28 },
    { header: "Ghi chú", key: "note", width: 36 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const m of movements) {
    ws.addRow({
      createdAt: m.createdAt ? new Date(m.createdAt).toLocaleString("vi-VN") : "",
      sku: m.sku,
      productName: m.productId?.name || "",
      size: m.size || "",
      type: m.type,
      delta: m.quantityDelta,
      before: m.stockBefore,
      after: m.stockAfter,
      unitCost: m.unitCost || 0,
      ref: `${m.referenceType}:${m.referenceId}`,
      note: m.note || "",
    });
  }
  return await wb.xlsx.writeBuffer();
}
