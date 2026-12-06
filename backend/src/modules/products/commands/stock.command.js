import { Product, ProductVariant } from "../product.model.js";
import { AppError } from "../../../common/exceptions/AppError.js";
import { isStockReceiptsFeatureEnabled } from "../../inventory/inventory.constants.js";
import { recordStockMovementSafe } from "../../inventory/stockMovement.service.js";
import { invalidateStockCaches } from "../../inventory/stockCache.service.js";

export const deductStock = async (items, session = null, meta = {}) => {
  const applied = [];
  const movementEntries = [];
  try {
    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      const { product_id, variant_id, size, quantity } = item;
      const qty = Number(quantity);
      if (!product_id || qty <= 0) continue;

      if (variant_id) {
        // 1. Check if variant exists
        const variant = await ProductVariant.findOne({ _id: variant_id, product_id }).session(session);
        if (!variant) {
          throw new AppError("Biến thể sản phẩm không tồn tại hoặc đã bị xóa", 404);
        }

        const hasSizesArray = Array.isArray(variant.sizes) && variant.sizes.length > 0;
        const targetSize = hasSizesArray
          ? String(size || (variant.sizes.length === 1 ? variant.sizes[0].size : "")).trim().toUpperCase()
          : "";

        let result;
        let stockBefore = Number(variant.stock || 0);
        let skuForLog = variant.sku || `variant_${variant_id}`;
        if (hasSizesArray) {
          if (!targetSize) {
            throw new AppError(`Vui lòng chọn kích cỡ cho mẫu ${variant.colorName || variant.color}`, 400);
          }
          const sizeEntry = variant.sizes.find((s) => s.size === targetSize);
          stockBefore = sizeEntry ? Number(sizeEntry.stock || 0) : 0;
          skuForLog = sizeEntry?.sku || skuForLog;
          result = await ProductVariant.updateOne(
            {
              _id: variant_id,
              sizes: { $elemMatch: { size: targetSize, stock: { $gte: qty } } },
            },
            { $inc: { "sizes.$.stock": -qty, stock: -qty } },
            { session }
          );
          if (result.modifiedCount === 0) {
            const left = sizeEntry ? sizeEntry.stock : 0;
            throw new AppError(
              `Sản phẩm (Mẫu: ${variant.colorName || variant.color}, Cỡ: ${targetSize}) không đủ số lượng trong kho (Còn lại: ${left})`,
              400
            );
          }
        } else {
          result = await ProductVariant.updateOne(
            { _id: variant_id, stock: { $gte: qty } },
            { $inc: { stock: -qty } },
            { session }
          );
          if (result.modifiedCount === 0) {
            throw new AppError(
              `Sản phẩm (Màu: ${variant.color}, Cỡ: ${variant.size || "N/A"}) không đủ số lượng trong kho (Còn lại: ${variant.stock})`,
              400
            );
          }
        }

        const change = { product_id, variant_id, size: targetSize || null, hasSizesArray, qty, parentUpdated: false };
        applied.push(change);

        // 3. Synchronize parent Product total stock and sold count
        const parentResult = await Product.updateOne(
          { _id: product_id },
          { $inc: { stock: -qty, totalStock: -qty, sold: qty } },
          { session }
        );
        if (parentResult.matchedCount !== 1) throw new AppError("Sản phẩm không tồn tại hoặc đã bị xóa", 404);
        change.parentUpdated = true;

        movementEntries.push({
          productId: product_id,
          variantId: variant_id,
          size: targetSize || variant.size || "",
          sku: String(skuForLog).trim().toUpperCase(),
          type: "order_deduct",
          quantityDelta: -qty,
          stockBefore,
          stockAfter: Math.max(0, stockBefore - qty),
          unitCost: 0,
          referenceType: "Order",
          referenceId: String(meta.orderId || "pending"),
          lineKey: `deduct:${variant_id}:${targetSize || "DEFAULT"}:${idx}`,
          actorId: meta.actorId || null,
          note: meta.note || "Trừ kho khi đặt hàng",
        });
      } else {
      // 1. Check if product exists
      const product = await Product.findOne({ _id: product_id }).session(session);
      if (!product) {
        throw new AppError("Sản phẩm không tồn tại hoặc đã bị xóa", 404);
      }

      const stockBefore = Number(product.stock || 0);
      // 2. Atomic update product stock and sold count
      const result = await Product.updateOne(
        { _id: product_id, stock: { $gte: qty } },
        { $inc: { stock: -qty, sold: qty } },
        { session }
      );
      if (result.modifiedCount === 0) {
        throw new AppError(
          `Sản phẩm "${product.name}" không đủ số lượng trong kho (Còn lại: ${product.stock})`,
          400
        );
      }
      applied.push({ product_id, qty, parentUpdated: true });
      movementEntries.push({
        productId: product_id,
        variantId: null,
        size: "",
        sku: String(product.code || `PRODUCT_${product_id}`).trim().toUpperCase(),
        type: "order_deduct",
        quantityDelta: -qty,
        stockBefore,
        stockAfter: Math.max(0, stockBefore - qty),
        unitCost: 0,
        referenceType: "Order",
        referenceId: String(meta.orderId || "pending"),
        lineKey: `deduct:prod:${product_id}:${idx}`,
        actorId: meta.actorId || null,
        note: meta.note || "Trừ kho khi đặt hàng",
      });
    }
  }
    if (isStockReceiptsFeatureEnabled()) {
      for (const entry of movementEntries) {
        await recordStockMovementSafe(entry, { session });
        await invalidateStockCaches(entry.productId, {
          stockBefore: entry.stockBefore,
          stockAfter: entry.stockAfter,
        });
      }
    }
  } catch (error) {
    // Transactions roll back their own writes. Standalone MongoDB needs to
    // compensate earlier successful items when a later deduction fails.
    if (!session) {
      for (const change of applied.reverse()) {
        try {
          if (change.variant_id) {
            if (change.hasSizesArray && change.size) {
              await ProductVariant.updateOne(
                { _id: change.variant_id, product_id: change.product_id, "sizes.size": change.size },
                { $inc: { "sizes.$.stock": change.qty, stock: change.qty } }
              );
            } else {
              await ProductVariant.updateOne(
                { _id: change.variant_id, product_id: change.product_id },
                { $inc: { stock: change.qty } }
              );
            }
          }
          if (change.parentUpdated) await Product.updateOne({ _id: change.product_id }, { $inc: { stock: change.qty, totalStock: change.qty, sold: -change.qty } });
        } catch (rollbackError) {
          console.error("Stock deduction compensation failed:", rollbackError.message);
        }
      }
    }
    throw error;
  }
};

export const restoreStock = async (items, session = null, meta = {}) => {
  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx];
    const { product_id, variant_id, size, quantity } = item;
    const qty = Number(quantity);
    if (!product_id || qty <= 0) continue;

    if (variant_id) {
      const preVariant = await ProductVariant.findById(variant_id).select("sku size sizes stock").session(session).lean().catch(() => null);
      const targetSize = size ? String(size).trim().toUpperCase() : "";
      const preSizeEntry = targetSize && Array.isArray(preVariant?.sizes)
        ? preVariant.sizes.find((s) => s.size === targetSize)
        : null;
      const stockBefore = preSizeEntry ? Number(preSizeEntry.stock || 0) : Number(preVariant?.stock || 0);
      const skuForLog = preSizeEntry?.sku || preVariant?.sku || `variant_${variant_id}`;

      if (targetSize) {
        const res = await ProductVariant.updateOne(
          { _id: variant_id, "sizes.size": targetSize },
          { $inc: { "sizes.$.stock": qty, stock: qty } },
          { session }
        );
        if (res.matchedCount === 0) {
          await ProductVariant.updateOne({ _id: variant_id }, { $inc: { stock: qty } }, { session });
        }
      } else {
        await ProductVariant.updateOne(
          { _id: variant_id },
          { $inc: { stock: qty } },
          { session }
        );
      }

      // 2. Synchronize parent Product total stock and sold count
      await Product.updateOne(
        { _id: product_id },
        { $inc: { stock: qty, totalStock: qty, sold: -qty } },
        { session }
      );

      if (isStockReceiptsFeatureEnabled()) {
        await recordStockMovementSafe(
          {
            productId: product_id,
            variantId: variant_id,
            size: targetSize || preVariant?.size || "",
            sku: String(skuForLog).trim().toUpperCase(),
            type: "order_restore",
            quantityDelta: qty,
            stockBefore,
            stockAfter: stockBefore + qty,
            unitCost: 0,
            referenceType: "Order",
            referenceId: String(meta.orderId || item.order_id || "restore"),
            lineKey: `restore:${variant_id}:${targetSize || "DEFAULT"}:${idx}`,
            actorId: meta.actorId || null,
            note: meta.note || "Hoàn kho do hủy/hoàn đơn hàng",
          },
          { session }
        );
        await invalidateStockCaches(product_id, { stockBefore, stockAfter: stockBefore + qty });
      }
    } else {
      const preProduct = await Product.findById(product_id).select("code stock").session(session).lean().catch(() => null);
      const stockBefore = Number(preProduct?.stock || 0);
      // 1. Restore product stock and sold count
      await Product.updateOne(
        { _id: product_id },
        { $inc: { stock: qty, sold: -qty } },
        { session }
      );
      if (isStockReceiptsFeatureEnabled()) {
        await recordStockMovementSafe(
          {
            productId: product_id,
            variantId: null,
            size: "",
            sku: String(preProduct?.code || `PRODUCT_${product_id}`).trim().toUpperCase(),
            type: "order_restore",
            quantityDelta: qty,
            stockBefore,
            stockAfter: stockBefore + qty,
            unitCost: 0,
            referenceType: "Order",
            referenceId: String(meta.orderId || item.order_id || "restore"),
            lineKey: `restore:prod:${product_id}:${idx}`,
            actorId: meta.actorId || null,
            note: meta.note || "Hoàn kho do hủy/hoàn đơn hàng",
          },
          { session }
        );
        await invalidateStockCaches(product_id, { stockBefore, stockAfter: stockBefore + qty });
      }
    }
  }
};
