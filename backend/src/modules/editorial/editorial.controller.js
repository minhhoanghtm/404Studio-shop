import {
  EditorialCollection,
  JournalArticle,
  StoreSupportInfo,
} from "./editorial.model.js";
import { Product } from "../products/product.model.js";
import { enrichProductsForResponse } from "../products/productStats.service.js";
import { successResponse } from "../../common/responses/index.js";
import { AppError } from "../../common/exceptions/AppError.js";

export const listCollections = async (req, res, next) => {
  try {
    const items = await EditorialCollection.find({ is_active: true })
      .sort({ order: 1, createdAt: 1 })
      .lean();
    return successResponse(res, items);
  } catch (error) {
    next(error);
  }
};

export const getCollectionBySlug = async (req, res, next) => {
  try {
    const collection = await EditorialCollection.findOne({
      slug: req.params.slug,
      is_active: true,
    }).lean();
    if (!collection) {
      throw new AppError("Không tìm thấy bộ sưu tập.", 404);
    }

    let products = [];
    if (Array.isArray(collection.productSlugs) && collection.productSlugs.length > 0) {
      const rawProducts = await Product.find({
        slug: { $in: collection.productSlugs },
        is_active: true,
      })
        .populate({ path: "category_id", select: "name slug" })
        .populate({ path: "variants", match: { is_active: { $ne: false } } })
        .lean();
      products = await enrichProductsForResponse(rawProducts);
    }

    // Backfill with featured active products if slug list had fewer matches in DB
    if (products.length === 0) {
      const rawFeatured = await Product.find({ is_active: true })
        .populate({ path: "category_id", select: "name slug" })
        .populate({ path: "variants", match: { is_active: { $ne: false } } })
        .sort({ is_featured: -1, sold: -1 })
        .limit(4)
        .lean();
      products = await enrichProductsForResponse(rawFeatured);
    }

    return successResponse(res, { ...collection, products });
  } catch (error) {
    next(error);
  }
};

export const listJournalArticles = async (req, res, next) => {
  try {
    const filter = { is_active: true };
    if (req.query.category && req.query.category !== "all") {
      filter.category = String(req.query.category);
    }
    const items = await JournalArticle.find(filter)
      .sort({ order: 1, createdAt: 1 })
      .lean();
    return successResponse(res, items);
  } catch (error) {
    next(error);
  }
};

export const getJournalArticleBySlug = async (req, res, next) => {
  try {
    const article = await JournalArticle.findOne({
      slug: req.params.slug,
      is_active: true,
    }).lean();
    if (!article) {
      throw new AppError("Không tìm thấy bài viết.", 404);
    }
    return successResponse(res, article);
  } catch (error) {
    next(error);
  }
};

export const getSupportInfo = async (req, res, next) => {
  try {
    const doc = await StoreSupportInfo.findOne({ key: "default" }).lean();
    return successResponse(
      res,
      doc || { faqs: [], sizeChart: { women: [], men: [] } }
    );
  } catch (error) {
    next(error);
  }
};
