/**
 * Idempotent development seed script for the 6-voucher Wallet Showcase.
 * Usage:
 *   node src/scripts/seedWalletVouchers.mjs           # upsert 6 sample vouchers
 *   node src/scripts/seedWalletVouchers.mjs --remove  # remove sample vouchers
 * Never runs in production.
 */
import dotenv from "dotenv";
import mongoose from "mongoose";
import Voucher from "../modules/vouchers/voucher.model.js";

dotenv.config();

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed sample vouchers in production.");
  process.exit(1);
}

const SAMPLE_CODES = [
  "WALLET10PCT",
  "WALLET150K",
  "WALLETFREESHIP",
  "WALLET24H",
  "WALLETLIMITED",
  "WALLETHIGHMIN",
];

const now = Date.now();
const hour = 3600 * 1000;
const day = 24 * hour;

const SAMPLES = [
  {
    code: "WALLET10PCT",
    name: "Đặc quyền 10% Bộ Sưu Tập Mới",
    description: "Giảm 10% tối đa 300.000đ cho đơn từ 1.000.000đ.",
    voucherType: "order",
    discountType: "percentage",
    discountValue: 10,
    maxDiscountAmount: 300000,
    minOrderValue: 1000000,
    totalQuantity: 200,
    usedQuantity: 42,
    remainingQuantity: 158,
    startDate: new Date(now - day),
    endDate: new Date(now + 14 * day),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
  {
    code: "WALLET150K",
    name: "Ưu đãi 150.000đ Haute Couture",
    description: "Giảm trực tiếp 150.000đ cho đơn từ 1.500.000đ.",
    voucherType: "order",
    discountType: "fixed",
    discountValue: 150000,
    maxDiscountAmount: 0,
    minOrderValue: 1500000,
    totalQuantity: 100,
    usedQuantity: 25,
    remainingQuantity: 75,
    startDate: new Date(now - day),
    endDate: new Date(now + 10 * day),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
  {
    code: "WALLETFREESHIP",
    name: "Miễn phí vận chuyển hỏa tốc",
    description: "Hỗ trợ phí vận chuyển toàn quốc cho đơn từ 500.000đ.",
    voucherType: "shipping",
    discountType: "fixed",
    discountValue: 50000,
    maxDiscountAmount: 50000,
    minOrderValue: 500000,
    totalQuantity: 300,
    usedQuantity: 80,
    remainingQuantity: 220,
    startDate: new Date(now - day),
    endDate: new Date(now + 21 * day),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
  {
    code: "WALLET24H",
    name: "Flash Privilege Dưới 24 Giờ",
    description: "Giảm 15% tối đa 250.000đ — sắp hết hạn trong ngày.",
    voucherType: "order",
    discountType: "percentage",
    discountValue: 15,
    maxDiscountAmount: 250000,
    minOrderValue: 800000,
    totalQuantity: 80,
    usedQuantity: 31,
    remainingQuantity: 49,
    startDate: new Date(now - day),
    endDate: new Date(now + 18 * hour),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
  {
    code: "WALLETLIMITED",
    name: "Đặc quyền Giới Hạn Số Lượng",
    description: "Giảm 200.000đ — chỉ còn vài lượt sử dụng.",
    voucherType: "order",
    discountType: "fixed",
    discountValue: 200000,
    maxDiscountAmount: 0,
    minOrderValue: 1200000,
    totalQuantity: 50,
    usedQuantity: 44,
    remainingQuantity: 6,
    startDate: new Date(now - day),
    endDate: new Date(now + 7 * day),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
  {
    code: "WALLETHIGHMIN",
    name: "Đặc quyền VIP Salon 5.000.000đ",
    description: "Giảm 500.000đ cho đơn từ 5.000.000đ.",
    voucherType: "order",
    discountType: "fixed",
    discountValue: 500000,
    maxDiscountAmount: 0,
    minOrderValue: 5000000,
    totalQuantity: 40,
    usedQuantity: 5,
    remainingQuantity: 35,
    startDate: new Date(now - day),
    endDate: new Date(now + 30 * day),
    status: "ACTIVE",
    isPublic: true,
    isDeleted: false,
  },
];

async function main() {
  const uri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI;
  if (!uri) throw new Error("Missing MONGO_CONNECTIONSTRING");
  await mongoose.connect(uri);

  const remove = process.argv.includes("--remove");
  if (remove) {
    const res = await Voucher.deleteMany({ code: { $in: SAMPLE_CODES } });
    console.log(`Removed ${res.deletedCount} sample wallet vouchers.`);
  } else {
    for (const item of SAMPLES) {
      await Voucher.findOneAndUpdate(
        { code: item.code },
        { $set: item },
        { upsert: true, new: true }
      );
    }
    console.log(`Upserted ${SAMPLES.length} sample wallet vouchers.`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
