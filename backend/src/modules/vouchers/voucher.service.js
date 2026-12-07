import voucherRepository from "./voucher.repository.js";
import UserVoucher from "./userVoucher.model.js";
import Voucher from "./voucher.model.js";
import { AppError } from "../../common/exceptions/AppError.js";
import mongoose from "mongoose";
import Product from "../products/product.model.js";
import { Order } from "../orders/order.model.js";
import {
  acquireLock,
  releaseLock,
} from "../../providers/redisLock.provider.js";
import getRedisConnection from "../../configs/redis.js";
import { ALLOW_VOUCHER_ON_SALE } from "../campaigns/campaign.constants.js";

const PUBLIC_CACHE_KEY = "vouchers:public";
const HOME_PUBLIC_CACHE_KEY = "vouchers:public:home";
const HOME_PUBLIC_CACHE_TTL_SEC = 45;

export function normalizeVoucherDto(raw) {
  if (!raw) return raw;
  const v = typeof raw.toObject === "function" ? raw.toObject() : raw;
  const type =
    v.voucherType === "shipping"
      ? "freeship"
      : v.discountType === "percentage"
        ? "percent"
        : "fixed";
  const totalQuantity = Number(v.totalQuantity) || 0;
  const usedQuantity = Number(v.usedQuantity) || 0;
  const remainingFromUses = Math.max(0, totalQuantity - usedQuantity);
  const remainingQuantity =
    v.remainingQuantity !== undefined && v.remainingQuantity !== null
      ? Math.max(0, Math.min(Number(v.remainingQuantity), remainingFromUses))
      : remainingFromUses;

  return {
    ...v,
    title: v.name,
    type,
    value: Number(v.discountValue) || 0,
    maxDiscount: Number(v.maxDiscountAmount) || 0,
    minOrder: Number(v.minOrderValue) || 0,
    startAt: v.startDate,
    endAt: v.endDate,
    usageLimit: totalQuantity,
    usedCount: usedQuantity,
    remainingUses: remainingQuantity,
    remainingQuantity,
    perUserLimit: Math.max(1, Number(v.perUserLimit) || 1),
    isPublic: v.isPublic !== false,
    active: v.status === "ACTIVE",
  };
}

function mapIncomingTypeFields(data = {}) {
  const incomingType = typeof data.type === "string" ? data.type.trim().toLowerCase() : "";
  if (incomingType === "freeship") {
    const rawVal = data.discountValue !== undefined ? data.discountValue : data.value;
    const numericVal = Number(rawVal);
    if (!Number.isNaN(numericVal) && numericVal > 0) {
      return { voucherType: "shipping", discountType: "fixed", discountValue: numericVal };
    }
    return { voucherType: "shipping", discountType: "percentage", discountValue: 100 };
  }
  if (incomingType === "percent" || incomingType === "percentage") {
    return {
      voucherType: data.voucherType || "order",
      discountType: "percentage",
      discountValue: data.discountValue !== undefined ? data.discountValue : data.value,
    };
  }
  if (incomingType === "fixed") {
    return {
      voucherType: data.voucherType || "order",
      discountType: "fixed",
      discountValue: data.discountValue !== undefined ? data.discountValue : data.value,
    };
  }
  return {
    voucherType: data.voucherType,
    discountType: data.discountType,
    discountValue: data.discountValue !== undefined ? data.discountValue : data.value,
  };
}

class VoucherService {
  /**
   * Helper to invalidate public cache
   */
  async _invalidateCache() {
    try {
      const redis = getRedisConnection();
      if (redis && redis.status === "ready") {
        await redis.del(PUBLIC_CACHE_KEY, HOME_PUBLIC_CACHE_KEY);
      }
    } catch (error) {
      console.error("Cache invalidation error:", error.message);
    }
  }

  /**
   * Helper to seed default vouchers if collection is empty
   */
  async _seedVouchersIfEmpty() {
    try {
      const count = await voucherRepository.countDocuments({
        isDeleted: false,
      });
      if (count === 0) {
        let siteName = "404Studio";
        try {
          const { default: websiteSettingsService } = await import("../websiteSettings/websiteSettings.service.js");
          const settings = await websiteSettingsService.getSettings();
          if (settings?.general?.siteName) {
            siteName = settings.general.siteName;
          }
        } catch (err) {
          console.error("Failed to get website settings for seeding:", err);
        }

        const now = new Date();
        const nextMonth = new Date();
        nextMonth.setMonth(now.getMonth() + 1);

        const cleanCodePart = siteName.toUpperCase().replace(/[^A-Z0-9]/g, '');

        await voucherRepository.insertMany([
          {
            code: `WELCOME${cleanCodePart}`,
            name: `${siteName} Xin Chào!`,
            description:
              `Giảm 10% tối đa 50.000 VNĐ cho tất cả đơn hàng tại ${siteName}.`,
            discountType: "percentage",
            discountValue: 10,
            maxDiscountAmount: 50000,
            minOrderValue: 100000,
            totalQuantity: 100,
            remainingQuantity: 100,
            claimedQuantity: 0,
            usedQuantity: 0,
            startDate: now,
            endDate: nextMonth,
            status: "ACTIVE",
          },
          {
            code: `${cleanCodePart}XINCHAO`,
            name: `${siteName} Xin Chào!`,
            description:
              `Giảm trực tiếp 50.000 VNĐ cho đơn hàng từ 300.000 VNĐ tại ${siteName}.`,
            discountType: "fixed",
            discountValue: 50000,
            maxDiscountAmount: 0,
            minOrderValue: 300000,
            totalQuantity: 50,
            remainingQuantity: 50,
            claimedQuantity: 0,
            usedQuantity: 0,
            startDate: now,
            endDate: nextMonth,
            status: "ACTIVE",
          },
          {
            code: "FREESHIP30K",
            name: "Miễn phí vận chuyển",
            description:
              "Giảm 30.000 VNĐ phí vận chuyển cho đơn hàng từ 150.000 VNĐ.",
            voucherType: "shipping",
            discountType: "fixed",
            discountValue: 30000,
            maxDiscountAmount: 0,
            minOrderValue: 150000,
            totalQuantity: 200,
            remainingQuantity: 200,
            claimedQuantity: 0,
            usedQuantity: 0,
            startDate: now,
            endDate: nextMonth,
            status: "ACTIVE",
          },
        ]);
        // console.log("Seeded default vouchers successfully.");
      }
    } catch (error) {
      console.error("Failed to seed default vouchers:", error.message);
    }
  }

  /**
   * Helper to seed user wallet with mock data if wallet is empty
   */
  async _seedUserWalletIfEmpty(userId) {
    try {
      const count = await voucherRepository.countUserVouchers({ userId });
      if (count === 0) {
        await this._seedVouchersIfEmpty();
        const vouchers = await voucherRepository.find(
          { isDeleted: false },
          { createdAt: -1 },
          0,
          3,
        );
        if (vouchers.length >= 3) {
          await voucherRepository.insertManyUserVouchers([
            {
              userId,
              voucherId: vouchers[0]._id || vouchers[0].id,
              status: "CLAIMED",
              claimedAt: new Date(),
            },
            {
              userId,
              voucherId: vouchers[1]._id || vouchers[1].id,
              status: "USED",
              claimedAt: new Date(),
              usedAt: new Date(),
            },
            {
              userId,
              voucherId: vouchers[2]._id || vouchers[2].id,
              status: "EXPIRED",
              claimedAt: new Date(),
            },
          ]);
          console.log(`Seeded user wallet for user ${userId} successfully.`);
        }
      }
    } catch (error) {
      console.error("Failed to seed user wallet:", error.message);
    }
  }

  /**
   * Admin: Get all vouchers with search, sort, filter, pagination
   */
  async getAdminVouchers(query) {
    await this._seedVouchersIfEmpty();
    const {
      page = 1,
      limit = 10,
      search = "",
      status = "",
      discountType = "",
      sortBy = "createdAt",
      sortOrder = "desc",
    } = query;

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const filter = { isDeleted: false };

    if (search) {
      filter.$or = [
        { code: { $regex: search, $options: "i" } },
        { name: { $regex: search, $options: "i" } },
      ];
    }

    if (status) {
      filter.status = status;
    }

    if (discountType) {
      filter.discountType = discountType;
    }

    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    const [vouchers, total] = await Promise.all([
      voucherRepository.find(filter, sort, skip, parseInt(limit, 10)),
      voucherRepository.countDocuments(filter),
    ]);

    return {
      vouchers,
      pagination: {
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        totalPages: Math.ceil(total / parseInt(limit, 10)),
      },
    };
  }

  /**
   * Admin: Create a new voucher
   */
  async createVoucher(userId, voucherData) {
    const mappedType = mapIncomingTypeFields(voucherData);
    const {
      code,
      name,
      title,
      description,
      maxDiscountAmount,
      maxDiscount,
      minOrderValue,
      minOrder,
      totalQuantity,
      usageLimit,
      perUserLimit,
      isPublic,
      startDate,
      startAt,
      endDate,
      endAt,
      status,
      active,
      applicableProducts = [],
      applicableCategories = [],
      targetAudience = "all",
    } = voucherData;

    const discountType = mappedType.discountType || "percentage";
    const voucherType = mappedType.voucherType || "order";
    const discountValue = mappedType.discountValue;
    const resolvedName = (name ?? title ?? "").trim();
    const resolvedMaxDiscount =
      maxDiscountAmount !== undefined ? maxDiscountAmount : maxDiscount;
    const resolvedMinOrder =
      minOrderValue !== undefined ? minOrderValue : minOrder;
    const resolvedTotalQuantity =
      totalQuantity !== undefined ? totalQuantity : usageLimit;
    const resolvedStartDate = startDate !== undefined ? startDate : startAt;
    const resolvedEndDate = endDate !== undefined ? endDate : endAt;
    const resolvedStatus =
      status !== undefined
        ? status
        : active !== undefined
          ? active
            ? "ACTIVE"
            : "INACTIVE"
          : "ACTIVE";
    const resolvedPerUserLimit =
      perUserLimit !== undefined ? Math.max(1, Number(perUserLimit) || 1) : 1;
    const resolvedIsPublic = isPublic !== undefined ? Boolean(isPublic) : true;

    if (!code) {
      throw new AppError("Mã giảm giá là bắt buộc", 400);
    }
    const uppercaseCode = code.trim().toUpperCase();

    // Check if code exists
    const existingVoucher = await voucherRepository.findOne({
      code: uppercaseCode,
      isDeleted: false,
    });
    if (existingVoucher) {
      throw new AppError("Mã giảm giá đã tồn tại", 400);
    }

    if (!resolvedStartDate || !resolvedEndDate) {
      throw new AppError("Ngày bắt đầu và ngày kết thúc là bắt buộc", 400);
    }

    const start = new Date(resolvedStartDate);
    const end = new Date(resolvedEndDate);
    if (end <= start) {
      throw new AppError("Ngày kết thúc phải lớn hơn ngày bắt đầu", 400);
    }

    const numDiscountValue = Number(discountValue);
    if (isNaN(numDiscountValue) || numDiscountValue <= 0) {
      throw new AppError("Giá trị giảm giá phải lớn hơn 0", 400);
    }

    if (discountType === "percentage" && numDiscountValue > 100) {
      throw new AppError("Mức giảm phần trăm không được vượt quá 100%", 400);
    }

    const numTotalQuantity = Number(resolvedTotalQuantity);
    if (isNaN(numTotalQuantity) || numTotalQuantity <= 0) {
      throw new AppError("Tổng số lượng voucher phải lớn hơn 0", 400);
    }

    const voucher = await voucherRepository.create({
      code: uppercaseCode,
      name: resolvedName || `Ưu đãi ${uppercaseCode}`,
      description: description ? description.trim() : "",
      discountType,
      discountValue: numDiscountValue,
      maxDiscountAmount:
        discountType === "percentage" || voucherType === "shipping"
          ? Math.max(0, Number(resolvedMaxDiscount) || 0)
          : 0,
      minOrderValue: Math.max(0, Number(resolvedMinOrder) || 0),
      totalQuantity: numTotalQuantity,
      remainingQuantity: numTotalQuantity,
      perUserLimit: resolvedPerUserLimit,
      isPublic: resolvedIsPublic,
      startDate: start,
      endDate: end,
      status: resolvedStatus,
      voucherType,
      applicableProducts: Array.isArray(applicableProducts) ? applicableProducts : [],
      applicableCategories: Array.isArray(applicableCategories) ? applicableCategories : [],
      targetAudience: ["all", "new", "member", "vip"].includes(targetAudience) ? targetAudience : "all",
    });

    // Write Audit Log
    await voucherRepository.createHistory({
      voucherId: voucher._id || voucher.id,
      action: "CREATE",
      userId,
      details: { voucher: voucher.toObject ? voucher.toObject() : voucher },
    });

    // Invalidate Cache
    await this._invalidateCache();

    return normalizeVoucherDto(voucher);
  }

  /**
   * Admin: Update a voucher
   */
  async updateVoucher(userId, id, updateData) {
    const mappedType = mapIncomingTypeFields(updateData);
    const {
      name,
      title,
      description,
      startDate,
      startAt,
      endDate,
      endAt,
      totalQuantity,
      usageLimit,
      perUserLimit,
      isPublic,
      status,
      active,
      maxDiscountAmount,
      maxDiscount,
      minOrderValue,
      minOrder,
      applicableProducts,
      applicableCategories,
      targetAudience,
    } = updateData;

    const voucherType = mappedType.voucherType;
    const discountType = mappedType.discountType;
    const discountValue = mappedType.discountValue;
    const resolvedName = name !== undefined ? name : title;
    const resolvedStartDate = startDate !== undefined ? startDate : startAt;
    const resolvedEndDate = endDate !== undefined ? endDate : endAt;
    const resolvedTotalQuantity = totalQuantity !== undefined ? totalQuantity : usageLimit;
    const resolvedMaxDiscount =
      maxDiscountAmount !== undefined ? maxDiscountAmount : maxDiscount;
    const resolvedMinOrder = minOrderValue !== undefined ? minOrderValue : minOrder;
    const resolvedStatus =
      status !== undefined
        ? status
        : active !== undefined
          ? active
            ? "ACTIVE"
            : "INACTIVE"
          : undefined;

    const voucher = await voucherRepository.findOne({
      _id: id,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Voucher không tồn tại hoặc đã bị xóa", 404);
    }

    const updates = {};
    if (resolvedName !== undefined) updates.name = String(resolvedName).trim();
    if (description !== undefined) updates.description = description ? description.trim() : "";
    if (resolvedStatus !== undefined) updates.status = resolvedStatus;
    if (voucherType !== undefined) updates.voucherType = voucherType;
    if (discountType !== undefined) updates.discountType = discountType;
    if (perUserLimit !== undefined) {
      updates.perUserLimit = Math.max(1, Number(perUserLimit) || 1);
    }
    if (isPublic !== undefined) {
      updates.isPublic = Boolean(isPublic);
    }

    const currentDiscountType = updates.discountType || voucher.discountType;
    if (discountValue !== undefined) {
      const numDiscountValue = Number(discountValue);
      if (isNaN(numDiscountValue) || numDiscountValue <= 0) {
        throw new AppError("Giá trị giảm giá phải lớn hơn 0", 400);
      }
      if (currentDiscountType === "percentage" && numDiscountValue > 100) {
        throw new AppError("Mức giảm phần trăm không được vượt quá 100%", 400);
      }
      updates.discountValue = numDiscountValue;
    }

    if (resolvedMaxDiscount !== undefined) {
      updates.maxDiscountAmount = Math.max(0, Number(resolvedMaxDiscount) || 0);
    }
    if (resolvedMinOrder !== undefined) {
      updates.minOrderValue = Math.max(0, Number(resolvedMinOrder) || 0);
    }

    if (targetAudience !== undefined) {
      if (["all", "new", "member", "vip"].includes(targetAudience)) {
        updates.targetAudience = targetAudience;
      }
    }

    if (applicableProducts !== undefined) {
      updates.applicableProducts = Array.isArray(applicableProducts) ? applicableProducts : [];
    }
    if (applicableCategories !== undefined) {
      updates.applicableCategories = Array.isArray(applicableCategories) ? applicableCategories : [];
    }

    const effectiveStart = resolvedStartDate
      ? new Date(resolvedStartDate)
      : new Date(voucher.startDate);
    const effectiveEnd = resolvedEndDate
      ? new Date(resolvedEndDate)
      : new Date(voucher.endDate);

    if (effectiveEnd <= effectiveStart) {
      throw new AppError("Ngày kết thúc phải lớn hơn ngày bắt đầu", 400);
    }
    if (resolvedStartDate !== undefined) updates.startDate = effectiveStart;
    if (resolvedEndDate !== undefined) updates.endDate = effectiveEnd;

    if (resolvedTotalQuantity !== undefined) {
      const numTotalQuantity = Number(resolvedTotalQuantity);
      if (isNaN(numTotalQuantity) || numTotalQuantity <= 0) {
        throw new AppError("Tổng số lượng voucher phải lớn hơn 0", 400);
      }
      const alreadyConsumed = Math.max(
        Number(voucher.claimedQuantity || 0),
        Number(voucher.usedQuantity || 0)
      );
      if (numTotalQuantity < alreadyConsumed) {
        throw new AppError(
          `Không thể giảm tổng số lượng nhỏ hơn số lượng đã sử dụng/nhận (${alreadyConsumed})`,
          400,
        );
      }
      updates.totalQuantity = numTotalQuantity;
      updates.remainingQuantity = numTotalQuantity - alreadyConsumed;
    }

    const updatedVoucher = await voucherRepository.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { new: true },
    );

    // Write Audit Log
    await voucherRepository.createHistory({
      voucherId: id,
      action: "UPDATE",
      userId,
      details: {
        updates,
        oldVoucher: voucher.toObject ? voucher.toObject() : voucher,
      },
    });

    // Invalidate Cache
    await this._invalidateCache();

    return normalizeVoucherDto(updatedVoucher);
  }

  /**
   * Admin: Soft Delete a voucher
   */
  async deleteVoucher(userId, id) {
    const voucher = await voucherRepository.findOne({
      _id: id,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Voucher không tồn tại hoặc đã bị xóa trước đó", 404);
    }

    voucher.isDeleted = true;
    await voucherRepository.save(voucher);

    // Write Audit Log
    await voucherRepository.createHistory({
      voucherId: id,
      action: "DELETE",
      userId,
      details: { message: "Voucher soft deleted" },
    });

    // Invalidate Cache
    await this._invalidateCache();

    return { success: true };
  }

  /**
   * Admin: Toggle Voucher status (ACTIVE/INACTIVE)
   */
  async toggleVoucherStatus(userId, id) {
    const voucher = await voucherRepository.findOne({
      _id: id,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    voucher.status = voucher.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    await voucherRepository.save(voucher);

    // Write Audit Log
    await voucherRepository.createHistory({
      voucherId: id,
      action: "STATUS_CHANGE",
      userId,
      details: { status: voucher.status },
    });

    // Invalidate Cache
    await this._invalidateCache();

    return voucher;
  }

  /**
   * User: Get public active vouchers for Hunting Page (with Redis caching)
   */
  async getPublicVouchers() {
    await this._seedVouchersIfEmpty();
    try {
      const redis = getRedisConnection();
      if (redis && redis.status === "ready") {
        const cached = await redis.get(PUBLIC_CACHE_KEY);
        if (cached) {
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      console.error("Redis cache read error:", err.message);
    }

    const now = new Date();
    const rawVouchers = await voucherRepository.find(
      {
        status: "ACTIVE",
        isPublic: { $ne: false },
        isDeleted: false,
        startDate: { $lte: now },
        endDate: { $gt: now },
        remainingQuantity: { $gt: 0 },
        $expr: { $lt: ["$usedQuantity", "$totalQuantity"] },
      },
      { createdAt: -1 },
    );
    const vouchers = rawVouchers.map(normalizeVoucherDto);

    try {
      const redis = getRedisConnection();
      if (redis && redis.status === "ready") {
        // Cache public vouchers list for 5 minutes (300 seconds)
        await redis.set(PUBLIC_CACHE_KEY, JSON.stringify(vouchers), "EX", 300);
      }
    } catch (err) {
      console.error("Redis cache write error:", err.message);
    }

    return vouchers;
  }

  /**
   * Public Homepage: GET /vouchers/public
   * Returns at most 4 public, active, non-expired vouchers with remaining uses > 0.
   * Uses a short Redis TTL (45s) and re-checks expiration on cache read.
   */
  async getHomepagePublicVouchers() {
    const now = new Date();
    try {
      const redis = getRedisConnection();
      if (redis && redis.status === "ready") {
        const cached = await redis.get(HOME_PUBLIC_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed
              .filter(
                (v) =>
                  v &&
                  v.isPublic !== false &&
                  v.active !== false &&
                  new Date(v.endDate || v.endAt) > now &&
                  Number(v.remainingUses ?? v.remainingQuantity ?? 0) > 0
              )
              .slice(0, 4);
          }
        }
      }
    } catch (err) {
      console.error("Homepage voucher cache read error:", err.message);
    }

    const docs = await voucherRepository.find(
      {
        status: "ACTIVE",
        isPublic: { $ne: false },
        isDeleted: false,
        startDate: { $lte: now },
        endDate: { $gt: now },
        remainingQuantity: { $gt: 0 },
        $expr: { $lt: ["$usedQuantity", "$totalQuantity"] },
      },
      { createdAt: -1 },
      0,
      4
    );

    const normalized = docs
      .map(normalizeVoucherDto)
      .filter((v) => v.remainingUses > 0)
      .slice(0, 4);

    try {
      const redis = getRedisConnection();
      if (redis && redis.status === "ready") {
        await redis.set(
          HOME_PUBLIC_CACHE_KEY,
          JSON.stringify(normalized),
          "EX",
          HOME_PUBLIC_CACHE_TTL_SEC
        );
      }
    } catch (err) {
      console.error("Homepage voucher cache write error:", err.message);
    }

    return normalized;
  }

  /**
   * User: Claim a voucher (with SETNX Lock & Atomic Update)
   */
  async claimVoucher(userId, voucherId) {
    const lockKey = `voucher:claim:${userId}:${voucherId}`;

    const lock = await acquireLock(lockKey, 5000);

    if (!lock) {
      throw new AppError("Đang xử lý yêu cầu, vui lòng thử lại", 429);
    }

    const session = await mongoose.startSession();

    try {
      session.startTransaction();

      const existed = await voucherRepository.findOneUserVoucher(
        { userId, voucherId },
        { session },
      );

      if (existed) {
        throw new AppError("Bạn đã nhận voucher này rồi", 400);
      }

      const targetVoucher = await voucherRepository.findOne({
        _id: voucherId,
        isDeleted: false,
      });
      if (!targetVoucher) {
        throw new AppError("Voucher không tồn tại", 404);
      }

      if (targetVoucher.targetAudience && targetVoucher.targetAudience !== "all") {
        if (targetVoucher.targetAudience === "new") {
          const orderCount = await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } });
          if (orderCount > 0) {
            throw new AppError("Mã giảm giá này chỉ dành riêng cho khách hàng mới (chưa có đơn hàng)", 400);
          }
        } else if (targetVoucher.targetAudience === "member") {
          const orderCount = await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } });
          if (orderCount === 0) {
            throw new AppError("Mã giảm giá này chỉ dành cho khách hàng đã từng đặt hàng", 400);
          }
        } else if (targetVoucher.targetAudience === "vip") {
          const orders = await Order.find({ user_id: userId, status: "delivered" }).select("total_price").lean();
          const totalSpend = orders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
          if (totalSpend < 5000000) {
            throw new AppError("Mã giảm giá này chỉ áp dụng cho khách hàng VIP (tổng chi tiêu từ 5.000.000đ)", 400);
          }
        }
      }

      const voucher = await voucherRepository.findOneAndUpdate(
        {
          _id: voucherId,
          status: "ACTIVE",
          startDate: { $lte: new Date() },
          endDate: { $gte: new Date() },
          remainingQuantity: { $gt: 0 },
          isDeleted: false,
        },
        {
          $inc: {
            remainingQuantity: -1,
            claimedQuantity: 1,
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!voucher) {
        throw new AppError("Voucher đã hết hoặc không tồn tại", 400);
      }

      await voucherRepository.createUserVoucher(
        {
          userId,
          voucherId,
          status: "CLAIMED",
          claimedAt: new Date(),
        },
        { session },
      );

      await session.commitTransaction();

      await this._invalidateCache();

      return voucher;
    } catch (error) {
      await session.abortTransaction();

      if (error.code === 11000) {
        throw new AppError("Bạn đã nhận voucher này rồi", 400);
      }

      throw error;
    } finally {
      await releaseLock(lock);
      session.endSession();
    }
  }
  /**
   * User: Get user voucher wallet (with status filter)
   */
  async unsaveVoucher(userId, voucherId) {
    if (!mongoose.isValidObjectId(voucherId)) throw new AppError("Voucher không hợp lệ", 400);
    const lock = await acquireLock(`voucher:claim:${userId}:${voucherId}`, 5000);
    if (!lock) throw new AppError("Đang xử lý yêu cầu, vui lòng thử lại", 429);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const claimed = await UserVoucher.findOneAndDelete({ userId, voucherId, status: "CLAIMED", usedAt: null }, { session });
        if (!claimed) throw new AppError("Không tìm thấy voucher chưa sử dụng trong ví", 404);
        await Voucher.updateOne({ _id: voucherId, claimedQuantity: { $gt: 0 } }, {
          $inc: { claimedQuantity: -1, remainingQuantity: 1 },
        }, { session });
      });
      await this._invalidateCache();
    } finally {
      await session.endSession();
      await releaseLock(lock);
    }
  }

  async getBestForCart(userId, cart) {
    const vouchers = (await this.getPublicVouchers()).filter((v) => Date.parse(v.endAt) > Date.now());
    if (userId) {
      const wallet = await this.getUserWallet(userId, "CLAIMED");
      const seen = new Set(vouchers.map((v) => String(v._id)));
      for (const row of wallet) {
        const dto = normalizeVoucherDto(row.voucherId);
        if (dto?.active && Date.parse(dto.endAt) > Date.now() && !seen.has(String(dto._id))) vouchers.push(dto);
      }
    }
    const featured = [...vouchers].sort((a, b) => Date.parse(a.endAt) - Date.parse(b.endAt))[0] ?? null;
    if (!cart.length) return { best: null, near: null, featured, subtotal: 0, eligible: {}, gaps: {} };
    const { quoteCheckout } = await import("../orders/checkoutQuote.service.js");
    const quote = await quoteCheckout(userId, { items: cart });
    const lines = quote.items.map((line) => ({ ...line, price: line.unitPrice }));

    // Batch-prefetch shared voucher validation context once to eliminate per-voucher N+1 queries
    const voucherIds = [...new Set(vouchers.map((v) => v._id).filter(Boolean))];
    const cartProductIds = [...new Set(lines.map((l) => l.product_id).filter(Boolean))];
    const [rawVoucherDocs, userVoucherDocs, usageAgg, orderAgg, cartProductDocs] = await Promise.all([
      voucherIds.length
        ? Voucher.find({ _id: { $in: voucherIds }, isDeleted: false }).lean()
        : [],
      userId && voucherIds.length
        ? UserVoucher.find({ userId, voucherId: { $in: voucherIds } }).lean()
        : [],
      userId && voucherIds.length
        ? VoucherUsage.aggregate([
            { $match: { userId: new mongoose.Types.ObjectId(userId), voucherId: { $in: voucherIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
            { $group: { _id: "$voucherId", count: { $sum: 1 } } },
          ])
        : [],
      userId
        ? Order.aggregate([
            { $match: { user_id: new mongoose.Types.ObjectId(userId), status: { $ne: "cancelled" } } },
            {
              $group: {
                _id: null,
                nonCancelledCount: { $sum: 1 },
                deliveredSpend: {
                  $sum: { $cond: [{ $eq: ["$status", "delivered"] }, { $ifNull: ["$total_price", 0] }, 0] },
                },
              },
            },
          ])
        : [],
      cartProductIds.length
        ? Product.find({ _id: { $in: cartProductIds } }).select("_id category_id").lean()
        : [],
    ]);

    const voucherDocMap = new Map(rawVoucherDocs.map((d) => [String(d.code).toUpperCase(), d]));
    const userVoucherMap = new Map(userVoucherDocs.map((uv) => [String(uv.voucherId), uv]));
    const usageCountMap = new Map(usageAgg.map((u) => [String(u._id), Number(u.count || 0)]));
    const orderSummary = {
      nonCancelledCount: Number(orderAgg?.[0]?.nonCancelledCount || 0),
      deliveredSpend: Number(orderAgg?.[0]?.deliveredSpend || 0),
    };
    const productMap = new Map(cartProductDocs.map((p) => [String(p._id), p]));

    let best = null;
    let near = null;
    const eligible = {};
    const gaps = {};
    for (const voucher of vouchers) {
      try {
        const result = await this.validateVoucher(
          userId,
          voucher.code,
          quote.subtotal,
          lines,
          quote.shipping,
          {
            prefetched: {
              voucherDoc: voucherDocMap.get(String(voucher.code).toUpperCase()) || null,
              userVoucherMap,
              usageCountMap,
              orderSummary,
              productMap,
            },
          }
        );
        if (result.discountAmount <= 0) continue;
        eligible[String(voucher._id)] = result.discountAmount;
        if (!best || result.discountAmount > best.discount) best = { voucher, discount: result.discountAmount };
      } catch (error) {
        if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
        const missing = error.details?.missingSubtotal;
        if (missing > 0) {
          gaps[String(voucher._id)] = missing;
          if (!near || missing < near.missing) near = { voucher, missing, minimum: voucher.minOrder };
        }
      }
    }
    return { best, near, featured, subtotal: quote.subtotal, eligible, gaps };
  }

  async getUserWallet(userId, status) {
    const filter = { userId };
    if (status) {
      filter.status = status;
    }

    return await voucherRepository.findUserWallet(filter);
  }

  /**
   * Public/Optional-Auth: Check a voucher code without requiring a cart subtotal.
   * Returns normalized voucher details, user wallet save status, and eligibility reason.
   */
  async checkVoucherByCode(userId, rawCode) {
    const cleanCode = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
    if (!cleanCode) {
      throw new AppError("Vui lòng nhập mã giảm giá", 400);
    }

    const voucher = await voucherRepository.findOne({
      code: cleanCode,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Mã giảm giá không tồn tại", 404);
    }

    const dto = normalizeVoucherDto(voucher);
    if (Array.isArray(dto.applicableCategories) && dto.applicableCategories.length > 0) {
      const CategoryModel = mongoose.models.Category;
      if (CategoryModel) {
        const categories = await CategoryModel.find({
          _id: { $in: dto.applicableCategories },
        })
          .select("name")
          .lean();
        dto.categoryNames = categories.map((c) => c.name).filter(Boolean);
      }
    }

    const voucherId = voucher._id || voucher.id;
    const userVoucher = userId
      ? await voucherRepository.findOneUserVoucher({ userId, voucherId })
      : null;
    const walletStatus =
      userVoucher?.status === "CLAIMED" && Date.parse(dto.endAt) <= Date.now()
        ? "EXPIRED"
        : userVoucher?.status || null;
    const isSaved = Boolean(userVoucher);

    let eligible = true;
    let reason = null;
    const now = new Date();

    if (voucher.status !== "ACTIVE") {
      eligible = false;
      reason = "Mã giảm giá hiện đang tạm khóa";
    } else if (new Date(voucher.startDate) > now) {
      eligible = false;
      reason = "Chương trình ưu đãi chưa bắt đầu";
    } else if (new Date(voucher.endDate) <= now) {
      eligible = false;
      reason = "Mã giảm giá đã hết hạn sử dụng";
    } else if (walletStatus === "USED") {
      eligible = false;
      reason = "Bạn đã sử dụng mã giảm giá này";
    } else if (
      dto.usageLimit > 0 &&
      dto.usedCount >= dto.usageLimit
    ) {
      eligible = false;
      reason = "Mã giảm giá đã hết lượt sử dụng";
    } else if (walletStatus !== "CLAIMED" && dto.remainingUses <= 0) {
      eligible = false;
      reason = "Mã giảm giá đã hết lượt lưu";
    } else if (voucher.targetAudience && voucher.targetAudience !== "all") {
      if (!userId) {
        eligible = false;
        reason = "Vui lòng đăng nhập để kiểm tra điều kiện áp dụng mã này";
      } else if (voucher.targetAudience === "new") {
        const orderCount = await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } });
        if (orderCount > 0) {
          eligible = false;
          reason = "Mã giảm giá này chỉ dành cho khách hàng mới (chưa có đơn hàng)";
        }
      } else if (voucher.targetAudience === "member") {
        const orderCount = await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } });
        if (orderCount === 0) {
          eligible = false;
          reason = "Mã giảm giá này chỉ dành cho khách hàng đã từng đặt hàng";
        }
      } else if (voucher.targetAudience === "vip") {
        const orders = await Order.find({ user_id: userId, status: "delivered" }).select("total_price").lean();
        const totalSpend = orders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
        if (totalSpend < 5000000) {
          eligible = false;
          reason = "Mã giảm giá này chỉ áp dụng cho khách hàng VIP (tổng chi tiêu từ 5.000.000đ)";
        }
      }
    }

    if (eligible && userId) {
      const usageCount = await voucherRepository.countUsages({ userId, voucherId });
      if (usageCount >= dto.perUserLimit) {
        eligible = false;
        reason = `Bạn đã sử dụng hết ${dto.perUserLimit} lượt cho phép của mã này`;
      }
    }

    return {
      voucher: dto,
      eligible,
      reason,
      isSaved,
      walletStatus,
    };
  }

  /**
   * Public: Return up to 8 in-stock products eligible for the given voucher,
   * prioritized by best-selling, with server-computed priceAfterVoucher.
   */
  async getEligibleProducts(voucherId) {
    if (!voucherId || !mongoose.Types.ObjectId.isValid(voucherId)) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    const cacheKey = `voucher:eligible:${voucherId}`;
    const redis = getRedisConnection();
    if (redis && redis.status === "ready") {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch {
        // Fallback to DB if Redis read fails
      }
    }

    const voucher = await voucherRepository.findOne({
      _id: voucherId,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    const dto = normalizeVoucherDto(voucher);
    const nowMs = Date.now();
    const endMs = dto.endAt ? new Date(dto.endAt).getTime() : Infinity;

    if (!dto.active) {
      return { voucherId: String(dto._id), eligible: false, reason: "INACTIVE", products: [] };
    }
    if (Number.isFinite(endMs) && endMs <= nowMs) {
      return { voucherId: String(dto._id), eligible: false, reason: "EXPIRED", products: [] };
    }
    if (dto.usageLimit > 0 && dto.remainingUses <= 0) {
      return { voucherId: String(dto._id), eligible: false, reason: "EXHAUSTED", products: [] };
    }

    const productFilter = {
      is_active: true,
      stock: { $gt: 0 },
    };
    if (Array.isArray(voucher.applicableProducts) && voucher.applicableProducts.length > 0) {
      productFilter._id = { $in: voucher.applicableProducts };
    }
    if (Array.isArray(voucher.applicableCategories) && voucher.applicableCategories.length > 0) {
      productFilter.category_id = { $in: voucher.applicableCategories };
    }

    const rawProducts = await Product.find(productFilter)
      .sort({ soldCount: -1, sold: -1, createdAt: -1 })
      .limit(8)
      .populate("category_id", "name slug")
      .lean();

    if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
      return { voucherId: String(dto._id), eligible: false, reason: "NO_PRODUCTS", products: [] };
    }

    const products = rawProducts.map((p) => {
      const basePrice = Math.max(0, Number(p.new_price ?? p.old_price ?? 0));
      let voucherDiscount = 0;
      if (dto.type === "percent") {
        const rawDiscount = Math.round((basePrice * dto.value) / 100);
        voucherDiscount = dto.maxDiscount > 0 ? Math.min(rawDiscount, dto.maxDiscount) : rawDiscount;
      } else if (dto.type === "fixed") {
        voucherDiscount = Math.min(basePrice, dto.value);
      }
      const priceAfterVoucher = Math.max(0, basePrice - voucherDiscount);
      return {
        ...p,
        voucherDiscount,
        priceAfterVoucher,
      };
    });

    const payload = {
      voucherId: String(dto._id),
      eligible: true,
      reason: null,
      voucher: {
        _id: dto._id,
        code: dto.code,
        type: dto.type,
        value: dto.value,
        maxDiscount: dto.maxDiscount,
        minOrder: dto.minOrder,
      },
      products,
    };

    if (redis && redis.status === "ready") {
      try {
        await redis.set(cacheKey, JSON.stringify(payload), "EX", 60);
      } catch {
        // Ignore cache write error
      }
    }

    return payload;
  }

  /**
   * Core/Checkout: Validate voucher for application
   */
  async validateVoucher(userId, code, subtotal, items = [], shippingFee = 0, options = {}) {
    const { session = null, prefetched = null } = options;
    if (!code || typeof code !== "string" || !code.trim()) {
      throw new AppError("Mã giảm giá là bắt buộc", 400);
    }
    const uppercaseCode = code.trim().toUpperCase();

    // 1. Find the voucher
    const voucher =
      prefetched?.voucherDoc ||
      (await voucherRepository.findOne({
        code: uppercaseCode,
        isDeleted: false,
      }, { session }));
    if (!voucher) {
      throw new AppError("Mã giảm giá không tồn tại", 404);
    }

    // 2. Check general status and dates
    if (voucher.status !== "ACTIVE") {
      throw new AppError("Mã giảm giá đang tạm khóa", 400);
    }

    const now = new Date();
    if (new Date(voucher.startDate) > now) {
      throw new AppError("Chương trình giảm giá chưa bắt đầu", 400);
    }
    if (new Date(voucher.endDate) <= now) {
      throw new AppError("Mã giảm giá đã hết hạn", 400);
    }

    if (voucher.targetAudience && voucher.targetAudience !== "all") {
      if (!userId) {
        throw new AppError("Vui lòng đăng nhập để sử dụng mã giảm giá này", 400);
      }
      if (voucher.targetAudience === "new") {
        const orderCount = prefetched?.orderSummary
          ? prefetched.orderSummary.nonCancelledCount
          : await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } }).session(session);
        if (orderCount > 0) {
          throw new AppError("Mã giảm giá này chỉ dành riêng cho khách hàng mới (chưa có đơn hàng)", 400);
        }
      } else if (voucher.targetAudience === "member") {
        const orderCount = prefetched?.orderSummary
          ? prefetched.orderSummary.nonCancelledCount
          : await Order.countDocuments({ user_id: userId, status: { $ne: "cancelled" } }).session(session);
        if (orderCount === 0) {
          throw new AppError("Mã giảm giá này chỉ dành cho khách hàng đã từng đặt hàng", 400);
        }
      } else if (voucher.targetAudience === "vip") {
        const totalSpend = prefetched?.orderSummary
          ? prefetched.orderSummary.deliveredSpend
          : (await Order.find({ user_id: userId, status: "delivered" }).select("total_price").session(session).lean())
              .reduce((sum, o) => sum + Number(o.total_price || 0), 0);
        if (totalSpend < 5000000) {
          throw new AppError("Mã giảm giá này chỉ áp dụng cho khách hàng VIP (tổng chi tiêu từ 5.000.000đ)", 400);
        }
      }
    }

    // 3. Check global usage limits & perUserLimit / wallet status
    const voucherId = voucher._id || voucher.id;
    const userVoucher = userId
      ? prefetched?.userVoucherMap
        ? prefetched.userVoucherMap.get(String(voucherId)) || null
        : await voucherRepository.findOneUserVoucher(
            { userId, voucherId },
            { session }
          )
      : null;

    if (userVoucher?.status === "EXPIRED") {
      throw new AppError("Voucher của bạn đã hết hạn sử dụng", 400);
    }

    const totalQty = Number(voucher.totalQuantity) || 0;
    const usedQty = Number(voucher.usedQuantity) || 0;
    const remainingQty =
      voucher.remainingQuantity !== undefined && voucher.remainingQuantity !== null
        ? Number(voucher.remainingQuantity)
        : Math.max(0, totalQty - usedQty);
    const hasClaimedUnused = userVoucher?.status === "CLAIMED";

    if (usedQty >= totalQty || (!hasClaimedUnused && remainingQty <= 0)) {
      throw new AppError("Mã giảm giá đã hết lượt sử dụng", 400);
    }

    const perUserLimit = Math.max(1, Number(voucher.perUserLimit) || 1);
    if (userId) {
      const usageCount = prefetched?.usageCountMap
        ? (prefetched.usageCountMap.get(String(voucherId)) || 0)
        : await voucherRepository.countUsages(
            { userId, voucherId },
            { session }
          );
      const effectiveUsedByUser = Math.max(
        usageCount,
        userVoucher?.status === "USED" ? 1 : 0
      );
      if (effectiveUsedByUser >= perUserLimit) {
        throw new AppError(
          `Bạn đã sử dụng vượt quá số lượt cho phép (${perUserLimit} lần) của mã giảm giá này`,
          400
        );
      }
    }

    // 4. Calculate discount amount and check min value based on voucher type
    const currentSubtotal = Number(subtotal) || 0;
    let baseOrderAmount = currentSubtotal;
    if (!ALLOW_VOUCHER_ON_SALE && Array.isArray(items) && items.length > 0) {
      const eligibleItems = items.filter((it) => !it.campaign_id);
      baseOrderAmount = eligibleItems.reduce(
        (sum, it) => sum + Number(it.price || it.new_price || 0) * (it.quantity || 1),
        0
      );
    }
    let discountAmount = 0;
    const vType = voucher.voucherType || "order";

    if (vType === "product") {
      // Product-specific / Category-specific voucher
      if (!items || items.length === 0) {
        // Fallback: treat entire subtotal as applicable
        const baseAmount = currentSubtotal;
        if (baseAmount < voucher.minOrderValue) {
          throw new AppError(
            `Mã giảm giá này áp dụng cho các sản phẩm hợp lệ có tổng giá trị tối thiểu từ ${voucher.minOrderValue.toLocaleString("vi-VN")}đ`,
            400,
          );
        }
        if (voucher.discountType === "percentage") {
          discountAmount = Math.round(
            (voucher.discountValue / 100) * baseAmount,
          );
          if (voucher.maxDiscountAmount > 0) {
            discountAmount = Math.min(
              discountAmount,
              voucher.maxDiscountAmount,
            );
          }
        } else {
          discountAmount = voucher.discountValue;
        }
        discountAmount = Math.min(discountAmount, baseAmount);
      } else {
        // Fetch products to verify categories (reuse prefetched map when called from getBestForCart)
        const productIds = items
          .map((item) => item.product_id || item.productItem?.product_id)
          .filter(Boolean);
        let productMap = prefetched?.productMap;
        if (!productMap) {
          const dbProducts = await Product.find({
            _id: { $in: productIds },
          }).select("_id category_id").session(session).lean();
          productMap = new Map(
            dbProducts.map((p) => [p._id.toString(), p]),
          );
        }

        const appProducts = (voucher.applicableProducts || []).map((id) =>
          id.toString(),
        );
        const appCategories = (voucher.applicableCategories || []).map((id) =>
          id.toString(),
        );

        // Filter items that are applicable
        const applicableItems = items.filter((item) => {
          if (!ALLOW_VOUCHER_ON_SALE && item.campaign_id) return false;
          const prodId = (
            item.product_id || item.productItem?.product_id
          )?.toString();
          if (!prodId) return false;

          if (appProducts.includes(prodId)) return true;

          const prod = productMap.get(prodId);
          if (
            prod &&
            prod.category_id &&
            appCategories.includes(prod.category_id.toString())
          ) {
            return true;
          }
          return false;
        });

        if (applicableItems.length === 0) {
          throw new AppError(
            "Mã giảm giá không áp dụng cho bất kỳ sản phẩm nào trong giỏ hàng",
            400,
          );
        }

        const applicableSubtotal = applicableItems.reduce(
          (sum, item) =>
            sum +
            Number(item.new_price || item.price || 0) * (item.quantity || 1),
          0,
        );

        if (applicableSubtotal < voucher.minOrderValue) {
          throw new AppError(
            `Mã giảm giá này áp dụng cho các sản phẩm hợp lệ có tổng giá trị tối thiểu từ ${voucher.minOrderValue.toLocaleString("vi-VN")}đ`,
            400,
            { missingSubtotal: voucher.minOrderValue - applicableSubtotal },
          );
        }

        if (voucher.discountType === "percentage") {
          discountAmount = Math.round(
            (voucher.discountValue / 100) * applicableSubtotal,
          );
          if (voucher.maxDiscountAmount > 0) {
            discountAmount = Math.min(
              discountAmount,
              voucher.maxDiscountAmount,
            );
          }
        } else {
          discountAmount = voucher.discountValue;
        }
        discountAmount = Math.min(discountAmount, applicableSubtotal);
      }
    } else if (vType === "shipping") {
      // Shipping discount / free shipping voucher
      if (baseOrderAmount < voucher.minOrderValue) {
        throw new AppError(
          `Mã miễn phí vận chuyển áp dụng cho đơn hàng tối thiểu từ ${voucher.minOrderValue.toLocaleString("vi-VN")}đ`,
          400,
          { missingSubtotal: voucher.minOrderValue - baseOrderAmount },
        );
      }

      const activeShippingFee = Number(shippingFee) || 0;
      if (activeShippingFee <= 0) {
        discountAmount = 0;
      } else {
        if (voucher.discountType === "percentage") {
          discountAmount = Math.round(
            (voucher.discountValue / 100) * activeShippingFee,
          );
          if (voucher.maxDiscountAmount > 0) {
            discountAmount = Math.min(
              discountAmount,
              voucher.maxDiscountAmount,
            );
          }
        } else {
          discountAmount = voucher.discountValue;
        }
        discountAmount = Math.min(discountAmount, activeShippingFee);
      }
    } else {
      // Order / general voucher
      // Check eligible items for general voucher
      if (!ALLOW_VOUCHER_ON_SALE && Array.isArray(items) && items.length > 0) {
        const eligibleItems = items.filter((it) => !it.campaign_id);
        baseOrderAmount = eligibleItems.reduce(
          (sum, it) => sum + Number(it.price || it.new_price || 0) * (it.quantity || 1),
          0
        );
        if (baseOrderAmount <= 0) {
          throw new AppError("Mã giảm giá không áp dụng cho đơn hàng chỉ chứa sản phẩm đang sale", 400);
        }
      }
      if (baseOrderAmount < voucher.minOrderValue) {
        throw new AppError(
          `Mã giảm giá này áp dụng cho các sản phẩm hợp lệ có tổng giá trị tối thiểu từ ${voucher.minOrderValue.toLocaleString("vi-VN")}đ`,
          400,
          { missingSubtotal: voucher.minOrderValue - baseOrderAmount },
        );
      }

      if (voucher.discountType === "percentage") {
        discountAmount = Math.round(
          (voucher.discountValue / 100) * baseOrderAmount,
        );
        if (voucher.maxDiscountAmount > 0) {
          discountAmount = Math.min(discountAmount, voucher.maxDiscountAmount);
        }
      } else {
        discountAmount = voucher.discountValue;
      }
      discountAmount = Math.min(discountAmount, baseOrderAmount);
    }

    return {
      voucherId: voucher._id || voucher.id,
      code: voucher.code,
      name: voucher.name,
      title: voucher.name,
      type:
        vType === "shipping"
          ? "freeship"
          : voucher.discountType === "percentage"
            ? "percent"
            : "fixed",
      discountType: voucher.discountType,
      discountValue: voucher.discountValue,
      discountAmount,
      voucherType: vType,
      maxDiscountAmount: voucher.maxDiscountAmount || 0,
      minOrderValue: voucher.minOrderValue || 0,
      finalTotal: Math.max(0, currentSubtotal + (Number(shippingFee) || 0) - discountAmount),
    };
  }

  /**
   * Admin: Get statistics and chart data for the dashboard
   */
  async getAdminDashboardStats() {
    await this._seedVouchersIfEmpty();
    const now = new Date();

    const [
      totalVouchers,
      activeVouchers,
      expiredVouchers,
      soldOutVouchers,
      topVouchers,
    ] = await Promise.all([
      voucherRepository.countDocuments({ isDeleted: false }),
      voucherRepository.countDocuments({
        status: "ACTIVE",
        isDeleted: false,
        endDate: { $gte: now },
      }),
      voucherRepository.countDocuments({
        isDeleted: false,
        endDate: { $lt: now },
      }),
      voucherRepository.countDocuments({
        isDeleted: false,
        remainingQuantity: 0,
      }),
      voucherRepository.find({ isDeleted: false }, { usedQuantity: -1 }, 0, 5),
    ]);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const claimsAggregate = await voucherRepository.aggregateUserVouchers([
      {
        $match: {
          createdAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const usagesAggregate = await voucherRepository.aggregateUsage([
      {
        $match: {
          usedAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$usedAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const chartLabels = [];
    const claimsData = [];
    const usagesData = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      chartLabels.push(dateStr);

      const claimObj = claimsAggregate.find((c) => c._id === dateStr);
      claimsData.push(claimObj ? claimObj.count : 0);

      const usageObj = usagesAggregate.find((u) => u._id === dateStr);
      usagesData.push(usageObj ? usageObj.count : 0);
    }

    return {
      stats: {
        totalVouchers,
        activeVouchers,
        expiredVouchers,
        soldOutVouchers,
      },
      topVouchers: topVouchers.map((v) => ({
        code: v.code,
        name: v.name,
        usedQuantity: v.usedQuantity,
        totalQuantity: v.totalQuantity,
      })),
      charts: {
        labels: chartLabels,
        claims: claimsData,
        usages: usagesData,
      },
    };
  }

  // ==========================================
  // High-Level Domain Business Logic Methods
  // ==========================================

  async _consumeVoucherAtomically(userId, voucher, repoOptions = {}) {
    const perUserLimit = Math.max(1, Number(voucher.perUserLimit) || 1);

    if (userId) {
      const priorUses = await voucherRepository.countUsages(
        { userId, voucherId: voucher._id },
        repoOptions
      );
      if (priorUses >= perUserLimit) {
        throw new AppError(
          `Bạn đã sử dụng vượt quá số lượt cho phép (${perUserLimit} lần) của mã giảm giá này`,
          400
        );
      }
    }

    // Try consuming a pre-claimed wallet voucher first (remainingQuantity was already reserved at claim time)
    let consumedClaimedWallet = null;
    if (userId) {
      const nextUsedCount =
        (await voucherRepository.countUsages({ userId, voucherId: voucher._id }, repoOptions)) + 1;
      const nextStatus = nextUsedCount >= perUserLimit ? "USED" : "CLAIMED";
      consumedClaimedWallet = await voucherRepository.findOneAndUpdateUserVoucher(
        { userId, voucherId: voucher._id, status: "CLAIMED" },
        {
          $set:
            nextStatus === "USED"
              ? { status: "USED", usedAt: new Date() }
              : { status: "CLAIMED" },
        },
        { ...repoOptions, new: true }
      );
    }

    if (consumedClaimedWallet) {
      const voucherUpdate = await voucherRepository.findOneAndUpdate(
        {
          _id: voucher._id,
          isDeleted: false,
          $expr: { $lt: ["$usedQuantity", "$totalQuantity"] },
        },
        { $inc: { usedQuantity: 1 } },
        { ...repoOptions, new: true }
      );
      if (!voucherUpdate) {
        throw new AppError("Không thể áp dụng voucher này (đã hết lượt sử dụng)", 400);
      }
      return voucherUpdate;
    }

    // Direct code application without pre-claimed wallet slot: decrement remainingQuantity & increment usedQuantity atomically
    const voucherUpdate = await voucherRepository.findOneAndUpdate(
      {
        _id: voucher._id,
        isDeleted: false,
        remainingQuantity: { $gt: 0 },
        $expr: { $lt: ["$usedQuantity", "$totalQuantity"] },
      },
      { $inc: { usedQuantity: 1, remainingQuantity: -1 } },
      { ...repoOptions, new: true }
    );

    if (!voucherUpdate) {
      throw new AppError("Không thể áp dụng voucher này (đã hết lượt sử dụng)", 400);
    }

    return voucherUpdate;
  }

  /**
   * Apply a voucher to an order (increment used count, mark UserVoucher as USED, create VoucherUsage)
   */
  async applyVoucher(
    userId,
    voucherCode,
    orderId,
    discountAmount,
    options = {},
  ) {
    const uppercaseCode = voucherCode.toUpperCase();
    const voucher = await voucherRepository.findOne(
      {
        code: uppercaseCode,
        isDeleted: false,
      },
      options
    );
    if (!voucher) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    const voucherUpdate = await this._consumeVoucherAtomically(userId, voucher, options);

    await voucherRepository.createUsage(
      {
        userId: userId || null,
        voucherId: voucher._id,
        orderId,
        discountAmount,
        usedAt: new Date(),
      },
      options,
    );

    await voucherRepository.createHistory(
      {
        voucherId: voucher._id,
        action: "USE",
        userId: userId || null,
        details: { orderId, discountAmount },
      },
      options,
    );

    void this._invalidateCache();
    return voucherUpdate;
  }

  /**
   * Apply a voucher with a temporary placeholder orderId (for transactional checkout flow)
   */
  async applyVoucherWithPlaceholder(
    userId,
    voucherCode,
    discountAmount,
    options = {},
  ) {
    const { placeholderOrderId: providedPlaceholderId, ...repoOptions } = options;
    const uppercaseCode = voucherCode.toUpperCase();
    const voucher = await voucherRepository.findOne({
      code: uppercaseCode,
      isDeleted: false,
    }, repoOptions);
    if (!voucher) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    const voucherUpdate = await this._consumeVoucherAtomically(userId, voucher, repoOptions);

    const placeholderOrderId = providedPlaceholderId || new mongoose.Types.ObjectId();

    await voucherRepository.createUsage(
      {
        userId: userId || null,
        voucherId: voucher._id,
        orderId: placeholderOrderId,
        discountAmount,
        usedAt: new Date(),
      },
      repoOptions,
    );

    await voucherRepository.createHistory(
      {
        voucherId: voucher._id,
        action: "USE",
        userId: userId || null,
        details: {
          note: "Apply voucher with placeholder orderId",
          placeholderOrderId,
          discountAmount,
        },
      },
      repoOptions,
    );

    void this._invalidateCache();
    return voucherUpdate;
  }

  /**
   * Link the temporary placeholder orderId in VoucherUsage to the actual order ID
   */
  async linkVoucherUsageToOrder(userId, voucherId, orderId, options = {}) {
    const { placeholderOrderId, ...repoOptions } = options;
    const normalizedUser = userId || null;
    const filter = placeholderOrderId
      ? { userId: normalizedUser, voucherId, orderId: placeholderOrderId }
      : { userId: normalizedUser, voucherId, orderId: { $ne: orderId } };
    const updatedUsage = await voucherRepository.findOneAndUpdateUsage(
      filter,
      { $set: { orderId } },
      repoOptions,
    );
    return updatedUsage;
  }

  /**
   * Apply voucher without creating the usage record (for non-transactional checkout flow)
   */
  async applyVoucherNoUsage(userId, voucherCode, options = {}) {
    const uppercaseCode = voucherCode.toUpperCase();
    const voucher = await voucherRepository.findOne({
      code: uppercaseCode,
      isDeleted: false,
    });
    if (!voucher) {
      throw new AppError("Voucher không tồn tại", 404);
    }

    await this._consumeVoucherAtomically(userId, voucher, options);
    void this._invalidateCache();
    return voucher._id;
  }

  /**
   * Create a voucher usage record (for non-transactional checkout flow)
   */
  async createVoucherUsage(
    userId,
    voucherId,
    orderId,
    discountAmount,
    options = {},
  ) {
    return await voucherRepository.createUsage(
      {
        userId: userId || null,
        voucherId,
        orderId,
        discountAmount,
        usedAt: new Date(),
      },
      options,
    );
  }

  /**
   * Rollback voucher usage if order creation fails or is cancelled
   */
  async rollbackVoucherUsage(userId, voucherCode, orderId, options = {}) {
    const uppercaseCode = voucherCode.toUpperCase();
    const voucher = await voucherRepository.findOne({
      code: uppercaseCode,
      isDeleted: false,
    });
    if (!voucher) return;

    // 1. Decrement usedQuantity of the Voucher
    await voucherRepository.updateOne(
      { _id: voucher._id },
      { $inc: { usedQuantity: -1 } },
      options,
    );

    // 2. Reset UserVoucher status back to CLAIMED
    await voucherRepository.updateUserVoucher(
      { userId, voucherId: voucher._id, status: "USED" },
      { $set: { status: "CLAIMED" }, $unset: { usedAt: "" } },
      options,
    );

    // 3. Delete VoucherUsage record
    await voucherRepository.deleteOneUsage(
      { userId, voucherId: voucher._id, orderId },
      options,
    );

    // 4. Log to history
    await voucherRepository.createHistory(
      {
        voucherId: voucher._id,
        action: "UPDATE",
        userId,
        details: {
          note: "Rollback voucher usage due to order failure/cancellation",
          orderId,
        },
      },
      options,
    );
  }

  /**
   * Expire vouchers whose endDate has passed
   */
  async expireVoucher() {
    const now = new Date();

    // 1. Batch find & deactivate expired ACTIVE vouchers (unbounded, lean)
    const expiredVouchers = await Voucher.find({
      status: "ACTIVE",
      isDeleted: false,
      endDate: { $lt: now },
    })
      .select("_id")
      .lean();

    if (expiredVouchers.length > 0) {
      const expiredIds = expiredVouchers.map((v) => v._id);

      await Voucher.updateMany(
        { _id: { $in: expiredIds } },
        { $set: { status: "INACTIVE" } },
      );

      const historyLogs = expiredIds.map((id) => ({
        voucherId: id,
        action: "EXPIRED",
        userId: null,
        details: {
          message: "Voucher tự động hết hạn do hệ thống quét định kỳ.",
        },
      }));
      await voucherRepository.createHistory(historyLogs);
      console.log(
        `✅ [Cron/Service] Đã chuyển trạng thái ${expiredVouchers.length} voucher hết hạn thành INACTIVE.`,
      );
    }

    // 2. Bulk expire CLAIMED UserVouchers whose voucher is missing/deleted/expired (O(1) set update)
    const claimedVoucherIds = await UserVoucher.distinct("voucherId", { status: "CLAIMED" });
    let expiredUserVoucherCount = 0;

    if (claimedVoucherIds.length > 0) {
      const validVouchers = await Voucher.find({
        _id: { $in: claimedVoucherIds.filter(Boolean) },
        isDeleted: false,
        endDate: { $gte: now },
      })
        .select("_id")
        .lean();
      const validIds = validVouchers.map((v) => v._id);

      const updateRes = await UserVoucher.updateMany(
        {
          status: "CLAIMED",
          voucherId: { $nin: validIds },
        },
        { $set: { status: "EXPIRED" } },
      );
      expiredUserVoucherCount = Number(updateRes?.modifiedCount || 0);
    }

    if (expiredUserVoucherCount > 0) {
      console.log(
        `✅ [Cron/Service] Đã chuyển trạng thái ${expiredUserVoucherCount} ví voucher của user sang EXPIRED.`,
      );
    }
  }
}

export default new VoucherService();
