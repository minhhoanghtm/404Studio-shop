import mongoose from "mongoose";
import {
  EditorialCollection,
  JournalArticle,
  JournalBookmark,
  StoreSupportInfo,
} from "./editorial.model.js";
import { Product } from "../products/product.model.js";
import { enrichProductsForResponse } from "../products/productStats.service.js";
import { successResponse } from "../../common/responses/index.js";
import { AppError } from "../../common/exceptions/AppError.js";

function slugifyVietnamese(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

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
    if (req.query?.category && req.query.category !== "all") {
      filter.category = String(req.query.category);
    }

    const hasPagination = req.query?.page !== undefined || req.query?.limit !== undefined;
    if (!hasPagination) {
      const items = await JournalArticle.find(filter)
        .sort({ is_featured: -1, order: 1, createdAt: 1 })
        .lean();
      return successResponse(res, items);
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(24, Math.max(1, Number.parseInt(req.query.limit, 10) || 6));
    const skip = (page - 1) * limit;

    const [items, total, categories, explicitFeatured] = await Promise.all([
      JournalArticle.find(filter)
        .sort({ is_featured: -1, order: 1, createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      JournalArticle.countDocuments(filter),
      JournalArticle.distinct("category", { is_active: true }),
      page === 1
        ? JournalArticle.find({ is_active: true, is_featured: true })
            .sort({ order: 1, createdAt: 1 })
            .limit(5)
            .lean()
        : Promise.resolve([]),
    ]);

    const featured =
      explicitFeatured.length > 0
        ? explicitFeatured
        : page === 1 && items.length > 0 && (!req.query.category || req.query.category === "all")
          ? [items[0]]
          : [];

    return successResponse(res, {
      articles: items,
      featured,
      categories: (categories || []).filter(Boolean),
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + items.length < total,
      },
    });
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

    let relatedArticles = [];
    if (req.query?.includeRelated === "true") {
      relatedArticles = await JournalArticle.find({
        is_active: true,
        slug: { $ne: article.slug },
        ...(article.category ? { category: article.category } : {}),
      })
        .sort({ order: 1, createdAt: -1 })
        .limit(3)
        .lean();

      if (relatedArticles.length < 3) {
        const existingSlugs = [article.slug, ...relatedArticles.map((r) => r.slug)];
        const fallback = await JournalArticle.find({
          is_active: true,
          slug: { $nin: existingSlugs },
        })
          .sort({ order: 1, createdAt: -1 })
          .limit(3 - relatedArticles.length)
          .lean();
        relatedArticles = [...relatedArticles, ...fallback];
      }
      return successResponse(res, { ...article, relatedArticles });
    }

    return successResponse(res, article);
  } catch (error) {
    next(error);
  }
};

export const getBookmarkedArticles = async (req, res, next) => {
  try {
    const rows = await JournalBookmark.find({ userId: req.user.userId })
      .select("articleId")
      .lean();
    return successResponse(
      res,
      rows.map((r) => String(r.articleId))
    );
  } catch (error) {
    next(error);
  }
};

export const toggleBookmarkArticle = async (req, res, next) => {
  try {
    const articleId = req.params.id;
    if (!mongoose.isValidObjectId(articleId)) {
      throw new AppError("Mã bài viết không hợp lệ.", 400);
    }
    const exists = await JournalArticle.findOne({ _id: articleId, is_active: true }).select("_id").lean();
    if (!exists) {
      throw new AppError("Không tìm thấy bài viết.", 404);
    }

    const removed = await JournalBookmark.findOneAndDelete({
      userId: req.user.userId,
      articleId,
    });
    if (removed) {
      return successResponse(res, { bookmarked: false, articleId: String(articleId) }, "Đã bỏ lưu bài viết");
    }

    await JournalBookmark.create({
      userId: req.user.userId,
      articleId,
    });
    return successResponse(res, { bookmarked: true, articleId: String(articleId) }, "Đã lưu bài viết");
  } catch (error) {
    next(error);
  }
};

export const adminListJournalArticles = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query?.category && req.query.category !== "all") {
      filter.category = String(req.query.category);
    }
    if (req.query?.search) {
      const q = String(req.query.search).trim();
      filter.$or = [
        { title: { $regex: q, $options: "i" } },
        { excerpt: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
      ];
    }
    const items = await JournalArticle.find(filter)
      .sort({ is_featured: -1, order: 1, createdAt: -1 })
      .lean();
    return successResponse(res, items);
  } catch (error) {
    next(error);
  }
};

export const adminCreateJournalArticle = async (req, res, next) => {
  try {
    const payload = req.body || {};
    const title = String(payload.title || "").trim();
    const coverImage = String(payload.coverImage || "").trim();
    if (!title) {
      throw new AppError("Tiêu đề bài viết là bắt buộc.", 400);
    }
    if (!coverImage) {
      throw new AppError("Ảnh bìa (coverImage) là bắt buộc.", 400);
    }

    let slug = slugifyVietnamese(payload.slug || title);
    if (!slug) slug = `atelier-journal-${Date.now()}`;
    const existingSlug = await JournalArticle.findOne({ slug }).select("_id").lean();
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const sections = Array.isArray(payload.sections)
      ? payload.sections
          .filter((s) => s && (s.heading || s.paragraph))
          .map((s) => ({
            heading: String(s.heading || "Nội dung").trim(),
            paragraph: String(s.paragraph || "").trim(),
            ...(s.quote ? { quote: String(s.quote).trim() } : {}),
            ...(s.image ? { image: String(s.image).trim() } : {}),
          }))
      : [];

    const created = await JournalArticle.create({
      slug,
      title,
      excerpt: String(payload.excerpt || "").trim(),
      category: String(payload.category || "Thời trang").trim(),
      author: String(payload.author || "Atelier Vérité").trim(),
      date:
        String(payload.date || "").trim() ||
        new Intl.DateTimeFormat("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(new Date()),
      readTime: String(payload.readTime || "5 phút đọc").trim(),
      coverImage,
      sections,
      order: Number(payload.order) || 0,
      is_active: payload.is_active !== false,
      is_featured: Boolean(payload.is_featured),
      seoTitle: String(payload.seoTitle || "").trim(),
      metaDescription: String(payload.metaDescription || "").trim(),
    });

    return successResponse(res, created, "Tạo bài viết tạp chí thành công", 201);
  } catch (error) {
    next(error);
  }
};

export const adminUpdateJournalArticle = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Mã bài viết không hợp lệ.", 400);
    }
    const payload = req.body || {};
    const updates = {};
    const stringFields = [
      "title",
      "excerpt",
      "category",
      "author",
      "date",
      "readTime",
      "coverImage",
      "seoTitle",
      "metaDescription",
    ];
    for (const field of stringFields) {
      if (payload[field] !== undefined) {
        updates[field] = String(payload[field]).trim();
      }
    }
    if (payload.slug !== undefined) {
      updates.slug = slugifyVietnamese(payload.slug);
    }
    if (payload.order !== undefined) {
      updates.order = Number(payload.order) || 0;
    }
    if (payload.is_active !== undefined) {
      updates.is_active = Boolean(payload.is_active);
    }
    if (payload.is_featured !== undefined) {
      updates.is_featured = Boolean(payload.is_featured);
    }
    if (Array.isArray(payload.sections)) {
      updates.sections = payload.sections
        .filter((s) => s && (s.heading || s.paragraph))
        .map((s) => ({
          heading: String(s.heading || "Nội dung").trim(),
          paragraph: String(s.paragraph || "").trim(),
          ...(s.quote ? { quote: String(s.quote).trim() } : {}),
          ...(s.image ? { image: String(s.image).trim() } : {}),
        }));
    }

    const updated = await JournalArticle.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
    if (!updated) {
      throw new AppError("Không tìm thấy bài viết.", 404);
    }

    return successResponse(res, updated, "Cập nhật bài viết thành công");
  } catch (error) {
    next(error);
  }
};

export const adminDeleteJournalArticle = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Mã bài viết không hợp lệ.", 400);
    }
    const deleted = await JournalArticle.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw new AppError("Không tìm thấy bài viết.", 404);
    }
    await JournalBookmark.deleteMany({ articleId: id });
    return successResponse(res, { id }, "Đã xóa bài viết");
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
