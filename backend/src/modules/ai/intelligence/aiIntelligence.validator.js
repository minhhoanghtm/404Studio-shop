import { z } from "zod";
import mongoose from "mongoose";

const objectIdSchema = z
  .string()
  .trim()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), { message: "ID không hợp lệ" });

export const productContentSchema = z.object({
  body: z
    .object({
      name: z.string().trim().max(200).optional().default(""),
      material: z.string().trim().max(200).optional().default(""),
      color: z.string().trim().max(120).optional().default(""),
      size: z.string().trim().max(120).optional().default(""),
      brand: z.string().trim().max(120).optional().default(""),
      price: z.union([z.number().min(0), z.string(), z.null()]).optional(),
      notes: z.string().trim().max(2000).optional().default(""),
      imageUrl: z.string().trim().max(1000).optional().default(""),
      regenerateField: z
        .enum([
          "name",
          "shortDescription",
          "description",
          "highlights",
          "tags",
          "seoTitle",
          "metaDescription",
          "seoKeywords",
          "slug",
        ])
        .nullable()
        .optional(),
      existingDraft: z.record(z.any()).nullable().optional(),
      provider: z.string().trim().optional().default("auto"),
    })
    .refine(
      (b) => Boolean(b.name || b.imageUrl || b.notes || b.material || b.existingDraft),
      { message: "Cần ít nhất ảnh sản phẩm hoặc thông tin mô tả đầu vào" }
    ),
  query: z.any().optional(),
  params: z.any().optional(),
});

export const analystQuerySchema = z.object({
  body: z.object({
    question: z
      .string({ required_error: "Vui lòng nhập câu hỏi phân tích" })
      .trim()
      .min(3, "Câu hỏi tối thiểu 3 ký tự")
      .max(800, "Câu hỏi tối đa 800 ký tự"),
    provider: z.string().trim().optional().default("auto"),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

export const supportAnalyzeSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    regenerate: z.boolean().optional().default(false),
  }).optional().default({}),
  query: z.any().optional(),
});

export const supportSendReplySchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    content: z.string().trim().min(1, "Nội dung phản hồi không được rỗng").max(4000),
  }),
  query: z.any().optional(),
});

export const fraudReviewSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    decision: z.enum(["review", "clear", "flag"]),
    note: z.string().trim().max(500).optional().default(""),
  }),
  query: z.any().optional(),
});

export const reviewActionSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    action: z.enum(["approve", "restore", "hide", "reject"]),
    reason: z.string().trim().max(500).optional().default(""),
  }),
  query: z.any().optional(),
});

export const idParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.any().optional(),
  query: z.any().optional(),
});
