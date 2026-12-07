const MAX_SLUG_LENGTH = 80;

export const normalizeSkuValue = (val) => String(val || "").trim().toUpperCase();

const slugifyForSku = (value = "") =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

export const productSkuPrefix = (product = {}) =>
  slugifyForSku(product.slug || product.name || "")
    .split("-")
    .filter(Boolean)
    .slice(0, 6)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase() || "SP";

export const colorSkuCode = (color = "") => {
  const words =
    String(color || "")
      .replace(/\([^)]*\)/g, " ")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toUpperCase()
      .match(/[A-Z0-9]+/g) || [];
  if (words.length <= 1) return (words[0] || "MAU").slice(0, 6);
  return `${words[0][0]}${words.slice(1).join("")}`.slice(0, 6);
};

export const buildVariantSku = (product, color, size) =>
  `${productSkuPrefix(product)}-${colorSkuCode(color)}-${String(size || "FS").trim().toUpperCase()}`;

export const nextAvailableVariantSku = async (
  ProductVariantModel,
  baseSku,
  reservedSkus = new Set(),
  excludeVariantId = null
) => {
  const cleanBase = normalizeSkuValue(baseSku) || "SP-VAR";
  let suffix = 1;
  for (;;) {
    const candidate = suffix === 1 ? cleanBase : `${cleanBase}-${suffix}`;
    if (!reservedSkus.has(candidate)) {
      const query = { $or: [{ sku: candidate }, { "sizes.sku": candidate }] };
      if (excludeVariantId) {
        query._id = { $ne: excludeVariantId };
      }
      const exists = ProductVariantModel ? await ProductVariantModel.exists(query) : false;
      if (!exists) {
        reservedSkus.add(candidate);
        return candidate;
      }
    }
    suffix += 1;
  }
};

export const normalizeAndEnsureSizesSkus = async ({
  ProductModel,
  ProductVariantModel,
  productId,
  color = "Tiêu chuẩn",
  sizes = [],
  existingVariantId = null,
}) => {
  if (!Array.isArray(sizes) || sizes.length === 0) return sizes;
  const seen = new Set();
  let productInfo = null;
  const out = [];

  for (const rawEntry of sizes) {
    const entry = rawEntry && typeof rawEntry.toObject === "function" ? rawEntry.toObject() : { ...rawEntry };
    const normSku = normalizeSkuValue(entry.sku);
    if (normSku) {
      if (seen.has(normSku)) {
        throw new Error(`Trùng SKU "${normSku}" trong cùng một biến thể`);
      }
      seen.add(normSku);
      entry.sku = normSku;
    } else {
      if (!productInfo && productId && ProductModel) {
        productInfo = await ProductModel.findById(productId).select("name slug").lean();
      }
      const base = buildVariantSku(productInfo || { name: "San Pham", slug: "sp" }, color, entry.size || "FS");
      entry.sku = await nextAvailableVariantSku(ProductVariantModel, base, seen, existingVariantId);
    }
    out.push(entry);
  }
  return out;
};

