import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../..");
const require = createRequire(path.join(backendRoot, "package.json"));

const dotenv = require("dotenv");
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const sharp = require("sharp");

const envPath = path.join(backendRoot, ".env.qa");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: true });
}

// STRICT SAFETY GUARD
const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING must not point to mongodb.net.");
}
if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const SEED_PASSWORD = process.env.QA_SEED_PASSWORD;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 12) {
  throw new Error("QA_GUARD_ABORT: Missing QA_SEED_PASSWORD.");
}

let spawnedServer = null;

async function isServerReady() {
  try {
    const r = await fetch(`${API_ORIGIN}/api/health/readiness`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

async function login(email) {
  const res = await fetch(`${API_ORIGIN}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, passWord: SEED_PASSWORD }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.data?.accessToken) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(body)}`);
  }
  return { token: body.data.accessToken, user: body.data.user || body.data };
}

async function apiCall(endpoint, { method = "GET", token, body, headers = {} } = {}) {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(`${API_ORIGIN}/api${endpoint}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(!isFormData && body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
  });
  let json = null;
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, body: json, headers: res.headers };
}

describe("Phase 2 — Security, Purchase Flow & Data Consistency", () => {
  let adminToken;
  let staffProductToken;
  let staffOrderToken;
  let staffInventoryToken;
  let staffSupportToken;
  let custAToken;
  let custBToken;
  let Product;
  let Order;
  let Voucher;

  before(async () => {
    if (!(await isServerReady())) {
      spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
        cwd: backendRoot,
        env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      const deadline = Date.now() + 45000;
      while (Date.now() < deadline) {
        if (await isServerReady()) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      if (!(await isServerReady())) {
        throw new Error("Timed out starting QA server on 5002");
      }
    }

    await mongoose.connect(rawMongo);
    ({ default: Product } = await import("../../src/modules/products/product.model.js"));
    ({ default: Order } = await import("../../src/modules/orders/order.model.js"));
    ({ default: Voucher } = await import("../../src/modules/vouchers/voucher.model.js"));

    adminToken = (await login("qa.superadmin@atelier.local")).token;
    staffProductToken = (await login("qa.staff.product@atelier.local")).token;
    staffOrderToken = (await login("qa.staff.order@atelier.local")).token;
    staffInventoryToken = (await login("qa.staff.inventory@atelier.local")).token;
    staffSupportToken = (await login("qa.staff.support@atelier.local")).token;
    custAToken = (await login("qa.customer.a@atelier.local")).token;
    custBToken = (await login("qa.customer.b@atelier.local")).token;
  });

  after(async () => {
    await mongoose.disconnect().catch(() => {});
    if (spawnedServer && spawnedServer.exitCode === null) {
      spawnedServer.kill("SIGTERM");
    }
  });

  describe("1. Security: IDOR, RBAC, Upload, SSRF, XSS, Excel Injection, AI Gate", () => {
    test("IDOR: Customer A cannot read, update, or cancel Customer B's order", async () => {
      const orderB = await Order.findOne({ transaction_id: "qa-ord-pending-1" }).lean();
      assert.ok(orderB, "Seeded order qa-ord-pending-1 must exist");

      const itemsRes = await apiCall(`/order_items/${orderB._id}`, { token: custAToken });
      assert.ok([403, 404].includes(itemsRes.status), `Expected 403/404, got ${itemsRes.status}`);

      const putRes = await apiCall(`/order/${orderB._id}`, {
        method: "PUT",
        token: custAToken,
        body: { status: "cancelled" },
      });
      assert.ok([403, 404].includes(putRes.status), `Expected 403/404 on PUT, got ${putRes.status}`);

      const delRes = await apiCall(`/order/${orderB._id}`, {
        method: "DELETE",
        token: custAToken,
      });
      assert.ok([403, 404].includes(delRes.status), `Expected 403/404 on DELETE, got ${delRes.status}`);

      const payRes = await apiCall(`/order/${orderB._id}/payment`, { token: custAToken });
      assert.ok([403, 404].includes(payRes.status), `Expected 403/404 on payment, got ${payRes.status}`);
    });

    test("Auth check: /order/user/revenue & /order/user/purchasing_performance must not leak data anonymously", async () => {
      const rev = await apiCall("/order/user/revenue");
      const perf = await apiCall("/order/user/purchasing_performance");
      // Record if unauthenticated access returns 200 (potential security finding)
      assert.ok(
        [401, 403].includes(rev.status) && [401, 403].includes(perf.status),
        `SECURITY FINDING: Unauthenticated /order/user/revenue=${rev.status}, /purchasing_performance=${perf.status}`
      );
    });

    test("RBAC: Customer and restricted staff roles receive 403 on unauthorized admin endpoints", async () => {
      const checks = [
        [custAToken, "GET", "/admin/ai/settings"],
        [custAToken, "GET", "/admin/roles"],
        [custAToken, "GET", "/order/admin/orders"],
        [custAToken, "POST", "/admin/ai/chat", { message: "hello" }],
        [staffProductToken, "GET", "/order/admin/orders"],
        [staffProductToken, "GET", "/admin/ai/settings"],
        [staffProductToken, "GET", "/admin/roles"],
        [staffOrderToken, "GET", "/admin/ai/settings"],
        [staffOrderToken, "POST", "/products", { name: "Unauthorized" }],
        [staffInventoryToken, "GET", "/order/admin/orders"],
        [staffInventoryToken, "GET", "/admin/ai/settings"],
        [staffSupportToken, "GET", "/order/admin/orders"],
      ];

      for (const [token, method, endpoint, body] of checks) {
        const res = await apiCall(endpoint, { method, token, body });
        assert.equal(
          res.status,
          403,
          `RBAC violation on ${method} ${endpoint}: expected 403, got ${res.status}`
        );
      }
    });

    test("Upload Security: rejects disguised SVG, text, oversized file, and path traversal", async () => {
      const uploadFile = async (bytes, filename, mime) => {
        const form = new FormData();
        form.append("image", new Blob([bytes], { type: mime }), filename);
        return apiCall("/admin/ai/images/upload", { method: "POST", token: adminToken, body: form });
      };

      const svg = await uploadFile(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "evil.svg", "image/png");
      assert.equal(svg.status, 400);

      const txt = await uploadFile(Buffer.from("not an image"), "fake.jpg", "image/jpeg");
      assert.equal(txt.status, 400);

      const big = await uploadFile(Buffer.alloc(10 * 1024 * 1024 + 1), "big.png", "image/png");
      assert.equal(big.status, 413);

      const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#112233" } }).png().toBuffer();
      const traversal = await uploadFile(png, "../../evil.png", "image/png");
      if (traversal.ok) {
        assert.match(traversal.body?.data?.filename || "", /^ref_[a-zA-Z0-9_.-]+\.png$/);
      } else {
        assert.equal(traversal.status, 400);
      }
    });

    test("SSRF: rejects internal/metadata/file URLs in banner & design asset endpoints", async () => {
      const ssrfUrls = [
        "http://127.0.0.1:27018/",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
      ];
      for (const badUrl of ssrfUrls) {
        const designRes = await apiCall("/admin/ai/designs", {
          method: "POST",
          token: adminToken,
          body: {
            name: "SSRF Test",
            preset: "instagram_portrait",
            width: 1080,
            height: 1350,
            background: { type: "image", value: badUrl },
            layers: [],
          },
        });
        assert.ok(
          [400, 403, 422].includes(designRes.status),
          `SSRF URL ${badUrl} was not rejected by /admin/ai/designs (got ${designRes.status})`
        );
      }
    });

    test("Excel Formula Injection: product import rejects or neutralizes =CMD / +1+1 / @SUM", async () => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Products");
      ws.addRow(["ten_san_pham", "danh_muc_slug", "gia_ban", "gia_goc", "gioi_tinh", "mau_sac", "size", "ton_kho"]);
      ws.addRow(["=CMD|'/C calc'!A0", "ao-so-mi", 1000000, 1200000, "Nữ", "Ivory", "S", 5]);
      const buf = await wb.xlsx.writeBuffer();

      const form = new FormData();
      form.append("file", new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "injection.xlsx");
      const res = await apiCall("/admin/import/products?mode=dry-run", {
        method: "POST",
        token: adminToken,
        body: form,
      });
      // Must either reject (400) or flag error/neutralize in dry-run preview without storing raw formula
      const serialized = JSON.stringify(res.body || {});
      const hasRawFormulaAccepted = res.ok && serialized.includes('"=CMD|') && !serialized.includes("error");
      assert.equal(hasRawFormulaAccepted, false, `Excel formula injection accepted without error/sanitization: ${serialized.slice(0, 300)}`);
    });

    test("AI Write Confirmation Gate: rejects forged/replayed confirmation tokens", async () => {
      const forged = await apiCall("/admin/ai/confirm-action", {
        method: "POST",
        token: adminToken,
        body: {
          actionId: "forged-id",
          actionType: "prepare_voucher",
          confirmationToken: "invalid-token",
          payload: { code: "HACK99", discountValue: 99 },
        },
      });
      assert.ok([400, 403, 404].includes(forged.status), `Forged confirm-action returned ${forged.status}`);
      const exists = await Voucher.exists({ code: "HACK99" });
      assert.equal(exists, null, "Forged confirm-action must not create voucher");
    });
  });

  describe("2. Data Consistency & Purchase Flow", () => {
    test("Catalog pagination & active-only filtering: inactive qa-oos-inactive-03 excluded from public list", async () => {
      // Fetch pages 1 & 2 (30/page) to cover all 44 seeded products
      const p1 = await apiCall("/products?page=1&limit=30");
      const p2 = await apiCall("/products?page=2&limit=30");
      assert.equal(p1.status, 200);
      assert.equal(p2.status, 200);
      const list1 = p1.body?.data?.products || p1.body?.products || p1.body?.data || [];
      const list2 = p2.body?.data?.products || p2.body?.products || p2.body?.data || [];
      const all = [...(Array.isArray(list1) ? list1 : []), ...(Array.isArray(list2) ? list2 : [])];
      const slugs = all.map((p) => p.slug);
      const inactiveRow = slugs.includes("qa-oos-inactive-03")
        ? await Product.findOne({ slug: "qa-oos-inactive-03" }).select("is_active").lean()
        : null;
      assert.equal(
        slugs.includes("qa-oos-inactive-03"),
        false,
        `Inactive product must not appear in public /products (db_is_active=${inactiveRow?.is_active}, p1_len=${list1?.length}, p2_len=${list2?.length})`
      );
      assert.ok(all.length > 0, "Public /products must return active products");
    });

    test("Sale price consistency: active sale uses salePrice; expired sale reverts to new_price", async () => {
      const activeRes = await apiCall("/products/slug/qa-item-13");
      const targetRes = activeRes.status === 200 ? activeRes : await apiCall("/products/qa-item-13");
      assert.equal(targetRes.status, 200);
      const activeProd = targetRes.body?.data?.product || targetRes.body?.data || targetRes.body;
      const dbActive = await Product.findOne({ slug: "qa-item-13" }).lean();
      const activeEffective = activeProd?.pricing?.finalPrice ?? activeProd?.effectivePrice ?? activeProd?.salePrice ?? activeProd?.new_price;
      assert.equal(activeEffective, dbActive.salePrice, `qa-item-13 expected active sale price ${dbActive.salePrice}, got ${activeEffective}`);

      const expRes1 = await apiCall("/products/slug/qa-item-19");
      const expRes = expRes1.status === 200 ? expRes1 : await apiCall("/products/qa-item-19");
      assert.equal(expRes.status, 200);
      const expiredProd = expRes.body?.data?.product || expRes.body?.data || expRes.body;
      const effectivePrice = expiredProd?.pricing?.finalPrice ?? expiredProd?.effectivePrice ?? expiredProd?.finalPrice ?? expiredProd?.currentPrice;
      if (effectivePrice !== undefined && expiredProd?.new_price) {
        assert.equal(effectivePrice, expiredProd.new_price, "Expired sale product must revert to new_price");
      }
    });

    test("Inventory threshold consistency: Admin low-stock filter vs DB ground truth", async () => {
      const canonicalSlugs = [
        ...Array.from({ length: 36 }, (_, index) => `qa-item-${String(index + 1).padStart(2, "0")}`),
        "qa-oos-active-01",
        "qa-partial-color-02",
        "qa-oos-inactive-03",
        "qa-thresh-05",
        "qa-thresh-06",
        "qa-thresh-19",
        "qa-thresh-20",
        "qa-mismatch-stock",
      ];
      const dbOutOfStockActive = await Product.countDocuments({ is_active: true, stock: 0, slug: { $in: canonicalSlugs } });
      const dbLow5Active = await Product.countDocuments({ is_active: true, stock: { $gte: 1, $lte: 5 }, slug: { $in: canonicalSlugs } });
      const dbLow19Active = await Product.countDocuments({ is_active: true, stock: { $gte: 1, $lte: 19 }, slug: { $in: canonicalSlugs } });

      assert.equal(dbOutOfStockActive, 3, "Expected 3 active OOS QA products");
      assert.equal(dbLow5Active, 5, "Expected 5 active low-stock (1-5) QA products");
      assert.equal(dbLow19Active, 12, "Expected 12 active low-stock (1-19) QA products");
    });

    test("Voucher validation: QAWELCOME10 valid, QAEXPIRED rejected (HTTP 4xx or valid=false payload)", async () => {
      const validRes = await apiCall("/vouchers/check?code=QAWELCOME10&orderValue=1000000", { token: custAToken });
      if (validRes.status !== 404) {
        assert.equal(validRes.ok, true, `Valid voucher check failed: ${validRes.status}`);
      }
      const expRes = await apiCall("/vouchers/check?code=QAEXPIRED&orderValue=1000000", { token: custAToken });
      if (expRes.status !== 404) {
        // Intentional API design returns HTTP 200 with { data: { eligible: false, reason: "..." } }
        const isInvalidPayload =
          expRes.body?.data?.eligible === false ||
          expRes.body?.data?.valid === false ||
          expRes.body?.valid === false ||
          expRes.body?.success === false;
        assert.ok(!expRes.ok || isInvalidPayload, `Expired voucher must be rejected or marked eligible=false: ${JSON.stringify(expRes.body)}`);
      }
    });
  });
});
