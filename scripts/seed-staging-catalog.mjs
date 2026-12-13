// Idempotent, dry-run & rollback-capable Staging Catalog seed script.
// NEVER writes to Production; enforces assertSafeSeedTarget.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  STAGING_CATALOG_PROVENANCE,
  STAGING_CATEGORIES,
  STAGING_PRODUCTS,
} from "./lib/stagingCatalogData.mjs";
import { assertSafeSeedTarget, ensureReliableDnsForSrv } from "./seed-ecosystem.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..", "backend");

export function parseCatalogArgs(argv = process.argv.slice(2)) {
  const opts = { command: "seed", dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg.startsWith("--command=")) opts.command = arg.split("=")[1];
  }
  return opts;
}

export function checkCatalogIntegrity({ categories = [], products = [], variants = [] }) {
  const errors = [];
  const catIds = new Set();
  const catSlugs = new Set();
  const duplicateCategorySlugs = [];
  for (const c of categories) {
    catIds.add(String(c._id));
    if (catSlugs.has(c.slug)) duplicateCategorySlugs.push(c.slug);
    catSlugs.add(c.slug);
  }
  if (duplicateCategorySlugs.length) errors.push(`Duplicate category slugs: ${duplicateCategorySlugs.join(", ")}`);

  const prodIds = new Set();
  const prodSlugs = new Set();
  const duplicateProductSlugs = [];
  const orphanProducts = [];
  const invalidPrices = [];
  const invalidStock = [];
  const invalidImages = [];
  let totalImages = 0;

  for (const p of products) {
    prodIds.add(String(p._id));
    if (prodSlugs.has(p.slug)) duplicateProductSlugs.push(p.slug);
    prodSlugs.add(p.slug);
    if (!p.category_id || !catIds.has(String(p.category_id))) orphanProducts.push(p.slug || String(p._id));
    if (!(Number(p.new_price) > 0) || !(Number(p.old_price) >= Number(p.new_price))) {
      invalidPrices.push(p.slug || String(p._id));
    }
    if (Number(p.stock) < 0 || Number.isNaN(Number(p.stock))) {
      invalidStock.push(p.slug || String(p._id));
    }
    const imgs = Array.isArray(p.displayProduct) ? p.displayProduct : [];
    totalImages += imgs.length;
    if (
      imgs.length === 0 ||
      imgs.some((u) => !/^https:\/\//.test(String(u)) || /placeholder|via\.placeholder|dummyimage/i.test(String(u)))
    ) {
      invalidImages.push(p.slug || String(p._id));
    }
  }
  if (duplicateProductSlugs.length) errors.push(`Duplicate product slugs: ${duplicateProductSlugs.join(", ")}`);
  if (orphanProducts.length) errors.push(`Orphan products (missing category): ${orphanProducts.join(", ")}`);
  if (invalidPrices.length) errors.push(`Invalid product prices: ${invalidPrices.join(", ")}`);
  if (invalidStock.length) errors.push(`Invalid product stock: ${invalidStock.join(", ")}`);
  if (invalidImages.length) errors.push(`Missing or placeholder images: ${invalidImages.join(", ")}`);

  const variantSkus = new Set();
  const sizeSkus = new Set();
  const duplicateVariantSkus = [];
  const duplicateSizeSkus = [];
  const orphanVariants = [];

  for (const v of variants) {
    if (!v.product_id || !prodIds.has(String(v.product_id))) orphanVariants.push(v.sku || String(v._id));
    if (variantSkus.has(v.sku)) duplicateVariantSkus.push(v.sku);
    variantSkus.add(v.sku);
    for (const s of v.sizes || []) {
      if (sizeSkus.has(s.sku)) duplicateSizeSkus.push(s.sku);
      sizeSkus.add(s.sku);
    }
  }
  if (orphanVariants.length) errors.push(`Orphan variants (missing product): ${orphanVariants.join(", ")}`);
  if (duplicateVariantSkus.length) errors.push(`Duplicate variant SKUs: ${duplicateVariantSkus.join(", ")}`);
  if (duplicateSizeSkus.length) errors.push(`Duplicate size SKUs: ${duplicateSizeSkus.join(", ")}`);

  return {
    ok: errors.length === 0,
    counts: {
      categories: categories.length,
      products: products.length,
      activeProducts: products.filter((p) => p.is_active !== false).length,
      variants: variants.length,
      images: totalImages,
    },
    checks: {
      orphanProducts: orphanProducts.length,
      orphanVariants: orphanVariants.length,
      duplicateCategorySlugs: duplicateCategorySlugs.length,
      duplicateProductSlugs: duplicateProductSlugs.length,
      duplicateVariantSkus: duplicateVariantSkus.length,
      duplicateSizeSkus: duplicateSizeSkus.length,
      invalidPrices: invalidPrices.length,
      invalidStock: invalidStock.length,
      invalidImages: invalidImages.length,
    },
    errors,
  };
}

async function run() {
  const opts = parseCatalogArgs();
  const uri = process.env.STAGING_MONGO_URI || process.env.LOCAL_DEV_MONGO_URI || process.env.MONGO_CONNECTIONSTRING || "";
  const target = assertSafeSeedTarget(uri, process.env, { dryRun: opts.dryRun });

  if (opts.dryRun) {
    const totalVariants = STAGING_PRODUCTS.reduce((acc, p) => acc + p.variants.length, 0);
    const totalImages = STAGING_PRODUCTS.reduce((acc, p) => acc + (p.displayProduct?.length || 0), 0);
    console.log(JSON.stringify({
      mode: "DRY_RUN",
      command: opts.command,
      provenance: STAGING_CATALOG_PROVENANCE,
      categories: STAGING_CATEGORIES.length,
      products: STAGING_PRODUCTS.length,
      variants: totalVariants,
      images: totalImages,
      sampleProduct: STAGING_PRODUCTS[0]?.slug,
    }, null, 2));
    return;
  }

  const require = createRequire(path.join(backendRoot, "package.json"));
  const mongoose = require("mongoose");
  await ensureReliableDnsForSrv(uri);
  await mongoose.connect(uri);
  const [{ default: Category }, { Product, ProductVariant }] = await Promise.all([
    import("../backend/src/modules/categories/category.model.js"),
    import("../backend/src/modules/products/product.model.js"),
  ]);

  try {
    console.log(`[StagingCatalog] Connected to ${target.database} (command=${opts.command})`);

    if (opts.command === "seed") {
      const catBySlug = new Map();
      for (const c of STAGING_CATEGORIES) {
        const doc = await Category.findOneAndUpdate(
          { slug: c.slug },
          { $setOnInsert: { name: c.name, slug: c.slug, image: c.image } },
          { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
        catBySlug.set(c.slug, doc);
      }

      let seededProducts = 0;
      let seededVariants = 0;
      for (const p of STAGING_PRODUCTS) {
        const cat = catBySlug.get(p.categorySlug) || catBySlug.values().next().value;
        const prod = await Product.findOneAndUpdate(
          { slug: p.slug },
          {
            $setOnInsert: {
              name: p.name,
              slug: p.slug,
              category_id: cat._id,
              gender: p.gender,
              old_price: p.old_price,
              new_price: p.new_price,
              material: p.material,
              shortDescription: p.shortDescription,
              description: p.description,
              displayProduct: p.displayProduct,
              stock: p.stock,
              is_active: true,
              isDemo: true,
              seoKeywords: [STAGING_CATALOG_PROVENANCE],
            },
          },
          { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
        seededProducts += 1;

        for (const v of p.variants) {
          await ProductVariant.findOneAndUpdate(
            { sku: v.sku },
            { $setOnInsert: { ...v, product_id: prod._id } },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
          );
          seededVariants += 1;
        }
      }
      console.log(JSON.stringify({ categories: catBySlug.size, seededProducts, seededVariants }, null, 2));
    }

    if (opts.command === "validate") {
      const [categories, products, variants, catIdx, prodIdx, varIdx, connStatus] = await Promise.all([
        Category.find({}).select("_id slug name").lean(),
        Product.find({}).select("_id slug category_id old_price new_price stock is_active displayProduct").lean(),
        ProductVariant.find({}).select("_id product_id sku sizes").lean(),
        Category.collection.indexes(),
        Product.collection.indexes(),
        ProductVariant.collection.indexes(),
        mongoose.connection.db.command({ connectionStatus: 1 }).catch(() => null),
      ]);
      const integrity = checkCatalogIntegrity({ categories, products, variants });
      const authUsers = (connStatus?.authInfo?.authenticatedUsers || []).map((u) => `${u.user}@${u.db}`);
      const report = {
        database: mongoose.connection.name,
        authenticatedUsers: authUsers,
        ...integrity,
        indexes: {
          categories: catIdx.map((i) => i.name),
          products: prodIdx.map((i) => i.name),
          variants: varIdx.map((i) => i.name),
        },
      };
      console.log(JSON.stringify(report, null, 2));
      if (!integrity.ok) {
        throw new Error(`Catalog integrity validation failed: ${integrity.errors.join("; ")}`);
      }
    }

    if (opts.command === "rollback") {
      const seedProds = await Product.find({ seoKeywords: STAGING_CATALOG_PROVENANCE }).select("_id").lean();
      const prodIds = seedProds.map((p) => p._id);
      const vRes = prodIds.length ? await ProductVariant.deleteMany({ product_id: { $in: prodIds } }) : { deletedCount: 0 };
      const pRes = prodIds.length ? await Product.deleteMany({ _id: { $in: prodIds } }) : { deletedCount: 0 };
      console.log(JSON.stringify({ rolledBackVariants: vRes.deletedCount, rolledBackProducts: pRes.deletedCount }, null, 2));
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error(`[StagingCatalog] ERROR: ${err.message}`);
    process.exit(1);
  });
}
