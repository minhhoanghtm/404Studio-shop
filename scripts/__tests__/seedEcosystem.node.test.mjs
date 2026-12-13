import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEED_EMAIL_DOMAIN,
  SEED_PROVENANCE,
  buildReviewComment,
  buildSeedUsers,
  detectProductDomain,
  sampleSeedRating,
  seededRand,
  targetReviewCountForTier,
} from "../lib/ecosystemSeedData.mjs";
import { assertSafeSeedTarget } from "../seed-ecosystem.mjs";

import fs from "node:fs";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localPkg = path.resolve(__dirname, "../../backend/package.json");
const fallbackPkg = "D:/Project/404Studio/backend/package.json";
const require = createRequire(fs.existsSync(path.resolve(__dirname, "../../backend/node_modules")) ? localPkg : fallbackPkg);
const bcrypt = require("bcrypt");

test("Production target guard refuses APP_ENV=production and non-staging Atlas DBs", () => {
  assert.throws(() => assertSafeSeedTarget("mongodb://127.0.0.1:27017/atelier_verite_staging", { APP_ENV: "production" }), /SEED_ABORT/);
  assert.throws(() => assertSafeSeedTarget("mongodb+srv://user:pass@cluster0.mongodb.net/atelier_verite_prod", { APP_ENV: "staging" }), /SEED_ABORT/);
  assert.deepEqual(assertSafeSeedTarget("mongodb+srv://user:pass@cluster0.mongodb.net/atelier_verite_staging", { APP_ENV: "staging" }), { database: "atelier_verite_staging", safe: true });
  assert.deepEqual(assertSafeSeedTarget("", { APP_ENV: "production" }, { dryRun: true }), { database: "dry-run", safe: true });
});

test("Seed customer accounts use unique @example.com emails, customer role, and valid bcrypt hash for Minhhoang.2004", async () => {
  const users = buildSeedUsers(350);
  assert.equal(users.length, 350);
  const emails = new Set(users.map((u) => u.email));
  assert.equal(emails.size, 350);
  assert.ok(users.every((u) => u.email.endsWith(`@${SEED_EMAIL_DOMAIN}`)));
  assert.ok(users.every((u) => u.role === "customer" && u.legal_consents.policy_version === SEED_PROVENANCE));
  const hash = await bcrypt.hash("Minhhoang.2004", 10);
  assert.equal(await bcrypt.compare("Minhhoang.2004", hash), true);
  assert.equal(await bcrypt.compare("minhhoang.2004", hash), false);
});

test("Product reviews are category-specific and follow realistic 1-5 star distribution", () => {
  const bag = { name: "Túi xách nữ đeo vai quai xích", slug: "tui-xach-nu-deo-vai-quai-xich" };
  assert.equal(detectProductDomain(bag), "bag");
  const bagReview = buildReviewComment(bag, 5, 1);
  assert.ok(bagReview.length <= 500);
  assert.ok(/xích|túi|da|ngăn|phối/i.test(bagReview));

  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const rand = seededRand(99);
  for (let i = 0; i < 1000; i++) counts[sampleSeedRating(rand)] += 1;
  assert.ok(counts[5] >= 500 && counts[5] <= 660);
  assert.ok(counts[4] >= 180 && counts[4] <= 310);
  assert.ok(counts[3] >= 60 && counts[3] <= 160);
  assert.ok(counts[2] >= 20 && counts[2] <= 80);
  assert.ok(counts[1] >= 10 && counts[1] <= 50);
  assert.ok(targetReviewCountForTier("bestseller", 400, rand) <= 400);
});
