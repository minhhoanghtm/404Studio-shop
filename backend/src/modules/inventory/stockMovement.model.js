import mongoose from "mongoose";
import { DEFAULT_WAREHOUSE } from "./inventory.constants.js";

const stockMovementSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "product_variants",
      default: null,
      index: true,
    },
    size: {
      type: String,
      default: "",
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
    warehouse: {
      type: String,
      default: DEFAULT_WAREHOUSE,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        "opening",
        "import",
        "receipt_cancel",
        "order_deduct",
        "order_restore",
        "manual_adjust",
      ],
      required: true,
      index: true,
    },
    quantityDelta: {
      type: Number,
      required: true,
    },
    stockBefore: {
      type: Number,
      required: true,
    },
    stockAfter: {
      type: Number,
      required: true,
    },
    unitCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    referenceType: {
      type: String,
      required: true,
      trim: true,
    },
    referenceId: {
      type: String,
      required: true,
      trim: true,
    },
    lineKey: {
      type: String,
      required: true,
      trim: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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

stockMovementSchema.index(
  { referenceType: 1, referenceId: 1, lineKey: 1 },
  { unique: true, name: "stock_movement_idempotent_unique" }
);
stockMovementSchema.index({ sku: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });

const StockMovement =
  mongoose.models.StockMovement || mongoose.model("StockMovement", stockMovementSchema);
export default StockMovement;
