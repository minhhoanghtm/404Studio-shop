import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STAGING_CATALOG_PROVENANCE,
  STAGING_CATEGORIES,
  STAGING_PRODUCTS,
} from "../lib/stagingCatalogData.mjs";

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
