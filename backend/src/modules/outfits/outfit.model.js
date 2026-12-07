import mongoose from "mongoose";

const outfitSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Tên bộ phối đồ không được để trống"],
      trim: true,
      maxlength: [160, "Tên bộ phối đồ tối đa 160 ký tự"],
    },
    image: {
      type: String,
      default: "",
      trim: true,
    },
    products: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
      },
    ],
    tags: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

outfitSchema.index({ isActive: 1, products: 1 });
outfitSchema.index({ createdAt: -1 });
outfitSchema.index({ tags: 1 });

export const Outfit = mongoose.model("Outfit", outfitSchema);
export default Outfit;
