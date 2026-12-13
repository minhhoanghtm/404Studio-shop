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
import { assertSafeSeedTarget } from "./seed-ecosystem.mjs";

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
      const [categories, products, variants] = await Promise.all([
        Category.countDocuments({}),
        Product.countDocuments({ is_active: true }),
        ProductVariant.countDocuments({}),
      ]);
      console.log(JSON.stringify({ categories, activeProducts: products, variants }, null, 2));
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
