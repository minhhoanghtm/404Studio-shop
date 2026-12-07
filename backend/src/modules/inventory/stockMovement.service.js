import StockMovement from "./stockMovement.model.js";
import StockMovementRetry from "./stockMovementRetry.model.js";
import { assertInventoryWriteAllowed } from "./inventory.constants.js";
import logger from "../../common/logger.js";

const MAX_PENDING_QUEUE = 500;
const MAX_RETRY_ATTEMPTS = 10;
const memoryFallbackQueue = [];
let retryTimer = null;

function ensureRetryTimer() {
  if (retryTimer || process.env.NODE_ENV === "test") return;
  retryTimer = setInterval(() => {
    flushPendingStockMovements().catch(() => {});
  }, 30_000);
  if (typeof retryTimer.unref === "function") retryTimer.unref();
}

export async function recordStockMovement(entry, { session = null } = {}) {
  assertInventoryWriteAllowed();
  try {
    if (session) {
      await StockMovement.create([entry], { session });
    } else {
      await StockMovement.create(entry);
    }
    return { recorded: true, duplicate: false };
  } catch (err) {
    if (err?.code === 11000) {
      return { recorded: false, duplicate: true };
    }
    throw err;
  }
}

/**
 * Non-blocking ledger writer for checkout/cancel paths:
 * ignores duplicate E11000 and persists transient failures to StockMovementRetry.
 */
export async function recordStockMovementSafe(entry, { session = null } = {}) {
  try {
    return await recordStockMovement(entry, { session });
  } catch (err) {
    logger.error("StockMovement write failed, queuing to durable retry store:", {
      error: err?.message,
      referenceType: entry?.referenceType,
      referenceId: entry?.referenceId,
      lineKey: entry?.lineKey,
      sku: entry?.sku,
    });
    try {
      await StockMovementRetry.create({
        payload: entry,
        error: String(err?.message || "Unknown error"),
        attempts: 0,
        status: "pending",
        nextRetryAt: new Date(Date.now() + 10_000),
      });
      ensureRetryTimer();
      return { recorded: false, queued: true, durable: true, error: err?.message };
    } catch {
      if (memoryFallbackQueue.length < MAX_PENDING_QUEUE) {
        memoryFallbackQueue.push(entry);
        ensureRetryTimer();
      }
      return { recorded: false, queued: true, durable: false, error: err?.message };
    }
  }
}

export async function flushPendingStockMovements() {
  let flushed = 0;

  // 1. Flush in-memory fallback if any
  if (memoryFallbackQueue.length > 0) {
    const batch = memoryFallbackQueue.splice(0, memoryFallbackQueue.length);
    for (const item of batch) {
      try {
        await recordStockMovement(item);
        flushed += 1;
      } catch {
        if (memoryFallbackQueue.length < MAX_PENDING_QUEUE) {
          memoryFallbackQueue.push(item);
        }
      }
    }
  }

  // 2. Flush durable StockMovementRetry records due for retry
  try {
    const dueRetries = await StockMovementRetry.find({
      status: "pending",
      nextRetryAt: { $lte: new Date() },
    })
      .sort({ createdAt: 1 })
      .limit(50);

    for (const job of dueRetries) {
      try {
        await recordStockMovement(job.payload);
        job.status = "done";
        await job.save();
        flushed += 1;
      } catch (err) {
        job.attempts = Number(job.attempts || 0) + 1;
        job.error = String(err?.message || "Retry failed");
        if (job.attempts >= MAX_RETRY_ATTEMPTS) {
          job.status = "failed";
        } else {
          job.nextRetryAt = new Date(Date.now() + Math.min(300_000, job.attempts * 15_000));
        }
        await job.save().catch(() => {});
      }
    }
  } catch {
    // Ignore if DB disconnected
  }

  return { flushed, remainingMemory: memoryFallbackQueue.length };
}

export function getPendingStockMovementsCount() {
  return memoryFallbackQueue.length;
}
