import mongoose from "mongoose";

const productVariantSchema = new mongoose.Schema(
  {
    product_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    color: {
      type: String,
      required: true,
    },
    color_code: {
      type: String,
      default: "#1E1E24",
    },
    color_key: {
      type: String,
      index: true,
    },
    size: {
      type: String,
    },
    stock: {
      type: Number,
      min: 0,
      default: 0,
    },
    image_url: {
      type: String,
      required: true,
    },
    sku: {
      type: String,
      sparse: true,
      unique: true,
    },
    price: {
      type: Number,
      default: null,
      min: 0,
    },
    position: {
      type: Number,
      default: 0,
    },
    is_active: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

productVariantSchema.index(
  {
    product_id: 1,
    color: 1,
    size: 1,
  },
  {
    unique: true,
  }
);
productVariantSchema.index(
  { product_id: 1, color_key: 1, size: 1 },
  { unique: true, partialFilterExpression: { color_key: { $type: "string" } }, name: "product_color_key_size_unique" }
);

const ProductVariant = mongoose.model("product_variants", productVariantSchema);

// Cascade delete variants when a product is removed

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    name_no_accents: {
      type: String,
      index: true,
    },
    displayProduct: {
      type: Array,
    },
    imageMetadata: {
      type: [
        {
          url: { type: String, required: true },
          hash: { type: String },
          width: { type: Number },
          height: { type: Number },
          aspectRatio: { type: Number },
          fit: { type: String, enum: ["cover", "contain"], default: "cover" },
          dominantColor: { type: String },
          blurDataURL: { type: String },
          focalPoint: {
            x: { type: Number, default: 50 },
            y: { type: Number, default: 50 },
          },
          lowRes: { type: Boolean, default: false },
          offRatio: { type: Boolean, default: false },
          variants: { type: [mongoose.Schema.Types.Mixed], default: [] },
        },
      ],
      default: [],
    },
    category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
    },
    description: {
      type: String,
    },
    tags: {
      type: [String],
      default: [],
    },
    style: {
      type: String,
      default: "",
    },
    style_tags: {
      type: [String],
      default: [],
    },
    old_price: {
      type: Number,
      required: true,
    },
    new_price: {
      type: Number,
      required: true,
    },
    stock: {
      type: Number,
      default: 0,
      min: 0,
    },
    weight: {
      type: Number,
      default: 0.5,
    },
    sold: {
      type: Number,
      default: 0,
      min: 0,
    },
    soldCount: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    avgRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
      index: true,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
    is_featured: {
      type: Boolean,
      default: false,
      index: true,
    },
    salePrice: {
      type: Number,
      default: null,
      min: [0, "Giá sale không được âm"],
    },
    saleStartAt: {
      type: Date,
      default: null,
    },
    saleEndAt: {
      type: Date,
      default: null,
    },
    saleStock: {
      type: Number,
      default: null,
      min: [0, "Số lượng sale không được âm"],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

productSchema.index({ category_id: 1 });
productSchema.index({ is_active: 1, category_id: 1 });
productSchema.index({ category_id: 1, is_active: 1, stock: 1, new_price: 1 });
productSchema.index({ weight: 1, category_id: 1 });
productSchema.index({ saleEndAt: 1, saleStartAt: 1 });

productSchema.pre("validate", function () {
  if (this.salePrice !== null && this.salePrice !== undefined) {
    const basePrice = Number(this.new_price ?? 0);
    if (!Number.isFinite(this.salePrice) || this.salePrice <= 0 || this.salePrice >= basePrice) {
      throw new Error("Giá sale (salePrice) phải lớn hơn 0 và nhỏ hơn giá gốc");
    }
  }

  if (this.saleStartAt && this.saleEndAt) {
    if (new Date(this.saleEndAt) <= new Date(this.saleStartAt)) {
      throw new Error("Thời gian kết thúc sale (saleEndAt) phải lớn hơn thời gian bắt đầu (saleStartAt)");
    }
  }
});

productSchema.virtual("variants", {
  ref: "product_variants",
  localField: "_id",
  foreignField: "product_id",
});

productSchema.pre("findOneAndDelete", async function () {
  const doc = await this.model.findOne(this.getFilter());
  if (doc) {
    await ProductVariant.deleteMany({ product_id: doc._id });
  }
});

const Product = mongoose.model("Product", productSchema);

export { Product, ProductVariant };
export default Product;
