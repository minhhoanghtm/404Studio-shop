import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const HISTORICAL_BASELINE_REQUESTS = 152;
export const ALLOWED_PROVIDERS = new Set(["gemini"]);
export const ALLOWED_GENERATION_MODELS = new Set(["gemini-3.5-flash-lite"]);
export const ALLOWED_EMBEDDING_MODELS = new Set(["gemini-embedding-001"]);
export const ALLOWED_EMBEDDING_DIMENSIONS = 768;

const REQUEST_TYPES = new Set([
  "GENERATION",
  "FUNCTION_CALL_CONTINUATION",
  "SYNTHESIS",
  "EMBEDDING",
]);

export function redactSensitiveText(input) {
  return String(input ?? "")
    .replace(/([?&]key=)[^&\s]+/gi, "$1***REDACTED***")
    .replace(/(x-goog-api-key["']?\s*[:=]\s*["']?)[^"',\s}]+/gi, "$1***REDACTED***")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer ***REDACTED***")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***REDACTED_API_KEY***")
    .replace(/sk-or-v1-[0-9A-Za-z_-]{10,}/g, "***REDACTED_TOKEN***");
}

export function parseGeminiRequestMeta(rawUrl, init = {}) {
  const s = String(rawUrl || "");
  const isGemini = /generativelanguage\.googleapis\.com/i.test(s);
  const isPaidOther =
    /openrouter\.ai|api\.openai\.com|api\.anthropic\.com|api\.groq\.com|api\.deepseek\.com|api\.cloudflare\.com|huggingface\.co|pollinations\.ai/i.test(
      s
    );
  const m = s.match(/\/(v\d+(?:beta)?)\/models\/([^:?/]+):([a-zA-Z]+)/i);
  const model = m ? m[2] : null;
  const method = m ? m[3] : null;
  const isEmbedding = Boolean(method && /embed/i.test(method));
  let dimensions = null;
  if (isEmbedding && typeof init?.body === "string") {
    try {
      const parsed = JSON.parse(init.body);
      if (parsed?.outputDimensionality !== undefined) {
        dimensions = Number(parsed.outputDimensionality);
      }
    } catch {
      // ignore non-json body
    }
  }
  return {
    provider: isGemini ? "gemini" : isPaidOther ? "forbidden_paid" : "unknown_external",
    apiVersion: m ? m[1] : null,
    model,
    generationMethod: method,
    isEmbedding,
    dimensions,
  };
}

export function validateProviderAndModel({ provider, model, isEmbedding, dimensions }) {
  if (!ALLOWED_PROVIDERS.has(provider)) {
    return { ok: false, reason: `PROVIDER_NOT_ALLOWED:${provider}` };
  }
  if (!model) {
    return { ok: false, reason: "MODEL_MISSING_IN_ENDPOINT" };
  }
  if (isEmbedding) {
    if (!ALLOWED_EMBEDDING_MODELS.has(model)) {
      return { ok: false, reason: `EMBEDDING_MODEL_NOT_ALLOWED:${model}` };
    }
    if (dimensions !== null && dimensions !== ALLOWED_EMBEDDING_DIMENSIONS) {
      return { ok: false, reason: `EMBEDDING_DIMENSIONS_NOT_ALLOWED:${dimensions}` };
    }
    return { ok: true };
  }
  if (!ALLOWED_GENERATION_MODELS.has(model)) {
    return { ok: false, reason: `GENERATION_MODEL_NOT_ALLOWED:${model}` };
  }
  return { ok: true };
}

export class PersistentRequestLedger {
  constructor({
    ledgerFile,
    perRunCap = 15,
    dailyCap = 30,
    historicalBaseline = HISTORICAL_BASELINE_REQUESTS,
  }) {
    if (!ledgerFile) {
      throw new Error("LEDGER_PATH_REQUIRED");
    }
    this.ledgerFile = ledgerFile;
    this.lockFile = `${ledgerFile}.lock`;
    this.perRunCap = Number(perRunCap);
    this.dailyCap = Number(dailyCap);
    this.historicalBaseline = Number(historicalBaseline);
  }

  ensureInitialized() {
    const dir = path.dirname(this.ledgerFile);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(this.ledgerFile)) {
      const initial = {
        schemaVersion: "1.0.0",
        historicalBaselineRequests: this.historicalBaseline,
        cumulativeRequests: this.historicalBaseline,
        emergencyStop: { active: false, reason: null, triggeredAt: null },
        entries: [],
      };
      fs.writeFileSync(this.ledgerFile, JSON.stringify(initial, null, 2) + "\n", "utf8");
    }
  }

  acquireLockSync(timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    fs.mkdirSync(path.dirname(this.lockFile), { recursive: true });
    while (true) {
      try {
        const fd = fs.openSync(this.lockFile, "wx");
        fs.writeFileSync(fd, `${process.pid}:${Date.now()}`);
        fs.closeSync(fd);
        return;
      } catch (err) {
        if (err.code !== "EEXIST") throw err;
        // Recover stale lock older than 10s
        try {
          const stat = fs.statSync(this.lockFile);
          if (Date.now() - stat.mtimeMs > 10000) {
            fs.unlinkSync(this.lockFile);
            continue;
          }
        } catch {
          // lock released concurrently
        }
        if (Date.now() > deadline) {
          throw new Error("LEDGER_LOCK_TIMEOUT");
        }
        const waitUntil = Date.now() + 15;
        while (Date.now() < waitUntil) {
          // brief spin wait for synchronous fs lock
        }
      }
    }
  }

  releaseLockSync() {
    try {
      if (fs.existsSync(this.lockFile)) fs.unlinkSync(this.lockFile);
    } catch {
      // ignore cleanup error
    }
  }

  readLedgerStrict() {
    this.ensureInitialized();
    const raw = fs.readFileSync(this.ledgerFile, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.entries) || typeof parsed.cumulativeRequests !== "number") {
      throw new Error("LEDGER_CORRUPTED");
    }
    return parsed;
  }

  writeLedgerStrict(data) {
    const tmp = `${this.ledgerFile}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, this.ledgerFile);
  }

  withLock(fn) {
    this.acquireLockSync();
    try {
      const ledger = this.readLedgerStrict();
      const result = fn(ledger);
      this.writeLedgerStrict(ledger);
      return result;
    } finally {
      this.releaseLockSync();
    }
  }

  getTodayKey(ts = new Date().toISOString()) {
    return String(ts).slice(0, 10);
  }

  countSentForRun(ledger, runId) {
    return ledger.entries.filter((e) => e.runId === runId && e.counted === true).length;
  }

  countSentForDay(ledger, dayKey) {
    return ledger.entries.filter((e) => e.dayKey === dayKey && e.counted === true).length;
  }

  triggerEmergencyStop(reason) {
    return this.withLock((ledger) => {
      ledger.emergencyStop = {
        active: true,
        reason: redactSensitiveText(reason),
        triggeredAt: new Date().toISOString(),
      };
      return ledger.emergencyStop;
    });
  }

  /**
   * Atomically checks allowlist, approval, kill switch, duplicate requestId,
   * per-run budget, and daily budget, then appends a RESERVED entry.
   */
  reserveRequest({
    requestId,
    runId,
    user = "unknown",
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
    const dayKey = this.getTodayKey(now);
    const normReqType = REQUEST_TYPES.has(requestType) ? requestType : "GENERATION";

    return this.withLock((ledger) => {
      const runUsed = this.countSentForRun(ledger, runId);
      const dayUsed = this.countSentForDay(ledger, dayKey);

      const recordBlocked = (reason) => {
        ledger.entries.push({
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
          requestType: normReqType,
          httpAttempt,
          budgetBefore: runUsed,
          budgetAfter: runUsed,
          dailyUsedAfter: dayUsed,
          cumulativeRequests: ledger.cumulativeRequests,
          responseStatus: null,
          latencyMs: 0,
          outcome: "BLOCKED",
          counted: false,
          blockedReason: redactSensitiveText(reason),
        });
        return { allowed: false, reason, requestId: rid, runUsed, dayUsed, cumulativeRequests: ledger.cumulativeRequests };
      };

      if (killSwitchEnv || ledger.emergencyStop?.active) {
        const reason = ledger.emergencyStop?.reason || "MANUAL_KILL_SWITCH_ACTIVE";
        if (!ledger.emergencyStop?.active) {
          ledger.emergencyStop = { active: true, reason, triggeredAt: now };
        }
        return recordBlocked(`EMERGENCY_STOP:${reason}`);
      }

      if (!approvalValid) {
        return recordBlocked("INVALID_OR_MISSING_APPROVAL");
      }

      if (!apiKeyPresent) {
        return recordBlocked("MISSING_QA_API_KEY");
      }

      const allowCheck = validateProviderAndModel({ provider, model, isEmbedding, dimensions });
      if (!allowCheck.ok) {
        return recordBlocked(allowCheck.reason);
      }

      const existing = ledger.entries.find((e) => e.requestId === rid && e.counted === true);
      if (existing) {
        return {
          allowed: false,
          duplicate: true,
          reason: `DUPLICATE_REQUEST_ID:${rid}`,
          requestId: rid,
          runUsed,
          dayUsed,
          cumulativeRequests: ledger.cumulativeRequests,
        };
      }

      if (runUsed >= this.perRunCap) {
        return recordBlocked(`PER_RUN_BUDGET_EXHAUSTED (${runUsed}/${this.perRunCap})`);
      }

      if (dayUsed >= this.dailyCap) {
        return recordBlocked(`DAILY_BUDGET_EXHAUSTED (${dayUsed}/${this.dailyCap})`);
      }

      const newRunUsed = runUsed + 1;
      const newDayUsed = dayUsed + 1;
      ledger.cumulativeRequests += 1;

      ledger.entries.push({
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
        requestType: normReqType,
        httpAttempt,
        budgetBefore: runUsed,
        budgetAfter: newRunUsed,
        dailyUsedAfter: newDayUsed,
        cumulativeRequests: ledger.cumulativeRequests,
        responseStatus: null,
        latencyMs: 0,
        outcome: "RESERVED",
        counted: true,
        blockedReason: null,
      });

      return {
        allowed: true,
        requestId: rid,
        runUsed: newRunUsed,
        dayUsed: newDayUsed,
        cumulativeRequests: ledger.cumulativeRequests,
      };
    });
  }

  finalizeRequest({ requestId, responseStatus = null, latencyMs = 0, success = true, errorMessage = null }) {
    return this.withLock((ledger) => {
      const entry = [...ledger.entries].reverse().find((e) => e.requestId === requestId && e.counted === true);
      if (!entry) return null;
      entry.responseStatus = responseStatus;
      entry.latencyMs = Number(latencyMs || 0);
      entry.outcome = success ? "COMPLETED" : "FAILED";
      if (errorMessage) {
        entry.errorMessage = redactSensitiveText(errorMessage);
      }
      return entry;
    });
  }
}
