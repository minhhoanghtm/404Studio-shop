import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { withTransaction } from "../../common/transaction.helper.js";
import { getTrackingQueue } from "../../queues/tracking.queue.js";
import { getRedisConnection } from "../../configs/redis.js";
import { PRIVACY_POLICY_VERSION } from "../../common/constants/privacyPolicy.js";
import UserConsent from "./userConsent.model.js";
import { Product } from "../products/product.model.js";

const DAY = 86_400_000;
const VISITOR = "atelier_interest_visitor";
const WEIGHTS = {
  purchase: 5,
  add_to_cart: 3,
  wishlist_add: 3,
  search: 2,
  product_view: 1,
  recommendation_click: 1,
  category_click: 1,
  filter_use: 1,
};
const scoreFields = ["categoryScores", "productScores", "tagScores"];
const schema = (fields) => new mongoose.Schema(fields, { versionKey: false });
const profileSchema = schema({
  _id: String, actorId: String, categoryScores: Object, productScores: Object,
  tagScores: Object, priceRange: Object, eventCount: Number, updatedAt: Date,
});
profileSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 180 * 86400 });
export const UserInterest = mongoose.model("UserInterest", profileSchema);
const eventSchema = schema({ _id: String, actorId: { type: String, index: true },
  type: String, productId: String, categoryId: String, keyword: String, at: Date });
eventSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 86400 });
const Event = mongoose.model("InterestEvent", eventSchema);
const Fence = mongoose.model("InterestFence", schema({
  _id: String, revision: Number, deletedAt: Date, mergedInto: String,
  expiresAt: { type: Date, expires: 0 },
}));

export const decay = (score, elapsedMs) => score * 0.5 ** (Math.max(0, elapsedMs) / (14 * DAY));
export const allowsInterest = (consent) => consent?.v === PRIVACY_POLICY_VERSION && consent?.p === 1;
export function cookieConsent(req) {
  try { return allowsInterest(JSON.parse(req.cookies?.atelier_privacy_consent || "null")); }
  catch { return false; }
}
const sign = (id) => createHmac("sha256", process.env.JWT_SECRET || process.env.ACCESS_TOKEN_SECRET || volatileSecret).update(id).digest("hex");
const volatileSecret = randomUUID();
export function visitorId(req) {
  const [id, signature] = String(req.cookies?.[VISITOR] || "").split(".");
  if (!/^[\da-f-]{36}$/i.test(id) || !/^[\da-f]{64}$/i.test(signature || "")) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id))) ? id : null;
}
const cookieOptions = (req) => ({ httpOnly: true, secure: req.secure, sameSite: "lax", path: "/" });
const lock = (id, session) => Fence.findOneAndUpdate({ _id: id },
  { $inc: { revision: 1 }, $set: { expiresAt: new Date(Date.now() + 180 * DAY) } },
  { session, upsert: true, new: true }).lean();
export const interestDeletion = (id) => Fence.findById(id).select("deletedAt revision").lean();

export function combineInterest(actorId, profiles, at) {
  const result = { actorId, eventCount: 0, updatedAt: at, categoryScores: {}, productScores: {}, tagScores: {} };
  for (const profile of profiles.filter(Boolean)) {
    result.eventCount += profile.eventCount || 0;
    for (const field of scoreFields) {
      for (const [key, score] of Object.entries(profile[field] || {})) {
        if (!/^([a-f0-9]{24}|tag_[a-f0-9]+)$/.test(key)) continue;
        result[field][key] = (result[field][key] || 0) + decay(score, at - profile.updatedAt);
      }
    }
    const range = profile.priceRange;
    if (range) result.priceRange = result.priceRange
      ? { min: Math.min(result.priceRange.min, range.min), max: Math.max(result.priceRange.max, range.max) }
      : range;
  }
  return result;
}

const isId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const cleanKeyword = (value) => typeof value === "string" && /^[\p{L} -]{1,50}$/u.test(value.trim())
  ? value.trim().toLowerCase() : undefined;
const enqueue = (actorId, events, at = new Date().toISOString()) => getTrackingQueue().add(
  "processInterestBatch", { actorId, events, at }, { removeOnComplete: true, removeOnFail: true }
);

export async function acceptInterestBatch(req, res, next) {
  try {
    if (!cookieConsent(req)) {
      res.clearCookie(VISITOR, cookieOptions(req));
      return res.status(202).json({ accepted: 0 });
    }
    if (!req.body.length || req.body.length > 25) return res.status(400).json({ accepted: 0 });
    const events = req.body.flatMap((entry) => {
      if (!entry || !Object.hasOwn(WEIGHTS, entry.type) || entry.type === "purchase") return [];
      const productId = isId(entry.productId) ? entry.productId.toLowerCase() : undefined;
      const categoryId = isId(entry.categoryId) ? entry.categoryId.toLowerCase() : undefined;
      const keyword = entry.type === "search" ? cleanKeyword(entry.keyword) : undefined;
      if (!productId && !categoryId && !keyword) return [];
      return [{ id: randomUUID(), type: entry.type, productId, categoryId, keyword }];
    });
    if (!events.length) return res.status(202).json({ accepted: 0 });
    let actorId = req.user?.userId ? String(req.user.userId) : visitorId(req);
    if (!actorId) {
      actorId = randomUUID();
      res.cookie(VISITOR, `${actorId}.${sign(actorId)}`, { ...cookieOptions(req), maxAge: 180 * DAY });
    }
    await enqueue(actorId, events);
    return res.status(202).json({ accepted: events.length });
  } catch (error) { next(error); }
}

export async function invalidateActorProductRecCache(actorId) {
  if (!actorId) return;
  try {
    const redis = getRedisConnection();
    if (!redis) return;
    const stream = redis.scanStream({ match: `product:rec:actor:${actorId}:*`, count: 100 });
    for await (const keys of stream) {
      if (keys && keys.length) await redis.del(...keys);
    }
  } catch {
    // Non-fatal when Redis is unavailable
  }
}

export async function invalidateAllProductRecCache() {
  try {
    const redis = getRedisConnection();
    if (!redis) return;
    const stream = redis.scanStream({ match: "product:rec:*", count: 100 });
    for await (const keys of stream) {
      if (keys && keys.length) await redis.del(...keys);
    }
  } catch {
    // Non-fatal when Redis is unavailable
  }
}

export async function processInterestBatch({ actorId: original, events, at }) {
  const receivedAt = new Date(at);
  const ids = [...new Set(events.map((event) => event.productId).filter(Boolean))];
  const products = await Product.find({ _id: { $in: ids } }).select("category_id tags style style_tags new_price").lean();
  const catalog = new Map(products.map((product) => [String(product._id), product]));
  let resolvedActorId = original;
  await withTransaction(async (session) => {
    const source = await lock(original, session);
    const actorId = source.mergedInto || original;
    resolvedActorId = actorId;
    const fence = actorId === original ? source : await lock(actorId, session);
    if (receivedAt <= (fence.deletedAt || 0) || receivedAt <= (source.deletedAt || 0)) return;
    const now = new Date();
    const profile = combineInterest(actorId, [await UserInterest.findById(actorId).session(session).lean()], now);
    const eventIds = events.map((ev) => ev.id).filter(Boolean);
    const existingRows = eventIds.length
      ? await Event.find({ _id: { $in: eventIds } }).select("_id").session(session).lean()
      : [];
    const seenEventIds = new Set(existingRows.map((row) => String(row._id)));
    const newEventDocs = [];

    for (const { id, type, productId, categoryId, keyword } of events) {
      if (seenEventIds.has(String(id))) continue;
      seenEventIds.add(String(id));
      const product = catalog.get(productId);
      const category = product?.category_id ? String(product.category_id) : categoryId;
      const score = decay(WEIGHTS[type], now - receivedAt);
      newEventDocs.push({ _id: id, actorId, type, productId, categoryId: category, keyword, at: receivedAt });
      profile.eventCount++;
      for (const [field, key] of [["productScores", productId], ["categoryScores", category]]) {
        if (key) profile[field][key] = (profile[field][key] || 0) + score;
      }
      const tagCandidates = new Set([product?.style, ...(product?.style_tags || []), ...(product?.tags || [])].filter(Boolean));
      if (keyword) {
        tagCandidates.add(keyword);
        for (const token of keyword.split(/\s+/).filter((t) => t.length >= 2)) {
          tagCandidates.add(token);
        }
      }
      for (const tag of tagCandidates) {
        const key = "tag_" + Buffer.from(String(tag).slice(0, 40)).toString("hex");
        profile.tagScores[key] = (profile.tagScores[key] || 0) + score;
      }
      const price = product?.new_price;
      if (price > 0) profile.priceRange = { min: Math.min(profile.priceRange?.min ?? price, price), max: Math.max(profile.priceRange?.max ?? price, price) };
    }
    if (newEventDocs.length > 0) {
      await Event.insertMany(newEventDocs, { session });
    }
    if (profile.eventCount) await UserInterest.updateOne({ _id: actorId }, { $set: profile }, { upsert: true, session });
  });
  await invalidateActorProductRecCache(resolvedActorId);
}

export async function mergeVisitorInterest(req, res, userId) {
  const visitor = visitorId(req);
  if (!visitor) return;
  if (!cookieConsent(req)) { res.clearCookie(VISITOR, cookieOptions(req)); return; }
  const actorId = String(userId);
  await withTransaction(async (session) => {
    const source = await lock(visitor, session);
    if (source.mergedInto) return;
    await lock(actorId, session);
    const guest = await UserInterest.findById(visitor).session(session).lean();
    if (guest) {
      const user = await UserInterest.findById(actorId).session(session).lean();
      const profile = combineInterest(actorId, [user, guest], new Date());
      await UserInterest.updateOne({ _id: actorId }, { $set: profile }, { upsert: true, session });
      await UserInterest.deleteOne({ _id: visitor }, { session });
    }
    await Event.updateMany({ actorId: visitor }, { $set: { actorId } }, { session });
    await Fence.updateOne({ _id: visitor }, { $set: { mergedInto: actorId } }, { session });
  });
  res.clearCookie(VISITOR, cookieOptions(req));
}

export async function deleteInterestData(req, res, next) {
  try {
    const user = req.user?.userId;
    const visitor = visitorId(req);
    await withTransaction(async (session) => {
      for (const actorId of [visitor, user && String(user)].filter(Boolean)) {
        await lock(actorId, session);
        await Fence.updateOne({ _id: actorId }, { $set: { deletedAt: new Date() } }, { session });
        await Event.deleteMany({ actorId }, { session });
        await UserInterest.deleteOne({ _id: actorId }, { session });
      }
    });
    for (const actorId of [visitor, user && String(user)].filter(Boolean)) {
      await invalidateActorProductRecCache(actorId);
    }
    res.clearCookie(VISITOR, cookieOptions(req));
    return res.sendStatus(204);
  } catch (error) { next(error); }
}

export async function queueDeliveredInterest(order, items) {
  if (order.status !== "delivered" || !order.user_id) return;
  const actorId = String(order.user_id);
  const consent = await UserConsent.findOne({ subject_id: actorId }).lean();
  if (!allowsInterest({ v: consent?.policy_version, p: consent?.categories?.personalization ? 1 : 0 })) return;
  const events = [...new Set(items.map((item) => String(item.product_id)).filter(isId))].map((productId) =>
    ({ id: `purchase-${order._id}-${productId}`, type: "purchase", productId }));
  if (events.length) await enqueue(actorId, events);
}
