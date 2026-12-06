import mongoose from "mongoose";

const importAuditSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    userEmail: { type: String, default: "" },
    featureKey: { type: String, required: true, index: true },
    fileName: { type: String, default: "" },
    dryRun: { type: Boolean, default: true },
    status: { type: String, enum: ["completed", "failed"], default: "completed" },
    summary: {
      total: { type: Number, default: 0 },
      created: { type: Number, default: 0 },
      updated: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      errorCount: { type: Number, default: 0 },
      warningCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

const ImportAudit = mongoose.model("ImportAudit", importAuditSchema);
export default ImportAudit;
