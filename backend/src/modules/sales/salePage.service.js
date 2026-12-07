import mongoose from "mongoose";
import Campaign from "../campaigns/campaign.model.js";
import Category from "../categories/category.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { Product, ProductVariant } from "../products/product.model.js";
import { getRedisConnection } from "../../configs/redis.js";
import { ALLOW_VOUCHER_ON_SALE } from "../campaigns/campaign.constants.js";

export const SALE_PAGE_CACHE = "sales:page:offers:v1";
export const SALE_PAGE_SIZE = 30;

const reminderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "Campaign", required: true },
}, { timestamps: true });
reminderSchema.index({ userId: 1, campaignId: 1 }, { unique: true });
const Reminder = mongoose.model("SaleReminder", reminderSchema);

export async function saveSaleReminder(userId, campaignId) {
  if (!mongoose.isValidObjectId(campaignId)) return false;
  const campaign = await Campaign.exists({ _id: campaignId, isDeleted: false,
    status: { $in: ["active", "scheduled"] }, startAt: { $gt: new Date() } });
  if (!campaign) return false;
  await Reminder.updateOne({ userId, campaignId }, { $setOnInsert: { userId, campaignId } }, { upsert: true });
  return true;
}

export async function listSaleReminders(userId) {
  const rows = await Reminder.find({ userId }).populate({
    path: "campaignId", select: "name startAt endAt", match: { isDeleted: false, endAt: { $gt: new Date() } },
  }).lean();
  return rows.flatMap((row) => row.campaignId ? [row.campaignId] : []);
}

export function selectSalePage(offers, query = {}, now = Date.now()) {
  const active = offers.filter((offer) =>
    (!offer.saleStartAt || Date.parse(offer.saleStartAt) <= now) &&
    Date.parse(offer.saleEndAt) > now && offer.saleStock !== 0
  );
  const number = (value) => typeof value === "string" && value !== "" && Number.isFinite(+value) ? +value : null;
  const min = number(query.minPrice);
  const max = number(query.maxPrice);
  const rows = active.filter((offer) => {
    const discount = offer.discountPercent;
    return (!query.category || offer.categoryId === query.category) &&
      (!query.size || offer.sizes.includes(query.size)) &&
      (!query.color ||
        (Array.isArray(offer.colors) &&
          offer.colors.some((c) => c.name === query.color || c.hex === query.color))) &&
      (min === null || offer.salePrice >= min) && (max === null || offer.salePrice <= max) &&
      (query.stock !== "1" || offer.inStock) &&
      (query.discount !== "under-20" || discount < 20) &&
      (query.discount !== "10-20" || (discount >= 10 && discount < 20)) &&
      (query.discount !== "20-30" || (discount >= 20 && discount < 30)) &&
      (query.discount !== "30-50" || (discount >= 30 && discount <= 50)) &&
      (query.discount !== "30+" || discount >= 30) &&
      (query.discount !== "50+" || discount > 50);
  });
  const ending = (a, b) => Date.parse(a.saleEndAt) - Date.parse(b.saleEndAt) || a.productId.localeCompare(b.productId);
  rows.sort((a, b) => {
    if (query.sort === "discount") return b.discountPercent - a.discountPercent || ending(a, b);
    if (query.sort === "price" || query.sort === "price_asc") return a.salePrice - b.salePrice || ending(a, b);
    if (query.sort === "price_desc") return b.salePrice - a.salePrice || ending(a, b);
    if (query.sort === "newest") return Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0) || ending(a, b);
    if (query.sort === "rating") return (b.rating || 0) - (a.rating || 0) || ending(a, b);
    if (query.sort === "popular") return b.soldCount - a.soldCount || ending(a, b);
    return ending(a, b);
  });
  const colorMap = new Map();
  for (const row of active) {
    for (const c of row.colors || []) {
      if (c?.name && !colorMap.has(c.name)) colorMap.set(c.name, c);
    }
  }
  const totalPages = Math.max(1, Math.ceil(rows.length / SALE_PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(query.page, 10) || 1));
  const endingSoon = [...active].sort(ending).slice(0, 5);
  return {
    products: rows.slice((page - 1) * SALE_PAGE_SIZE, page * SALE_PAGE_SIZE),
    pagination: { page, totalPages, total: rows.length, limit: SALE_PAGE_SIZE },
    endingSoon,
    stats: {
      count: active.length,
      maxDiscount: active.reduce((max, row) => Math.max(max, row.discountPercent), 0),
      maxSavings: active.reduce((max, row) => Math.max(max, row.savings), 0),
      endsAt: endingSoon[0]?.saleEndAt ?? null,
    },
    sizes: [...new Set(active.flatMap((row) => row.sizes))].sort(),
    colors: [...colorMap.values()],
  };
}

async function loadOffers(now) {
  let redis;
  try {
    redis = getRedisConnection();
    if (redis?.status === "ready") {
      const value = await redis.get(SALE_PAGE_CACHE);
      if (value) return JSON.parse(value);
    }
  } catch {}
  const bundle = await pricingService.getActiveCampaignsBundle(now);
  const base = { is_active: { $ne: false } };
  const filter = bundle.campaigns.length ? base : {
    ...base, salePrice: { $gt: 0 }, saleStartAt: { $lte: now }, saleEndAt: { $gt: now },
  };
  const products = await Product.find(filter)
    .select("name slug description category_id displayProduct image new_price price salePrice saleStartAt saleEndAt saleStock stock rating sold soldCount reviewCount")
    .lean();
  const variants = await ProductVariant.find({ product_id: { $in: products.map((p) => p._id) }, is_active: { $ne: false } })
    .select("product_id size color color_code image_url stock").lean();
  const byProduct = new Map();
  for (const variant of variants) {
    const key = String(variant.product_id);
    if (!byProduct.has(key)) byProduct.set(key, []);
    byProduct.get(key).push(variant);
  }
  const offers = [];
  for (const product of products) {
    const productId = String(product._id);
    const variantsForProduct = byProduct.get(productId) || [];
    const choices = variantsForProduct.length ? variantsForProduct : [null];
    const options = [];
    for (const variant of choices) {
      const price = await pricingService.resolvePrice(product, variant, now, null, bundle);
      if (price.isSale && price.saleEndAt && Date.parse(price.saleEndAt) > now.getTime() && price.saleStock !== 0) {
        options.push({ price, variant, stock: Number(variant?.stock ?? product.stock ?? 0) });
      }
    }
    options.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.price.finalPrice - b.price.finalPrice);
    const first = options[0];
    if (!first) continue;
    const { price } = first;
    const sameOffer = options.filter((option) => option.price.finalPrice === price.finalPrice &&
      option.price.saleEndAt === price.saleEndAt);
    const colorEntries = new Map();
    for (const option of sameOffer) {
      const name = option.variant?.color;
      if (name && !colorEntries.has(name)) {
        colorEntries.set(name, { name, hex: option.variant?.color_code || "#536B5B" });
      }
    }
    offers.push({
      productId, categoryId: String(product.category_id), salePrice: price.finalPrice,
      price: price.originalPrice, discountPercent: price.discountPercentage,
      savings: price.originalPrice - price.finalPrice, saleStartAt: price.saleStartAt, saleEndAt: price.saleEndAt,
      saleStock: price.saleStock ?? null, saleSold: price.cpConfig?.sold ?? null,
      soldCount: product.soldCount ?? product.sold ?? 0, rating: Number(product.rating || 0),
      createdAt: product.createdAt || null, inStock: first.stock > 0,
      sizes: sameOffer.filter((option) => option.stock > 0).map((option) => option.variant?.size).filter(Boolean),
      colors: [...colorEntries.values()],
      product: { ...product, variants: sameOffer.map((option) => option.variant).filter(Boolean),
        price: price.originalPrice, salePrice: price.finalPrice, old_price: 0, originalPrice: price.originalPrice },
    });
  }
  const boundaries = offers.map((row) => Date.parse(row.saleEndAt));
  const [nextCampaign, nextProductSale] = await Promise.all([
    Campaign.findOne({ isDeleted: false, status: { $in: ["active", "scheduled"] }, startAt: { $gt: now } })
      .sort({ startAt: 1 }).select("startAt").lean(),
    Product.findOne({ is_active: { $ne: false }, salePrice: { $gt: 0 }, saleStartAt: { $gt: now } })
      .sort({ saleStartAt: 1 }).select("saleStartAt").lean(),
  ]);
  if (nextCampaign) boundaries.push(Date.parse(nextCampaign.startAt));
  if (nextProductSale) boundaries.push(Date.parse(nextProductSale.saleStartAt));
  const ttl = Math.min(30, Math.floor((Math.min(...boundaries, now.getTime() + 30_000) - now.getTime()) / 1000));
  try {
    if (redis?.status === "ready" && ttl > 0) await redis.set(SALE_PAGE_CACHE, JSON.stringify(offers), "EX", ttl);
  } catch {}
  return offers;
}

export async function getSalePage(query, now = new Date()) {
  const [offers, running, upcoming] = await Promise.all([
    loadOffers(now),
    Campaign.find({ isDeleted: false, status: { $in: ["active", "scheduled"] }, startAt: { $lte: now }, endAt: { $gt: now } })
      .sort({ endAt: 1 }).select("name startAt endAt").limit(20).lean(),
    Campaign.find({ isDeleted: false, status: { $in: ["active", "scheduled"] }, startAt: { $gt: now }, endAt: { $gt: now } })
      .sort({ startAt: 1 }).select("name description startAt endAt bannerUrl discountRule").limit(20).lean(),
  ]);
  const categories = await Category.find({ _id: { $in: [...new Set(offers.map((row) => row.categoryId).filter(mongoose.isValidObjectId))] } })
    .select("name").sort({ name: 1 }).lean();
  const page = selectSalePage(offers, query, now.getTime());
  const vouchers = [];
  if (!page.stats.count || ALLOW_VOUCHER_ON_SALE) {
    const { default: voucherService } = await import("../vouchers/voucher.service.js");
    const publicVouchers = (await voucherService.getPublicVouchers()).filter((voucher) => Date.parse(voucher.endAt) > now.getTime());
    for (const voucher of publicVouchers.slice(0, 12)) {
      if (!page.stats.count) vouchers.push(voucher);
      else {
        for (const offer of page.endingSoon.filter((row) => row.inStock).slice(0, 3)) {
          try {
            const shipping = offer.salePrice >= 1_000_000 ? 0 : 30_000;
            const result = await voucherService.validateVoucher(null, voucher.code, offer.salePrice,
              [{ product_id: offer.productId, price: offer.salePrice, quantity: 1 }], shipping);
            if (result.discountAmount > 0) { vouchers.push({ ...voucher, eligibleProduct: offer.product.name }); break; }
          } catch (error) {
            if (!error.isOperational || error.statusCode >= 500) throw error;
          }
        }
      }
      if (vouchers.length === 3) break;
    }
  }
  return { ...page, running, upcoming, categories, vouchers, serverTime: now.toISOString() };
}
