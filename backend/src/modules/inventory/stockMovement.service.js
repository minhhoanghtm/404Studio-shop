import StockMovement from "./stockMovement.model.js";
import { assertInventoryWriteAllowed } from "./inventory.constants.js";
import logger from "../../common/logger.js";

const MAX_PENDING_QUEUE = 500;
const pendingQueue = [];
let retryTimer = null;

function ensureRetryTimer() {
  if (retryTimer || process.env.NODE_ENV === "test") return;
  retryTimer = setInterval(() => {
    flushPendingStockMovements().catch(() => {});
  }, 15_000);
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
 * ignores duplicate E11000 and queues transient failures for retry without failing orders.
 */
export async function recordStockMovementSafe(entry, { session = null } = {}) {
  try {
    return await recordStockMovement(entry, { session });
  } catch (err) {
    logger.error("StockMovement write failed, queuing for retry:", {
      error: err?.message,
      referenceType: entry?.referenceType,
      referenceId: entry?.referenceId,
      lineKey: entry?.lineKey,
      sku: entry?.sku,
    });
    if (pendingQueue.length < MAX_PENDING_QUEUE) {
      pendingQueue.push(entry);
      ensureRetryTimer();
    }
    return { recorded: false, queued: true, error: err?.message };
  }
}

export async function flushPendingStockMovements() {
  if (pendingQueue.length === 0) return { flushed: 0, remaining: 0 };
  const batch = pendingQueue.splice(0, pendingQueue.length);
  let flushed = 0;
  for (const item of batch) {
    try {
      await recordStockMovement(item);
      flushed += 1;
    } catch {
      if (pendingQueue.length < MAX_PENDING_QUEUE) {
        pendingQueue.push(item);
      }
    }
  }
  return { flushed, remaining: pendingQueue.length };
}

export function getPendingStockMovementsCount() {
  return pendingQueue.length;
}
