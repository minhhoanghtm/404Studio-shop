import crypto from "crypto";
import mongoose from "mongoose";
import Review from "../../reviews/review.model.js";
import ReviewSummary from "../models/reviewSummary.model.js";
import { resolveActiveProduct, summarizeReviewsData } from "./productInsights.service.js";

const VISIBLE_REVIEW_STATUSES = ["approved", "pending"];

const DURABILITY_PATTERN =
  /(?:độ\s*bền|do\s*ben|bền|ben|giặt|giat|phai\s*màu|phai\s*mau|xù\s*lông|xu\s*long|bai\s*nhão|bai\s*nhao|giữ\s*form|giu\s*form)/iu;

function computeReviewSourceHash(reviews = []) {
  const sig = reviews
    .map((r) => `${r._id || ""}:${r.rating || 0}:${r.status || ""}:${r.updatedAt || r.createdAt || ""}`)
    .join("|");
  return crypto.createHash("sha1").update(sig).digest("hex");
}

function buildStructuredReviewHighlights(rawSummary, reviews = []) {
  const total = rawSummary.total_reviews || 0;
  const verifiedPurchaseCount = reviews.filter((r) => Boolean(r?.order)).length;

  const aspectBreakdown = (rawSummary.aspect_insights || []).map((a) => {
    const sharePct = total > 0 ? Math.round((a.mentions / total) * 100) : 0;
    const scopePrefix =
      sharePct >= 40 ? "Đa số khách nhắc tới" : sharePct >= 20 ? "Nhiều khách đề cập" : "Một số khách nhận xét";
    const sentimentNote =
      a.sentiment === "positive"
        ? "với phản hồi tích cực"
        : a.sentiment === "negative"
          ? "có điểm cần lưu ý"
          : "với ý kiến đa chiều";
    return {
      aspect: a.aspect,
      label: a.label,
      mentions: a.mentions,
      positiveMentions: a.positive_mentions,
      negativeMentions: a.negative_mentions,
      sentiment: a.sentiment,
      summary: `${scopePrefix} (${a.mentions}/${total} đánh giá) ${sentimentNote}.`,
      sampleQuotes: a.sample_quotes || [],
    };
  });

  // Add explicit durability aspect if real reviews mention it
  let durMentions = 0;
  let durPos = 0;
  let durNeg = 0;
  const durQuotes = [];
  for (const rev of reviews) {
    const text = String(rev?.comment || "").trim();
    if (!text || !DURABILITY_PATTERN.test(text)) continue;
    durMentions++;
    if (Number(rev.rating || 0) >= 4) durPos++;
    else if (Number(rev.rating || 0) <= 2) durNeg++;
    if (durQuotes.length < 2) durQuotes.push(text.slice(0, 140));
  }
  if (durMentions > 0 && !aspectBreakdown.some((a) => a.aspect === "durability")) {
    aspectBreakdown.push({
      aspect: "durability",
      label: "Độ bền & giữ phom sau giặt",
      mentions: durMentions,
      positiveMentions: durPos,
      negativeMentions: durNeg,
      sentiment: durPos > durNeg ? "positive" : durNeg > durPos ? "negative" : "mixed",
      summary: `${durMentions}/${total} đánh giá đề cập đến độ bền / giữ phom.`,
      sampleQuotes: durQuotes,
    });
  }

  // Loved points (majority / positive grounded highlights)
  const lovedPoints = [];
  for (const asp of aspectBreakdown.filter((a) => a.sentiment === "positive").slice(0, 4)) {
    const sample = asp.sampleQuotes?.[0];
    lovedPoints.push(
      sample
        ? `${asp.label} (${asp.positiveMentions}/${total} đánh giá khen) — VD: "${sample}"`
        : `${asp.label} được ${asp.positiveMentions}/${total} đánh giá khen ngợi.`
    );
  }
  if (lovedPoints.length === 0 && Array.isArray(rawSummary.pros)) {
    for (const pro of rawSummary.pros.slice(0, 3)) {
      lovedPoints.push(pro);
    }
  }

  // Caution points (clearly distinguishing minority vs majority — never conflating!)
  const cautionPoints = [];
  const lowRatedCount = (rawSummary.neutral_count || 0) + (rawSummary.negative_count || 0);
  for (const asp of aspectBreakdown.filter((a) => a.negativeMentions > 0).slice(0, 3)) {
    const isMinority = total > 0 && asp.negativeMentions / total < 0.4;
    const prefix = isMinority
      ? `Ý kiến thiểu số (${asp.negativeMentions}/${total} đánh giá)`
      : `Nhiều khách lưu ý (${asp.negativeMentions}/${total} đánh giá)`;
    cautionPoints.push(`${prefix} về ${asp.label.toLowerCase()}.`);
  }
  if (Array.isArray(rawSummary.cons) && rawSummary.cons.length > 0) {
    const isMinority = total > 0 && lowRatedCount / total < 0.4;
    const label = isMinority
      ? `Một số khách hàng góp ý (${lowRatedCount}/${total} đánh giá)`
      : `Lưu ý từ khách hàng (${lowRatedCount}/${total} đánh giá)`;
    for (const con of rawSummary.cons.slice(0, 2)) {
      cautionPoints.push(`${label}: "${con}"`);
    }
  }

  return {
    verifiedPurchaseCount,
    aspectBreakdown,
    lovedPoints: [...new Set(lovedPoints)].slice(0, 5),
    cautionPoints: [...new Set(cautionPoints)].slice(0, 4),
  };
}

/**
 * Invalidates cached ReviewSummary in MongoDB when a review is added, moderated, or deleted.
 */
export async function invalidateReviewSummaryCache(productId) {
  if (!productId || !mongoose.Types.ObjectId.isValid(productId)) return;
  try {
    await ReviewSummary.deleteOne({ product: new mongoose.Types.ObjectId(productId) });
  } catch {
    // Soft-fail if DB is unavailable in isolated unit tests
  }
}

/**
 * Returns cached or freshly computed grounded AI Review Summary for a product.
 * Automatically re-computes when source reviews hash changes (new/edited/moderated review).
 */
export async function getOrComputeReviewSummary(productIdOrSlug, { forceRefresh = false } = {}) {
  const product = await resolveActiveProduct(productIdOrSlug);
  if (!product) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Không tìm thấy sản phẩm tương ứng.",
    };
  }

  // Fast cache check BEFORE hydrating 200 populated Review + User documents
  if (!forceRefresh) {
    try {
      const existing = await ReviewSummary.findOne({ product: product._id }).lean();
      if (existing) {
        const [visibleCount, latestReview] = await Promise.all([
          Review.countDocuments({
            product: product._id,
            status: { $in: VISIBLE_REVIEW_STATUSES },
          }),
          Review.findOne({
            product: product._id,
            status: { $in: VISIBLE_REVIEW_STATUSES },
          })
            .sort({ updatedAt: -1 })
            .select("updatedAt")
            .lean(),
        ]);

        const computedAtMs = new Date(
          existing.lastComputedAt || existing.updatedAt || 0
        ).getTime();
        const latestReviewMs = latestReview?.updatedAt
          ? new Date(latestReview.updatedAt).getTime()
          : 0;

        if (
          Number(existing.totalReviews || 0) === visibleCount &&
          latestReviewMs <= computedAtMs
        ) {
          return {
            success: true,
            cached: true,
            productId: String(product._id),
            productName: product.name,
            productSlug: product.slug,
            hasReviews: existing.hasReviews,
            totalReviews: existing.totalReviews,
            verifiedPurchaseCount: existing.verifiedPurchaseCount,
            averageRating: existing.averageRating,
            positiveRate: existing.positiveRate,
            withImagesCount: existing.withImagesCount,
            ratingDistribution: existing.ratingDistribution,
            lovedPoints: existing.lovedPoints || [],
            cautionPoints: existing.cautionPoints || [],
            aspectBreakdown: existing.aspectBreakdown || [],
            updatedAt: existing.lastComputedAt || existing.updatedAt,
          };
        }
      }
    } catch {
      // Proceed to compute if cache lookup fails
    }
  }

  const reviews = await Review.find({
    product: product._id,
    status: { $in: VISIBLE_REVIEW_STATUSES },
  })
    .sort({ featured: -1, featuredOrder: 1, createdAt: -1 })
    .limit(200)
    .populate("user", "fullName")
    .lean();

  const sourceHash = computeReviewSourceHash(reviews);

  const rawSummary = summarizeReviewsData(product, reviews);
  const { verifiedPurchaseCount, aspectBreakdown, lovedPoints, cautionPoints } =
    buildStructuredReviewHighlights(rawSummary, reviews);

  const now = new Date();
  const payload = {
    product: product._id,
    productName: product.name,
    productSlug: product.slug,
    hasReviews: rawSummary.has_reviews,
    totalReviews: rawSummary.total_reviews,
    verifiedPurchaseCount,
    averageRating: rawSummary.average_rating,
    positiveRate: rawSummary.positive_rate,
    withImagesCount: rawSummary.with_images_count,
    ratingDistribution: rawSummary.rating_distribution,
    lovedPoints,
    cautionPoints,
    aspectBreakdown,
    sourceHash,
    generatedBy: "deterministic",
    lastComputedAt: now,
  };

  try {
    await ReviewSummary.findOneAndUpdate(
      { product: product._id },
      { $set: payload },
      { upsert: true, returnDocument: "after" }
    );
  } catch {
    // Non-blocking persistence in test environments
  }

  return {
    success: true,
    cached: false,
    productId: String(product._id),
    productName: payload.productName,
    productSlug: payload.productSlug,
    hasReviews: payload.hasReviews,
    totalReviews: payload.totalReviews,
    verifiedPurchaseCount: payload.verifiedPurchaseCount,
    averageRating: payload.averageRating,
    positiveRate: payload.positiveRate,
    withImagesCount: payload.withImagesCount,
    ratingDistribution: payload.ratingDistribution,
    lovedPoints: payload.lovedPoints,
    cautionPoints: payload.cautionPoints,
    aspectBreakdown: payload.aspectBreakdown,
    updatedAt: now.toISOString(),
  };
}
