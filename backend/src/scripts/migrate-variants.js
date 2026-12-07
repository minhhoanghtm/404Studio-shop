/**
 * Idempotent migration from legacy flat per-(color, size) ProductVariant rows
 * to color-level ProductVariant documents with `sizes[]`, `images[]`, `isDefault`,
 * and pre-computed `Product` aggregates.
 *
 * Usage:
 *   node src/scripts/migrate-variants.js --dry-run   # preview changes, no DB writes
 *   node src/scripts/migrate-variants.js             # backup JSON + migrate
 */
import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { Product, ProductVariant, recomputeProductAggregates } from "../modules/products/product.model.js";
import { normalizeVariantColorKey } from "../modules/products/productAdminForm.service.js";

dotenv.config();

const isDryRun = process.argv.includes("--dry-run");

async function main() {
  const uri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI;
  if (!uri) throw new Error("Missing MONGO_CONNECTIONSTRING");
  await mongoose.connect(uri);

  const products = await Product.find().lean();
  const allVariants = await ProductVariant.find().lean();

  if (!isDryRun) {
    const backupDir = path.resolve(process.cwd(), "backups");
    await fs.mkdir(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `migrate-variants-${Date.now()}.json`);
    await fs.writeFile(
      backupPath,
      JSON.stringify({ exportedAt: new Date().toISOString(), products, variants: allVariants }, null, 2),
      "utf8"
    );
    console.log(`Backup written: ${backupPath}`);
  }

  const variantsByProduct = new Map();
  for (const v of allVariants) {
    const pid = String(v.product_id);
    if (!variantsByProduct.has(pid)) variantsByProduct.set(pid, []);
    variantsByProduct.get(pid).push(v);
  }

  let migratedProducts = 0;
  let mergedVariantGroups = 0;
  let createdDefaultVariants = 0;

  for (const product of products) {
    const pid = String(product._id);
    const pVariants = variantsByProduct.get(pid) || [];

    // Already migrated if every variant has sizes[] populated and no duplicate color_key
    const seenColors = new Set();
    let needsMerge = false;
    for (const v of pVariants) {
      const ck = v.color_key || normalizeVariantColorKey(v.colorName || v.color || "tieuchuan");
      if (seenColors.has(ck) || !Array.isArray(v.sizes) || v.sizes.length === 0) {
        needsMerge = true;
        break;
      }
      seenColors.add(ck);
    }

    const code = product.code || `AT-${String(product._id).slice(-6).toUpperCase()}`;

    if (pVariants.length === 0) {
      createdDefaultVariants += 1;
      migratedProducts += 1;
      if (!isDryRun) {
        const imgUrl = product.displayProduct?.[0] || "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?w=800";
        await ProductVariant.create({
          product_id: product._id,
          color: "Tiêu chuẩn",
          colorName: "Tiêu chuẩn",
          color_code: "#1E1E24",
          colorHex: "#1E1E24",
          color_key: "tieuchuan",
          isDefault: true,
          size: "FREE",
          sizes: [{ size: "FREE", stock: Math.max(0, Number(product.stock || 0)), sku: `${code}-STD-FREE` }],
          stock: Math.max(0, Number(product.stock || 0)),
          price: Number(product.new_price || 0),
          oldPrice: Number(product.old_price || product.new_price || 0),
          image_url: imgUrl,
          images: (product.displayProduct || [imgUrl]).filter(Boolean).map((u, idx) => ({
            url: u,
            kind: "gallery",
            order: idx,
          })),
          position: 0,
          is_active: true,
        });
        await Product.updateOne({ _id: product._id }, { $set: { code, productType: "single" } });
        await recomputeProductAggregates(product._id);
      }
      continue;
    }

    if (needsMerge) {
      const grouped = new Map();
      for (const v of pVariants) {
        const colorName = String(v.colorName || v.color || "Tiêu chuẩn").trim();
        const ck = v.color_key || normalizeVariantColorKey(colorName) || "tieuchuan";
        if (!grouped.has(ck)) grouped.set(ck, []);
        grouped.get(ck).push(v);
      }

      mergedVariantGroups += grouped.size;
      migratedProducts += 1;

      if (!isDryRun) {
        const newDocs = [];
        let pos = 0;
        for (const [ck, rows] of grouped.entries()) {
          const primary = rows[0];
          const sizesMap = new Map();
          const imageUrls = new Set();
          for (const r of rows) {
            if (Array.isArray(r.sizes) && r.sizes.length > 0) {
              for (const s of r.sizes) {
                const sz = String(s.size || "FREE").trim().toUpperCase();
                sizesMap.set(sz, { size: sz, stock: Math.max(0, Number(s.stock || 0)), sku: s.sku || r.sku });
              }
            } else {
              const sz = String(r.size || "FREE").trim().toUpperCase();
              sizesMap.set(sz, { size: sz, stock: Math.max(0, Number(r.stock || 0)), sku: r.sku });
            }
            if (r.image_url) imageUrls.add(r.image_url);
            if (Array.isArray(r.images)) {
              for (const im of r.images) if (im?.url) imageUrls.add(im.url);
            }
          }
          const sizesArr = Array.from(sizesMap.values());
          const imgsArr = Array.from(imageUrls).map((u, idx) => ({ url: u, kind: "gallery", order: idx }));
          const totalStk = sizesArr.reduce((s, item) => s + item.stock, 0);

          newDocs.push({
            product_id: product._id,
            color: primary.color || primary.colorName || "Tiêu chuẩn",
            colorName: primary.colorName || primary.color || "Tiêu chuẩn",
            color_code: primary.color_code || primary.colorHex || "#1E1E24",
            colorHex: primary.colorHex || primary.color_code || "#1E1E24",
            color_key: ck,
            isDefault: pos === 0,
            size: sizesArr.length === 1 ? sizesArr[0].size : "__MULTI__",
            sizes: sizesArr,
            stock: totalStk,
            image_url: imgsArr[0]?.url || primary.image_url || product.displayProduct?.[0] || "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?w=800",
            images: imgsArr,
            sku: primary.sku || `${code}-${ck.toUpperCase()}`,
            price: primary.price ?? product.new_price,
            oldPrice: primary.oldPrice ?? product.old_price,
            salePrice: primary.salePrice ?? null,
            saleStartAt: primary.saleStartAt ?? null,
            saleEndAt: primary.saleEndAt ?? null,
            position: pos,
            is_active: primary.is_active !== false,
          });
          pos += 1;
        }

        await ProductVariant.deleteMany({ product_id: product._id });
        await ProductVariant.insertMany(newDocs);
        await Product.updateOne(
          { _id: product._id },
          { $set: { code, productType: newDocs.length === 1 ? "single" : "multi" } }
        );
        await recomputeProductAggregates(product._id);
      }
    } else if (!isDryRun) {
      if (!product.code || product.priceMin === null || product.priceMin === undefined) {
        await Product.updateOne(
          { _id: product._id },
          { $set: { code, productType: pVariants.length === 1 ? "single" : "multi" } }
        );
        await recomputeProductAggregates(product._id);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: isDryRun,
        totalProducts: products.length,
        migratedProducts,
        mergedVariantGroups,
        createdDefaultVariants,
      },
      null,
      2
    )
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
