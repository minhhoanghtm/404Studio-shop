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

const envPath = path.join(backendRoot, ".env.qa");
if (fs.existsSync(envPath)) dotenv.config({ path: envPath, override: true });

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING points to Atlas.");
}
if (process.env.APP_ENV !== "qa") throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const SEED_PASSWORD = process.env.QA_SEED_PASSWORD;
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
  const body = await res.json();
  if (!res.ok || !body?.data?.accessToken) throw new Error(`Login failed: ${email}`);
  return body.data.accessToken;
}

describe("Regression: /order/user/revenue & /order/user/purchasing_performance RBAC", () => {
  let adminToken;
  let custToken;

  before(async () => {
    if (!(await isServerReady())) {
      spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
        cwd: backendRoot,
        env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true" },
        stdio: "ignore",
      });
      const deadline = Date.now() + 45000;
      while (Date.now() < deadline) {
        if (await isServerReady()) break;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    adminToken = await login("qa.superadmin@atelier.local");
    custToken = await login("qa.customer.a@atelier.local");
  });

  after(() => {
    if (spawnedServer && spawnedServer.exitCode === null) spawnedServer.kill("SIGTERM");
  });

  for (const endpoint of ["/api/order/user/revenue", "/api/order/user/purchasing_performance"]) {
    test(`${endpoint}: anonymous -> 401, customer -> 403, admin -> 200`, async () => {
      const anon = await fetch(`${API_ORIGIN}${endpoint}`);
      assert.equal(anon.status, 401, `Expected 401 for anonymous on ${endpoint}`);

      const cust = await fetch(`${API_ORIGIN}${endpoint}`, {
        headers: { Authorization: `Bearer ${custToken}` },
      });
      assert.equal(cust.status, 403, `Expected 403 for customer on ${endpoint}`);

      const adm = await fetch(`${API_ORIGIN}${endpoint}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adm.status, 200, `Expected 200 for admin on ${endpoint}`);
    });
  }
});
