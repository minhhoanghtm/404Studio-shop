// Idempotent, dry-run & rollback-capable e-commerce ecosystem seed generator.
// NEVER writes fake orders/sales/reviews to Production; strictly enforces target DB safety.
import { createRequire } from "node:module";
import dns from "node:dns";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEED_PROVENANCE,
  buildSeedUsers,
  buildReviewComment,
  sampleSeedRating,
  seededRand,
  targetReviewCountForTier,
} from "./lib/ecosystemSeedData.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..", "backend");

const DEFAULT_SEED_PASSWORD = process.env.SEED_USER_PASSWORD || "Minhhoang.2004";
const FALLBACK_DNS_SERVERS = ["8.8.8.8", "1.1.1.1"];

/**
 * Configures public DNS resolvers for mongodb+srv:// URIs when Node.js c-ares
 * defaults to a local loopback stub (127.0.0.1 / ::1) or SRV lookup fails.
 */
export async function ensureReliableDnsForSrv(uri, dnsModule = dns) {
  if (!String(uri || "").trim().startsWith("mongodb+srv://")) {
    return { updated: false, reason: "not-srv" };
  }
  const current = typeof dnsModule.getServers === "function" ? dnsModule.getServers() : [];
  const onlyLoopback = current.length > 0 && current.every((s) => s === "127.0.0.1" || s === "::1");
  if (onlyLoopback) {
    dnsModule.setServers(FALLBACK_DNS_SERVERS);
    return { updated: true, reason: "loopback-dns", servers: FALLBACK_DNS_SERVERS };
  }
  try {
    const parsed = new URL(uri.trim());
    const resolveSrv = dnsModule.promises?.resolveSrv;
    if (typeof resolveSrv === "function") {
      await resolveSrv(`_mongodb._tcp.${parsed.hostname}`);
    }
    return { updated: false, reason: "srv-ok", servers: current };
  } catch (err) {
    if (["ECONNREFUSED", "ETIMEOUT", "ESERVFAIL"].includes(err?.code)) {
      dnsModule.setServers(FALLBACK_DNS_SERVERS);
      return { updated: true, reason: `srv-fallback:${err.code}`, servers: FALLBACK_DNS_SERVERS };
    }
    return { updated: false, reason: `srv-error:${err?.code || "unknown"}` };
  }
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {
    command: "validate",
    dryRun: false,
    users: 400,
    batchSize: 100,
    limit: 0,
  };
  for (const arg of argv) {
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg.startsWith("--command=")) opts.command = arg.split("=")[1];
    else if (arg.startsWith("--users=")) opts.users = Number(arg.split("=")[1]) || 400;
    else if (arg.startsWith("--batch-size=")) opts.batchSize = Math.max(10, Number(arg.split("=")[1]) || 100);
    else if (arg.startsWith("--limit=")) opts.limit = Math.max(0, Number(arg.split("=")[1]) || 0);
  }
  return opts;
}

export function assertSafeSeedTarget(uri, env = process.env, { dryRun = false } = {}) {
  if (dryRun) return { database: "dry-run", safe: true };
  if (String(env.APP_ENV || "").toLowerCase() === "production") {
    throw new Error("SEED_ABORT: APP_ENV=production is forbidden for synthetic order/review seeding.");
  }
  if (!uri || !String(uri).trim()) {
    throw new Error("SEED_ABORT: Missing STAGING_MONGO_URI / MONGO_CONNECTIONSTRING.");
  }
  let parsed;
  try {
    parsed = new URL(uri.trim());
  } catch {
    throw new Error("SEED_ABORT: Invalid MongoDB URI.");
  }
  const dbName = parsed.pathname.replace(/^\//, "");
  const isLocal = /^(127\.0\.0\.1|localhost)$/i.test(parsed.hostname);
  const isSafeDbName = /(?:_staging|_qa|_demo|_dev)$/i.test(dbName);
  if (!isLocal && !isSafeDbName) {
    throw new Error(`SEED_ABORT: Refusing write to non-staging/non-qa database '${dbName}'.`);
  }
  return { database: dbName, safe: true };
}

async function run() {
  const opts = parseCliArgs();
  const uri = process.env.STAGING_MONGO_URI || process.env.LOCAL_DEV_MONGO_URI || process.env.MONGO_CONNECTIONSTRING || "";
  const target = assertSafeSeedTarget(uri, process.env, { dryRun: opts.dryRun });

  if (opts.dryRun) {
    const users = buildSeedUsers(opts.users);
    const sampleProd = { name: "Túi xách nữ đeo vai quai xích", slug: "tui-xach-nu-deo-vai-quai-xich" };
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const rand = seededRand(42);
    for (let i = 0; i < 400; i++) dist[sampleSeedRating(rand)] += 1;
    console.log(JSON.stringify({
      mode: "DRY_RUN",
      command: opts.command,
      provenance: SEED_PROVENANCE,
      plannedUsers: users.length,
      sampleEmail: users[0].email,
      sampleReview: buildReviewComment(sampleProd, 5, 0),
      ratingDistribution400: dist,
    }, null, 2));
    return;
  }

  const require = createRequire(path.join(backendRoot, "package.json"));
  const mongoose = require("mongoose");
  const bcrypt = require("bcrypt");
  await ensureReliableDnsForSrv(uri);
  await mongoose.connect(uri);
  const [{ default: User }, { Product }, { Order, OrderItem }, { default: Review }, { recalculateProductReviewStats }] = await Promise.all([
    import("../backend/src/modules/users/user.model.js"),
    import("../backend/src/modules/products/product.model.js"),
    import("../backend/src/modules/orders/order.model.js"),
    import("../backend/src/modules/reviews/review.model.js"),
    import("../backend/src/modules/products/productStats.service.js"),
  ]);

  try {
    console.log(`[SeedEcosystem] Connected to safe target database: ${target.database} (command=${opts.command})`);

    if (opts.command === "users" || opts.command === "all") {
      const passwordHash = await bcrypt.hash(DEFAULT_SEED_PASSWORD, 10);
      const specs = buildSeedUsers(opts.users);
      let upserted = 0;
      for (let i = 0; i < specs.length; i += opts.batchSize) {
        const chunk = specs.slice(i, i + opts.batchSize);
        const ops = chunk.map((u) => ({
          updateOne: {
            filter: { email: u.email },
            update: { $setOnInsert: { ...u, passWord: passwordHash } },
            upsert: true,
          },
        }));
        const res = await User.bulkWrite(ops, { ordered: false });
        upserted += res.upsertedCount || 0;
      }
      console.log(`[SeedEcosystem] Users processed=${specs.length}, newlyInserted=${upserted}`);
    }

    if (opts.command === "orders" || opts.command === "reviews" || opts.command === "all") {
      const seedUsers = await User.find({ "legal_consents.policy_version": SEED_PROVENANCE, role: "customer" }).select("_id fullName addresses").lean();
      const products = await Product.find({ is_active: true }).select("_id name slug description new_price salePrice").lean();
      if (seedUsers.length === 0 || products.length === 0) {
        throw new Error(`SEED_MISSING_PREREQUISITES: seedUsers=${seedUsers.length}, activeProducts=${products.length}`);
      }

      const tiers = ["bestseller", "popular", "medium", "new"];
      for (let pIdx = 0; pIdx < products.length; pIdx++) {
        const prod = products[pIdx];
        const tier = tiers[pIdx % tiers.length];
        const rand = seededRand(pIdx * 1013 + 7);
        let desired = targetReviewCountForTier(tier, seedUsers.length, rand);
        if (opts.limit > 0) desired = Math.min(desired, opts.limit);

        for (let b = 0; b < desired; b += opts.batchSize) {
          const end = Math.min(desired, b + opts.batchSize);
          for (let k = b; k < end; k++) {
            const user = seedUsers[(pIdx * 37 + k) % seedUsers.length];
            const txId = `seed-ord-${String(prod._id).slice(-6)}-${String(k + 1).padStart(4, "0")}`;
            let order = await Order.findOne({ transaction_id: txId }).select("_id").lean();

            if ((opts.command === "orders" || opts.command === "all") && !order) {
              const price = Number(prod.salePrice || prod.new_price || 1500000);
              const addr = user.addresses?.[0] || {};
              order = await Order.create({
                user_id: user._id,
                total_price: price,
                original_price: price,
                status: "delivered",
                payment_method: "cod",
                payment_status: "paid",
                paid_at: new Date(),
                transaction_id: txId,
                shipping_address: {
                  full_name: user.fullName,
                  phone: addr.phone || "0900000001",
                  city: addr.city || "Hồ Chí Minh",
                  district: addr.districtCode || "Quận 1",
                  ward: addr.wardCode || "Phường Bến Nghé",
                  address_detail: addr.addressDetail || "12 Đồng Khởi",
                },
              });
              await OrderItem.create({
                order_id: order._id,
                product_id: prod._id,
                quantity: 1,
                price,
                product_name: prod.name,
                product_slug: prod.slug,
              });
            }

            if ((opts.command === "reviews" || opts.command === "all") && order) {
              const exists = await Review.exists({ order: order._id, product: prod._id });
              if (!exists) {
                const rating = sampleSeedRating(rand);
                await Review.collection.insertOne({
                  user: user._id,
                  product: prod._id,
                  order: order._id,
                  rating,
                  comment: buildReviewComment(prod, rating, k),
                  images: [],
                  status: "approved",
                  featured: k < 2 && rating === 5,
                  featuredOrder: k,
                  staffNote: SEED_PROVENANCE,
                  consentToDisplay: true,
                  createdAt: new Date(Date.now() - Math.floor(rand() * 90 * 86400000)),
                  updatedAt: new Date(),
                });
              }
            }
          }
        }
        await recalculateProductReviewStats(prod._id);
      }
    }

    if (opts.command === "recalculate") {
      const products = await Product.find({}).select("_id").lean();
      for (const p of products) await recalculateProductReviewStats(p._id);
      console.log(`[SeedEcosystem] Recalculated ratings for ${products.length} products.`);
    }

    if (opts.command === "validate") {
      const [userCount, seedUsers, orderCount, reviewCount, orphanReviews, sampleUser] = await Promise.all([
        User.countDocuments({}),
        User.countDocuments({ "legal_consents.policy_version": SEED_PROVENANCE }),
        Order.countDocuments({ transaction_id: /^seed-ord-/ }),
        Review.countDocuments({ staffNote: SEED_PROVENANCE }),
        Review.aggregate([
          { $match: { staffNote: SEED_PROVENANCE } },
          { $lookup: { from: "users", localField: "user", foreignField: "_id", as: "u" } },
          { $lookup: { from: "orders", localField: "order", foreignField: "_id", as: "o" } },
          { $lookup: { from: "products", localField: "product", foreignField: "_id", as: "p" } },
          { $match: { $or: [{ u: { $size: 0 } }, { o: { $size: 0 } }, { p: { $size: 0 } }] } },
          { $count: "orphans" },
        ]),
        User.findOne({ "legal_consents.policy_version": SEED_PROVENANCE }).select("passWord role").lean(),
      ]);
      const passwordOk = sampleUser ? await bcrypt.compare(DEFAULT_SEED_PASSWORD, sampleUser.passWord) : null;
      console.log(JSON.stringify({
        userCount,
        seedUsers,
        seedOrders: orderCount,
        seedReviews: reviewCount,
        orphanReviews: orphanReviews[0]?.orphans || 0,
        sampleSeedPasswordVerified: passwordOk,
        sampleSeedRole: sampleUser?.role || null,
      }, null, 2));
    }

    if (opts.command === "rollback") {
      const revRes = await Review.deleteMany({ staffNote: SEED_PROVENANCE });
      const seedOrders = await Order.find({ transaction_id: /^seed-ord-/ }).select("_id").lean();
      const orderIds = seedOrders.map((o) => o._id);
      const itemRes = orderIds.length ? await OrderItem.deleteMany({ order_id: { $in: orderIds } }) : { deletedCount: 0 };
      const ordRes = orderIds.length ? await Order.deleteMany({ _id: { $in: orderIds } }) : { deletedCount: 0 };
      const userRes = await User.deleteMany({ "legal_consents.policy_version": SEED_PROVENANCE });
      const products = await Product.find({}).select("_id").lean();
      for (const p of products) await recalculateProductReviewStats(p._id);
      console.log(JSON.stringify({
        rolledBackReviews: revRes.deletedCount,
        rolledBackOrderItems: itemRes.deletedCount,
        rolledBackOrders: ordRes.deletedCount,
        rolledBackUsers: userRes.deletedCount,
      }, null, 2));
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error(`[SeedEcosystem] ERROR: ${err.message}`);
    process.exit(1);
  });
}
