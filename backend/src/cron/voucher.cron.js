import cron from "node-cron";
import voucherService from "../modules/vouchers/voucher.service.js";
import {
  acquireDistributedLock,
  releaseDistributedLock,
} from "../providers/redisLock.provider.js";

const CRON_LOCK_KEY = "cron:lock:voucher_expiration";
const CRON_LOCK_TTL = 55000;

/**
 * Initialize voucher cron job scheduler.
 * Runs daily at 00:00.
 */
export const initVoucherCron = () => {
  cron.schedule("0 0 * * *", async () => {
    let lockToken = null;
    try {
      const { acquired, token } = await acquireDistributedLock(CRON_LOCK_KEY, CRON_LOCK_TTL);
      if (!acquired) return;
      lockToken = token;
      console.log("⏰ [Cron] Running voucher expiration check...");
      await voucherService.expireVoucher();
      console.log("✅ [Cron] Voucher expiration check completed successfully.");
    } catch (error) {
      console.error("❌ [Cron] Lỗi khi chạy cron job quét voucher hết hạn:", error);
    } finally {
      if (lockToken) {
        await releaseDistributedLock(CRON_LOCK_KEY, lockToken);
      }
    }
  });
  console.log("⏰ [Cron] Đăng ký cron job quét voucher thành công (00:00 hàng ngày).");
};
