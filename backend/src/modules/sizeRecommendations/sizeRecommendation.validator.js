import { z } from "zod";
import { validate } from "../../common/utils/validate.js";

const measurementsSchema = z.object({
  heightCm: z.coerce.number().min(100).max(250).optional().nullable(),
  weightKg: z.coerce.number().min(25).max(250).optional().nullable(),
  chestCm: z.coerce.number().min(50).max(180).optional().nullable(),
  waistCm: z.coerce.number().min(40).max(170).optional().nullable(),
  hipsCm: z.coerce.number().min(50).max(180).optional().nullable(),
  shoulderCm: z.coerce.number().min(25).max(80).optional().nullable(),
  footLengthCm: z.coerce.number().min(15).max(36).optional().nullable(),
  fitPreference: z.enum(["slim", "regular", "relaxed", "oversized"]).optional(),
  gender: z.enum(["Nam", "Nữ", "Unisex", ""]).optional(),
});

export const validateRecommendRequest = validate(
  z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i, "Mã sản phẩm không hợp lệ"),
    variantId: z.string().regex(/^[a-f\d]{24}$/i, "Mã biến thể không hợp lệ").optional().nullable(),
    measurements: measurementsSchema.optional().nullable(),
  })
);

export const validateUpdateProfileRequest = validate(measurementsSchema);
