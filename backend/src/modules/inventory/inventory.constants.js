import { LOW_STOCK_THRESHOLD } from "../../configs/product.config.js";
import { AppError } from "../../common/exceptions/AppError.js";

export { LOW_STOCK_THRESHOLD };
export const DEFAULT_WAREHOUSE = "main";

export function isStockReceiptsFeatureEnabled() {
  return process.env.FEATURE_STOCK_RECEIPTS === "true";
}

export function requireStockReceiptsFeature(_req, _res, next) {
  if (!isStockReceiptsFeatureEnabled()) {
    return next(new AppError("Chức năng nhập hàng (FEATURE_STOCK_RECEIPTS) hiện đang tắt", 404));
  }
  return next();
}

export function isRemoteAtlasUri(uri = "") {
  return /mongodb\.net/i.test(String(uri || ""));
}

export function getActiveMongoUri() {
  return (
    process.env.LOCAL_DEV_MONGO_URI ||
    process.env.MONGO_CONNECTIONSTRING ||
    process.env.MONGO_URI ||
    ""
  );
}

export function assertLocalMongoUri(uri = getActiveMongoUri()) {
  const val = String(uri || "").trim();
  if (isRemoteAtlasUri(val)) {
    throw new Error(
      `[SAFETY GUARD] Từ chối thực thi vì MONGO_CONNECTIONSTRING trỏ tới Atlas (mongodb.net). Chỉ cho phép MongoDB local.`
    );
  }
  return val;
}

export function assertInventoryWriteAllowed() {
  const uri = getActiveMongoUri();
  if (isRemoteAtlasUri(uri) && process.env.ALLOW_REMOTE_INVENTORY_WRITES !== "true") {
    throw new AppError(
      "Thao tác ghi kho bị chặn trên MongoDB từ xa (mongodb.net). Đặt ALLOW_REMOTE_INVENTORY_WRITES=true nếu thực sự muốn ghi.",
      403
    );
  }
}
