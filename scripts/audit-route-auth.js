import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const require = createRequire(path.join(backendDir, "package.json"));
const dotenv = require("dotenv");

const envPath = path.join(backendDir, ".env.qa");
if (fs.existsSync(envPath)) dotenv.config({ path: envPath, override: true });

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING points to Atlas.");
}

const { default: rootRouter } = await import("../backend/src/routes/index.js");

const AUTH_NAMES = new Set([
  "protectedRoute",
  "optionalProtectedRoute",
  "authenticate",
  "adminOnly",
  "staffOrAdmin",
  "customerOnly",
  "noAdmin",
  "requireInternalAiAuth",
]);

function extractMiddlewareInfo(fn) {
  const name = fn?.name || "(anonymous)";
  const src = String(fn?.toString?.() || "");
  if (AUTH_NAMES.has(name)) return { type: "auth", label: name };
  if (name === "rateLimitMiddleware" || /rateLimit|Limiter/i.test(name) || /429|Quá nhiều/i.test(src)) {
    return { type: "rateLimit", label: name || "rateLimiter" };
  }
  if (/authorize/i.test(name) || /permissions/i.test(src)) {
    const perms = [...src.matchAll(/["']([a-z]+:[a-z]+)["']/g)].map((m) => m[1]);
    return { type: "rbac", label: perms.length ? `authorize(${perms.join(",")})` : "authorize" };
  }
  return null;
}

function cleanRegexpPath(regexp) {
  if (!regexp) return "";
  let s = regexp.source;
  if (s === "^\\/?$" || s === "^\\/?(?=\\/|$)") return "";
  s = s
    .replace(/^\^/, "")
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, "")
    .replace(/\(\?=\\\/\|\$\)$/, "")
    .replace(/\\\//g, "/");
  return s;
}

function walkStack(stack, prefix = "", inherited = []) {
  const routes = [];
  const activeMiddlewares = [...inherited];

  for (const layer of stack || []) {
    if (layer.route) {
      const routePath = (prefix + (layer.route.path === "/" ? "" : layer.route.path)) || "/";
      const methods = Object.keys(layer.route.methods).map((m) => m.toUpperCase());
      const routeMws = (layer.route.stack || []).map((s) => extractMiddlewareInfo(s.handle)).filter(Boolean);
      const allMws = [...activeMiddlewares, ...routeMws];
      const auths = [...new Set(allMws.filter((m) => m.type === "auth").map((m) => m.label))];
      const rbacs = [...new Set(allMws.filter((m) => m.type === "rbac").map((m) => m.label))];
      const rateLimits = [...new Set(allMws.filter((m) => m.type === "rateLimit").map((m) => m.label))];

      for (const method of methods) {
        routes.push({
          method,
          path: `/api${routePath.startsWith("/") ? routePath : "/" + routePath}`.replace(/\/+/g, "/"),
          auth: auths.length ? auths.join(", ") : "PUBLIC",
          rbac: rbacs.length ? rbacs.join(", ") : "-",
          rateLimit: rateLimits.length ? rateLimits.join(", ") : "-",
        });
      }
    } else if (layer.name === "router" && layer.handle?.stack) {
      const mountPath = cleanRegexpPath(layer.regexp);
      routes.push(...walkStack(layer.handle.stack, prefix + mountPath, activeMiddlewares));
    } else if (layer.handle) {
      const info = extractMiddlewareInfo(layer.handle);
      if (info) activeMiddlewares.push(info);
    }
  }
  return routes;
}

const KNOWN_SAFE_PUBLIC = new Set([
  "GET /api/health",
  "GET /api/health/liveness",
  "GET /api/health/readiness",
  "POST /api/auth/login",
  "POST /api/auth/register",
  "POST /api/auth/refresh",
  "POST /api/auth/logout",
  "POST /api/auth/forgot-password",
  "POST /api/auth/reset-password",
  "POST /api/auth/verify-otp",
  "POST /api/auth/google",
  "GET /api/products",
  "GET /api/categories",
  "GET /api/banners",
  "GET /api/sales",
  "GET /api/campaigns",
  "GET /api/vouchers",
  "GET /api/vouchers/public",
  "GET /api/vouchers/check",
  "GET /api/reviews",
  "GET /api/outfits",
  "GET /api/settings",
  "GET /api/pages",
  "GET /api/lookbooks",
  "GET /api/collections",
  "GET /api/journal",
  "GET /api/support",
  "POST /api/events",
  "POST /api/tracking",
  "POST /api/order/guest-lookup",
  "GET /api/order/guest-lookup",
]);

function classifyFlag(route) {
  const key = `${route.method} ${route.path}`;
  const isPublic = route.auth === "PUBLIC" || route.auth === "optionalProtectedRoute";
  if (!isPublic) return "OK";

  const isSensitivePath = /\/(admin|order|revenue|customer|user|inventory|stock|audit|log|role|ai\/settings|payment|loyalty|chat|import)/i.test(
    route.path
  );
  if (isSensitivePath && !KNOWN_SAFE_PUBLIC.has(key)) {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(route.method)) {
      return "HIGH: PUBLIC_WRITE_SENSITIVE";
    }
    return "HIGH: PUBLIC_READ_SENSITIVE";
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(route.method) && !KNOWN_SAFE_PUBLIC.has(key)) {
    return "MEDIUM: PUBLIC_WRITE_REVIEW";
  }
  return "OK";
}

const allRoutes = walkStack(rootRouter.stack).map((r) => ({
  ...r,
  flag: classifyFlag(r),
}));

const flagged = allRoutes.filter((r) => r.flag !== "OK");

const mdLines = [
  "# Kiểm toán Xác thực & Phân quyền Route Backend (`route-auth-audit`)",
  "",
  `- Tổng số route phát hiện: **${allRoutes.length}**`,
  `- Số route gắn cờ cần rà soát: **${flagged.length}**`,
  "",
  "## 1. Các route bị gắn cờ (Public nhạy cảm / Write chưa có auth)",
  "",
  "| Mức độ / Cờ | Method | Path | Auth Middleware | RBAC | Rate Limit |",
  "| :--- | :--- | :--- | :--- | :--- | :--- |",
  ...flagged.map((r) => `| ${r.flag} | \`${r.method}\` | \`${r.path}\` | ${r.auth} | ${r.rbac} | ${r.rateLimit} |`),
  "",
  "## 2. Toàn bộ danh sách route",
  "",
  "| Method | Path | Auth | RBAC | Rate Limit | Flag |",
  "| :--- | :--- | :--- | :--- | :--- | :--- |",
  ...allRoutes.map((r) => `| \`${r.method}\` | \`${r.path}\` | ${r.auth} | ${r.rbac} | ${r.rateLimit} | ${r.flag} |`),
  "",
];

fs.mkdirSync(path.join(rootDir, "docs/qa"), { recursive: true });
fs.writeFileSync(path.join(rootDir, "docs/qa/route-auth-audit.md"), mdLines.join("\n"), "utf8");
fs.writeFileSync(path.join(rootDir, "docs/qa/route-auth-audit.json"), JSON.stringify({ total: allRoutes.length, flagged, allRoutes }, null, 2), "utf8");
console.log(`Route auth audit complete: ${allRoutes.length} routes, ${flagged.length} flagged.`);
