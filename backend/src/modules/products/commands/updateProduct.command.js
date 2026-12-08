import productRepository from "../product.repository.js";
import { AppError } from "../../../common/exceptions/AppError.js";
import { createSlug } from "../../../common/utils/slug.js";
import { toNoAccent } from "../../../common/utils/removeAccents.js";
import mongoose from "mongoose";
import { triggerProductVectorSync } from "../../ai/queues/vectorSync.queue.js";
import { invalidateProductSearchCache } from "../productSearchCache.helper.js";

export const updateProduct = async (id, productData, options = {}) => {
  const { variants, ...productBody } = productData;

  const updateFields = { ...productBody };
  if (Array.isArray(variants) && variants.length > 0) {
    updateFields.stock = variants.reduce((sum, v) => sum + Number(v.stock || 0), 0);
  } else if (productBody.stock !== undefined) {
    updateFields.stock = Number(productBody.stock);
  }

  if (productBody.name) {
    updateFields.name_no_accents = toNoAccent(productBody.name);
    if (!productBody.slug) {
      updateFields.slug = createSlug(productBody.name);
    }
  }

  const updatedProduct = options.expectedDescription !== undefined
    ? await productRepository.updateIfDescriptionMatches(id, options.expectedDescription, updateFields)
    : await productRepository.findByIdAndUpdate(id, updateFields);
  if (!updatedProduct) {
    if (options.expectedDescription !== undefined) throw new AppError("Mô tả sản phẩm đã thay đổi, vui lòng tạo đề xuất mới", 409);
    throw new AppError("Sản phẩm không tồn tại", 404);
  }

  if (Array.isArray(variants)) {
    await productRepository.deleteVariantsByProductId(new mongoose.Types.ObjectId(id));

    const variantDocs = variants
      .filter((variant) => variant?.color && variant?.image_url)
      .map((variant) => ({
        product_id: new mongoose.Types.ObjectId(id),
        color: variant.color,
        size: variant.size,
        stock: Number(variant.stock || 0),
        image_url: variant.image_url,
      }));

    if (variantDocs.length > 0) {
      await productRepository.insertManyVariants(variantDocs);
    }
  }

  triggerProductVectorSync(id).catch(() => {});
  invalidateProductSearchCache().catch(() => {});

  return updatedProduct;
};
