import { z } from "zod";
import { zodObjectId } from "../../common/utils/schemas.js";

// Sub-schema for variants inside create/update product requests
// Uploaded images can be served by the local HTTP development server.
const isVariantImageUrl = (value) => {
  const isUploadPath = (pathname) => /^\/uploads\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|avif|png|jpe?g)$/i.test(pathname);
  if (value.startsWith("/")) return isUploadPath(value);
  try {
    const url = new URL(value);
    if (/^https:\/\//i.test(value)) return true;
    return /^http:\/\//i.test(value)
      && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      && !url.username && !url.password
      && isUploadPath(url.pathname);
  } catch {
    return false;
  }
};

const variantImageMessage = "Ảnh biến thể phải là link HTTPS hoặc ảnh tải lên của hệ thống";

const productVariantInputSchema = z.object({
  color: z.string().min(1, "Màu sắc biến thể không được để trống"),
  size: z.string().optional(),
  stock: z.number().int().nonnegative().optional(),
  image_url: z.string().optional(),
  imageUrls: z.array(z.string().refine(isVariantImageUrl, variantImageMessage)).max(12).optional(),
  color_code: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  sku: z.string().min(3).max(80).optional(),
  price: z.number().nonnegative().nullable().optional(),
  position: z.number().int().nonnegative().optional(),
  is_active: z.boolean().optional(),
});

const customSizeChartSchema = z.object({
  unit: z.string().trim().max(16).optional().default("cm"),
  columns: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
  rows: z.array(z.object({
    size: z.string().trim().max(24).optional().default(""),
    heightMin: z.number().min(0).max(300).nullable().optional(),
    heightMax: z.number().min(0).max(300).nullable().optional(),
    weightMin: z.number().min(0).max(300).nullable().optional(),
    weightMax: z.number().min(0).max(300).nullable().optional(),
    chest: z.string().trim().max(40).optional().default(""),
    waist: z.string().trim().max(40).optional().default(""),
    shoulder: z.string().trim().max(40).optional().default(""),
    length: z.string().trim().max(40).optional().default(""),
    extra: z.record(z.any()).optional().default({}),
  })).max(30).optional().default([]),
}).optional();

const adminFormVariantSchema = productVariantInputSchema.extend({
  sizes: z.array(z.object({
    size: z.string().trim().min(1),
    stock: z.number().int().min(0).max(1_000_000),
    costPrice: z.number().min(0).optional(),
    sku: z.string().min(3).max(80).optional(),
  })).min(1).optional(),
}).superRefine((variant, context) => {
  const names = variant.sizes?.map(({ size }) => size.toUpperCase());
  if (names && new Set(names).size !== names.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["sizes"], message: "Kích cỡ của mẫu bị trùng" });
  }
});

// Product schemas
export const createProductSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    name_no_accents: z.string().optional(),
    displayProduct: z.array(z.any()).optional(),
    category_id: zodObjectId,
    slug: z.string().optional(),
    description: z.string().optional(),
    tags: z.array(z.string().min(1)).optional(),
    style: z.string().optional(),
    style_tags: z.array(z.string().min(1)).optional(),
    old_price: z.number().nonnegative(),
    new_price: z.number().nonnegative(),
    stock: z.number().int().nonnegative().optional(),
    sold: z.number().int().nonnegative().optional(),
    rating: z.number().min(0).max(5).optional(),
    is_active: z.boolean().optional(),
    is_featured: z.boolean().optional(),
    weight: z.number().nonnegative().optional(),
    salePrice: z.number().positive().nullable().optional(),
    saleStartAt: z.union([z.string(), z.date()]).nullable().optional(),
    saleEndAt: z.union([z.string(), z.date()]).nullable().optional(),
    saleStock: z.number().int().nonnegative().nullable().optional(),
    variants: z.array(productVariantInputSchema).optional(),
  }).superRefine((data, context) => {
    if (data.salePrice !== undefined && data.salePrice !== null && data.salePrice >= data.new_price) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["salePrice"], message: "Giá sale phải nhỏ hơn giá gốc" });
    }
    if (data.saleStartAt && data.saleEndAt && new Date(data.saleEndAt) <= new Date(data.saleStartAt)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["saleEndAt"], message: "Thời gian kết thúc sale phải lớn hơn thời gian bắt đầu" });
    }
  }),
});

export const updateProductSchema = z.object({
  params: z.object({
    id: zodObjectId,
  }),
  body: z.object({
    name: z.string().optional(),
    name_no_accents: z.string().optional(),
    displayProduct: z.array(z.any()).optional(),
    category_id: zodObjectId.optional(),
    slug: z.string().optional(),
    description: z.string().optional(),
    tags: z.array(z.string().min(1)).optional(),
    style: z.string().optional(),
    style_tags: z.array(z.string().min(1)).optional(),
    old_price: z.number().nonnegative().optional(),
    new_price: z.number().nonnegative().optional(),
    stock: z.number().int().nonnegative().optional(),
    sold: z.number().int().nonnegative().optional(),
    rating: z.number().min(0).max(5).optional(),
    is_active: z.boolean().optional(),
    is_featured: z.boolean().optional(),
    weight: z.number().nonnegative().optional(),
    salePrice: z.number().positive().nullable().optional(),
    saleStartAt: z.union([z.string(), z.date()]).nullable().optional(),
    saleEndAt: z.union([z.string(), z.date()]).nullable().optional(),
    saleStock: z.number().int().nonnegative().nullable().optional(),
    variants: z.array(productVariantInputSchema).optional(),
  }).superRefine((data, context) => {
    if (data.salePrice !== undefined && data.salePrice !== null && data.new_price !== undefined && data.salePrice >= data.new_price) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["salePrice"], message: "Giá sale phải nhỏ hơn giá gốc" });
    }
    if (data.saleStartAt && data.saleEndAt && new Date(data.saleEndAt) <= new Date(data.saleStartAt)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["saleEndAt"], message: "Thời gian kết thúc sale phải lớn hơn thời gian bắt đầu" });
    }
  }),
});

const adminFormBody = z.object({
  name: z.string().min(1),
  slug: z.string().trim().optional(),
  code: z.string().trim().optional(),
  brand: z.string().trim().max(120).optional(),
  gender: z.enum(["Nam", "Nữ", "Unisex", ""]).optional(),
  displayProduct: z.array(z.any()).optional(),
  category_id: zodObjectId,
  sizeChartId: z.union([zodObjectId, z.literal("")]).nullable().optional(),
  customSizeChart: customSizeChartSchema,
  description: z.string().optional(),
  shortDescription: z.string().optional(),
  highlights: z.array(z.string()).optional(),
  fitDescription: z.string().optional(),
  material: z.string().optional(),
  composition: z.string().optional(),
  origin: z.string().optional(),
  craftDetails: z.array(z.string()).optional(),
  careInstructions: z.union([z.array(z.string()), z.string()]).optional(),
  returnPolicy: z.string().optional(),
  sizeGuideTip: z.string().optional(),
  tags: z.array(z.string().min(1)).optional(),
  style: z.string().optional(),
  style_tags: z.array(z.string().min(1)).optional(),
  occasion: z.array(z.string().min(1)).optional(),
  season: z.array(z.string().min(1)).optional(),
  searchKeywords: z.array(z.string().min(1)).optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  seoKeywords: z.array(z.string().min(1)).optional(),
  canonicalUrl: z.string().trim().max(500).optional(),
  aiMetadata: z.object({
    aiSuggestedFields: z.array(z.string()).optional(),
    lastGeneratedAt: z.union([z.string(), z.date()]).nullable().optional(),
  }).optional(),
  old_price: z.number().nonnegative(),
  new_price: z.number().nonnegative(),
  stock: z.number().int().nonnegative().optional(),
  sold: z.number().int().nonnegative().optional(),
  rating: z.number().min(0).max(5).optional(),
  is_active: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  weight: z.number().nonnegative().optional(),
  variants: z.array(adminFormVariantSchema).optional(),
}).superRefine((data, context) => {
  if (data.new_price > data.old_price) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["new_price"], message: "Giá khuyến mãi không được lớn hơn giá niêm yết" });
  }
  for (const [index, variant] of (data.variants || []).entries()) {
    if (variant.price != null && variant.price >= data.old_price) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["variants", index, "price"], message: "Đơn giá biến thể phải thấp hơn giá niêm yết gốc" });
    }
    if (variant.image_url && !isVariantImageUrl(variant.image_url)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["variants", index, "image_url"], message: variantImageMessage });
    }
  }
});

export const createAdminFormProductSchema = z.object({
  body: adminFormBody.refine((data) => Boolean(data.variants?.length), {
    path: ["variants"],
    message: "Vui lòng thêm ít nhất một biến thể trước khi lưu sản phẩm mới",
  }),
});
export const updateAdminFormProductSchema = z.object({
  params: z.object({ id: zodObjectId }),
  body: adminFormBody,
});

export const searchProductSchema = z.object({
  query: z.object({
    search: z.string().optional(),
    keyword: z.string().optional(),
    category: z.string().optional(),
    subCategory: z.string().optional(),
    sub_category: z.string().optional(),
    minPrice: z.string().optional(),
    maxPrice: z.string().optional(),
    rating: z.string().optional(),
    page: z.string().optional(),
    limit: z.string().optional(),
    sort: z.string().optional(),
    order: z.enum(["asc", "desc"]).optional(),
  }).passthrough(),
});

export const createVariantSchema = z.object({
  body: z.object({
    product_id: zodObjectId,
    color: z.string().min(1),
    size: z.string().optional(),
    stock: z.number().int().nonnegative().optional(),
    image_url: z.string().min(1),
  }),
});

export const updateVariantSchema = z.object({
  params: z.object({
    id: zodObjectId,
  }),
  body: z.object({
    color: z.string().optional(),
    size: z.string().optional(),
    stock: z.number().int().nonnegative().optional(),
    image_url: z.string().optional(),
  }),
});
