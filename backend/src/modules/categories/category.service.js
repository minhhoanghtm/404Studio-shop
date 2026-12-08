import categoryRepository from "./category.repository.js";
import { createSlug } from "../../common/utils/slug.js";
import { AppError } from "../../common/exceptions/AppError.js";
import Product from "../products/product.model.js";
import { invalidateCategoriesCache, withCategoriesCache } from "./categoryCache.helper.js";

class CategoryService {
  async getAllCategories() {
    return await withCategoriesCache("all", async () => {
      const [categories, stats] = await Promise.all([
        categoryRepository.findAll(),
        Product.aggregate([
          { $match: { category_id: { $ne: null } } },
          {
            $group: {
              _id: "$category_id",
              productCount: { $sum: 1 },
              totalStock: {
                $sum: { $ifNull: ["$totalStock", { $ifNull: ["$stock", 0] }] },
              },
            },
          },
        ]),
      ]);

      const statMap = new Map(
        stats.map((s) => [
          String(s._id),
          { productCount: Number(s.productCount || 0), totalStock: Number(s.totalStock || 0) },
        ])
      );

      return categories.map((cat) => {
        const s = statMap.get(String(cat._id)) || { productCount: 0, totalStock: 0 };
        return {
          ...cat,
          productCount: s.productCount,
          totalStock: s.totalStock,
        };
      });
    });
  }

  async getCategoryById(id) {
    return await withCategoriesCache(`id:${id}`, async () => {
      const category = await categoryRepository.findById(id);
      if (!category) {
        throw new AppError("Không tìm thấy danh mục", 404);
      }
      return category;
    });
  }

  async createCategory(categoryData) {
    const { name, image } = categoryData;
    if (!name || !image) {
      throw new AppError("Tên danh mục và hình ảnh là bắt buộc", 400);
    }
    const slug = createSlug(name);
    const created = await categoryRepository.create({
      name,
      image,
      slug,
    });
    await invalidateCategoriesCache();
    return created;
  }

  async updateCategory(id, categoryData) {
    const { name, image } = categoryData;
    const updateData = {};
    if (name) {
      updateData.name = name;
      updateData.slug = createSlug(name);
    }
    if (image) {
      updateData.image = image;
    }

    const updated = await categoryRepository.findByIdAndUpdate(id, updateData);
    if (!updated) {
      throw new AppError("Không tìm thấy danh mục", 404);
    }
    await invalidateCategoriesCache();
    return updated;
  }

  async deleteCategory(id) {
    // Block delete if category still has products with remaining stock > 0
    const products = await Product.find({ category_id: id })
      .select("totalStock stock")
      .lean();
    if (products.length > 0) {
      const totalStock = products.reduce(
        (sum, p) => sum + Number(p.totalStock ?? p.stock ?? 0),
        0
      );
      if (totalStock > 0) {
        throw new AppError(
          `Không thể xóa danh mục này vì vẫn còn ${products.length} sản phẩm (tổng tồn kho ${totalStock})`,
          400
        );
      }
    }

    const deleted = await categoryRepository.findByIdAndDelete(id);
    if (!deleted) {
      throw new AppError("Không tìm thấy danh mục", 404);
    }
    await invalidateCategoriesCache();
    return deleted;
  }
}

export default new CategoryService();
