import { z } from "zod";
import { validate } from "../../common/utils/validate.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

const isValidDateInput = (value) => {
  if (!value) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime());
};

const getProductKey = (item) => {
  const productId = item.productId || item.product_id || "";
  const variantId = item.variantId || item.variant_id || "";
  return `${String(productId)}:${variantId ? String(variantId) : ""}`;
};

const hasNoDuplicateProducts = (products) => {
  if (!Array.isArray(products)) return true;
  const seen = new Set();
  for (const item of products) {
    const key = getProductKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
};

export const saleProductItemSchema = z
  .object({
    productId: z.string().regex(objectIdRegex, "productId không hợp lệ").optional(),
    product_id: z.string().regex(objectIdRegex, "product_id không hợp lệ").optional(),
    variantId: z.string().regex(objectIdRegex, "variantId không hợp lệ").nullable().optional(),
    variant_id: z.string().regex(objectIdRegex, "variant_id không hợp lệ").nullable().optional(),
    salePrice: z.number().positive("Giá sale (salePrice) phải lớn hơn 0").optional(),
    sale_price: z.number().positive("Giá sale (sale_price) phải lớn hơn 0").optional(),
    saleStock: z
      .number()
      .int("Số lượng sale (saleStock) phải là số nguyên")
      .min(0, "Số lượng sale (saleStock) không được âm")
      .nullable()
      .optional(),
    quota: z
      .number()
      .int("Suất sale (quota) phải là số nguyên")
      .min(0, "Suất sale (quota) không được âm")
      .nullable()
      .optional(),
    perUserLimit: z
      .number()
      .int("Giới hạn mỗi khách hàng phải là số nguyên")
      .min(1, "Giới hạn mỗi khách hàng phải tối thiểu là 1")
      .nullable()
      .optional(),
    per_user_limit: z
      .number()
      .int("Giới hạn mỗi khách hàng phải là số nguyên")
      .min(1, "Giới hạn mỗi khách hàng phải tối thiểu là 1")
      .nullable()
      .optional(),
  })
  .strict()
  .refine((item) => Boolean(item.productId || item.product_id), {
    message: "Mỗi sản phẩm phải có productId",
    path: ["productId"],
  })
  .refine(
    (item) => item.salePrice !== undefined || item.sale_price !== undefined,
    {
      message: "Mỗi sản phẩm phải có giá sale (salePrice)",
      path: ["salePrice"],
    }
  );

export const createSaleSchema = z
  .object({
    name: z
      .string({ required_error: "Tên chương trình sale là bắt buộc" })
      .trim()
      .min(1, "Tên chương trình sale không được để trống")
      .max(200, "Tên chương trình sale tối đa 200 ký tự"),
    slug: z
      .string()
      .trim()
      .lowercase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug chỉ chứa chữ thường, số và dấu gạch ngang")
      .optional(),
    description: z.string().trim().max(1000).optional(),
    saleStartAt: z.union([z.string(), z.date()]).optional(),
    startAt: z.union([z.string(), z.date()]).optional(),
    saleEndAt: z.union([z.string(), z.date()]).optional(),
    endAt: z.union([z.string(), z.date()]).optional(),
    priority: z.number().int().default(0).optional(),
    status: z.enum(["draft", "scheduled", "active", "paused"]).optional(),
    products: z
      .array(saleProductItemSchema, { required_error: "Danh sách sản phẩm sale là bắt buộc" })
      .min(1, "Chương trình sale phải có ít nhất 1 sản phẩm")
      .max(100, "Tối đa 100 sản phẩm cho mỗi chương trình sale"),
  })
  .strict()
  .refine(
    (data) => isValidDateInput(data.saleStartAt ?? data.startAt),
    {
      message: "Thời gian bắt đầu sale (saleStartAt) không hợp lệ",
      path: ["saleStartAt"],
    }
  )
  .refine(
    (data) => isValidDateInput(data.saleEndAt ?? data.endAt),
    {
      message: "Thời gian kết thúc sale (saleEndAt) không hợp lệ",
      path: ["saleEndAt"],
    }
  )
  .refine(
    (data) => {
      const start = new Date(data.saleStartAt ?? data.startAt);
      const end = new Date(data.saleEndAt ?? data.endAt);
      return Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && end > start;
    },
    {
      message: "Thời gian kết thúc (saleEndAt) phải lớn hơn thời gian bắt đầu (saleStartAt)",
      path: ["saleEndAt"],
    }
  )
  .refine((data) => hasNoDuplicateProducts(data.products), {
    message: "Danh sách sản phẩm không được chứa sản phẩm/biến thể trùng lặp",
    path: ["products"],
  });

export const updateSaleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Tên chương trình sale không được để trống")
      .max(200, "Tên chương trình sale tối đa 200 ký tự")
      .optional(),
    description: z.string().trim().max(1000).optional(),
    saleStartAt: z.union([z.string(), z.date()]).optional(),
    startAt: z.union([z.string(), z.date()]).optional(),
    saleEndAt: z.union([z.string(), z.date()]).optional(),
    endAt: z.union([z.string(), z.date()]).optional(),
    priority: z.number().int().optional(),
    status: z.enum(["draft", "scheduled", "active", "paused", "ended"]).optional(),
    products: z
      .array(saleProductItemSchema)
      .min(1, "Chương trình sale phải có ít nhất 1 sản phẩm")
      .max(100, "Tối đa 100 sản phẩm cho mỗi chương trình sale")
      .optional(),
  })
  .strict()
  .refine(
    (data) => {
      const rawStart = data.saleStartAt ?? data.startAt;
      return rawStart === undefined || isValidDateInput(rawStart);
    },
    {
      message: "Thời gian bắt đầu sale (saleStartAt) không hợp lệ",
      path: ["saleStartAt"],
    }
  )
  .refine(
    (data) => {
      const rawEnd = data.saleEndAt ?? data.endAt;
      return rawEnd === undefined || isValidDateInput(rawEnd);
    },
    {
      message: "Thời gian kết thúc sale (saleEndAt) không hợp lệ",
      path: ["saleEndAt"],
    }
  )
  .refine(
    (data) => {
      const rawStart = data.saleStartAt ?? data.startAt;
      const rawEnd = data.saleEndAt ?? data.endAt;
      if (rawStart === undefined || rawEnd === undefined) return true;
      return new Date(rawEnd) > new Date(rawStart);
    },
    {
      message: "Thời gian kết thúc (saleEndAt) phải lớn hơn thời gian bắt đầu (saleStartAt)",
      path: ["saleEndAt"],
    }
  )
  .refine((data) => hasNoDuplicateProducts(data.products), {
    message: "Danh sách sản phẩm không được chứa sản phẩm/biến thể trùng lặp",
    path: ["products"],
  });

export const validateCreateSale = validate(createSaleSchema);
export const validateUpdateSale = validate(updateSaleSchema);
