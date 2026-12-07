import { z } from "zod";
import mongoose from "mongoose";

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: "Mã ID không hợp lệ",
  });

const tagsSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(20, "Tối đa 20 thẻ tag")
  .optional()
  .default([]);

export const createOutfitSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Tên bộ phối đồ là bắt buộc" })
      .trim()
      .min(2, "Tên bộ phối đồ phải có ít nhất 2 ký tự")
      .max(160, "Tên bộ phối đồ tối đa 160 ký tự"),
    image: z.string().trim().optional().default(""),
    products: z
      .array(objectIdSchema)
      .min(2, "Một bộ phối đồ phải có ít nhất 2 sản phẩm")
      .max(10, "Một bộ phối đồ tối đa 10 sản phẩm"),
    tags: tagsSchema,
    isActive: z.boolean().optional().default(true),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

export const updateOutfitSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      name: z.string().trim().min(2, "Tên bộ phối đồ phải có ít nhất 2 ký tự").max(160).optional(),
      image: z.string().trim().optional(),
      products: z
        .array(objectIdSchema)
        .min(2, "Một bộ phối đồ phải có ít nhất 2 sản phẩm")
        .max(10, "Một bộ phối đồ tối đa 10 sản phẩm")
        .optional(),
      tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "Cần ít nhất một trường để cập nhật",
    }),
  query: z.any().optional(),
});

export const outfitIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z.any().optional(),
  query: z.any().optional(),
});

export const listOutfitsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    search: z.string().trim().optional().default(""),
    isActive: z
      .enum(["true", "false"])
      .optional(),
  }),
  body: z.any().optional(),
  params: z.any().optional(),
});
