import crypto from "node:crypto";
import mongoose from "mongoose";
import { Product, ProductVariant, recomputeProductAggregates } from "./product.model.js";
import { toNoAccent } from "../../common/utils/removeAccents.js";
import { AppError } from "../../common/exceptions/AppError.js";
import { triggerProductVectorSync } from "../ai/queues/vectorSync.queue.js";

import {
  buildVariantSku as buildVariantSkuFromHelper,
  nextAvailableVariantSku as findNextAvailableVariantSku,
  normalizeSkuValue,
} from "./sku.helper.js";
const MAX_SLUG_LENGTH = 80;
const MAX_CREATE_ATTEMPTS = 6;
const MAX_STOCK = 1_000_000;

export const normalizeVariantColorKey = (value = "") => String(value)
  .replace(/\([^)]*\)/g, " ")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[đĐ]/g, "d")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "")
  .trim();

export const buildVariantSku = buildVariantSkuFromHelper;

const nextAvailableVariantSku = async (baseSku, reservedSkus = new Set()) =>
  findNextAvailableVariantSku(ProductVariant, baseSku, reservedSkus);

export const slugifyProductName = (value = "") => {
  const normalized = String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

  return normalized || `san-pham-${crypto.randomBytes(4).toString("hex")}`;
};

const withSuffix = (base, suffix) => {
  if (!suffix) return base;
  const postfix = `-${suffix}`;
  return `${base.slice(0, MAX_SLUG_LENGTH - postfix.length).replace(/-+$/g, "")}${postfix}`;
};

const isDuplicateSlugError = (error) => error?.code === 11000 && (error?.keyPattern?.slug || error?.keyValue?.slug);

const nextAvailableSlug = async (name, startAt = 1) => {
  const base = slugifyProductName(name);
  let suffix = startAt;
  for (;;) {
    const candidate = withSuffix(base, suffix === 1 ? "" : suffix);
    // The unique DB index remains the authority. This check simply avoids normal collisions.
    if (!(await Product.exists({ slug: candidate }))) return { base, suffix, candidate };
    suffix += 1;
  }
};

const normalizePayload = (payload) => {
  const { variants = [], ...product } = payload;
  if (product.sizeChartId === "" || product.sizeChartId === undefined) {
    product.sizeChartId = null;
  }
  if (typeof product.code === "string") {
    product.code = product.code.trim() || undefined;
  }
  if (Array.isArray(product.careInstructions)) {
    product.careInstructions = product.careInstructions
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .join("\n");
  }
  const finalStock = Array.isArray(variants)
    ? variants
        .filter((variant) => variant.is_active !== false)
        .reduce((sum, variant) => {
          if (Array.isArray(variant.sizes) && variant.sizes.length > 0) {
            return sum + variant.sizes.reduce((s, item) => s + Number(item.stock || 0), 0);
          }
          return sum + Number(variant.stock || 0);
        }, 0)
    : Number(product.stock || 0);
  if (!Number.isInteger(finalStock) || finalStock < 0 || finalStock > MAX_STOCK) {
    throw new AppError("Tồn kho biến thể không hợp lệ", 400);
  }
  return { product, variants, finalStock };
};

const saveVariants = async (product, variants, session) => {
  const seenColors = new Set();
  const seenCombos = new Set();
  const reservedSkus = new Set();
  const documents = [];

  // Support both new color-level variants (with sizes[]) and legacy flat variants (color + size)
  const hasStructured = variants.some((v) => Array.isArray(v?.sizes) && v.sizes.length > 0);

  if (hasStructured) {
    for (const [position, variant] of variants.entries()) {
      const colorName = String(variant?.colorName || variant?.color || "Tiêu chuẩn").trim();
      const colorHex = String(variant?.colorHex || variant?.color_code || "#1E1E24").trim();
      const colorKey = normalizeVariantColorKey(colorName) || "tieuchuan";
      if (seenColors.has(colorKey)) throw new AppError(`Mẫu màu "${colorName}" bị trùng`, 409);
      seenColors.add(colorKey);

      const sizes = [];
      for (const s of variant.sizes || []) {
        const sizeName = String(s?.size || "FREE").trim().toUpperCase();
        const stock = Number(s?.stock ?? 0);
        if (!sizeName || !Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) {
          throw new AppError("Mỗi size cần tên và tồn kho nguyên không âm", 400);
        }
        const manualSku = normalizeSkuValue(s?.sku);
        let sku;
        if (manualSku) {
          if (reservedSkus.has(manualSku)) {
            throw new AppError(`SKU "${manualSku}" bị trùng trong cùng sản phẩm`, 409);
          }
          reservedSkus.add(manualSku);
          sku = manualSku;
        } else {
          sku = await nextAvailableVariantSku(buildVariantSku(product, colorName, sizeName), reservedSkus);
        }
        sizes.push({ size: sizeName, stock, sku });
      }
      const totalStock = sizes.reduce((sum, s) => sum + s.stock, 0);
      const imgs = Array.isArray(variant?.images) && variant.images.length > 0
        ? variant.images.map((im, idx) => ({
            url: typeof im === "string" ? im : im.url,
            kind: im?.kind === "detail" ? "detail" : "gallery",
            alt: im?.alt || `${product.name} - ${colorName}`,
            order: Number.isInteger(im?.order) ? im.order : idx,
            variants: im?.variants || [],
            lowRes: Boolean(im?.lowRes),
            blurDataURL: im?.blurDataURL || "",
            dominantColor: im?.dominantColor || "",
            fit: im?.fit === "contain" ? "contain" : "cover",
          }))
        : (variant.imageUrls ?? [variant?.image_url || product.displayProduct?.[0] || ""])
            .map((url, order) => ({ url, kind: "gallery", order }));

      documents.push({
        product_id: product._id,
        color: colorName,
        colorName,
        color_code: colorHex,
        colorHex,
        color_key: colorKey,
        isDefault: variant?.isDefault !== undefined ? Boolean(variant.isDefault) : position === 0,
        size: sizes.length === 1 ? sizes[0].size : "__MULTI__",
        sizes,
        stock: totalStock,
        sku: normalizeSkuValue(variant?.sku) || (await nextAvailableVariantSku(buildVariantSku(product, colorName, "VAR"), reservedSkus)),
        price: variant?.price ?? null,
        oldPrice: variant?.oldPrice ?? product.old_price ?? null,
        salePrice: variant?.salePrice ?? null,
        saleStartAt: variant?.saleStartAt ?? null,
        saleEndAt: variant?.saleEndAt ?? null,
        image_url: imgs[0]?.url || "",
        images: imgs.filter((im) => im.url),
        position: Number.isInteger(variant?.position) ? variant.position : position,
        is_active: variant?.is_active !== false,
      });
    }
  } else {
    for (const [position, variant] of variants.entries()) {
      const color = String(variant?.color || "").trim();
      const size = String(variant?.size || "").trim().toUpperCase();
      const colorKey = normalizeVariantColorKey(color);
      const stock = Number(variant?.stock);
      if (!color || !colorKey || !size || !Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) {
        throw new AppError("Mỗi biến thể cần màu, size và tồn kho nguyên không âm", 400);
      }
      const combination = `${colorKey}:${size}`;
      if (seenCombos.has(combination)) throw new AppError(`Biến thể ${color} / ${size} bị trùng`, 409);
      seenCombos.add(combination);
      if (variant.price !== undefined && variant.price !== null && Number(variant.price) > Number(product.old_price)) {
        throw new AppError("Giá biến thể không được lớn hơn giá niêm yết", 400);
      }
      const manualSku = normalizeSkuValue(variant.sku);
      let sku;
      if (manualSku) {
        if (reservedSkus.has(manualSku)) {
          throw new AppError(`SKU "${manualSku}" bị trùng trong cùng sản phẩm`, 409);
        }
        reservedSkus.add(manualSku);
        sku = manualSku;
      } else {
        sku = await nextAvailableVariantSku(buildVariantSku(product, color, size), reservedSkus);
      }
      const imgUrl = variant.image_url || product.displayProduct?.[0];
      const imageUrls = variant.imageUrls ?? (imgUrl ? [imgUrl] : []);
      documents.push({
        product_id: product._id,
        color,
        colorName: color,
        color_code: variant.color_code || "#1E1E24",
        colorHex: variant.color_code || "#1E1E24",
        color_key: colorKey,
        isDefault: position === 0,
        size,
        sizes: [{ size, stock, sku }],
        stock,
        sku,
        price: variant.price ?? null,
        image_url: imageUrls[0] || "",
        images: imageUrls.map((url, order) => ({ url, kind: "gallery", order })),
        position: Number.isInteger(variant.position) ? variant.position : position,
        is_active: variant.is_active !== false,
      });
    }
  }
  if (documents.length) await ProductVariant.insertMany(documents, { ordered: false, session });
};

const buildProductCode = (id) => `AV-${id.toString().toUpperCase()}`;

export const createAdminFormProduct = async (payload) => {
  const { product, variants, finalStock } = normalizePayload(payload);
  const productId = new mongoose.Types.ObjectId();
  let suffix = 1;

  for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
    const candidate = await nextAvailableSlug(product.name, suffix);
    try {
      const created = await Product.create({
          ...product,
          _id: productId,
          code: product.code || buildProductCode(productId),
          slug: candidate.candidate,
          name_no_accents: toNoAccent(product.name),
          stock: finalStock,
      });
      try {
        await saveVariants(created, variants);
        await recomputeProductAggregates(created._id);
      } catch (error) {
        await Product.deleteOne({ _id: created._id });
        throw error;
      }
      triggerProductVectorSync(created._id).catch(() => {});
      return created;
    } catch (error) {
      if (!isDuplicateSlugError(error) || attempt === MAX_CREATE_ATTEMPTS - 1) throw error;
      suffix = candidate.suffix + 1;
    }
  }
  throw new AppError("Không thể tạo slug duy nhất cho sản phẩm", 409);
};

export const updateAdminFormProduct = async (id, payload) => {
  const { product, variants, finalStock } = normalizePayload(payload);
  const updated = await Product.findById(id);
  if (!updated) throw new AppError("Sản phẩm không tồn tại", 404);
  Object.assign(updated, {
    ...product,
    code: product.code || updated.code || buildProductCode(updated._id),
    name_no_accents: toNoAccent(product.name),
    stock: finalStock,
  });
  // Deliberately do not assign slug: product links are stable after creation.
  await updated.save();
  if (Array.isArray(variants)) {
    await ProductVariant.deleteMany({ product_id: updated._id });
    await saveVariants(updated, variants);
  }
  await recomputeProductAggregates(updated._id);
  triggerProductVectorSync(updated._id).catch(() => {});
  return updated;
};
