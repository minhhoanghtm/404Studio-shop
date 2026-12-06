import mongoose from "mongoose";

const sizeChartRowSchema = new mongoose.Schema(
  {
    size: { type: String, required: true, trim: true },
    bust: { type: String, default: "", trim: true },
    waist: { type: String, default: "", trim: true },
    hips: { type: String, default: "", trim: true },
    height: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const sizeChartSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      default: "cm",
      trim: true,
    },
    rows: {
      type: [sizeChartRowSchema],
      default: [],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

const SizeChart = mongoose.model("SizeChart", sizeChartSchema);
export default SizeChart;
