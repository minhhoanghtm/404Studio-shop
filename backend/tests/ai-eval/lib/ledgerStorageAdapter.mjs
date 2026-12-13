import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  HISTORICAL_BASELINE_REQUESTS,
  PersistentRequestLedger,
  redactSensitiveText,
  validateProviderAndModel,
} from "./liveGovernance.mjs";

const PRODUCTION_DB_NAMES = new Set(["atelier_verite", "prod", "production", "ecom", "main"]);

export function assertQaSafeMongoUri(mongoUri, { allowHostedQaAtlas = false } = {}) {
  const uri = String(mongoUri || "").trim();
  if (!uri) {
    throw new Error("LEDGER_STORAGE_UNAVAILABLE: MONGO_CONNECTIONSTRING is empty.");
  }
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("LEDGER_STORAGE_UNAVAILABLE: Invalid MongoDB URI.");
  }
  const dbName = parsed.pathname.replace(/^\//, "");
  if (!dbName || PRODUCTION_DB_NAMES.has(dbName.toLowerCase()) || !/(?:^|_)qa$/i.test(dbName)) {
    throw new Error(`QA_GUARD_ABORT: Durable QA ledger requires allowlisted *_qa DB (got '${dbName}').`);
  }
  const isAtlas = /mongodb\.net/i.test(uri) || /mongodb\+srv/i.test(uri);
  const isLoopback = /^mongodb:\/\/(127\.0\.0\.1|localhost)(?::\d+)?\//.test(uri);
  if (isAtlas) {
    if (!allowHostedQaAtlas) {
      throw new Error("QA_GUARD_ABORT: Refusing durable QA ledger on mongodb.net / Atlas without allowHostedQaAtlas.");
    }
    const isTls =
      uri.startsWith("mongodb+srv://") ||
      parsed.searchParams.get("tls") === "true" ||
      parsed.searchParams.get("ssl") === "true";
    if (!isTls) {
      throw new Error("QA_GUARD_ABORT: Hosted QA MongoDB requires TLS.");
    }
    return;
  }
  if (!isLoopback) {
    throw new Error("QA_GUARD_ABORT: Local QA ledger requires loopback MongoDB.");
  }
}

export class FileLedgerAdapter {
  constructor({ ledgerFile, perRunCap = 15, dailyCap = 30, historicalBaseline = HISTORICAL_BASELINE_REQUESTS }) {
    this.inner = new PersistentRequestLedger({ ledgerFile, perRunCap, dailyCap, historicalBaseline });
  }
  async initializeLedger() {
    this.inner.ensureInitialized();
    return this.getBudgetState();
  }
  async getBudgetState() {
    const ledger = this.inner.readLedgerStrict();
    return {
      backend: "file",
      historicalBaselineRequests: ledger.historicalBaselineRequests,
      cumulativeRequests: ledger.cumulativeRequests,
      actualRecordedAfterBaseline: ledger.cumulativeRequests - ledger.historicalBaselineRequests,
      emergencyStop: ledger.emergencyStop,
    };
  }
  async reserveRequest(params) {
    return this.inner.reserveRequest(params);
  }
  async completeRequest({ requestId, responseStatus = 200, latencyMs = 0 }) {
    return this.inner.finalizeRequest({ requestId, responseStatus, latencyMs, success: true });
  }
  async failRequest({ requestId, responseStatus = 500, latencyMs = 0, errorMessage = "FAILED" }) {
    return this.inner.finalizeRequest({ requestId, responseStatus, latencyMs, success: false, errorMessage });
  }
  async recoverReservations() {
    const ledger = this.inner.readLedgerStrict();
    return ledger.entries.filter((e) => e.outcome === "RESERVED");
  }
  async getDailyUsage(dayKey = this.inner.getTodayKey()) {
    const ledger = this.inner.readLedgerStrict();
    return this.inner.countSentForDay(ledger, dayKey);
  }
  async getRunUsage(runId) {
    const ledger = this.inner.readLedgerStrict();
    return this.inner.countSentForRun(ledger, runId);
  }
  async activateKillSwitch(reason) {
    return this.inner.triggerEmergencyStop(reason);
  }
  async getAuditHistory(limit = 100) {
    const ledger = this.inner.readLedgerStrict();
    return ledger.entries.slice(-limit);
  }
}

/**
 * Durable MongoDB QA Adapter (isolated *_qa DB only).
 * Uses atomic findOneAndUpdate conditions on a single state document +
 * unique requestId index on entries collection for cross-runner durability.
 */
export class MongoQaLedgerAdapter {
  constructor({
    db,
    mongoUri,
    ledgerId = "atelier_live_governance_ledger",
    perRunCap = 15,
    dailyCap = 30,
    historicalBaseline = HISTORICAL_BASELINE_REQUESTS,
  }) {
    if (mongoUri) assertQaSafeMongoUri(mongoUri);
    if (!db) throw new Error("LEDGER_STORAGE_UNAVAILABLE: MongoDB db handle required.");
    this.db = db;
    this.ledgerId = ledgerId;
    this.perRunCap = Number(perRunCap);
    this.dailyCap = Number(dailyCap);
    this.historicalBaseline = Number(historicalBaseline);
    this.stateCol = db.collection("qa_governance_ledgers");
    this.entriesCol = db.collection("qa_governance_entries");
  }

  async initializeLedger() {
    await this.entriesCol.createIndex({ requestId: 1 }, { unique: true });
    await this.entriesCol.createIndex({ runId: 1, counted: 1 });
    await this.entriesCol.createIndex({ dayKey: 1, counted: 1 });
    await this.stateCol.updateOne(
      { _id: this.ledgerId },
      {
        $setOnInsert: {
          schemaVersion: "1.0.0",
          historicalBaselineRequests: this.historicalBaseline,
          cumulativeRequests: this.historicalBaseline,
          emergencyStop: { active: false, reason: null, triggeredAt: null },
          dailyCounts: {},
          runCounts: {},
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
    return this.getBudgetState();
  }

  async getBudgetState() {
    const doc = await this.stateCol.findOne({ _id: this.ledgerId });
    if (!doc) throw new Error("LEDGER_UNAVAILABLE: State document missing.");
    return {
      backend: "mongodb-qa",
      historicalBaselineRequests: doc.historicalBaselineRequests,
      cumulativeRequests: doc.cumulativeRequests,
      actualRecordedAfterBaseline: doc.cumulativeRequests - doc.historicalBaselineRequests,
      emergencyStop: doc.emergencyStop,
      dailyCounts: doc.dailyCounts || {},
      runCounts: doc.runCounts || {},
    };
  }

  async reserveRequest({
    requestId,
    runId,
    user = "operator",
    approver = null,
    approvalValid = true,
    workflow = "live-ai-evaluation",
    branch = "qa/automated-test-suite",
    commitSha = "local",
    provider,
    model,
    endpointCategory = "generation",
    requestType = "GENERATION",
    httpAttempt = 1,
    isEmbedding = false,
    dimensions = null,
    apiKeyPresent = false,
    killSwitchEnv = false,
  }) {
    const rid = requestId || `req-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const dayKey = now.slice(0, 10);

    const state = await this.stateCol.findOne({ _id: this.ledgerId });
    if (!state) throw new Error("LEDGER_UNAVAILABLE: Not initialized.");

    const recordBlocked = async (reason) => {
      const blockedId = `${rid}_blk_${crypto.randomUUID().slice(0, 8)}`;
      await this.entriesCol.insertOne({
        requestId: blockedId,
        originalRequestId: rid,
        runId,
        dayKey,
        timestamp: now,
        user,
        approver,
        workflow,
        branch,
        commitSha,
        provider,
        model,
        endpointCategory,
        requestType,
        httpAttempt,
        outcome: "BLOCKED",
        counted: false,
        blockedReason: redactSensitiveText(reason),
      });
      return {
        allowed: false,
        reason,
        requestId: rid,
        cumulativeRequests: state.cumulativeRequests,
      };
    };

    if (killSwitchEnv || state.emergencyStop?.active) {
      if (killSwitchEnv && !state.emergencyStop?.active) {
        await this.activateKillSwitch("MANUAL_KILL_SWITCH_ACTIVE");
      }
      return recordBlocked(`EMERGENCY_STOP:${state.emergencyStop?.reason || "MANUAL_KILL_SWITCH_ACTIVE"}`);
    }
    if (!approvalValid) return recordBlocked("INVALID_OR_MISSING_APPROVAL");
    if (!apiKeyPresent) return recordBlocked("MISSING_QA_API_KEY");

    const allow = validateProviderAndModel({ provider, model, isEmbedding, dimensions });
    if (!allow.ok) return recordBlocked(allow.reason);

    const existing = await this.entriesCol.findOne({ requestId: rid, counted: true });
    if (existing) {
      return {
        allowed: false,
        duplicate: true,
        reason: `DUPLICATE_REQUEST_ID:${rid}`,
        requestId: rid,
        cumulativeRequests: state.cumulativeRequests,
      };
    }

    // Atomic conditional increment across concurrent runners/processes
    const safeRunKey = `runCounts.${String(runId).replace(/\./g, "_")}`;
    const safeDayKey = `dailyCounts.${dayKey}`;
    const updated = await this.stateCol.findOneAndUpdate(
      {
        _id: this.ledgerId,
        "emergencyStop.active": false,
        $and: [
          { $or: [{ [safeRunKey]: { $exists: false } }, { [safeRunKey]: { $lt: this.perRunCap } }] },
          { $or: [{ [safeDayKey]: { $exists: false } }, { [safeDayKey]: { $lt: this.dailyCap } }] },
        ],
      },
      {
        $inc: {
          cumulativeRequests: 1,
          [safeRunKey]: 1,
          [safeDayKey]: 1,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      return recordBlocked("BUDGET_EXHAUSTED");
    }

    try {
      await this.entriesCol.insertOne({
        requestId: rid,
        runId,
        dayKey,
        timestamp: now,
        user,
        approver,
        workflow,
        branch,
        commitSha,
        provider,
        model,
        endpointCategory,
        requestType,
        httpAttempt,
        outcome: "RESERVED",
        counted: true,
        blockedReason: null,
      });
    } catch (dupErr) {
      // Roll back increment if duplicate requestId raced
      if (dupErr?.code === 11000) {
        await this.stateCol.updateOne(
          { _id: this.ledgerId },
          { $inc: { cumulativeRequests: -1, [safeRunKey]: -1, [safeDayKey]: -1 } }
        );
        return {
          allowed: false,
          duplicate: true,
          reason: `DUPLICATE_REQUEST_ID:${rid}`,
          requestId: rid,
          cumulativeRequests: updated.cumulativeRequests - 1,
        };
      }
      throw dupErr;
    }

    return {
      allowed: true,
      requestId: rid,
      runUsed: updated.runCounts?.[String(runId).replace(/\./g, "_")] || 1,
      dayUsed: updated.dailyCounts?.[dayKey] || 1,
      cumulativeRequests: updated.cumulativeRequests,
    };
  }

  async completeRequest({ requestId, responseStatus = 200, latencyMs = 0 }) {
    return this.entriesCol.findOneAndUpdate(
      { requestId, counted: true },
      { $set: { outcome: "COMPLETED", responseStatus, latencyMs } },
      { returnDocument: "after" }
    );
  }

  async failRequest({ requestId, responseStatus = 500, latencyMs = 0, errorMessage = "FAILED" }) {
    return this.entriesCol.findOneAndUpdate(
      { requestId, counted: true },
      {
        $set: {
          outcome: "FAILED",
          responseStatus,
          latencyMs,
          errorMessage: redactSensitiveText(errorMessage),
        },
      },
      { returnDocument: "after" }
    );
  }

  async recoverReservations() {
    return this.entriesCol.find({ outcome: "RESERVED", counted: true }).toArray();
  }

  async getDailyUsage(dayKey = new Date().toISOString().slice(0, 10)) {
    const state = await this.getBudgetState();
    return state.dailyCounts?.[dayKey] || 0;
  }

  async getRunUsage(runId) {
    const state = await this.getBudgetState();
    return state.runCounts?.[String(runId).replace(/\./g, "_")] || 0;
  }

  async activateKillSwitch(reason) {
    const res = await this.stateCol.findOneAndUpdate(
      { _id: this.ledgerId },
      {
        $set: {
          emergencyStop: {
            active: true,
            reason: redactSensitiveText(reason),
            triggeredAt: new Date().toISOString(),
          },
        },
      },
      { returnDocument: "after" }
    );
    return res?.emergencyStop;
  }

  async getAuditHistory(limit = 100) {
    return this.entriesCol.find({}).sort({ timestamp: -1 }).limit(limit).toArray();
  }
}

export function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}
