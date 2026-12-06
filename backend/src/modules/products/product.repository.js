// src/modules/products/product.repository.js

import { Product, ProductVariant } from "./product.model.js";

class ProductRepository {
  // ---------- Product methods ----------
  async find(query = {}, sort = { createdAt: -1 }, skip = 0, limit = 10) {
    return await Product.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate("variants")
      .lean();
  }

  // Find random products with optional session and index hint
  async findRandomProducts(filter = {}, limit = 20) {
    return await Product.aggregate([
      { $match: filter },
      { $sample: { size: limit } },
    ])
  }

  // Paginated find with optional session and index hint
  async findPaginated(query = {}, sort = { createdAt: -1 }, skip = 0, limit = 10, options = {}) {
    const { session, hint } = options;
    let q = Product.find(query).sort(sort).skip(skip).limit(limit).populate("variants");
    if (session) q = q.session(session);
    if (hint) q = q.hint(hint);
    return await q.lean();
  }

  async findWithoutPagination(query = {}, sort = { createdAt: -1 }) {
    return await Product.find(query).sort(sort).populate("variants").lean();
  }

  async findById(id, options = {}) {
    const { session } = options;
    let q = Product.findById(id);
    if (session) q = q.session(session);
    return await q;
  }

  async findByIdWithVariants(id, options = {}) {
    const { session, lean = true } = options;
    let q = Product.findById(id)
      .populate({ path: "variants", options: { sort: { isDefault: -1, position: 1 } } })
      .populate("sizeChartId");
    if (session) q = q.session(session);
    if (lean) q = q.lean();
    return await q;
  }

  async findOneWithVariants(query, options = {}) {
    const { session, lean = true } = options;
    let q = Product.findOne(query)
      .populate({ path: "variants", options: { sort: { isDefault: -1, position: 1 } } })
      .populate("sizeChartId");
    if (session) q = q.session(session);
    if (lean) q = q.lean();
    return await q;
  }

  async findOne(query, options = {}) {
    const { session } = options;
    let q = Product.findOne(query);
    if (session) q = q.session(session);
    return await q;
  }

  async create(productData, options = {}) {
    const { session } = options;
    if (session) {
      const docs = await Product.create([productData], { session });
      return docs[0];
    }
    return await Product.create(productData);
  }

  async findByIdAndUpdate(id, updateData, options = { returnDocument: 'after' }) {
    return await Product.findByIdAndUpdate(id, updateData, options);
  }

  async updateIfDescriptionMatches(id, expectedDescription, updateData) {
    const description = expectedDescription === '' ? { $in: ['', null] } : expectedDescription;
    return await Product.findOneAndUpdate({ _id: id, description }, updateData, { returnDocument: 'after' });
  }

  async findByIdAndDelete(id, options = {}) {
    const { session } = options;
    if (session) {
      return await Product.findByIdAndDelete(id).session(session);
    }
    return await Product.findByIdAndDelete(id);
  }

  async countDocuments(query = {}) {
    return await Product.countDocuments(query);
  }

  // ---------- Variant methods ----------
  async createVariant(variantData, options = {}) {
    const { session } = options;
    const variant = new ProductVariant(variantData);
    if (session) return await variant.save({ session });
    return await variant.save();
  }

  async findVariants(query = {}, options = {}) {
    const { session } = options;
    let q = ProductVariant.find(query).lean();
    if (session) q = q.session(session);
    return await q;
  }

  async findVariantById(id, options = {}) {
    const { session } = options;
    let q = ProductVariant.findById(id);
    if (session) q = q.session(session);
    return await q;
  }

  async findVariantByIdAndUpdate(id, updateData, options = { returnDocument: 'after' }) {
    if (
      Array.isArray(updateData?.sizes) ||
      Array.isArray(updateData?.$set?.sizes) ||
      updateData?.$push?.sizes
    ) {
      const existing = await ProductVariant.findById(id);
      if (!existing) return null;
      if (Array.isArray(updateData?.sizes)) {
        Object.assign(existing, updateData);
        return await existing.save();
      }
      if (Array.isArray(updateData?.$set?.sizes)) {
        Object.assign(existing, updateData.$set);
        return await existing.save();
      }
      if (updateData?.$push?.sizes) {
        const toPush = Array.isArray(updateData.$push.sizes?.$each)
          ? updateData.$push.sizes.$each
          : [updateData.$push.sizes];
        existing.sizes = [...(existing.sizes || []), ...toPush];
        return await existing.save();
      }
    }
    return await ProductVariant.findByIdAndUpdate(id, updateData, options);
  }

  async findVariantByIdAndDelete(id, options = {}) {
    const { session } = options;
    let q = ProductVariant.findByIdAndDelete(id);
    if (session) q = q.session(session);
    return await q;
  }

  async deleteVariantsByProductId(productId, options = {}) {
    const { session } = options;
    let q = ProductVariant.deleteMany({ product_id: productId });
    if (session) q = q.session(session);
    return await q;
  }

  async insertManyVariants(variantDocs, options = {}) {
    const { session } = options;
    if (session) {
      return await ProductVariant.insertMany(variantDocs, { ordered: false, session });
    }
    return await ProductVariant.insertMany(variantDocs, { ordered: false });
  }
}

export default new ProductRepository();
