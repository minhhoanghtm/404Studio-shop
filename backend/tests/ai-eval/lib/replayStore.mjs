import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export class BudgetExceededError extends Error {
  constructor(used, max) {
    super(`AI_EVAL_BUDGET_EXCEEDED: used ${used} / max ${max} calls.`);
    this.name = "BudgetExceededError";
  }
}

export class ReplayStore {
  constructor({
    recordingsDir,
    live = false,
    maxCalls = 150,
  }) {
    this.recordingsDir = recordingsDir;
    this.live = live;
    this.maxCalls = maxCalls;
    this.callsUsed = 0;
    this.cacheHits = 0;
    fs.mkdirSync(recordingsDir, { recursive: true });
  }

  hashKey(payload) {
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 24);
  }

  getRecordPath(namespace, key) {
    return path.join(this.recordingsDir, `${namespace}_${key}.json`);
  }

  async getOrExecute({ namespace, requestKey, executor }) {
    const hash = this.hashKey(requestKey);
    const filePath = this.getRecordPath(namespace, hash);

    if (fs.existsSync(filePath)) {
      this.cacheHits += 1;
      const cached = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return { ...cached, fromCache: true, mode: this.live ? "live-cached" : "replay" };
    }

    if (!this.live) {
      return {
        fromCache: false,
        mode: "replay-missing",
        missing: true,
        hash,
        message: "[REPLAY_RECORD_MISSING] Chưa có bản ghi cho ca này. Chạy với AI_EVAL_LIVE=true để ghi (record).",
        toolCalls: [],
        latencyMs: 0,
      };
    }

    if (this.callsUsed >= this.maxCalls) {
      throw new BudgetExceededError(this.callsUsed, this.maxCalls);
    }

    this.callsUsed += 1;
    const result = await executor();
    const msg = String(result?.message || "");
    const isErrorResult =
      (result?.status && result.status >= 500) ||
      /GEMINI_BILLING_REQUIRED|AI_TEMPORARILY_UNAVAILABLE/i.test(msg) ||
      !msg.trim();

    if (isErrorResult) {
      return {
        ...result,
        fromCache: false,
        mode: "live-error-unrecorded",
      };
    }

    const record = {
      hash,
      recordedAt: new Date().toISOString(),
      requestKey,
      ...result,
    };
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2), "utf8");
    return { ...record, fromCache: false, mode: "live-recorded" };
  }
}
