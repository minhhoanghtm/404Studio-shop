/**
 * Atelier Vérité — Complete Staging k6 Load Test Suite (8 Scenarios + 6 Profiles)
 * Safety: ONLY targets isolated staging BASE_URL with synthetic test users, test products,
 *         idempotency keys, and mock COD/payment flows (never run against production).
 *
 * Usage:
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=baseline load-tests/full-suite.k6.js
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=normal load-tests/full-suite.k6.js
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=high load-tests/full-suite.k6.js
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=stress load-tests/full-suite.k6.js
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=spike load-tests/full-suite.k6.js
 *   k6 run -e BASE_URL=http://127.0.0.1:5099 -e PROFILE=soak load-tests/full-suite.k6.js
 */
import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:5099";
const PROFILE = (__ENV.PROFILE || "baseline").toLowerCase();
const ENABLE_AI_CHAT = __ENV.ENABLE_AI_CHAT === "true";

const PROFILES = {
  smoke: [{ duration: "15s", target: 3 }],
  baseline: [{ duration: "30s", target: 10 }],
  load: [
    { duration: "30s", target: 50 },
    { duration: "1m", target: 50 },
    { duration: "20s", target: 0 },
  ],
  normal: [
    { duration: "30s", target: 50 },
    { duration: "1m", target: 50 },
    { duration: "20s", target: 0 },
  ],
  high: [
    { duration: "30s", target: 100 },
    { duration: "1m", target: 100 },
    { duration: "20s", target: 0 },
  ],
  stress: [
    { duration: "20s", target: 50 },
    { duration: "30s", target: 100 },
    { duration: "30s", target: 300 },
    { duration: "30s", target: 500 },
    { duration: "20s", target: 0 },
  ],
  spike: [
    { duration: "15s", target: 10 },
    { duration: "10s", target: 300 },
    { duration: "30s", target: 300 },
    { duration: "15s", target: 10 },
  ],
  soak: [
    { duration: "1m", target: 50 },
    { duration: "10m", target: 50 },
    { duration: "30s", target: 0 },
  ],
};

export const scenarioSuccess = new Rate("scenario_success");
export const scenarioLatency = new Trend("scenario_latency");

export const options = {
  stages: PROFILES[PROFILE] || PROFILES.baseline,
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "10s" }],
    http_req_duration: [{ threshold: "p(95)<2500", abortOnFail: true, delayAbortEval: "10s" }],
    "http_req_duration{scenario:browse_products}": ["p(95)<350"],
    "http_req_duration{scenario:search_products}": ["p(95)<500"],
    "http_req_duration{scenario:product_detail}": ["p(95)<350"],
    "http_req_duration{scenario:add_to_cart}": ["p(95)<600"],
    "http_req_duration{scenario:checkout}": ["p(95)<1500"],
    "http_req_duration{scenario:order_status}": ["p(95)<500"],
    "http_req_duration{scenario:admin_analytics}": ["p(95)<800"],
  },
};

const TEST_CUSTOMER_TOKEN = __ENV.CUSTOMER_TOKEN || "";
const TEST_ADMIN_TOKEN = __ENV.ADMIN_TOKEN || "";

export function setup() {
  const res = http.get(`${BASE_URL}/api/products/catalog?limit=10`);
  const parsed = res.json();
  const items = parsed?.data?.products || parsed?.data || [];
  return {
    sampleSlug: items[0]?.slug || "ao-khoac-atelier-1",
    sampleId: items[0]?._id || items[0]?.id || "",
    variantId: items[0]?.variants?.[0]?._id || "",
    price: Number(items[0]?.new_price || 1500000),
  };
}

function recordCheck(res, tag) {
  const ok = check(res, {
    [`${tag}: status < 400`]: (r) => r.status >= 200 && r.status < 400,
  });
  scenarioSuccess.add(ok);
  scenarioLatency.add(res.timings.duration, { scenario: tag });
}

export default function (data) {
  const authHeaders = TEST_CUSTOMER_TOKEN
    ? { "Content-Type": "application/json", Authorization: `Bearer ${TEST_CUSTOMER_TOKEN}` }
    : { "Content-Type": "application/json" };

  group("1. Browsing Products", () => {
    const res = http.get(`${BASE_URL}/api/products/catalog?page=1&limit=20&sort=popular`, {
      tags: { scenario: "browse_products" },
    });
    recordCheck(res, "browse_products");
  });

  group("2. Search Products", () => {
    const res = http.get(`${BASE_URL}/api/products/catalog?keyword=Ao&page=1&limit=20`, {
      tags: { scenario: "search_products" },
    });
    recordCheck(res, "search_products");
  });

  group("3. Product Details", () => {
    const res = http.get(`${BASE_URL}/api/products/${data.sampleSlug}`, {
      tags: { scenario: "product_detail" },
    });
    recordCheck(res, "product_detail");
  });

  if (TEST_CUSTOMER_TOKEN && data.sampleId) {
    group("4. Add to Cart", () => {
      const res = http.post(
        `${BASE_URL}/api/cart_items`,
        JSON.stringify({
          product_id: data.sampleId,
          variant_id: data.variantId || undefined,
          size: "M",
          quantity: 1,
        }),
        { headers: authHeaders, tags: { scenario: "add_to_cart" } }
      );
      recordCheck(res, "add_to_cart");
    });

    if (__ITER % 5 === 0) {
      group("5. Checkout (Mock COD + Idempotency)", () => {
        const res = http.post(
          `${BASE_URL}/api/order`,
          JSON.stringify({
            items: [
              {
                product_id: data.sampleId,
                variant_id: data.variantId || undefined,
                size: "M",
                quantity: 1,
                price: data.price,
              },
            ],
            payment_method: "cod",
            idempotency_key: `k6-${__VU}-${__ITER}`,
            shipping_address: {
              full_name: "K6 Staging User",
              phone: "0912345678",
              city: "TP. Hồ Chí Minh",
              district: "Quận 1",
              ward: "Bến Nghé",
              address_detail: "123 Staging Ave",
            },
          }),
          { headers: authHeaders, tags: { scenario: "checkout" } }
        );
        recordCheck(res, "checkout");
      });
    }

    group("6. Order Status", () => {
      const res = http.get(`${BASE_URL}/api/order`, {
        headers: authHeaders,
        tags: { scenario: "order_status" },
      });
      recordCheck(res, "order_status");
    });
  }

  if (ENABLE_AI_CHAT) {
    group("7. Customer AI Chat", () => {
      const res = http.post(
        `${BASE_URL}/api/customer-ai/chat`,
        JSON.stringify({
          content: "Gợi ý áo khoác dáng suông màu sáng dưới 3 triệu",
          conversationId: `k6-ai-${__VU}`,
        }),
        { headers: authHeaders, tags: { scenario: "customer_ai_chat" } }
      );
      recordCheck(res, "customer_ai_chat");
    });
  }

  if (TEST_ADMIN_TOKEN && __ITER % 4 === 0) {
    group("8. Admin Analytics", () => {
      const res = http.get(`${BASE_URL}/api/order/admin/kpi`, {
        headers: { Authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
        tags: { scenario: "admin_analytics" },
      });
      recordCheck(res, "admin_analytics");
    });
  }

  sleep(0.5);
}

export function handleSummary(data) {
  const profileName = PROFILE || "smoke";
  const httpReqs = data.metrics?.http_reqs?.values?.count || 0;
  const rps = Number(data.metrics?.http_reqs?.values?.rate || 0).toFixed(2);
  const failedRate = ((data.metrics?.http_req_failed?.values?.rate || 0) * 100).toFixed(2);
  const p95 = Number(data.metrics?.http_req_duration?.values?.["p(95)"] || 0).toFixed(2);
  const avg = Number(data.metrics?.http_req_duration?.values?.avg || 0).toFixed(2);

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>404Studio k6 Report — ${profileName}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; background: #faf8f3; color: #1a1a17; }
    h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
    .meta { color: #5c584e; margin-bottom: 1.5rem; font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .card { background: #fff; border: 1px solid #e6e0d4; border-radius: 10px; padding: 1rem; }
    .label { font-size: 0.75rem; text-transform: uppercase; color: #6e6a5e; }
    .val { font-size: 1.4rem; font-weight: 600; margin-top: 0.25rem; }
    pre { background: #141411; color: #f6f2ea; padding: 1rem; border-radius: 10px; overflow: auto; font-size: 0.8rem; }
  </style>
</head>
<body>
  <h1>404Studio k6 Performance Report (${profileName.toUpperCase()})</h1>
  <div class="meta">Target: ${BASE_URL} | Generated: ${new Date().toISOString()}</div>
  <div class="grid">
    <div class="card"><div class="label">Total Requests</div><div class="val">${httpReqs}</div></div>
    <div class="card"><div class="label">Throughput</div><div class="val">${rps} req/s</div></div>
    <div class="card"><div class="label">Avg Latency</div><div class="val">${avg} ms</div></div>
    <div class="card"><div class="label">p95 Latency</div><div class="val">${p95} ms</div></div>
    <div class="card"><div class="label">Error Rate</div><div class="val">${failedRate}%</div></div>
  </div>
  <h2>Raw Summary JSON</h2>
  <pre>${JSON.stringify(data.metrics, null, 2)}</pre>
</body>
</html>`;

  return {
    [`load-tests/results/k6-${profileName}-summary.json`]: JSON.stringify(data, null, 2),
    [`load-tests/results/k6-${profileName}-report.html`]: html,
  };
}
