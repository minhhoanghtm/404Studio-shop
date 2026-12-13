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
if (fs.existsSync(envPath)) dotenv.config({ path: envPath, override: true });

const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING points to Atlas.");
}
if (process.env.APP_ENV !== "qa") throw new Error("QA_GUARD_ABORT: APP_ENV must be 'qa'.");

const API_ORIGIN = new URL(process.env.QA_API_URL || "http://127.0.0.1:5002/api").origin;
const PREVIEW_ORIGIN = "http://127.0.0.1:4174";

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
    if (proc && proc.exitCode !== null) throw new Error(`${label} exited (${proc.exitCode})`);
    if (await isUp(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

let backendProc = null;
let previewProc = null;

try {
  if (!(await isUp(`${API_ORIGIN}/api/health/readiness`))) {
    backendProc = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
      cwd: backendDir,
      env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true" },
      stdio: "ignore",
    });
    await waitForUrl(`${API_ORIGIN}/api/health/readiness`, "QA backend", backendProc);
  }

  previewProc = spawn(
    process.execPath,
    [path.join(frontendDir, "node_modules/vite/bin/vite.js"), "preview", "--port", "4174", "--host", "127.0.0.1", "--bypass-lock"],
    {
      cwd: frontendDir,
      env: {
        ...process.env,
        VITE_PORT: "4174",
        FRONTEND_PORT: "4174",
        VITE_PREVIEW_PORT: "4174",
        VITE_HOST: "127.0.0.1",
        FRONTEND_HOST: "127.0.0.1",
        VITE_BACKEND_URL: API_ORIGIN,
        BACKEND_URL: API_ORIGIN,
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  previewProc.stderr.on("data", (d) => process.stderr.write(`[vite-preview] ${d}`));
  await waitForUrl(PREVIEW_ORIGIN, "Vite preview", previewProc, 30000);

  const chromePath = chromium.executablePath();
  const lhCli = path.join(frontendDir, "node_modules/lighthouse/cli/index.js");
  const routes = ["/", "/products", "/products/qa-item-13", "/sale"];
  const results = [];

  for (const route of routes) {
    const perfs = [];
    const a11ys = [];
    const clss = [];
    let clsElements = [];

    for (let run = 1; run <= 3; run++) {
      const outFile = path.join(rootDir, "docs/qa", `lh-prev-${run}.json`);
      console.log(`[lighthouse-preview] ${route} (run ${run}/3)...`);
      spawnSync(
        process.execPath,
        [
          lhCli,
          `${PREVIEW_ORIGIN}${route}`,
          "--output=json",
          `--output-path=${outFile}`,
          "--chrome-flags=--headless --no-sandbox",
          "--only-categories=performance,accessibility",
          "--quiet",
        ],
        { cwd: frontendDir, env: { ...process.env, CHROME_PATH: chromePath }, stdio: "pipe", timeout: 90000 }
      );
      if (fs.existsSync(outFile)) {
        const rep = JSON.parse(fs.readFileSync(outFile, "utf8"));
        perfs.push(Math.round((rep.categories?.performance?.score ?? 0) * 100));
        a11ys.push(Math.round((rep.categories?.accessibility?.score ?? 0) * 100));
        const clsVal = Number((rep.audits?.["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(4));
        clss.push(clsVal);
        if (clsVal > 0.1 && clsElements.length === 0) {
          const items = rep.audits?.["layout-shift-elements"]?.details?.items || [];
          clsElements = items.slice(0, 5).map((it) => ({
            score: it.score,
            selector: it.node?.selector || it.node?.snippet || "unknown",
          }));
        }
        fs.unlinkSync(outFile);
      }
    }

    results.push({
      route,
      runs: { performance: perfs, accessibility: a11ys, cls: clss },
      median: {
        performance: median(perfs),
        accessibility: median(a11ys),
        cls: median(clss),
      },
      clsElements,
    });
  }

  fs.writeFileSync(path.join(rootDir, "docs/qa/lighthouse-preview.json"), JSON.stringify(results, null, 2), "utf8");
  console.log("Lighthouse Preview Median Results:", JSON.stringify(results, null, 2));
} finally {
  if (previewProc && previewProc.exitCode === null) previewProc.kill("SIGTERM");
  if (backendProc && backendProc.exitCode === null) backendProc.kill("SIGTERM");
}
