import "../configs/env.bootstrap.js";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import Product from "../modules/products/product.model.js";
import { OrderItem } from "../modules/orders/order.model.js";
import Review from "../modules/reviews/review.model.js";
import { invalidateProductStatsCache } from "../modules/products/productStats.service.js";
import { closeRedisConnection } from "../configs/redis.js";

/**
 * One-time migration recalculating soldCount, reviewCount, and avgRating
 * for every existing Product from historical delivered non-refunded orders
 * and approved reviews.
 */
export async function migrateProductStats({ dryRun = false } = {}) {
  const soldAgg = await OrderItem.aggregate([
    {
      $lookup: {
        from: "orders",
        localField: "order_id",
        foreignField: "_id",
        as: "order",
      },
    },
    { $unwind: "$order" },
    {
      $match: {
        "order.status": "delivered",
        "order.payment_status": { $ne: "refunded" },
      },
    },
    {
      $group: {
        _id: "$product_id",
        soldCount: { $sum: "$quantity" },
      },
    },
  ]);

  const soldMap = new Map();
  for (const row of soldAgg || []) {
    if (!row?._id) continue;
    soldMap.set(String(row._id), Math.max(0, Number(row.soldCount || 0)));
  }

  const reviewAgg = await Review.aggregate([
    { $match: { status: "approved" } },
    {
      $group: {
        _id: "$product",
        avgRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  const reviewMap = new Map();
  for (const row of reviewAgg || []) {
    if (!row?._id) continue;
    const rawAvg = Number(row.avgRating || 0);
    const reviewCount = Math.max(0, Number(row.reviewCount || 0));
    const avgRating =
      reviewCount > 0 ? Math.min(5, Math.max(0, Number(rawAvg.toFixed(1)))) : 0;
    reviewMap.set(String(row._id), { avgRating, reviewCount });
  }

  const products = await Product.find({}).select("_id").lean();
  const productList = Array.isArray(products) ? products : [];

  const bulkOps = productList.map((prod) => {
    const pid = String(prod._id);
    const soldCount = soldMap.get(pid) ?? 0;
    const reviewStats = reviewMap.get(pid) ?? { avgRating: 0, reviewCount: 0 };

    return {
      updateOne: {
        filter: { _id: prod._id },
        update: {
          $set: {
            soldCount,
            reviewCount: reviewStats.reviewCount,
            avgRating: reviewStats.avgRating,
            rating: reviewStats.avgRating,
            numReviews: reviewStats.reviewCount,
          },
        },
      },
    };
  });

  let modifiedCount = 0;
  if (!dryRun && bulkOps.length > 0) {
    const writeRes = await Product.bulkWrite(bulkOps);
    modifiedCount = Number(
      writeRes?.modifiedCount ?? writeRes?.nModified ?? bulkOps.length
    );
    await invalidateProductStatsCache(productList.map((p) => String(p._id)));
  }

  return {
    processedProducts: productList.length,
    soldMatchedProducts: soldMap.size,
    reviewMatchedProducts: reviewMap.size,
    modifiedCount,
    dryRun,
  };
}

async function runCli() {
  const dryRun = process.argv.includes("--dry-run");
  const uri = process.env.MONGO_CONNECTIONSTRING;
  if (!uri) {
    throw new Error("Missing MONGO_CONNECTIONSTRING environment variable");
  }

  await mongoose.connect(uri);
  try {
    const summary = await migrateProductStats({ dryRun });
    console.log("[migrate-product-stats] Completed:", JSON.stringify(summary));
  } finally {
    await mongoose.disconnect().catch(() => {});
    await closeRedisConnection().catch(() => {});
  }
}

const isExecutedDirectly =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isExecutedDirectly) {
  runCli().catch((err) => {
    console.error("[migrate-product-stats] Failed:", err);
    process.exit(1);
  });
}
