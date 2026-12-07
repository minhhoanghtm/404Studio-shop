import mongoose from "mongoose";

const BASE64_MEDIA_RE = /^\s*data:(image|video|audio)\/[a-zA-Z0-9+.-]+;base64,/i;

export function isBase64MediaString(value) {
  return typeof value === "string" && BASE64_MEDIA_RE.test(value);
}

const mediaAssetSchema = new mongoose.Schema(
  {
    secure_url: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: (val) => !isBase64MediaString(val),
        message: "Không được lưu dữ liệu Base64 trong MongoDB. Hãy dùng URL Cloudinary.",
      },
    },
    public_id: {
      type: String,
      trim: true,
      index: true,
      sparse: true,
    },
    resource_type: {
      type: String,
      enum: ["image", "video", "raw"],
      default: "image",
      index: true,
    },
    folder: {
      type: String,
      trim: true,
      default: "404studio/media",
      index: true,
    },
    mediaGroup: {
      type: String,
      enum: [
        "product",
        "category",
        "banner",
        "blog",
        "avatar",
        "review",
        "ai",
        "ai_image",
        "ai_video",
        "video",
        "general",
      ],
      default: "general",
      index: true,
    },
    format: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    originalName: { type: String, trim: true },
    width: { type: Number },
    height: { type: Number },
    bytes: { type: Number },
    duration: { type: Number },
    hash: { type: String, trim: true, index: true },
    aspectRatio: { type: Number },
    fit: { type: String, enum: ["cover", "contain"], default: "cover" },
    dominantColor: { type: String, trim: true },
    blurUrl: {
      type: String,
      trim: true,
      validate: {
        validator: (val) => !val || !isBase64MediaString(val),
        message: "blurUrl không được chứa dữ liệu Base64.",
      },
    },
    focalPoint: {
      x: { type: Number, default: 50 },
      y: { type: Number, default: 50 },
    },
    lowRes: { type: Boolean, default: false },
    offRatio: { type: Boolean, default: false },
    variants: { type: [mongoose.Schema.Types.Mixed], default: [] },
    storage: {
      type: String,
      enum: ["cloudinary", "local"],
      default: "cloudinary",
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "orphan", "deleted"],
      default: "active",
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: "media_assets",
  }
);

mediaAssetSchema.index({ hash: 1, mediaGroup: 1, status: 1 });
mediaAssetSchema.index({ createdAt: -1 });

const MediaAsset = mongoose.models.MediaAsset || mongoose.model("MediaAsset", mediaAssetSchema);

export default MediaAsset;
