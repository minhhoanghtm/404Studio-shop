import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STAGING_CATALOG_PROVENANCE,
  STAGING_CATEGORIES,
  STAGING_PRODUCTS,
} from "../lib/stagingCatalogData.mjs";
import { ensureReliableDnsForSrv } from "../seed-ecosystem.mjs";
import { checkCatalogIntegrity } from "../seed-staging-catalog.mjs";

test("Staging catalog has valid categories, real Cloudinary images, valid prices, and non-empty variant SKUs", () => {
  assert.equal(STAGING_CATALOG_PROVENANCE, "seed-staging-catalog-v1");
  assert.ok(STAGING_CATEGORIES.length >= 15);
  assert.ok(STAGING_PRODUCTS.length >= 12);

  const catSlugs = new Set(STAGING_CATEGORIES.map((c) => c.slug));
  const prodSlugs = new Set();
  const variantSkus = new Set();

  for (const c of STAGING_CATEGORIES) {
    assert.ok(c.name && c.slug);
    assert.ok(/^https:\/\//.test(c.image), `Category ${c.slug} must use HTTPS image URL`);
  }

  for (const p of STAGING_PRODUCTS) {
    assert.equal(prodSlugs.has(p.slug), false, `Duplicate slug ${p.slug}`);
    prodSlugs.add(p.slug);
    assert.ok(catSlugs.has(p.categorySlug), `Missing category ${p.categorySlug}`);
    assert.ok(p.new_price > 0 && p.old_price >= p.new_price);
    assert.ok(Array.isArray(p.displayProduct) && p.displayProduct.length > 0);
    assert.ok(p.displayProduct.every((u) => /^https:\/\/res\.cloudinary\.com\//.test(u)));
    assert.ok(Array.isArray(p.variants) && p.variants.length > 0);
    for (const v of p.variants) {
      assert.equal(variantSkus.has(v.sku), false, `Duplicate SKU ${v.sku}`);
      variantSkus.add(v.sku);
      assert.ok(Array.isArray(v.sizes) && v.sizes.length > 0);
      assert.ok(v.sizes.every((s) => s.size && s.sku && s.stock > 0));
    }
  }
});

test("ensureReliableDnsForSrv switches loopback DNS to public resolvers for mongodb+srv", async () => {
  let applied = null;
  const fakeDns = {
    getServers: () => ["127.0.0.1"],
    setServers: (servers) => { applied = servers; },
  };
  const res = await ensureReliableDnsForSrv("mongodb+srv://user:pass@cluster0.example.mongodb.net/atelier_verite_staging", fakeDns);
  assert.equal(res.updated, true);
  assert.equal(res.reason, "loopback-dns");
  assert.deepEqual(applied, ["8.8.8.8", "1.1.1.1"]);

  let untouched = true;
  const nonSrv = await ensureReliableDnsForSrv("mongodb://127.0.0.1:27017/atelier_verite_staging", {
    getServers: () => ["127.0.0.1"],
    setServers: () => { untouched = false; },
  });
  assert.equal(nonSrv.updated, false);
  assert.equal(untouched, true);
});

test("checkCatalogIntegrity catches orphans, duplicates, and placeholder images", () => {
  const clean = checkCatalogIntegrity({
    categories: [{ _id: "c1", slug: "ao", name: "Áo" }],
    products: [{
      _id: "p1",
      slug: "ao-1",
      category_id: "c1",
      old_price: 100,
      new_price: 80,
      stock: 10,
      is_active: true,
      displayProduct: ["https://res.cloudinary.com/demo/image/upload/v1/sample.jpg"],
    }],
    variants: [{ _id: "v1", product_id: "p1", sku: "SKU-1", sizes: [{ sku: "SKU-1-S" }] }],
  });
  assert.equal(clean.ok, true);
  assert.equal(clean.counts.images, 1);

  const dirty = checkCatalogIntegrity({
    categories: [{ _id: "c1", slug: "ao", name: "Áo" }],
    products: [{
      _id: "p1",
      slug: "ao-1",
      category_id: "missing-cat",
      old_price: 50,
      new_price: 80,
      stock: -1,
      displayProduct: ["https://via.placeholder.com/300"],
    }],
    variants: [{ _id: "v1", product_id: "missing-prod", sku: "SKU-1", sizes: [{ sku: "SKU-1-S" }] }],
  });
  assert.equal(dirty.ok, false);
  assert.equal(dirty.checks.orphanProducts, 1);
  assert.equal(dirty.checks.orphanVariants, 1);
  assert.equal(dirty.checks.invalidPrices, 1);
  assert.equal(dirty.checks.invalidStock, 1);
  assert.equal(dirty.checks.invalidImages, 1);
});
