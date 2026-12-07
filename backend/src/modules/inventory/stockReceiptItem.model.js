import mongoose from "mongoose";

const stockReceiptItemSchema = new mongoose.Schema(
  {
    receiptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StockReceipt",
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "product_variants",
      required: true,
      index: true,
    },
    size: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    productName: {
      type: String,
      default: "",
      trim: true,
    },
    colorName: {
      type: String,
      default: "",
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitCost: {
      type: Number,
      required: true,
      min: 0,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    applied: {
      type: Boolean,
      default: false,
      index: true,
    },
    claimingAt: {
      type: Date,
      default: null,
    },
    appliedAt: {
      type: Date,
      default: null,
    },
    stockBefore: {
      type: Number,
      default: null,
    },
    stockAfter: {
      type: Number,
      default: null,
    },
    costBefore: {
      type: Number,
      default: null,
    },
    costAfter: {
      type: Number,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    autoIndex: false,
  }
);

stockReceiptItemSchema.index({ receiptId: 1, sku: 1 });

const StockReceiptItem =
  mongoose.models.StockReceiptItem || mongoose.model("StockReceiptItem", stockReceiptItemSchema);
export default StockReceiptItem;
