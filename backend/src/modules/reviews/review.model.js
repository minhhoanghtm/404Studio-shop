import mongoose from "mongoose";
import { isBase64MediaString } from "../uploads/mediaAsset.model.js";

const ReviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true,
    },
    comment: {
      type: String,
      required: true,
      maxlength: [500, "Nội dung đánh giá không được vượt quá 500 ký tự"],
      trim: true,
    },
    images: {
      type: [String],
      default: [],
      validate: [
        {
          validator: (arr) => arr.length <= 3,
          message: "Không được upload quá 3 hình ảnh",
        },
        {
          validator: (arr) => !arr.some((item) => isBase64MediaString(item)),
          message: "Không được lưu ảnh Base64 trong MongoDB.",
        },
      ],
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "hidden"],
      default: "approved",
      index: true,
    },
    featured: {
      type: Boolean,
      default: false,
      index: true,
    },
    featuredOrder: {
      type: Number,
      default: 0,
      index: true,
    },
    staffNote: {
      type: String,
      default: null,
      trim: true,
    },
    consentToDisplay: {
      type: Boolean,
      default: false,
      required: true,
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    moderatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Backward-compatible virtuals for legacy queries
ReviewSchema.virtual("product_id")
  .get(function () {
    return this.product;
  })
  .set(function (val) {
    this.product = val;
  });

ReviewSchema.virtual("user_id")
  .get(function () {
    return this.user;
  })
  .set(function (val) {
    this.user = val;
  });

// Unique index: each order and product combination can only have 1 review
ReviewSchema.index(
  {
    order: 1,
    product: 1,
  },
  {
    unique: true,
  }
);

// Query indices for high performance filtering
ReviewSchema.index({ product: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ product: 1, status: 1, featured: -1, featuredOrder: 1, createdAt: -1 });
ReviewSchema.index({ status: 1, featured: 1, featuredOrder: 1, createdAt: -1 });
ReviewSchema.index({ status: 1, createdAt: -1 });
ReviewSchema.index({ user: 1, createdAt: -1 });

// Static method to update product average rating & reviewCount from approved reviews only
ReviewSchema.statics.updateProductRating = async function (productId) {
  if (!productId) return;
  const { recalculateProductReviewStats } = await import(
    "../products/productStats.service.js"
  );
  // Auto-invalidate cached AI review summary whenever reviews change
  import("../ai/services/reviewSummaryCache.service.js")
    .then((mod) => mod.invalidateReviewSummaryCache?.(productId))
    .catch(() => {});
  return await recalculateProductReviewStats(productId);
};

// Post hooks to automatically update product rating
ReviewSchema.post("save", async function (doc) {
  if (doc && doc.product) {
    await doc.constructor.updateProductRating(doc.product);
  }
});

ReviewSchema.post("findOneAndUpdate", async function (doc) {
  if (doc && doc.product) {
    await doc.constructor.updateProductRating(doc.product);
  }
});

ReviewSchema.post("findOneAndDelete", async function (doc) {
  if (doc && doc.product) {
    await doc.constructor.updateProductRating(doc.product);
  }
});

const Review = mongoose.model("Review", ReviewSchema);
export default Review;
