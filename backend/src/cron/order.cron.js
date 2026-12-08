import cron from "node-cron";
import Order from "../modules/orders/order.model.js";
import orderFacade from "../modules/orders/order.facade.js";
import {
  acquireDistributedLock,
  releaseDistributedLock,
} from "../providers/redisLock.provider.js";

// Time limit in milliseconds (15 minutes for abandoned checkouts, 24h hold on failed VNPay/MoMo)
const RESERVATION_TIMEOUT_MS = 15 * 60 * 1000;
const FAILED_PAYMENT_HOLD_MS = 24 * 60 * 60 * 1000;
const CRON_LOCK_KEY = "cron:lock:order_expiration";
const CRON_LOCK_TTL = 45000;
let isRunning = false;

/**
 * Reservation Timeout Cron Job.
 *
 * Runs every minute. Finds all online-payment orders (VNPay / MoMo)
 * that are still "pending" and were created more than 15 minutes ago,
 * then cancels each one through the shared orderService.cancelExpiredOrder()
 * flow, which:
 *   1. Updates order.status -> "cancelled"
 *   2. Updates order.payment_status -> "failed"
 *   3. Restores stock via restoreOrderStock() (atomic idempotent guard)
 *   4. Emits Socket.IO notification
 */
export const initOrderCron = () => {
  cron.schedule("* * * * *", async () => {
    if (isRunning) {
      console.log('⏰ [Cron] Previous order cron still running, skipping this tick');
      return;
    }
    isRunning = true;
    let lockToken = null;
    try {
      const { acquired, token } = await acquireDistributedLock(CRON_LOCK_KEY, CRON_LOCK_TTL);
      if (!acquired) return;
      lockToken = token;

      const now = new Date();
      const timeLimit = new Date(now.getTime() - RESERVATION_TIMEOUT_MS);
      const failedHoldLimit = new Date(now.getTime() - FAILED_PAYMENT_HOLD_MS);

      // Find expired pending online orders (IDs only — lightweight query)
      const expiredOrders = await Order.find(
        {
          status: "pending",
          payment_method: { $in: ["vnpay", "momo"] },
          $or: [
            { payment_expires_at: { $ne: null, $lt: now } },
            {
              payment_expires_at: null,
              payment_status: { $ne: "failed" },
              createdAt: { $lt: timeLimit },
            },
            {
              payment_expires_at: null,
              payment_status: "failed",
              createdAt: { $lt: failedHoldLimit },
            },
          ],
        },
        { _id: 1 }
      ).lean();

      if (expiredOrders.length === 0) return;

      console.log(
        `⏰ [Cron] Found ${expiredOrders.length} expired pending order(s). Cancelling...`
      );

      // Process each order through the unified business flow
      for (const { _id } of expiredOrders) {
        try {
          await orderFacade.cancelExpiredOrder(_id);
          console.log(`✅ [Cron] Cancelled order ${_id}`);
        } catch (err) {
          console.error(`❌ [Cron] Failed to cancel order ${_id}:`, err.message);
        }
      }
    } catch (error) {
      console.error("❌ [Cron] Reservation timeout cron error:", error);
    } finally {
      if (lockToken) {
        await releaseDistributedLock(CRON_LOCK_KEY, lockToken);
      }
      isRunning = false;
    }
  });

  console.log(
    `⏰ [Cron] Reservation timeout job registered (every 1 min, limit: ${RESERVATION_TIMEOUT_MS / 60000} min).`
  );
};
