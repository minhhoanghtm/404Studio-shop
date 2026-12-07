import mongoose from "mongoose";
import { Product, ProductVariant } from "../products/product.model.js";
import User from "../users/user.model.js";
import Campaign from "../campaigns/campaign.model.js";
import CampaignProduct from "../campaigns/campaignProduct.model.js";
import pricingService from "../campaigns/pricing.service.js";
import voucherService from "../vouchers/voucher.service.js";
import inventoryReservationService from "../inventory/inventoryReservation.service.js";
import { isFeatureEnabled } from "../../common/utils/featureFlags.js";
import { AppError } from "../../common/exceptions/AppError.js";

export const checkoutShippingFee = (subtotal) => subtotal >= 1000000 || subtotal === 0 ? 0 : 30000;

export async function hasExpiredCampaignSaleForProduct(
  productId,
  variantId = null,
  now = new Date(),
  session = null
) {
  try {
    const cpFilter = { product_id: productId };
    if (variantId) {
      cpFilter.$or = [{ variant_id: variantId }, { variant_id: null }];
    }
    const cpQuery = CampaignProduct.find(cpFilter).select("campaign_id").lean();
    if (session && typeof cpQuery.session === "function") {
      cpQuery.session(session);
    }
    const cpDocs = await cpQuery;
    if (!Array.isArray(cpDocs) || cpDocs.length === 0) {
      return false;
    }

    const campaignIds = [...new Set(cpDocs.map((cp) => cp.campaign_id).filter(Boolean))];
    if (!campaignIds.length) {
      return false;
    }

    const expiredQuery = Campaign.exists({
      _id: { $in: campaignIds },
      isDeleted: false,
      endAt: { $lte: now },
    });
    if (session && typeof expiredQuery.session === "function") {
      expiredQuery.session(session);
    }
    return Boolean(await expiredQuery);
  } catch (_) {
    return false;
  }
}

export async function resolveItemSaleNotice({
  product,
  variantId = null,
  clientPrice = undefined,
  priceInfo,
  priceToUse,
  now = new Date(),
  session = null,
}) {
  const regularPrice = Number(priceInfo?.originalPrice ?? priceToUse ?? 0);

  if (priceInfo?.isQuotaExhausted) {
    return {
      code: "SALE_STOCK_EXHAUSTED",
      productId: String(product._id),
      productName: product.name,
      appliedPrice: priceToUse,
      originalPrice: regularPrice,
      clientPrice: clientPrice !== undefined && clientPrice !== null ? Number(clientPrice) : null,
      message: `Sản phẩm "${product.name}" đã hết số lượng giá sale (saleStock). Hệ thống đã áp dụng giá gốc ${regularPrice.toLocaleString("vi-VN")}đ.`,
    };
  }

  if (!priceInfo?.isSale) {
    const clientSentLowerSalePrice =
      clientPrice !== undefined && clientPrice !== null && Number(clientPrice) < priceToUse;
    const expiredCampaign =
      priceInfo?.saleExpired ||
      (await hasExpiredCampaignSaleForProduct(product._id, variantId, now, session));

    if (expiredCampaign || clientSentLowerSalePrice) {
      return {
        code: "SALE_EXPIRED",
        productId: String(product._id),
        productName: product.name,
        appliedPrice: priceToUse,
        originalPrice: regularPrice,
        clientPrice: clientPrice !== undefined && clientPrice !== null ? Number(clientPrice) : null,
        message: `Chương trình sale của sản phẩm "${product.name}" đã hết hạn. Hệ thống đã tính theo giá gốc ${regularPrice.toLocaleString("vi-VN")}đ.`,
      };
    }
  }

  if (
    clientPrice !== undefined &&
    clientPrice !== null &&
    Math.abs(Number(clientPrice) - Number(priceToUse)) > 0.01
  ) {
    return {
      code: "PRICE_RECALCULATED",
      productId: String(product._id),
      productName: product.name,
      appliedPrice: priceToUse,
      originalPrice: regularPrice,
      clientPrice: Number(clientPrice),
      message: `Giá sản phẩm "${product.name}" được tính lại theo giá hệ thống tại thời điểm hiện tại (${Number(priceToUse).toLocaleString("vi-VN")}đ).`,
    };
  }

  return null;
}

export async function validateCheckoutReservation(userId, reservationId, items) {
  if (!reservationId) return null;
  const reservation = await inventoryReservationService.getReservation(reservationId);
  if (reservation?.status === "COMPLETED") throw new AppError("Phiên giữ hàng đã được sử dụng", 409);
  if (!reservation || reservation.status !== "ACTIVE" || reservation.remainingSeconds <= 0) throw new AppError("Phiên giữ hàng không còn hiệu lực", 400);
  if (userId && String(reservation.userId) !== String(userId)) throw new AppError("Phiên giữ hàng không thuộc về tài khoản này", 403);
  if (!userId && mongoose.isValidObjectId(reservation.userId) && await User.exists({ _id: reservation.userId })) throw new AppError("Cần đăng nhập để sử dụng phiên giữ hàng này", 403);
  const comparable = (entries) => entries.map((item) => `${item.productId || item.product_id}:${item.variantId || item.variant_id || item.product_variant_id || ""}:${Number(item.quantity)}`).sort().join("|");
  if (!Array.isArray(items) || !items.length || comparable(items) !== comparable(reservation.items || [])) throw new AppError("Sản phẩm đặt hàng không khớp với phiên giữ hàng", 400);
  return reservation;
}

export async function quoteCheckout(userId, { items, voucher_code: voucherCode, reservation_id: reservationId } = {}) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw new AppError("Danh sách sản phẩm không hợp lệ", 400);
  const keys = new Set();
  for (const item of items) {
    if (!mongoose.isValidObjectId(item.product_id) || (item.variant_id && !mongoose.isValidObjectId(item.variant_id)) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 1000) throw new AppError("Sản phẩm hoặc số lượng không hợp lệ", 400);
    const key = `${item.product_id}:${item.variant_id || ""}:${String(item.size || "").trim().toUpperCase()}`;
    if (keys.has(key)) throw new AppError("Sản phẩm trong đơn hàng bị trùng lặp", 400);
    keys.add(key);
  }
  await validateCheckoutReservation(userId, reservationId, items);
  const products = await Product.find({ _id: { $in: items.map((item) => item.product_id) }, is_active: { $ne: false } }).lean();
  const variants = await ProductVariant.find({ product_id: { $in: items.map((item) => item.product_id) }, is_active: { $ne: false } }).lean();
  const now = new Date();
  const bundle = await pricingService.getActiveCampaignsBundle(now);
  const lines = [];
  const priceNotices = [];
  for (const item of items) {
    const product = products.find((entry) => String(entry._id) === String(item.product_id));
    if (!product) throw new AppError("Sản phẩm không còn khả dụng", 400);
    const productVariants = variants.filter((entry) => String(entry.product_id) === String(product._id));
    const variantDoc = item.variant_id
      ? productVariants.find((entry) => String(entry._id) === String(item.variant_id))
      : null;
    if ((item.variant_id && !variantDoc) || (!item.variant_id && productVariants.length)) {
      throw new AppError("Phiên bản sản phẩm không hợp lệ", 400);
    }
    const pricing = await pricingService.resolvePrice(
      product,
      variantDoc || item.variant_id || null,
      now,
      userId,
      bundle,
      Number(item.quantity)
    );
    const unitPrice = Number(pricing.finalPrice);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new AppError("Giá sản phẩm không còn khả dụng", 409);
    }

    const notice = await resolveItemSaleNotice({
      product,
      variantId: item.variant_id || null,
      clientPrice: item.price,
      priceInfo: pricing,
      priceToUse: unitPrice,
      now,
    });
    if (notice) {
      priceNotices.push(notice);
    }

    lines.push({
      product_id: String(product._id),
      variant_id: item.variant_id || null,
      quantity: Number(item.quantity),
      unitPrice,
      originalPrice: Number(pricing.originalPrice ?? unitPrice),
      isSale: Boolean(pricing.isSale),
      saleStock: pricing.saleStock ?? pricing.remainingQuota ?? null,
    });
  }
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const shipping = checkoutShippingFee(subtotal);
  let discount = 0;
  if (voucherCode) {
    if (typeof voucherCode !== "string" || voucherCode.length > 200 || !await isFeatureEnabled("enableVoucher")) throw new AppError("Mã ưu đãi chưa khả dụng", 400);
    const orderItems = lines.map((line) => ({ product_id: new mongoose.Types.ObjectId(line.product_id), variant_id: line.variant_id, quantity: line.quantity, price: line.unitPrice }));
    for (const code of voucherCode.split(",").map((entry) => entry.trim()).filter(Boolean)) {
      const amount = Number((await voucherService.validateVoucher(userId, code, subtotal, orderItems, shipping)).discountAmount);
      if (!Number.isFinite(amount) || amount < 0) throw new AppError("Giá trị ưu đãi không hợp lệ", 400);
      discount += amount;
    }
  }
  return {
    items: lines,
    subtotal,
    shipping,
    discount,
    tax: 0,
    total: Math.max(0, subtotal + shipping - discount),
    serverTime: now.toISOString(),
    priceNotices,
    hasPriceAdjusted: priceNotices.length > 0,
  };
}
