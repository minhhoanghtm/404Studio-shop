#!/usr/bin/env node
/**
 * Isolated Performance, N+1 Query Counter, Explain Plan, Concurrency & Load Harness
 * Target DB: mongodb://127.0.0.1:27017/atelier_verite_perf_staging (strictly isolated staging DB)
 * Never runs against production; uses mock payment callbacks & synthetic staging accounts.
 */
import fs from "node:fs";
import path from "node:path";
import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

// Configure isolated staging test environment BEFORE importing app/db modules
const PERF_DB_NAME = "atelier_verite_perf_staging";
const PERF_MONGO_URI = `mongodb://127.0.0.1:27017/${PERF_DB_NAME}`;
process.env.NODE_ENV = "test";
process.env.APP_ENV = "local";
process.env.BACKEND_PORT = "5099";
process.env.PORT = "5099";
process.env.BACKEND_HOST = "127.0.0.1";
process.env.FRONTEND_HOST = "127.0.0.1";
process.env.FRONTEND_PORT = "5173";
process.env.FRONTEND_URL = "http://127.0.0.1:5173";
process.env.CLIENT_URL = "http://127.0.0.1:5173";
process.env.CORS_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173";
process.env.MONGO_HOST = "127.0.0.1";
process.env.MONGO_PORT = "27017";
process.env.MONGO_DATABASE = PERF_DB_NAME;
process.env.MONGO_CONNECTIONSTRING = PERF_MONGO_URI;
process.env.MONGO_URI = PERF_MONGO_URI;
process.env.REDIS_URL = "redis://127.0.0.1:6379/14";
process.env.REDIS_HOST = "127.0.0.1";
process.env.REDIS_PORT = "6379";
process.env.REDIS_PASSWORD = "";
process.env.ACCESS_TOKEN_SECRET = "perf_test_access_secret_key_at_least_32_characters_long_123";
process.env.REFRESH_TOKEN_SECRET = "perf_test_refresh_secret_key_at_least_32_characters_long_123";
process.env.OTP_SECRET = "perf_test_otp_secret_key_at_least_32_characters_long_12345";
process.env.ACTION_SECRET = "perf_test_action_secret_key_at_least_32_characters_long_123";
process.env.VNPAY_HASH_SECRET = "PERF_VNPAY_SECRET_1234567890";
process.env.VNP_HASHSECRET = "PERF_VNPAY_SECRET_1234567890";
process.env.VNPAY_TMN_CODE = "PERFTMN1";
process.env.VNP_TMNCODE = "PERFTMN1";
process.env.REQUIRE_MONGO_TRANSACTIONS = "false";
process.env.DISABLE_RATE_LIMIT_FOR_TESTS = "true";

const args = process.argv.slice(2);
const modeArg = args.find((a) => a.startsWith("--mode="))?.split("=")[1] || "baseline";
const skipLoad = args.includes("--skip-load");

const { default: app } = await import("../src/app.js");
const { getRedisConnection, closeRedisConnection } = await import("../src/configs/redis.js");
const { default: User } = await import("../src/modules/users/user.model.js");
const { default: Role } = await import("../src/modules/roles/role.model.js");
const { default: Category } = await import("../src/modules/categories/category.model.js");
const { Product, ProductVariant } = await import("../src/modules/products/product.model.js");
const { Cart, CartItem } = await import("../src/modules/carts/cart.model.js");
const { Order, OrderItem } = await import("../src/modules/orders/order.model.js");
const { default: Review } = await import("../src/modules/reviews/review.model.js");
const { default: ReviewSummary } = await import("../src/modules/ai/models/reviewSummary.model.js");
const { default: Voucher } = await import("../src/modules/vouchers/voucher.model.js");
const { default: UserVoucher } = await import("../src/modules/vouchers/userVoucher.model.js");
const { default: VoucherUsage } = await import("../src/modules/vouchers/voucherUsage.model.js");
const { default: Campaign } = await import("../src/modules/campaigns/campaign.model.js");
const { default: CampaignProduct } = await import("../src/modules/campaigns/campaignProduct.model.js");
const { default: UserEvent } = await import("../src/modules/tracking/userEvent.model.js");
const { default: WebsiteSettings } = await import("../src/modules/websiteSettings/websiteSettings.model.js");
const { default: voucherService } = await import("../src/modules/vouchers/voucher.service.js");
const { adjustProductSoldCountForOrder } = await import("../src/modules/products/productStats.service.js");
const { getOrComputeReviewSummary } = await import("../src/modules/ai/services/reviewSummaryCache.service.js");
const { whitelistAccess } = await import("../src/modules/auth/auth.redis.service.js");

const IGNORED_COMMANDS = new Set([
  "hello",
  "ismaster",
  "isMaster",
  "ping",
  "endSessions",
  "saslStart",
  "saslContinue",
  "buildInfo",
  "listCollections",
  "listIndexes",
  "createIndexes",
  "explain",
]);

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarizePlan(stage) {
  if (!stage) return "UNKNOWN";
  const name = stage.stage || "UNKNOWN";
  const idx = stage.indexName ? `(${stage.indexName})` : "";
  const child = stage.inputStage ? ` -> ${summarizePlan(stage.inputStage)}` : "";
  const shards = stage.shards?.[0]?.executionStages
    ? summarizePlan(stage.shards[0].executionStages)
    : "";
  return shards || `${name}${idx}${child}`;
}

async function seedScaleDataset(scale) {
  // Drop and recreate only the isolated perf DB & Redis DB 14
  await getRedisConnection().flushdb().catch(() => {});
  console.log(`    [seed] dropDatabase (${mongoose.connection.name})...`);
  await mongoose.connection.dropDatabase();
  console.log("    [seed] syncIndexes...");
  const modelsToIndex = [
    User,
    Role,
    Category,
    Product,
    ProductVariant,
    Cart,
    CartItem,
    Order,
    OrderItem,
    Review,
    ReviewSummary,
    Voucher,
    UserVoucher,
    VoucherUsage,
    Campaign,
    CampaignProduct,
    UserEvent,
    WebsiteSettings,
  ];
  await Promise.all(modelsToIndex.map((m) => m.syncIndexes().catch(() => {})));
  console.log("    [seed] creating base docs...");

  console.log("    [seed] creating base docs: settings...");
  await WebsiteSettings.create({
    singletonKey: "default",
    maintenanceMode: false,
    allowGuestCheckout: true,
    enableVoucher: true,
    enableAiAssistant: true,
  });

  console.log("    [seed] role...");
  await Role.create({
    name: "admin",
    displayName: "Admin Perf",
    description: "Perf Admin",
    permissions: [
      "dashboard:view",
      "report:view",
      "order:view",
      "order:update",
      "product:view",
      "product:create",
      "product:update",
      "coupon:manage",
    ],
  });

  console.log("    [seed] categories & users...");
  // Categories
  const categoryDocs = await Category.insertMany(
    Array.from({ length: 10 }, (_, i) => ({
      name: `Danh mục ${i + 1}`,
      slug: `danh-muc-${i + 1}`,
      image: `https://example.com/cat-${i + 1}.webp`,
    }))
  );

  // Users: 1 admin + 50 customers
  const adminUser = await User.create({
    fullName: "Admin Perf",
    email: "admin-perf@atelier.local",
    phone: "0900000001",
    role: "admin",
    status: "active",
    passWord: "$2b$10$abcdefghijklmnopqrstuv012345678901234567890123456",
  });

  const customerDocs = await User.insertMany(
    Array.from({ length: 50 }, (_, i) => ({
      fullName: `Customer Perf ${i + 1}`,
      email: `cust-${i + 1}@atelier.local`,
      phone: `0911${String(100000 + i)}`,
      role: "customer",
      status: "active",
      passWord: "$2b$10$abcdefghijklmnopqrstuv012345678901234567890123456",
    }))
  );

  console.log("    [seed] whitelisting tokens in Redis...");
  // Whitelist JWTs in Redis
  const adminJti = `perf-admin-${crypto.randomUUID()}`;
  const adminToken = jwt.sign(
    { userId: String(adminUser._id), role: "admin", jti: adminJti },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: "1h" }
  );
  await whitelistAccess(adminJti, String(adminUser._id));

  const customerTokens = [];
  for (let i = 0; i < customerDocs.length; i++) {
    const jti = `perf-cust-${i}-${crypto.randomUUID()}`;
    const tok = jwt.sign(
      { userId: String(customerDocs[i]._id), role: "customer", jti },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: "1h" }
    );
    await whitelistAccess(jti, String(customerDocs[i]._id));
    customerTokens.push({ user: customerDocs[i], token: tok });
  }

  console.log("    [seed] creating products:", scale);
  // Products & Variants
  const productPayloads = [];
  for (let i = 0; i < scale; i++) {
    const cat = categoryDocs[i % categoryDocs.length];
    const basePrice = 1500000 + (i % 20) * 150000;
    productPayloads.push({
      code: `AV-PERF-${String(i + 1).padStart(4, "0")}`,
      name: `Áo Khoác Atelier Số ${i + 1}`,
      name_no_accents: `Ao Khoac Atelier So ${i + 1}`,
      slug: `ao-khoac-atelier-${i + 1}`,
      category_id: cat._id,
      gender: i % 2 === 0 ? "Nữ" : "Nam",
      status: "active",
      is_active: true,
      is_featured: i < Math.max(4, Math.floor(scale * 0.2)),
      old_price: basePrice + 300000,
      new_price: basePrice,
      priceMin: basePrice,
      stock: 200,
      sold: (scale - i) % 100,
      soldCount: (scale - i) % 100,
      rating: 4.5 + (i % 5) * 0.1,
      avgRating: 4.5 + (i % 5) * 0.1,
      numReviews: 5,
      image: `https://example.com/prod-${i + 1}.webp`,
      description: `Thiết kế lụa và len cao cấp Atelier số ${i + 1}. `.repeat(15),
    });
  }
  const products = await Product.insertMany(productPayloads);

  // Batch insert variants (2 variants per product, M & L sizes)
  const variantPayloads = [];
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    variantPayloads.push({
      product_id: p._id,
      sku: `SKU-P${i + 1}-SAGE`,
      color: "Xanh Sage",
      color_key: "xanh sage",
      colorHex: "#A8BFA9",
      price: p.new_price,
      stock: 100,
      isDefault: true,
      position: 0,
      is_active: true,
      image_url: `https://example.com/v-${i + 1}-sage.webp`,
      sizes: [
        { size: "S", stock: 30, sku: `SKU-P${i + 1}-SAGE-S`, is_active: true },
        { size: "M", stock: 40, sku: `SKU-P${i + 1}-SAGE-M`, is_active: true },
        { size: "L", stock: 30, sku: `SKU-P${i + 1}-SAGE-L`, is_active: true },
      ],
    });
  }
  const variants = await ProductVariant.insertMany(variantPayloads);

  // Link variant ids back to products in batches
  const bulkProdLinks = variants.map((v) => ({
    updateOne: {
      filter: { _id: v.product_id },
      update: { $set: { variants: [v._id] } },
    },
  }));
  await Product.bulkWrite(bulkProdLinks);

  // Special flash-race test product with exact stock = 10
  const raceProduct = await Product.create({
    code: "AV-RACE-0010",
    name: "Đầm Lụa Phiên Bản Giới Hạn",
    name_no_accents: "Dam Lua Phien Ban Gioi Han",
    slug: "dam-lua-gioi-han-race",
    category_id: categoryDocs[0]._id,
    gender: "Nữ",
    status: "active",
    is_active: true,
    old_price: 5500000,
    new_price: 4500000,
    priceMin: 4500000,
    stock: 10,
    sold: 0,
    image: "https://example.com/race.webp",
  });
  const raceVariant = await ProductVariant.create({
    product_id: raceProduct._id,
    sku: "SKU-RACE-10",
    color: "Ivory",
    color_key: "ivory",
    colorHex: "#FDFCF9",
    price: 4500000,
    stock: 10,
    isDefault: true,
    position: 0,
    is_active: true,
    image_url: "https://example.com/race-v.webp",
    sizes: [{ size: "M", stock: 10, sku: "SKU-RACE-10-M", is_active: true }],
  });
  await Product.updateOne({ _id: raceProduct._id }, { $set: { variants: [raceVariant._id] } });

  // Orders & OrderItems (scale count)
  const orderPayloads = [];
  for (let i = 0; i < scale; i++) {
    const cust = customerDocs[i % customerDocs.length];
    orderPayloads.push({
      user_id: cust._id,
      total_price: 2500000 + (i % 5) * 300000,
      status: i % 5 === 0 ? "pending" : "delivered",
      payment_method: i % 2 === 0 ? "cod" : "vnpay",
      payment_status: i % 5 === 0 ? "pending" : "paid",
      stock_deducted: true,
      shipping_address: {
        full_name: cust.fullName,
        phone: "0912345678",
        city: "TP. Hồ Chí Minh",
        district: "Quận 1",
        ward: "Bến Nghé",
        address_detail: "123 Đồng Khởi",
      },
      createdAt: new Date(Date.now() - i * 3600_000),
    });
  }
  const orders = await Order.insertMany(orderPayloads);

  const orderItemPayloads = [];
  for (let i = 0; i < orders.length; i++) {
    const p = products[i % products.length];
    const v = variants[i % variants.length];
    orderItemPayloads.push({
      order_id: orders[i]._id,
      product_id: p._id,
      variant_id: v._id,
      product_name: p.name,
      product_image: p.image,
      product_slug: p.slug,
      color_name: "Xanh Sage",
      size: "M",
      quantity: 1,
      price: p.new_price,
    });
  }
  await OrderItem.insertMany(orderItemPayloads);

  // Cart for customer[0]
  const cart = await Cart.create({ user_id: customerDocs[0]._id, total_price: 0 });
  const cartItems = await CartItem.insertMany(
    products.slice(0, Math.min(5, products.length)).map((p, idx) => ({
      cart_id: cart._id,
      product_id: p._id,
      variant_id: variants[idx]._id,
      color_name: "Xanh Sage",
      image_url: p.image,
      size: "M",
      quantity: 1,
      price: p.new_price,
    }))
  );

  // Vouchers & UserVouchers (10..N)
  const voucherCount = Math.min(20, Math.max(5, Math.ceil(scale / 5)));
  const now = new Date();
  const future = new Date(Date.now() + 7 * 86400_000);
  const past = new Date(Date.now() - 86400_000);
  const vouchers = await Voucher.insertMany(
    Array.from({ length: voucherCount }, (_, i) => ({
      code: `PERF_V_${i + 1}`,
      name: `Ưu đãi Perf ${i + 1}`,
      voucherType: i % 3 === 0 ? "product" : "order",
      applicableProducts: i % 3 === 0 ? [products[0]._id] : [],
      discountType: "percentage",
      discountValue: 10 + (i % 3) * 5,
      maxDiscountAmount: 500000,
      minOrderValue: 100000,
      totalQuantity: 1000,
      remainingQuantity: 900,
      perUserLimit: 5,
      isPublic: true,
      startDate: new Date(Date.now() - 2 * 86400_000),
      endDate: i === 0 ? past : future,
      status: "ACTIVE",
      isDeleted: false,
    }))
  );

  // Seed `scale` CLAIMED UserVouchers pointing to expired voucher[0] for expireVoucher benchmark
  const userVoucherPayloads = [];
  for (let i = 0; i < scale; i++) {
    // 1 per user per voucherId uniqueness -> pair users & vouchers cleanly
    const uid = customerDocs[i % customerDocs.length]._id;
    const vid = vouchers[i % vouchers.length]._id;
    // Keep unique (userId, voucherId)
    if (i < customerDocs.length) {
      userVoucherPayloads.push({
        userId: customerDocs[i]._id,
        voucherId: vouchers[0]._id,
        status: "CLAIMED",
        claimedAt: now,
      });
    } else if (vouchers[1 + (Math.floor(i / customerDocs.length) % (vouchers.length - 1))]) {
      userVoucherPayloads.push({
        userId: uid,
        voucherId: vouchers[1 + (Math.floor(i / customerDocs.length) % (vouchers.length - 1))]._id,
        status: "CLAIMED",
        claimedAt: now,
      });
    }
  }
  if (userVoucherPayloads.length > 0) {
    await UserVoucher.insertMany(userVoucherPayloads, { ordered: false }).catch(() => {});
  }

  // Active campaign with `Math.min(scale, 50)` products
  const campaign = await Campaign.create({
    name: "Light Sage Seasonal Archive",
    slug: "light-sage-archive",
    type: "flash_sale",
    status: "active",
    startAt: new Date(Date.now() - 3600_000),
    endAt: future,
    priority: 10,
    isDeleted: false,
  });
  const cpCount = Math.min(scale, 60);
  await CampaignProduct.insertMany(
    products.slice(0, cpCount).map((p, idx) => ({
      campaign_id: campaign._id,
      product_id: p._id,
      variant_id: variants[idx]._id,
      sale_price: Math.round(p.new_price * 0.8),
      quota: 100,
      sold: 0,
    }))
  );

  // Reviews + Cached summary for product[0]
  const revCount = Math.min(scale, 40);
  const revs = await Review.insertMany(
    Array.from({ length: revCount }, (_, i) => ({
      user: customerDocs[i % customerDocs.length]._id,
      product: products[0]._id,
      order: orders[i % orders.length]._id,
      rating: 5,
      comment: `Chất liệu lụa mềm mượt và đường may tỉ mỉ số ${i + 1}`,
      status: "approved",
      featured: i < 2,
      featuredOrder: i,
    }))
  ).catch(() => []);

  // UserEvents for analytics / explain tests
  await UserEvent.insertMany(
    Array.from({ length: Math.min(scale, 200) }, (_, i) => ({
      event_id: `evt-perf-${scale}-${i}`,
      user_id: customerDocs[i % customerDocs.length]._id,
      anonymous_id: `anon-${i % 20}`,
      session_id: `sess-${i % 20}`,
      product_id: products[i % products.length]._id,
      event_type: i % 4 === 0 ? "purchase_completed" : "product_view",
      createdAt: new Date(Date.now() - i * 60_000),
      meta: { experiment_id: "exp_home_rec", variant: i % 2 === 0 ? "treatment" : "control" },
    }))
  ).catch(() => {});

  console.log("    [seed] done seeding!");
  return {
    adminUser,
    adminToken,
    customerTokens,
    products,
    variants,
    categories: categoryDocs,
    orders,
    cart,
    cartItems,
    vouchers,
    campaign,
    raceProduct,
    raceVariant,
    reviewsCount: revs.length,
  };
}

// Track exact MongoDB commands started during an async callback
async function measureQueriesAndTime(fn, iterations = 3) {
  const client = mongoose.connection.getClient();
  let active = false;
  let count = 0;
  const ops = {};

  const listener = (ev) => {
    if (!active || IGNORED_COMMANDS.has(ev.commandName)) return;
    count += 1;
    const key = `${ev.commandName}:${ev.command?.[ev.commandName] || "?"}`;
    ops[key] = (ops[key] || 0) + 1;
  };

  client.on("commandStarted", listener);
  const latencies = [];
  let sampleCount = 0;
  let sampleOps = {};

  try {
    for (let i = 0; i < iterations; i++) {
      count = 0;
      for (const k of Object.keys(ops)) delete ops[k];
      active = true;
      const t0 = performance.now();
      await fn(i);
      const dt = performance.now() - t0;
      active = false;
      latencies.push(dt);
      if (i === iterations - 1) {
        sampleCount = count;
        sampleOps = { ...ops };
      }
    }
  } finally {
    client.off("commandStarted", listener);
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  return {
    queryCount: sampleCount,
    ops: sampleOps,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
  };
}

async function runHttp(baseUrl, method, urlPath, { token, body, headers = {} } = {}) {
  const opts = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${baseUrl}${urlPath}`, opts);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, ok: res.ok, json, bytes: Buffer.byteLength(text) };
}

async function runExplainSuite(seed) {
  const db = mongoose.connection.db;
  const explainTargets = [
    {
      name: "Product list active sorted popular",
      run: () =>
        db
          .collection("products")
          .find({ is_active: true })
          .sort({ sold: -1, rating: -1, _id: -1 })
          .limit(20)
          .explain("executionStats"),
    },
    {
      name: "Product list category price asc",
      run: () =>
        db
          .collection("products")
          .find({ is_active: true, category_id: seed.categories[0]._id })
          .sort({ priceMin: 1, _id: 1 })
          .limit(20)
          .explain("executionStats"),
    },
    {
      name: "Product list featured newest",
      run: () =>
        db
          .collection("products")
          .find({ is_active: true, is_featured: true })
          .sort({ createdAt: -1 })
          .limit(12)
          .explain("executionStats"),
    },
    {
      name: "ProductVariant by product + active sorted default",
      run: () =>
        db
          .collection("product_variants")
          .find({ product_id: seed.products[0]._id, is_active: true })
          .sort({ isDefault: -1, position: 1 })
          .explain("executionStats"),
    },
    {
      name: "ProductVariant size lookup",
      run: () =>
        db
          .collection("product_variants")
          .find({ is_active: true, "sizes.size": "M" })
          .limit(50)
          .explain("executionStats"),
    },
    {
      name: "Order admin list sorted recent",
      run: () =>
        db
          .collection("orders")
          .find({})
          .sort({ createdAt: -1 })
          .limit(20)
          .explain("executionStats"),
    },
    {
      name: "Order user delivered filter",
      run: () =>
        db
          .collection("orders")
          .find({ user_id: seed.customerTokens[0].user._id, status: "delivered" })
          .explain("executionStats"),
    },
    {
      name: "Review product approved featured sort",
      run: () =>
        db
          .collection("reviews")
          .find({ product: seed.products[0]._id, status: "approved" })
          .sort({ featured: -1, featuredOrder: 1, createdAt: -1 })
          .limit(10)
          .explain("executionStats"),
    },
    {
      name: "Campaign active window query",
      run: () =>
        db
          .collection("campaigns")
          .find({
            isDeleted: false,
            status: "active",
            startAt: { $lte: new Date() },
            endAt: { $gte: new Date() },
          })
          .sort({ priority: -1 })
          .explain("executionStats"),
    },
    {
      name: "UserEvent experiment window query",
      run: () =>
        db
          .collection("user_events")
          .find({
            "meta.experiment_id": "exp_home_rec",
            createdAt: { $gte: new Date(Date.now() - 86400_000) },
          })
          .explain("executionStats"),
    },
  ];

  const results = [];
  for (const t of explainTargets) {
    const exp = await t.run();
    const stats = exp.executionStats || {};
    const plan = summarizePlan(stats.executionStages || exp.queryPlanner?.winningPlan);
    results.push({
      name: t.name,
      executionTimeMillis: stats.executionTimeMillis ?? null,
      totalDocsExamined: stats.totalDocsExamined ?? null,
      totalKeysExamined: stats.totalKeysExamined ?? null,
      nReturned: stats.nReturned ?? null,
      isCollScan: plan.includes("COLLSCAN"),
      winningPlan: plan,
    });
  }
  return results;
}

async function runConcurrencyTests(baseUrl, seed) {
  const results = {};

  // 1. 100 concurrent buyers vs 10 stock
  const buyers = Array.from({ length: 100 }, (_, i) => {
    const c = seed.customerTokens[i % seed.customerTokens.length];
    return runHttp(baseUrl, "POST", "/api/order", {
      token: c.token,
      body: {
        items: [
          {
            product_id: String(seed.raceProduct._id),
            variant_id: String(seed.raceVariant._id),
            size: "M",
            quantity: 1,
            price: seed.raceProduct.new_price,
          },
        ],
        payment_method: "cod",
        idempotency_key: `race-100-${i}-${Date.now()}`,
        shipping_address: {
          full_name: c.user.fullName,
          phone: "0912345678",
          city: "TP. Hồ Chí Minh",
          district: "Quận 1",
          ward: "Bến Nghé",
          address_detail: "123 Đồng Khởi",
        },
      },
    });
  });

  const t0 = performance.now();
  const raceResponses = await Promise.all(buyers);
  const raceMs = Number((performance.now() - t0).toFixed(1));
  const createdCount = raceResponses.filter((r) => r.status === 201 || r.status === 200).length;
  const rejectedCount = raceResponses.filter((r) => r.status >= 400).length;
  const updatedRaceProduct = await Product.findById(seed.raceProduct._id).lean();
  const updatedRaceVariant = await ProductVariant.findById(seed.raceVariant._id).lean();
  const mSizeStock = updatedRaceVariant?.sizes?.find((s) => s.size === "M")?.stock;

  results.hundredBuyersTenStock = {
    totalRequests: 100,
    initialStock: 10,
    createdOrders: createdCount,
    rejectedRequests: rejectedCount,
    finalVariantSizeMStock: mSizeStock,
    finalVariantTotalStock: updatedRaceVariant?.stock,
    finalProductSold: updatedRaceProduct?.sold,
    oversold: createdCount > 10 || (mSizeStock ?? 0) < 0,
    durationMs: raceMs,
  };

  // 2. Duplicate checkout clicks WITH idempotency_key (10 concurrent identical requests)
  const dupCust = seed.customerTokens[5];
  const idemKey = `dup-idem-${Date.now()}`;
  const prod = seed.products[2];
  const variant = seed.variants[2];
  const payload = {
    items: [
      {
        product_id: String(prod._id),
        variant_id: String(variant._id),
        size: "M",
        quantity: 1,
        price: prod.new_price,
      },
    ],
    payment_method: "cod",
    idempotency_key: idemKey,
    shipping_address: {
      full_name: dupCust.user.fullName,
      phone: "0912345678",
      city: "TP. Hồ Chí Minh",
      district: "Quận 1",
      ward: "Bến Nghé",
      address_detail: "123 Đồng Khởi",
    },
  };
  const dupWithKeyRes = await Promise.all(
    Array.from({ length: 10 }, () =>
      runHttp(baseUrl, "POST", "/api/order", { token: dupCust.token, body: payload })
    )
  );
  const ordersCreatedWithKey = new Set(
    dupWithKeyRes
      .map((r) => r.json?.data?.order?._id || r.json?.data?._id)
      .filter(Boolean)
  );

  // 3. Payment webhook replay (VNPay IPN concurrent replay)
  const testOrder = await Order.create({
    user_id: dupCust.user._id,
    total_price: 2000000,
    status: "pending",
    payment_method: "vnpay",
    payment_status: "pending",
    stock_deducted: true,
    shipping_address: payload.shipping_address,
  });

  // Sort params matching vnpay.provider.js
  const vnpParams = {
    vnp_Amount: String(2000000 * 100),
    vnp_BankCode: "NCB",
    vnp_Command: "pay",
    vnp_OrderInfo: `Thanh toan ${testOrder._id}`,
    vnp_ResponseCode: "00",
    vnp_TmnCode: process.env.VNP_TMNCODE,
    vnp_TransactionNo: `TXN_${Date.now()}`,
    vnp_TransactionStatus: "00",
    vnp_TxnRef: String(testOrder._id),
  };
  const sortedKeys = Object.keys(vnpParams).sort();
  const signData = sortedKeys
    .map((k) => `${k}=${encodeURIComponent(vnpParams[k]).replace(/%20/g, "+")}`)
    .join("&");
  vnpParams.vnp_SecureHash = crypto
    .createHmac("sha512", process.env.VNP_HASHSECRET)
    .update(Buffer.from(signData, "utf-8"))
    .digest("hex");

  const qs = new URLSearchParams(vnpParams).toString();
  const ipnRes = await Promise.all(
    Array.from({ length: 10 }, () => runHttp(baseUrl, "GET", `/api/payments/vnpay/ipn?${qs}`))
  );
  const orderAfterIpn = await Order.findById(testOrder._id).lean();

  // Attempt stale failed IPN replay AFTER paid
  const failParams = { ...vnpParams, vnp_ResponseCode: "24", vnp_TransactionStatus: "02" };
  delete failParams.vnp_SecureHash;
  const fKeys = Object.keys(failParams).sort();
  const fData = fKeys
    .map((k) => `${k}=${encodeURIComponent(failParams[k]).replace(/%20/g, "+")}`)
    .join("&");
  failParams.vnp_SecureHash = crypto
    .createHmac("sha512", process.env.VNP_HASHSECRET)
    .update(Buffer.from(fData, "utf-8"))
    .digest("hex");
  const failQs = new URLSearchParams(failParams).toString();
  const staleFailRes = await runHttp(baseUrl, "GET", `/api/payments/vnpay/ipn?${failQs}`);
  const orderAfterStaleFail = await Order.findById(testOrder._id).lean();

  results.duplicateCheckoutWithIdempotency = {
    requests: 10,
    uniqueOrderIds: ordersCreatedWithKey.size,
    statuses: dupWithKeyRes.map((r) => r.status),
  };
  results.paymentWebhookReplay = {
    concurrentIpnRequests: 10,
    rspCodes: ipnRes.map((r) => r.json?.RspCode || r.status),
    paymentStatusAfterPaid: orderAfterIpn?.payment_status,
    statusAfterPaid: orderAfterIpn?.status,
    staleFailStatus: staleFailRes.json?.RspCode || staleFailRes.status,
    paymentStatusAfterStaleFail: orderAfterStaleFail?.payment_status,
  };

  return results;
}

async function runProgressiveLoadStage(baseUrl, seed, vus, durationMs) {
  const startCpu = process.cpuUsage();
  const startWall = performance.now();
  const allLatencies = [];
  const byEndpoint = {};
  let totalReqs = 0;
  let failedReqs = 0;
  let totalBytes = 0;
  let abortedReason = null;

  const stopAt = Date.now() + durationMs;
  const cust = seed.customerTokens[0];
  const sampleSlug = seed.products[0].slug;
  const sampleId = String(seed.products[0]._id);

  async function worker(vuIdx) {
    let step = vuIdx;
    while (Date.now() < stopAt && !abortedReason) {
      step += 1;
      const pick = step % 6;
      let ep = "products_list";
      let method = "GET";
      let url = "/api/products?page=1&limit=20&sort=popular";
      let token = null;

      if (pick === 1) {
        ep = "search";
        url = "/api/products?keyword=Ao&page=1&limit=20";
      } else if (pick === 2) {
        ep = "product_detail";
        url = `/api/products/${sampleSlug}`;
      } else if (pick === 3) {
        ep = "categories";
        url = "/api/categories";
      } else if (pick === 4) {
        ep = "cart";
        token = cust.token;
        url = "/api/cart";
      } else if (pick === 5) {
        ep = "admin_analytics";
        token = seed.adminToken;
        url = "/api/order/admin/kpi";
      } else {
        void sampleId;
      }

      const t0 = performance.now();
      try {
        const res = await runHttp(baseUrl, method, url, { token });
        const dt = performance.now() - t0;
        allLatencies.push(dt);
        totalReqs += 1;
        totalBytes += res.bytes;
        if (!res.ok) failedReqs += 1;
        if (!byEndpoint[ep]) byEndpoint[ep] = { latencies: [], failures: 0, count: 0 };
        byEndpoint[ep].latencies.push(dt);
        byEndpoint[ep].count += 1;
        if (!res.ok) byEndpoint[ep].failures += 1;
      } catch {
        const dt = performance.now() - t0;
        allLatencies.push(dt);
        totalReqs += 1;
        failedReqs += 1;
      }

      // Auto-stop guard if catastrophic failure rate under sustained volume
      if (totalReqs > 80 && failedReqs / totalReqs > 0.1) {
        abortedReason = `Error rate exceeded 10% (${((failedReqs / totalReqs) * 100).toFixed(2)}%)`;
      }
    }
  }

  await Promise.all(Array.from({ length: vus }, (_, i) => worker(i)));

  const wallSec = Math.max(0.001, (performance.now() - startWall) / 1000);
  const cpuDiff = process.cpuUsage(startCpu);
  const cpuPercent = Number((((cpuDiff.user + cpuDiff.system) / 1000 / (wallSec * 1000)) * 100).toFixed(1));
  const mem = process.memoryUsage();
  const sorted = [...allLatencies].sort((a, b) => a - b);

  const endpointStats = {};
  for (const [ep, data] of Object.entries(byEndpoint)) {
    const s = [...data.latencies].sort((a, b) => a - b);
    endpointStats[ep] = {
      count: data.count,
      errorRatePct: Number(((data.failures / Math.max(1, data.count)) * 100).toFixed(2)),
      p50Ms: percentile(s, 50),
      p95Ms: percentile(s, 95),
      p99Ms: percentile(s, 99),
    };
  }

  return {
    vus,
    durationSec: Number(wallSec.toFixed(2)),
    totalRequests: totalReqs,
    rps: Number((totalReqs / wallSec).toFixed(2)),
    errorRatePct: Number(((failedReqs / Math.max(1, totalReqs)) * 100).toFixed(2)),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    avgPayloadBytes: Math.round(totalBytes / Math.max(1, totalReqs)),
    rssMb: Number((mem.rss / 1048576).toFixed(1)),
    heapUsedMb: Number((mem.heapUsed / 1048576).toFixed(1)),
    processCpuPct: cpuPercent,
    abortedReason,
    endpoints: endpointStats,
  };
}

async function main() {
  process.on("beforeExit", (code) => {
    console.log("DEBUG beforeExit code=", code);
  });
  await mongoose.connect(PERF_MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    monitorCommands: true,
    maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE || 50),
    minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE || 5),
  });
  getRedisConnection();

  const server = createServer(app);
  await new Promise((resolve) => server.listen(5099, "127.0.0.1", resolve));
  const baseUrl = "http://127.0.0.1:5099";

  const report = {
    mode: modeArg,
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
    dbName: PERF_DB_NAME,
    scaleBenchmarks: {},
    explainPlans: [],
    concurrencySafety: {},
    loadTests: [],
  };

  try {
    // 1. Scale Query Count & P50/P95 Latency across 10, 100, 1000 items
    let lastSeed = null;
    for (const scale of [10, 100, 1000]) {
      console.log(`==> Seeding staging dataset scale=${scale}...`);
      const seed = await seedScaleDataset(scale);
      lastSeed = seed;
      const cust = seed.customerTokens[0];
      const prod0 = seed.products[0];

      const bench = {};
      // Measure uncached DB queries first (iterations = 1 or flush cache before run)
      bench.productsListUncached = await measureQueriesAndTime(async () => {
        await getRedisConnection().del("products:all:limit:20").catch(() => {});
        return runHttp(baseUrl, "GET", "/api/products?page=1&limit=20&sort=popular");
      }, 2);
      bench.productDetail = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", `/api/products/${prod0.slug}`)
      );
      bench.categories = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/categories")
      );
      bench.cartGet = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/cart", { token: cust.token })
      );
      bench.bestForCart = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/vouchers/best-for-cart?subtotal=5000000", {
          token: cust.token,
        })
      );
      bench.campaignBySlug = await measureQueriesAndTime(async () => {
        await getRedisConnection().flushdb().catch(() => {});
        // Re-whitelist customer token since flushdb cleared DB 14
        await Promise.all(
          [
            whitelistAccess(jwt.decode(seed.adminToken).jti, String(seed.adminUser._id)),
            ...seed.customerTokens.map((ct) =>
              whitelistAccess(jwt.decode(ct.token).jti, String(ct.user._id))
            ),
          ]
        );
        return runHttp(baseUrl, "GET", `/api/campaigns/${seed.campaign.slug}`);
      }, 2);
      bench.activeCampaigns = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/campaigns/active")
      );
      bench.userOrders = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/order", { token: cust.token })
      );
      bench.adminKpi = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/order/admin/kpi", { token: seed.adminToken })
      );
      bench.adminRevenue = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", "/api/order/admin/revenue", { token: seed.adminToken })
      );
      bench.recommendations = await measureQueriesAndTime(() =>
        runHttp(baseUrl, "GET", `/api/products/${prod0._id}/recommendations`)
      );
      bench.expireVoucherService = await measureQueriesAndTime(async () => {
        await UserVoucher.updateMany(
          { voucherId: seed.vouchers[0]._id },
          { $set: { status: "CLAIMED" } }
        );
        return voucherService.expireVoucher(String(seed.vouchers[0]._id));
      }, 2);
      bench.adjustSoldCountService = await measureQueriesAndTime(async () => {
        // Ensure order has 10 order items at scale>=10 to reveal N+1 scaling clearly
        const targetOrder = seed.orders[0];
        return adjustProductSoldCountForOrder(targetOrder._id, 1);
      }, 2);
      bench.reviewSummaryCacheHit = await measureQueriesAndTime(async () => {
        return getOrComputeReviewSummary(String(prod0._id), {
          forceRefresh: false,
          allowAi: false,
        });
      }, 3);

      report.scaleBenchmarks[String(scale)] = bench;
      console.log(
        `    [scale=${scale}] productsUncached q=${bench.productsListUncached.queryCount}, bestForCart q=${bench.bestForCart.queryCount}, campaignSlug q=${bench.campaignBySlug.queryCount}, activeCampaigns q=${bench.activeCampaigns.queryCount}, expireVoucher q=${bench.expireVoucherService.queryCount}, reviewCacheHit q=${bench.reviewSummaryCacheHit.queryCount}`
      );
    }

    // 2. Explain Plans on 1000-item dataset
    console.log("==> Running explain('executionStats') on 1000-item staging dataset...");
    report.explainPlans = await runExplainSuite(lastSeed);

    // 3. Concurrency Safety Tests
    console.log("==> Running concurrency & race safety tests...");
    report.concurrencySafety = await runConcurrencyTests(baseUrl, lastSeed);

    // 4. Progressive Load Tests (10 -> 50 -> 100 -> 300 VUs, short safe 3.5s bursts)
    if (!skipLoad) {
      for (const vus of [10, 50, 100, 300]) {
        console.log(`==> Running progressive load stage: ${vus} VUs...`);
        const stage = await runProgressiveLoadStage(baseUrl, lastSeed, vus, 3500);
        report.loadTests.push(stage);
        console.log(
          `    [VUs=${vus}] RPS=${stage.rps}, P50=${stage.p50Ms}ms, P95=${stage.p95Ms}ms, Err=${stage.errorRatePct}%, RSS=${stage.rssMb}MB`
        );
        if (stage.abortedReason || stage.errorRatePct > 5 || stage.p95Ms > 3000) {
          console.warn(`    [Load Guard] Stopping ramp-up at ${vus} VUs.`);
          break;
        }
      }
    }

    const outPath = path.resolve(
      process.cwd(),
      `load-tests/results/perf_${modeArg}.json`
    );
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
    console.log(`\nSaved performance report to: ${outPath}`);
  } catch (err) {
    console.error("Error during perf harness execution:", err);
    throw err;
  } finally {
    server.closeAllConnections?.();
    await Promise.race([
      new Promise((resolve) => server.close(resolve)),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
    await mongoose.connection.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await closeRedisConnection().catch(() => {});
  }
}

main().catch((err) => {
  console.error("Perf harness failed:", err);
  process.exit(1);
});
