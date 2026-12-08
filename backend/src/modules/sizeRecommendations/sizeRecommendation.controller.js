import UserSizeProfile from "./userSizeProfile.model.js";
import { recommendSize } from "./sizeRecommendation.service.js";

export const postRecommendSize = async (req, res, next) => {
  try {
    const { productId, variantId, measurements } = req.body;
    const userId = req.user?.userId || req.user?._id || req.user?.id || null;
    const data = await recommendSize({ userId, productId, variantId, measurements });
    return res.status(200).json({ success: true, data, message: "Đã tính toán gợi ý kích cỡ thành công." });
  } catch (error) {
    return next(error);
  }
};

export const getSizeProfile = async (req, res, next) => {
  try {
    const userId = req.user.userId || req.user._id || req.user.id;
    const data = await UserSizeProfile.findOne({ userId }).lean();
    return res.status(200).json({ success: true, data: data || null });
  } catch (error) {
    return next(error);
  }
};

export const putSizeProfile = async (req, res, next) => {
  try {
    const userId = req.user.userId || req.user._id || req.user.id;
    const allowed = [
      "heightCm",
      "weightKg",
      "chestCm",
      "waistCm",
      "hipsCm",
      "shoulderCm",
      "footLengthCm",
      "fitPreference",
      "gender",
    ];
    const update = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    }

    const data = await UserSizeProfile.findOneAndUpdate(
      { userId },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    ).lean();

    return res.status(200).json({ success: true, data, message: "Đã lưu hồ sơ kích thước thành công." });
  } catch (error) {
    return next(error);
  }
};

export const deleteSizeProfile = async (req, res, next) => {
  try {
    const userId = req.user.userId || req.user._id || req.user.id;
    await UserSizeProfile.deleteOne({ userId });
    return res.status(200).json({ success: true, data: null, message: "Đã xóa hồ sơ kích thước." });
  } catch (error) {
    return next(error);
  }
};
