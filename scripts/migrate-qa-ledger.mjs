#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  MongoQaLedgerAdapter,
  assertQaSafeMongoUri,
  sha256File,
} from "../backend/tests/ai-eval/lib/ledgerStorageAdapter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const require = createRequire(path.join(backendDir, "package.json"));
const dotenv = require("dotenv");
const mongoose = require("mongoose");

const envQaPath = path.join(backendDir, ".env.qa");
if (fs.existsSync(envQaPath)) {
  dotenv.config({ path: envQaPath, override: true });
}

const isDryRun = process.argv.includes("--dry-run");
const ledgerFile = path.join(backendDir, "tests/ai-eval/budget-ledger.json");
const archiveFile = path.join(backendDir, "tests/ai-eval/budget-ledger.archive-152.json");

if (!fs.existsSync(ledgerFile)) {
  throw new Error(`LEDGER_MISSING: ${ledgerFile}`);
}

const sourceChecksum = sha256File(ledgerFile);
const sourceData = JSON.parse(fs.readFileSync(ledgerFile, "utf8"));
if (sourceData.historicalBaselineRequests !== 152 || sourceData.cumulativeRequests < 152) {
  throw new Error(
    `BASELINE_MISMATCH: expected historicalBaselineRequests=152, got ${sourceData.historicalBaselineRequests}`
  );
}

// Preserve archival backup (never overwrite existing archive)
if (!fs.existsSync(archiveFile)) {
  fs.copyFileSync(ledgerFile, archiveFile);
}
const archiveChecksum = sha256File(archiveFile);

const mongoUri = process.env.MONGO_CONNECTIONSTRING || "";
assertQaSafeMongoUri(mongoUri);

if (isDryRun) {
  console.log(
    JSON.stringify(
      {
        mode: "DRY_RUN",
        sourceFile: "backend/tests/ai-eval/budget-ledger.json",
        archiveFile: "backend/tests/ai-eval/budget-ledger.archive-152.json",
        sourceSha256: sourceChecksum,
        archiveSha256: archiveChecksum,
        checksumMatch: sourceChecksum === archiveChecksum,
        historicalBaselineRequests: sourceData.historicalBaselineRequests,
        cumulativeRequests: sourceData.cumulativeRequests,
        actualEntriesCount: sourceData.entries.length,
        targetMongoUriRedacted: mongoUri.replace(/\/\/[^@]+@/, "//***:***@"),
      },
      null,
      2
    )
  );
  process.exit(0);
}

await mongoose.connect(mongoUri);
try {
  const adapter = new MongoQaLedgerAdapter({
    db: mongoose.connection.db,
    mongoUri,
    historicalBaseline: sourceData.historicalBaselineRequests,
  });
  const state = await adapter.initializeLedger();
  if (state.historicalBaselineRequests !== 152) {
    throw new Error(`POST_MIGRATION_MISMATCH: baseline=${state.historicalBaselineRequests}`);
  }
  console.log(
    JSON.stringify(
      {
        mode: "MIGRATED_TO_LOCAL_QA_MONGO",
        sourceSha256: sourceChecksum,
        archiveSha256: archiveChecksum,
        checksumMatch: sourceChecksum === archiveChecksum,
        migratedState: state,
      },
      null,
      2
    )
  );
} finally {
  await mongoose.disconnect();
}
