import "../src/configs/env.bootstrap.js";
import mongoose from "mongoose";
import { Product } from "../src/modules/products/product.model.js";
import { Outfit } from "../src/modules/outfits/outfit.model.js";
import { getMongoUri } from "../src/configs/network.config.js";

function pickByDistinctCategories(products, count, offset = 0) {
  const picked = [];
  const usedCategories = new Set();
  const ordered = [...products.slice(offset), ...products.slice(0, offset)];

  for (const product of ordered) {
    if (picked.length >= count) break;
    const catId = product.category_id ? String(product.category_id) : "";
    if (catId && usedCategories.has(catId)) continue;
    if (catId) usedCategories.add(catId);
    picked.push(product);
  }
  return picked;
}

async function seedOutfits() {
  const mongoUri = process.env.MONGO_CONNECTIONSTRING || getMongoUri();
  await mongoose.connect(mongoUri);
  console.log("[seed:outfits] Connected to MongoDB");

  const products = await Product.find({
    is_active: true,
    $or: [{ totalStock: { $gt: 0 } }, { stock: { $gt: 0 } }],
  })
    .select("_id name category_id thumbnail displayProduct tags")
    .sort({ soldCount: -1, createdAt: -1 })
    .limit(40)
    .lean();

  if (products.length < 2) {
    console.log("[seed:outfits] Not enough active in-stock products (need >= 2). Skipping.");
    await mongoose.disconnect();
    return;
  }

  const templates = [
    {
      name: "Atelier Quiet Luxury — Bộ Phối Thanh Lịch",
      tags: ["minimal", "quiet-luxury", "office", "classic"],
      count: 4,
      offset: 0,
    },
    {
      name: "Urban Tailored — Phom Dáng Đô Thị",
      tags: ["tailored", "smart-casual", "modern"],
      count: 4,
      offset: 4,
    },
    {
      name: "Weekend Capsule — Tối Giản Cuối Tuần",
      tags: ["casual", "capsule", "minimal"],
      count: 3,
      offset: 8,
    },
  ];

  let upserted = 0;
  for (const tpl of templates) {
    const chosen = pickByDistinctCategories(products, tpl.count, tpl.offset % products.length);
    if (chosen.length < 2) continue;

    const image =
      chosen[0].thumbnail ||
      (Array.isArray(chosen[0].displayProduct) && chosen[0].displayProduct[0]) ||
      "";

    await Outfit.findOneAndUpdate(
      { name: tpl.name },
      {
        $set: {
          name: tpl.name,
          image,
          products: chosen.map((p) => p._id),
          tags: tpl.tags,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    upserted += 1;
    console.log(`[seed:outfits] Upserted "${tpl.name}" (${chosen.length} products)`);
  }

  console.log(`[seed:outfits] Done. Upserted ${upserted} outfits.`);
  await mongoose.disconnect();
}

seedOutfits().catch(async (err) => {
  console.error("[seed:outfits] Failed:", err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
