import mongoose from "mongoose";

const aiIntelligenceRecordSchema = new mongoose.Schema(
  {
    module: {
      type: String,
      enum: [
        "product_content",
        "business_analyst",
        "inventory_forecast",
        "support_assistant",
        "fraud_detection",
        "review_moderation",
        "smart_pricing",
      ],
      required: true,
      index: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    targetId: {
      type: String,
      default: null,
      index: true,
    },
    targetType: {
      type: String,
      default: null,
    },
    summary: {
      type: String,
      default: "",
      maxlength: 1000,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    provider: {
      type: String,
      default: "deterministic",
    },
    model: {
      type: String,
      default: "engine",
    },
    confidence: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    riskLevel: {
      type: String,
      enum: ["None", "Low", "Medium", "High", "Critical"],
      default: "None",
      index: true,
    },
    status: {
      type: String,
      enum: ["generated", "reviewed", "applied", "cleared", "flagged", "failed"],
      default: "generated",
      index: true,
    },
    note: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

aiIntelligenceRecordSchema.index({ module: 1, createdAt: -1 });
aiIntelligenceRecordSchema.index({ module: 1, targetId: 1, createdAt: -1 });

export const AiIntelligenceRecord =
  mongoose.models.AiIntelligenceRecord ||
  mongoose.model("AiIntelligenceRecord", aiIntelligenceRecordSchema);

export default AiIntelligenceRecord;
