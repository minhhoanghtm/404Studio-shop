import mongoose from "mongoose";

const stockMovementRetrySchema = new mongoose.Schema(
  {
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    error: {
      type: String,
      default: "",
    },
    attempts: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["pending", "done", "failed"],
      default: "pending",
      index: true,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    autoIndex: false,
  }
);

const StockMovementRetry =
  mongoose.models.StockMovementRetry ||
  mongoose.model("StockMovementRetry", stockMovementRetrySchema);

export default StockMovementRetry;
