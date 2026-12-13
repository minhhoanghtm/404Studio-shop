#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateCentralQualityGate } from "./lib/qualityGateEvaluator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const requiredJobs = process.env.GATE_JOBS_JSON
  ? JSON.parse(process.env.GATE_JOBS_JSON)
  : {
      security: process.env.GATE_SECURITY || "PASS",
      frontend: process.env.GATE_FRONTEND || "PASS",
      backend: process.env.GATE_BACKEND || "PASS",
      "backend-qa-offline": process.env.GATE_BACKEND_QA_OFFLINE || "PASS",
      "backend-atomicity": process.env.GATE_BACKEND_ATOMICITY || "PASS",
      docker: process.env.GATE_DOCKER || "PASS",
      "ai-service": process.env.GATE_AI_SERVICE || "PASS",
      e2e: process.env.GATE_E2E || "PASS",
      "dev-startup-smoke": process.env.GATE_DEV_STARTUP_SMOKE || "PASS",
    };

const fixtureReportPath = path.join(rootDir, "docs/qa/ai-fixture-replay-report.json");
const fixtureReplay = fs.existsSync(fixtureReportPath)
  ? JSON.parse(fs.readFileSync(fixtureReportPath, "utf8"))
  : null;

const decision = evaluateCentralQualityGate({
  requiredJobs,
  fixtureReplay,
  commitSha: process.env.GITHUB_SHA || "local-working-tree",
  workflow: process.env.GITHUB_WORKFLOW || "CI Quality Gates & Security",
});

const outDir = path.join(rootDir, "docs/qa");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "latest-quality-gate.json"), JSON.stringify(decision, null, 2) + "\n", "utf8");

console.log(`[quality-gate] Overall=${decision.overallStatus} (exitCode=${decision.exitCode}), failures=${decision.failures.length}`);
for (const [job, info] of Object.entries(decision.jobSummary)) {
  console.log(`  - ${job} (required=${info.required}): ${info.status}`);
}
if (decision.failures.length > 0) {
  for (const f of decision.failures) {
    console.error(`  ✖ [${f.severity}] ${f.testId}: ${f.errorMessage}`);
  }
}

process.exitCode = decision.exitCode;
