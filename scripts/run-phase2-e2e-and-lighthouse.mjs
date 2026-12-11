import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend");
const require = createRequire(path.join(backendDir, "package.json"));
const frontendRequire = createRequire(path.join(frontendDir, "package.json"));
const dotenv = require("dotenv");
const { chromium } = frontendRequire("playwright");

const envPath = path.join(backendDir, ".env.qa");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: true });
}

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING points to Atlas.");
}
if (process.env.APP_ENV !== "qa") {
  throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");
}

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const FRONTEND_ORIGIN = new URL(process.env.QA_FRONTEND_URL || "http://127.0.0.1:5174").origin;

async function isUp(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, label, proc, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (proc && proc.exitCode !== null) {
      throw new Error(`${label} exited prematurely with code ${proc.exitCode}`);
    }
    if (await isUp(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

let backendProc = null;
let frontendProc = null;

try {
  if (!(await isUp(`${API_ORIGIN}/api/health/readiness`))) {
    console.log(`[phase2-runner] Starting QA backend at ${API_ORIGIN}...`);
    backendProc = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
      cwd: backendDir,
      env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForUrl(`${API_ORIGIN}/api/health/readiness`, "QA backend", backendProc);
  }

  if (!(await isUp(FRONTEND_ORIGIN))) {
    console.log(`[phase2-runner] Starting QA frontend at ${FRONTEND_ORIGIN}...`);
    frontendProc = spawn(
      process.execPath,
      [path.join(frontendDir, "node_modules/vite/bin/vite.js"), "--port", "5174", "--host", "127.0.0.1"],
      {
        cwd: frontendDir,
        env: {
          ...process.env,
          VITE_PORT: "5174",
          FRONTEND_PORT: "5174",
          VITE_HOST: "127.0.0.1",
          FRONTEND_HOST: "127.0.0.1",
          VITE_BACKEND_URL: API_ORIGIN,
          BACKEND_URL: API_ORIGIN,
        },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    await waitForUrl(FRONTEND_ORIGIN, "QA frontend", frontendProc, 60000);
  }

  console.log("[phase2-runner] Running Playwright Phase 2 E2E...");
  const pwCli = path.join(frontendDir, "node_modules/@playwright/test/cli.js");
  const pwArgs = [pwCli, "test", "e2e/phase2-storefront-admin.spec.ts", "--project=Desktop Viewport"];
  if (process.env.PW_GREP) pwArgs.push("-g", process.env.PW_GREP);
  const pw = spawnSync(process.execPath, pwArgs, {
    cwd: frontendDir,
    env: process.env,
    stdio: "inherit",
  });
  console.log(`[phase2-runner] Playwright exit code: ${pw.status}`);

  if (!process.argv.includes("--skip-lighthouse")) {
    // Run Mobile Lighthouse on /, /products, /products/qa-item-13 using Playwright's Chromium
    const chromePath = chromium.executablePath();
    const lhCli = path.join(frontendDir, "node_modules/lighthouse/cli/index.js");
    const lighthouseTargets = ["/", "/products", "/products/qa-item-13"];
    const lhResults = [];
    for (const route of lighthouseTargets) {
      const outFile = path.join(rootDir, "docs/qa", `lh-${route.replace(/[^a-z0-9]/gi, "_")}.json`);
      console.log(`[phase2-runner] Running Mobile Lighthouse on ${FRONTEND_ORIGIN}${route}...`);
      spawnSync(
        process.execPath,
        [
          lhCli,
          `${FRONTEND_ORIGIN}${route}`,
          "--output=json",
          `--output-path=${outFile}`,
          "--chrome-flags=--headless --no-sandbox",
          "--only-categories=performance,accessibility",
          "--quiet",
        ],
        {
          cwd: frontendDir,
          env: { ...process.env, CHROME_PATH: chromePath },
          stdio: "inherit",
          timeout: 90000,
        }
      );
      if (fs.existsSync(outFile)) {
        const report = JSON.parse(fs.readFileSync(outFile, "utf8"));
        const perf = Math.round((report.categories?.performance?.score ?? 0) * 100);
        const a11y = Math.round((report.categories?.accessibility?.score ?? 0) * 100);
        const cls = report.audits?.["cumulative-layout-shift"]?.numericValue ?? null;
        lhResults.push({ route, performance: perf, accessibility: a11y, cls });
        fs.unlinkSync(outFile);
      }
    }
    fs.writeFileSync(
      path.join(rootDir, "docs/qa/lighthouse-phase2.json"),
      JSON.stringify(lhResults, null, 2),
      "utf8"
    );
    console.log("[phase2-runner] Lighthouse summary:", lhResults);
  }

  process.exitCode = pw.status ?? 0;
} finally {
  if (frontendProc && frontendProc.exitCode === null) frontendProc.kill("SIGTERM");
  if (backendProc && backendProc.exitCode === null) backendProc.kill("SIGTERM");
}
