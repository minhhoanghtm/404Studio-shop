import fs from "node:fs";
import path from "node:path";

/**
 * Storage adapter for QA Reporting (independent from budget ledger).
 * Separates QA result, report generation result, and persistence result.
 */
export class FileQaReportStorageAdapter {
  constructor({ reportsDir }) {
    this.reportsDir = reportsDir;
  }

  async saveRunReport(report, markdown) {
    fs.mkdirSync(this.reportsDir, { recursive: true });
    const runId = report.metadata?.runId || `run-${Date.now()}`;
    const jsonPath = path.join(this.reportsDir, `qa-report-${runId}.json`);
    const mdPath = path.join(this.reportsDir, `qa-report-${runId}.md`);
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
    fs.writeFileSync(mdPath, markdown, "utf8");
    return { persisted: true, backend: "file", runId, jsonPath, mdPath };
  }

  async listRecentRuns(limit = 10) {
    const historyFile = path.join(this.reportsDir, "history.json");
    if (!fs.existsSync(historyFile)) return [];
    const data = JSON.parse(fs.readFileSync(historyFile, "utf8"));
    return Array.isArray(data.runs) ? data.runs.slice(-limit) : [];
  }
}

export class MongoQaReportStorageAdapter {
  constructor({ db }) {
    if (!db) throw new Error("REPORT_STORAGE_UNAVAILABLE: MongoDB db handle required.");
    this.col = db.collection("qa_report_runs");
  }

  async saveRunReport(report) {
    const runId = report.metadata?.runId;
    if (!runId) throw new Error("REPORT_RUN_ID_REQUIRED");
    await this.col.createIndex({ "metadata.runId": 1 }, { unique: true });
    await this.col.updateOne(
      { "metadata.runId": runId },
      { $setOnInsert: { ...report, persistedAt: new Date().toISOString() } },
      { upsert: true }
    );
    return { persisted: true, backend: "mongodb-qa", runId };
  }

  async listRecentRuns(limit = 10) {
    return this.col.find({}).sort({ "metadata.timestamp": -1 }).limit(limit).toArray();
  }
}
