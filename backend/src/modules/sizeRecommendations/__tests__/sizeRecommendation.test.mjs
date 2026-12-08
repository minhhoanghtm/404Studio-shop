import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeRecommendationFromData,
  detectFitType,
} from "../sizeRecommendation.service.js";

const SAMPLE_SIZE_CHART = {
  code: "AO_NAM",
  rows: [
    { size: "S", bust: "92-96", waist: "76-80", hips: "Vai 43", height: "163-169" },
    { size: "M", bust: "96-100", waist: "80-84", hips: "Vai 45", height: "169-174" },
    { size: "L", bust: "100-104", waist: "84-88", hips: "Vai 47", height: "174-179" },
    { size: "XL", bust: "104-108", waist: "88-92", hips: "Vai 49", height: "179-184" },
  ],
};

const SAMPLE_VARIANT = {
  _id: "6b16e5d82ae1ebf930c37856",
  sizes: [
    { size: "S", stock: 10, is_active: true },
    { size: "M", stock: 12, is_active: true },
    { size: "L", stock: 8, is_active: true },
    { size: "XL", stock: 5, is_active: true },
  ],
};

test("1. Recommends matching size when user has a body profile", () => {
  const res = computeRecommendationFromData({
    product: { name: "Áo Polo Nam", gender: "Nam", fitDescription: "Regular Fit" },
    variant: SAMPLE_VARIANT,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: { heightCm: 172, weightKg: 66, chestCm: 98, waistCm: 82 },
  });
  assert.equal(res.recommendedSize, "M");
  assert.equal(res.inStock, true);
  assert.equal(res.fitType, "Regular Fit");
  assert.ok(res.confidence >= 0.75);
});

test("2. Prompts first-time user when no profile and no order history exist", () => {
  const res = computeRecommendationFromData({
    product: { name: "Áo Polo Nam", gender: "Nam" },
    variant: SAMPLE_VARIANT,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: null,
    orderHints: { preferredSize: null, returnBias: 0, orderCount: 0 },
  });
  assert.equal(res.needsProfileInput, true);
  assert.equal(res.recommendedSize, null);
  assert.equal(res.availableSizes.length, 4);
});

test("3. Never recommends out-of-stock size and falls back to closest available size", () => {
  const variantMOut = {
    ...SAMPLE_VARIANT,
    sizes: [
      { size: "S", stock: 10, is_active: true },
      { size: "M", stock: 0, is_active: true },
      { size: "L", stock: 8, is_active: true },
      { size: "XL", stock: 5, is_active: true },
    ],
  };
  const res = computeRecommendationFromData({
    product: { name: "Áo Polo Nam", gender: "Nam" },
    variant: variantMOut,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: { heightCm: 172, weightKg: 66, chestCm: 98, waistCm: 82 },
  });
  assert.notEqual(res.recommendedSize, "M");
  assert.ok(["S", "L"].includes(res.recommendedSize));
  assert.equal(res.needsConfirmation, true);
});

test("4. Distinguishes Slim Fit vs Oversized on borderline measurements", () => {
  const borderlineProfile = { heightCm: 174, weightKg: 69, chestCm: 100, waistCm: 84 };
  const slimRes = computeRecommendationFromData({
    product: { name: "Áo sơ mi Slim Fit", gender: "Nam", fitDescription: "Slim Fit" },
    variant: SAMPLE_VARIANT,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: borderlineProfile,
  });
  const overRes = computeRecommendationFromData({
    product: { name: "Áo khoác Oversized", gender: "Nam", fitDescription: "Oversized" },
    variant: SAMPLE_VARIANT,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: borderlineProfile,
  });
  assert.equal(detectFitType({ fitDescription: "Slim Fit" }), "Slim Fit");
  assert.equal(detectFitType({ fitDescription: "Oversized" }), "Oversized");
  assert.equal(slimRes.recommendedSize, "L");
  assert.equal(overRes.recommendedSize, "M");
});

test("5. Handles missing SizeChart gracefully using BMI heuristic with confirmation flag", () => {
  const res = computeRecommendationFromData({
    product: { name: "Áo khoác không bảng size", gender: "Nam", fitDescription: "Regular Fit" },
    variant: SAMPLE_VARIANT,
    sizeChart: null,
    profile: { heightCm: 175, weightKg: 70 },
  });
  assert.ok(res.recommendedSize);
  assert.equal(res.hasSizeChart, false);
  assert.equal(res.needsConfirmation, true);
});

test("6. Uses order history and return bias when body profile is absent", () => {
  const res = computeRecommendationFromData({
    product: { name: "Áo Polo Nam", gender: "Nam" },
    variant: SAMPLE_VARIANT,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: null,
    orderHints: { preferredSize: "M", returnBias: 1, orderCount: 2 },
  });
  assert.equal(res.recommendedSize, "L");
  assert.equal(res.source, "order_history");
});

test("7. Returns outOfStock when all sizes have 0 stock", () => {
  const emptyVariant = {
    ...SAMPLE_VARIANT,
    sizes: [
      { size: "S", stock: 0, is_active: true },
      { size: "M", stock: 0, is_active: true },
    ],
  };
  const res = computeRecommendationFromData({
    product: { name: "Áo Polo Nam", gender: "Nam" },
    variant: emptyVariant,
    sizeChart: SAMPLE_SIZE_CHART,
    profile: { heightCm: 170, weightKg: 65 },
  });
  assert.equal(res.outOfStock, true);
  assert.equal(res.recommendedSize, null);
});
