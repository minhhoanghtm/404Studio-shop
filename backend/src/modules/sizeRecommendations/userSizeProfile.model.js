import mongoose from "mongoose";

const userSizeProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    heightCm: { type: Number, min: 100, max: 250, default: null },
    weightKg: { type: Number, min: 25, max: 250, default: null },
    chestCm: { type: Number, min: 50, max: 180, default: null },
    waistCm: { type: Number, min: 40, max: 170, default: null },
    hipsCm: { type: Number, min: 50, max: 180, default: null },
    shoulderCm: { type: Number, min: 25, max: 80, default: null },
    footLengthCm: { type: Number, min: 15, max: 36, default: null },
    fitPreference: {
      type: String,
      enum: ["slim", "regular", "relaxed", "oversized"],
      default: "regular",
    },
    gender: {
      type: String,
      enum: ["Nam", "Nữ", "Unisex", ""],
      default: "",
    },
  },
  { timestamps: true }
);

const UserSizeProfile = mongoose.model("UserSizeProfile", userSizeProfileSchema, "user_size_profiles");
export default UserSizeProfile;
