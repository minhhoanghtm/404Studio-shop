import mongoose from "mongoose";

const adminVideoJobSchema = new mongoose.Schema(
  {
    jobId: { type: String, required: true, unique: true, index: true },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: {
      type: String,
      enum: ["QUEUED", "PROCESSING", "COMPLETED", "FAILED", "CANCELLED"],
      default: "QUEUED",
      index: true,
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    requestParams: {
      imageUrls: { type: [String], default: [] },
      title: { type: String, default: "" },
      subtitle: { type: String, default: "" },
      logoUrl: { type: String, default: "" },
      musicUrl: { type: String, default: "" },
      musicLicenseConfirmed: { type: Boolean, default: false },
      durationPerImage: { type: Number, default: 3 },
      width: { type: Number, default: 1080 },
      height: { type: Number, default: 1350 },
      fps: { type: Number, default: 30 },
    },
    queueJobId: { type: String, default: null },
    outputUrl: { type: String, default: null },
    storageKey: { type: String, default: null },
    mimeType: { type: String, default: null },
    byteSize: { type: Number, default: null },
    durationSeconds: { type: Number, default: null },
    errorCode: { type: String, default: null },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

adminVideoJobSchema.index({ adminId: 1, createdAt: -1 });

const AdminVideoJob = mongoose.model("AdminVideoJob", adminVideoJobSchema);
export default AdminVideoJob;
