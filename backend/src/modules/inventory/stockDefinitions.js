/**
 * Single Source of Truth for Inventory & Stock Definitions across AI Tools,
 * Admin Filters, Dashboard, and Storefront.
 */

export const LOW_STOCK_THRESHOLD = Math.max(
  1,
  Number.parseInt(process.env.LOW_STOCK_THRESHOLD || "5", 10) || 5
);

export function computeEffectiveProductStock(product, variants = []) {
  if (!Array.isArray(variants) || variants.length === 0) {
    return Math.max(0, Number(product?.totalStock ?? product?.stock ?? 0));
  }
  let total = 0;
  for (const variant of variants) {
    if (Array.isArray(variant?.sizes) && variant.sizes.length > 0) {
      for (const size of variant.sizes) {
        if (size?.is_active !== false) {
          total += Math.max(0, Number(size?.stock || 0));
        }
      }
    } else {
      total += Math.max(0, Number(variant?.stock || 0));
    }
  }
  return total;
}

export function countOutOfStockSizes(variants = []) {
  let count = 0;
  for (const variant of variants) {
    if (Array.isArray(variant?.sizes) && variant.sizes.length > 0) {
      for (const size of variant.sizes) {
        if (size?.is_active !== false && Number(size?.stock || 0) <= 0) {
          count += 1;
        }
      }
    } else if (Number(variant?.stock || 0) <= 0) {
      count += 1;
    }
  }
  return count;
}

export function isOutOfStockProduct(effectiveStock, isActive = true) {
  return Boolean(isActive) && Number(effectiveStock) <= 0;
}

export function isLowStockProduct(effectiveStock, isActive = true, threshold = LOW_STOCK_THRESHOLD) {
  const s = Number(effectiveStock);
  return Boolean(isActive) && s >= 1 && s <= threshold;
}

export function summarizeInventoryMetrics(allProducts = [], variantMap = new Map(), threshold = LOW_STOCK_THRESHOLD) {
  let totalActiveProducts = 0;
  let totalInactiveProducts = 0;
  let totalStockUnits = 0;
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let outOfStockVariantSizesCount = 0;
  let stockMismatchCount = 0;

  for (const product of allProducts) {
    const isActive = product?.is_active !== false;
    const variants = variantMap.get(String(product._id)) || [];
    const effectiveStock = computeEffectiveProductStock(product, variants);
    const declaredStock = Math.max(0, Number(product?.totalStock ?? product?.stock ?? 0));

    if (isActive) {
      totalActiveProducts += 1;
      totalStockUnits += effectiveStock;
      if (isOutOfStockProduct(effectiveStock, true)) {
        outOfStockCount += 1;
      } else if (isLowStockProduct(effectiveStock, true, threshold)) {
        lowStockCount += 1;
      }
      outOfStockVariantSizesCount += countOutOfStockSizes(variants);
      if (variants.length > 0 && declaredStock !== effectiveStock) {
        stockMismatchCount += 1;
      }
    } else {
      totalInactiveProducts += 1;
    }
  }

  return {
    totalProducts: allProducts.length,
    totalActiveProducts,
    totalInactiveProducts,
    totalStockUnits,
    outOfStockCount,
    lowStockCount,
    outOfStockVariantSizesCount,
    stockMismatchCount,
    lowStockThreshold: threshold,
  };
}
