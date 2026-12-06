import mongoose from "mongoose";
import { DEFAULT_WAREHOUSE } from "./inventory.constants.js";

const stockReceiptSchema = new mongoose.Schema(
  {
    receiptCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    warehouse: {
      type: String,
      default: DEFAULT_WAREHOUSE,
      trim: true,
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null,
      index: true,
    },
    supplierCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
    },
    importDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ["draft", "confirmed", "cancelled"],
      default: "draft",
      index: true,
    },
    totalItems: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelReason: {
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

stockReceiptSchema.index({ status: 1, importDate: -1 });
stockReceiptSchema.index({ supplierId: 1, importDate: -1 });

const StockReceipt =
  mongoose.models.StockReceipt || mongoose.model("StockReceipt", stockReceiptSchema);
export default StockReceipt;
