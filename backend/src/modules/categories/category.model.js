import mongoose from "mongoose";
import { isBase64MediaString } from "../uploads/mediaAsset.model.js";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    image: {
      type: String,
      required: true,
      validate: {
        validator: (val) => !isBase64MediaString(val),
        message: "Không được lưu ảnh Base64 trong MongoDB.",
      },
    },
    imagePublicId: {
      type: String,
      trim: true,
      default: "",
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
  },
  { timestamps: true }
);

const Category = mongoose.model("Category", categorySchema);
export default Category;
