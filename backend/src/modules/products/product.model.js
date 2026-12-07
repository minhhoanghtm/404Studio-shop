import mongoose from "mongoose";
import { buildVariantSku, nextAvailableVariantSku, normalizeSkuValue } from "./sku.helper.js";
import { isBase64MediaString } from "../uploads/mediaAsset.model.js";

const noBase64Url = {
  validator: (val) => !val || !isBase64MediaString(val),
  message: "Không được lưu ảnh Base64 trong MongoDB.",
};

const variantImageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, validate: noBase64Url },
    public_id: { type: String, default: "" },
    hash: { type: String, default: "" },
    variants: { type: [mongoose.Schema.Types.Mixed], default: [] },
    alt: { type: String, default: "" },
    kind: { type: String, enum: ["gallery", "detail"], default: "gallery" },
    order: { type: Number, default: 0 },
    lowRes: { type: Boolean, default: false },
    offRatio: { type: Boolean, default: false },
    blurDataURL: { type: String, default: "" },
    dominantColor: { type: String, default: "" },
    fit: { type: String, enum: ["cover", "contain"], default: "cover" },
  },
  { _id: false }
);

const variantSizeSchema = new mongoose.Schema(
  {
    size: { type: String, required: true, trim: true, uppercase: true },
    stock: { type: Number, min: 0, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    sku: {
      type: String,
      required: [true, "SKU của size không được để trống"],
      trim: true,
      uppercase: true,
      minlength: [1, "SKU của size không được rỗng"],
    },
    is_active: { type: Boolean, default: true },
  },
  { _id: false }
);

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
    colorName: {
      type: String,
      trim: true,
    },
    color_code: {
      type: String,
      default: "#1E1E24",
    },
    colorHex: {
      type: String,
      default: "#1E1E24",
    },
    color_key: {
      type: String,
      index: true,
    },
    importColorCode: { type: String, trim: true, uppercase: true },
    isDefault: {
      type: Boolean,
      default: false,
    },
    size: {
      type: String,
    },
    sizes: {
      type: [variantSizeSchema],
      default: [],
    },
    stock: {
      type: Number,
      min: 0,
      default: 0,
    },
    image_url: {
      type: String,
      required: true,
      validate: noBase64Url,
    },
    images: {
      type: [variantImageSchema],
      default: [],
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
    oldPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    salePrice: {
      type: Number,
      default: null,
      min: 0,
    },
    saleStartAt: {
      type: Date,
      default: null,
    },
    saleEndAt: {
      type: Date,
      default: null,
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

productVariantSchema.pre("validate", async function () {
  if (Array.isArray(this.sizes) && this.sizes.length > 0) {
    const seen = new Set();
    let productInfo = null;

    for (const entry of this.sizes) {
      const raw = normalizeSkuValue(entry.sku);
      if (raw) {
        if (seen.has(raw)) {
          throw new Error(`Trùng SKU "${raw}" trong cùng một biến thể`);
        }
        seen.add(raw);
        entry.sku = raw;
      } else {
        if (!productInfo && this.product_id) {
          productInfo = await mongoose.model("Product").findById(this.product_id).select("name slug").lean();
        }
        const base = buildVariantSku(
          productInfo || { name: "San Pham", slug: "sp" },
          this.colorName || this.color || "Tiêu chuẩn",
          entry.size || "FS"
        );
        entry.sku = await nextAvailableVariantSku(
          this.constructor,
          base,
          seen,
          this.isNew ? null : this._id
        );
      }
    }
  }
});

productVariantSchema.pre("save", function () {
  if (!this.colorName && this.color) this.colorName = this.color;
  if (!this.color && this.colorName) this.color = this.colorName;
  if (!this.colorHex && this.color_code) this.colorHex = this.color_code;
  if (!this.color_code && this.colorHex) this.color_code = this.colorHex;
  if (Array.isArray(this.sizes) && this.sizes.length > 0) {
    this.stock = this.sizes.reduce((sum, s) => sum + Math.max(0, Number(s.stock || 0)), 0);
    if (!this.size) {
      this.size = this.sizes.length === 1 ? this.sizes[0].size : "__MULTI__";
    }
  }
  if ((!this.images || this.images.length === 0) && this.image_url) {
    this.images = [{ url: this.image_url, kind: "gallery", order: 0 }];
  } else if (Array.isArray(this.images) && this.images.length > 0 && !this.image_url) {
    this.image_url = this.images[0].url;
  }
});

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
productVariantSchema.index({ product_id: 1, is_active: 1, isDefault: -1, position: 1 });
productVariantSchema.index({ is_active: 1, "sizes.size": 1 });
// Note: Unique index on sizes.sku ("variant_sizes_sku_unique") is intentionally NOT declared here
// so Mongoose autoIndex never builds it on unbackfilled data. Use scripts/create-sku-index.js.

const ProductVariant = mongoose.model("product_variants", productVariantSchema);

const productSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
    },
    name_no_accents: {
      type: String,
      index: true,
    },
    brand: {
      type: String,
      default: "Atelier Vérité",
      trim: true,
    },
    gender: {
      type: String,
      enum: ["Nam", "Nữ", "Unisex", ""],
      default: "Unisex",
    },
    status: {
      type: String,
      enum: ["draft", "active", "hidden"],
      default: "active",
      index: true,
    },
    productType: {
      type: String,
      enum: ["single", "multi"],
      default: "multi",
    },
    displayProduct: {
      type: Array,
    },
    imageMetadata: {
      type: [
        {
          url: { type: String, required: true },
          public_id: { type: String, trim: true },
          resource_type: { type: String, default: "image" },
          folder: { type: String, trim: true },
          format: { type: String, trim: true },
          bytes: { type: Number },
          hash: { type: String },
          width: { type: Number },
          height: { type: Number },
          aspectRatio: { type: Number },
          fit: { type: String, enum: ["cover", "contain"], default: "cover" },
          dominantColor: { type: String },
          blurUrl: { type: String },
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
    shortDescription: { type: String, default: "" },
    craftDetails: { type: [String], default: [] },
    fitDescription: { type: String, default: "" },
    material: { type: String, default: "" },
    composition: { type: String, default: "" },
    origin: { type: String, default: "" },
    careInstructions: { type: String, default: "" },
    returnPolicy: { type: String, default: "" },
    sizeGuideTip: { type: String, default: "" },
    sizeChartId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SizeChart",
      default: null,
    },
    seoTitle: { type: String, default: "" },
    seoDescription: { type: String, default: "" },
    seoKeywords: { type: [String], default: [] },
    canonicalUrl: { type: String, default: "", trim: true },
    occasion: { type: [String], default: [] },
    season: { type: [String], default: [] },
    highlights: { type: [String], default: [] },
    searchKeywords: { type: [String], default: [] },
    customSizeChart: {
      unit: { type: String, default: "cm", trim: true },
      columns: { type: [String], default: [] },
      rows: {
        type: [
          {
            size: { type: String, trim: true, uppercase: true, default: "" },
            heightMin: { type: Number, default: null },
            heightMax: { type: Number, default: null },
            weightMin: { type: Number, default: null },
            weightMax: { type: Number, default: null },
            chest: { type: String, default: "", trim: true },
            waist: { type: String, default: "", trim: true },
            shoulder: { type: String, default: "", trim: true },
            length: { type: String, default: "", trim: true },
            extra: { type: mongoose.Schema.Types.Mixed, default: {} },
          },
        ],
        default: [],
      },
    },
    aiMetadata: {
      aiSuggestedFields: { type: [String], default: [] },
      lastGeneratedAt: { type: Date, default: null },
      vectorContentHash: { type: String, default: "" },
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
    isDemo: {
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
    // Pre-computed aggregates derived from ProductVariant[]
    priceMin: { type: Number, default: null },
    priceMax: { type: Number, default: null },
    hasSale: { type: Boolean, default: false },
    maxDiscountPercent: { type: Number, default: 0 },
    totalStock: { type: Number, default: 0 },
    colorsCount: { type: Number, default: 0 },
    thumbnail: { type: String, default: "" },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

productSchema.index({ code: 1 }, { unique: true, sparse: true });
productSchema.index({ category_id: 1 });
productSchema.index({ is_active: 1, category_id: 1 });
productSchema.index({ category_id: 1, is_active: 1, stock: 1, new_price: 1 });
productSchema.index({ weight: 1, category_id: 1 });
productSchema.index({ saleEndAt: 1, saleStartAt: 1 });
productSchema.index({ priceMin: 1, hasSale: 1, is_active: 1 });
productSchema.index({ is_active: 1, sold: -1, rating: -1, _id: -1 });
productSchema.index({ is_active: 1, is_featured: 1, createdAt: -1 });
productSchema.index({ is_active: 1, category_id: 1, priceMin: 1, _id: 1 });
productSchema.index({ is_active: 1, createdAt: -1, _id: -1 });

productSchema.pre("validate", function () {
  if (this.status === "active") this.is_active = true;
  else if (this.status === "hidden" || this.status === "draft") this.is_active = false;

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

export function isVariantSaleActive(variant, nowMs = Date.now()) {
  const sp = variant?.salePrice;
  const base = Number(variant?.price ?? 0);
  if (sp === null || sp === undefined || !Number.isFinite(Number(sp)) || sp <= 0) return false;
  if (base > 0 && sp >= base) return false;
  const startMs = variant?.saleStartAt ? new Date(variant.saleStartAt).getTime() : null;
  const endMs = variant?.saleEndAt ? new Date(variant.saleEndAt).getTime() : null;
  if (startMs && Number.isFinite(startMs) && startMs > nowMs) return false;
  if (endMs && Number.isFinite(endMs) && endMs <= nowMs) return false;
  return true;
}

export async function recomputeProductAggregates(productId, session = null) {
  const product = await Product.findById(productId).session(session);
  if (!product) return null;

  const variants = await ProductVariant.find({ product_id: productId, is_active: { $ne: false } })
    .session(session)
    .sort({ isDefault: -1, position: 1, createdAt: 1 })
    .lean();

  const nowMs = Date.now();
  const baseProductPrice = Number(product.new_price ?? 0);
  const prices = [];
  let totalStock = 0;
  let hasSale = false;
  let maxDiscountPercent = 0;
  const colorKeys = new Set();

  for (const v of variants) {
    colorKeys.add(v.color_key || String(v.colorName || v.color || "").toLowerCase());
    const vBase = Number(v.price ?? baseProductPrice);
    const activeSale = isVariantSaleActive({ ...v, price: vBase }, nowMs);
    const effective = activeSale ? Number(v.salePrice) : vBase;
    if (effective > 0) prices.push(effective);

    if (activeSale && vBase > 0) {
      hasSale = true;
      const pct = Math.round(((vBase - Number(v.salePrice)) / vBase) * 100);
      if (pct > maxDiscountPercent) maxDiscountPercent = pct;
    }

    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      totalStock += v.sizes.reduce((s, item) => s + Math.max(0, Number(item.stock || 0)), 0);
    } else {
      totalStock += Math.max(0, Number(v.stock || 0));
    }
  }

  // Fallback to product-level sale if no variant-level sale
  if (!hasSale && product.salePrice && product.salePrice > 0 && product.salePrice < baseProductPrice) {
    const startMs = product.saleStartAt ? new Date(product.saleStartAt).getTime() : null;
    const endMs = product.saleEndAt ? new Date(product.saleEndAt).getTime() : null;
    if ((!startMs || startMs <= nowMs) && (!endMs || endMs > nowMs)) {
      hasSale = true;
      maxDiscountPercent = Math.round(((baseProductPrice - product.salePrice) / baseProductPrice) * 100);
    }
  }

  const defaultVariant = variants.find((v) => v.isDefault) || variants[0];
  const thumbnail =
    defaultVariant?.images?.[0]?.url ||
    defaultVariant?.image_url ||
    product.displayProduct?.[0] ||
    "";

  const priceMin = prices.length ? Math.min(...prices) : baseProductPrice;
  const priceMax = prices.length ? Math.max(...prices) : baseProductPrice;

  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        priceMin,
        priceMax,
        hasSale,
        maxDiscountPercent,
        totalStock,
        stock: variants.length ? totalStock : product.stock,
        colorsCount: colorKeys.size || 1,
        thumbnail,
      },
    },
    session ? { session } : {}
  );

  return { priceMin, priceMax, hasSale, maxDiscountPercent, totalStock, colorsCount: colorKeys.size, thumbnail };
}

const Product = mongoose.model("Product", productSchema);

export { Product, ProductVariant };
export default Product;
