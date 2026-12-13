import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateQaTargetConfig, verifyQaSuiteTarget } from "../common/qa/qaIsolationGuard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../..");

// Pre-flight config check (blocks Atlas / non-QA targets before starting anything)
const rawMongo = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (/mongodb\.net/i.test(rawMongo) || /mongodb\+srv/i.test(rawMongo)) {
  throw new Error("QA_GUARD_ABORT: MONGO_CONNECTIONSTRING must not point to mongodb.net.");
}
const validated = validateQaTargetConfig();
const healthUrl = `${validated.api.origin}/api/health/readiness`;

async function isServerReady() {
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

let spawnedServer = null;
if (!(await isServerReady())) {
  console.log(`[qa-node-test-runner] QA server not running on ${validated.api.origin}; auto-starting...`);
  spawnedServer = spawn(process.execPath, ["--env-file=.env.qa", "src/server.js"], {
    cwd: backendRoot,
    env: { ...process.env, DISABLE_RATE_LIMIT_FOR_TESTS: "true" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  spawnedServer.stderr.on("data", (chunk) => {
    const msg = chunk.toString();
    if (/error|fatal/i.test(msg)) process.stderr.write(`[qa-server] ${msg}`);
  });

  const deadline = Date.now() + 45000;
  let ready = false;
  while (Date.now() < deadline) {
    if (spawnedServer.exitCode !== null) {
      throw new Error(`QA server exited prematurely with code ${spawnedServer.exitCode}`);
    }
    if (await isServerReady()) {
      ready = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) {
    spawnedServer.kill("SIGTERM");
    throw new Error(`Timed out waiting for QA server at ${healthUrl}`);
  }
  console.log(`[qa-node-test-runner] QA server ready at ${validated.api.origin}`);
}

try {
  await verifyQaSuiteTarget();

  function collectNodeTests(dir, results = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collectNodeTests(full, results);
      } else if (entry.isFile() && entry.name.endsWith(".node.test.mjs")) {
        results.push(path.relative(backendRoot, full));
      }
    }
    return results;
  }

  const allTests = collectNodeTests(path.join(backendRoot, "src")).sort();
  if (allTests.length === 0) {
    throw new Error("No QA node test files found.");
  }

  const result = spawnSync(
    process.execPath,
    ["--test", "--test-concurrency=1", "--test-force-exit", ...allTests],
    {
      cwd: backendRoot,
      stdio: "inherit",
      env: process.env,
    }
  );

  process.exitCode = result.status ?? 1;
} finally {
  if (spawnedServer && spawnedServer.exitCode === null) {
    console.log("[qa-node-test-runner] Stopping auto-started QA server...");
    spawnedServer.kill("SIGTERM");
  }
}
