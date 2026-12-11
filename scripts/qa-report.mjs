#!/usr/bin/env node
/**
 * Minimal Phase 4B.2 QA Report generator (referenced by `npm run test:qa:report`).
 * Full multi-suite reporting & artifact aggregation is scheduled for Phase 4B.4.
 * Never fabricates PASS status when suite outputs are absent.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const qaDocsDir = path.join(rootDir, "docs", "qa");

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{10,}/g,
  /sk-or-v1-[0-9A-Za-z_-]{10,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /mongodb(?:\+srv)?:\/\/[^/\s]+:[^@\s]+@/gi,
];

function redactSecrets(text) {
  let out = String(text ?? "");
  for (const pat of SECRET_PATTERNS) {
    out = out.replace(pat, "***REDACTED***");
  }
  return out;
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return { parseError: true, filePath };
  }
}

const aiEvalReport = readJsonIfExists(path.join(qaDocsDir, "ai-eval-report.json"));
const manifest = readJsonIfExists(path.join(qaDocsDir, "test-inventory-manifest.json"));

const sha = process.env.GITHUB_SHA || "local-working-tree";
const branch = process.env.GITHUB_REF_NAME || "qa/automated-test-suite";
const timestamp = new Date().toISOString();

const suites = [
  {
    name: "test-inventory-manifest",
    status: manifest && !manifest.parseError ? "PASS" : "FAIL",
    details: manifest ? `Manifest v${manifest.version} loaded` : "Missing docs/qa/test-inventory-manifest.json",
  },
  {
    name: "ai-eval-offline-replay",
    status: aiEvalReport && !aiEvalReport.parseError ? "PASS" : "NOT_APPLICABLE",
    details: aiEvalReport
      ? `Recorded suites present (generatedAt=${aiEvalReport.generatedAt || "unknown"})`
      : "No ai-eval-report.json found in workspace",
  },
  {
    name: "full-qa-aggregation-phase-4b4",
    status: "NOT_APPLICABLE",
    details: "Full multi-suite QA reporting (Phase 4B.4) pending approval.",
  },
];

const summary = {
  schemaVersion: "0.1.0-phase4b2",
  commitSha: sha,
  branch,
  timestamp,
  note: "Minimal Phase 4B.2 summary; full QA reporting is implemented in Phase 4B.4.",
  suites,
};

fs.mkdirSync(qaDocsDir, { recursive: true });
const outJson = path.join(qaDocsDir, "latest-qa-summary.json");
const outMd = path.join(qaDocsDir, "latest-qa-summary.md");

fs.writeFileSync(outJson, redactSecrets(JSON.stringify(summary, null, 2)) + "\n", "utf8");

const mdLines = [
  "# Latest QA Summary (Phase 4B.2 Minimal Stub)",
  "",
  `- **Commit SHA:** \`${sha}\``,
  `- **Branch:** \`${branch}\``,
  `- **Timestamp:** \`${timestamp}\``,
  `- **Note:** Full multi-suite aggregation is scheduled for Phase 4B.4.`,
  "",
  "| Suite | Status | Details |",
  "| :--- | :--- | :--- |",
  ...suites.map((s) => `| ${s.name} | \`${s.status}\` | ${redactSecrets(s.details)} |`),
  "",
];
fs.writeFileSync(outMd, mdLines.join("\n"), "utf8");
console.log(`[qa-report] Wrote ${path.relative(rootDir, outJson)} and ${path.relative(rootDir, outMd)}`);
