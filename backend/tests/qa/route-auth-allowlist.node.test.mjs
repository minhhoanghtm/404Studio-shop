import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../../..");

// Allowlist of intentionally public/optional-auth routes that match sensitive keywords (e.g. guest checkout/payment callback/customer AI chat)
const ALLOWED_PUBLIC_SENSITIVE = new Set([
  "POST /api/order/quote",
  "POST /api/order",
  "PUT /api/order/guest/:id",
  "DELETE /api/order/guest/:id",
  "POST /api/order/guest/:id/payment",
  "GET /api/order/payment/callback",
  "POST /api/payments/vnpay-ipn",
  "POST /api/payments/momo-ipn",
  "GET /api/payments/vnpay-return",
  "GET /api/payments/momo-return",
  "POST /api/customer-ai/chat",
  "POST /api/customer-ai/search",
  "GET /api/customer-ai/reviews/summary/:productId",
  "POST /api/customer-ai/compare",
  "POST /api/customer-ai/size-consult",
  "GET /api/customer-ai/recommendations/personalized",
  "GET /api/customer-ai/recommendations/product/:productId",
  "GET /api/customer-ai/recommendations/frequently-bought-together/:productId",
  "POST /api/customer-ai/recommendations/cart",
  "POST /api/ai/chat",
  "POST /api/ai/search",
  "GET /api/ai/search",
  "GET /api/ai/health",
  "GET /api/ai/reviews/summary/:productId",
  "POST /api/ai/compare",
  "POST /api/ai/size-consult",
  "POST /api/auth/login/otp/send",
  "POST /api/auth/login/otp/verify",
]);

test("CI Route Auth Guard: no unapproved public sensitive routes exist", () => {
  execFileSync(process.execPath, [path.join(rootDir, "scripts/audit-route-auth.js")], {
    cwd: rootDir,
    stdio: "pipe",
  });
  const audit = JSON.parse(fs.readFileSync(path.join(rootDir, "docs/qa/route-auth-audit.json"), "utf8"));
  const unexpectedHigh = audit.flagged.filter(
    (r) => r.flag.startsWith("HIGH:") && !ALLOWED_PUBLIC_SENSITIVE.has(`${r.method} ${r.path}`)
  );
  assert.equal(
    unexpectedHigh.length,
    0,
    `Unexpected HIGH-risk public sensitive routes:\n${unexpectedHigh.map((r) => `${r.method} ${r.path} (${r.flag})`).join("\n")}`
  );
});
