import mongoose from "mongoose";

const aspectBreakdownSchema = new mongoose.Schema(
  {
    aspect: { type: String, required: true },
    label: { type: String, required: true },
    mentions: { type: Number, default: 0 },
    positiveMentions: { type: Number, default: 0 },
    negativeMentions: { type: Number, default: 0 },
    sentiment: {
      type: String,
      enum: ["positive", "mixed", "negative"],
      default: "positive",
    },
    summary: { type: String, default: "" },
    sampleQuotes: { type: [String], default: [] },
  },
  { _id: false }
);

const reviewSummarySchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      unique: true,
      index: true,
    },
    productName: { type: String, default: "" },
    productSlug: { type: String, default: "" },
    hasReviews: { type: Boolean, default: false },
    totalReviews: { type: Number, default: 0 },
    verifiedPurchaseCount: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0 },
    positiveRate: { type: Number, default: 0 },
    withImagesCount: { type: Number, default: 0 },
    ratingDistribution: {
      5: { type: Number, default: 0 },
      4: { type: Number, default: 0 },
      3: { type: Number, default: 0 },
      2: { type: Number, default: 0 },
      1: { type: Number, default: 0 },
    },
    lovedPoints: { type: [String], default: [] },
    cautionPoints: { type: [String], default: [] },
    aspectBreakdown: { type: [aspectBreakdownSchema], default: [] },
    sourceHash: { type: String, default: "", index: true },
    generatedBy: {
      type: String,
      enum: ["deterministic", "llm"],
      default: "deterministic",
    },
    lastComputedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const ReviewSummary =
  mongoose.models.ReviewSummary || mongoose.model("ReviewSummary", reviewSummarySchema);

export default ReviewSummary;
