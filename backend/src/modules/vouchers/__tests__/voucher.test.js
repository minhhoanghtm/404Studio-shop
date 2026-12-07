import express from "express";
import request from "supertest";
import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
  insertMany: jest.fn(),
  findOneAndUpdate: jest.fn(),
  updateOne: jest.fn(),
  findUserVouchers: jest.fn(),
  findUserWallet: jest.fn(),
  findOneUserVoucher: jest.fn(),
  createUserVoucher: jest.fn(),
  insertManyUserVouchers: jest.fn(),
  findOneAndUpdateUserVoucher: jest.fn(),
  updateUserVoucher: jest.fn(),
  countUserVouchers: jest.fn(),
  createUsage: jest.fn(),
  findOneAndUpdateUsage: jest.fn(),
  findUsages: jest.fn(),
  countUsages: jest.fn(),
  deleteOneUsage: jest.fn(),
  createHistory: jest.fn(),
  save: jest.fn(),
  aggregateUserVouchers: jest.fn(),
  aggregateUsage: jest.fn(),
};

const redisStore = new Map();
const mockRedis = {
  status: "offline",
  get: jest.fn(async (key) => redisStore.get(key) ?? null),
  set: jest.fn(async (key, val) => {
    redisStore.set(key, val);
    return "OK";
  }),
  del: jest.fn(async (...keys) => {
    keys.forEach((k) => redisStore.delete(k));
    return keys.length;
  }),
  incr: jest.fn(),
  expire: jest.fn(),
};

const authState = {
  authenticated: true,
  userId: new mongoose.Types.ObjectId().toString(),
  role: "customer",
  permissions: [],
};

jest.unstable_mockModule("../voucher.repository.js", () => ({
  default: mockRepo,
}));

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  default: () => mockRedis,
  getRedisConnection: () => mockRedis,
  closeRedisConnection: jest.fn(async () => {}),
}));

jest.unstable_mockModule("../../../common/utils/featureFlags.js", () => ({
  isFeatureEnabled: jest.fn(async () => true),
}));

jest.unstable_mockModule("../../../middlewares/auth.middleware.js", () => ({
  protectedRoute: (req, res, next) => {
    if (!authState.authenticated) {
      return res.status(401).json({ success: false, message: "Vui lòng đăng nhập" });
    }
    req.user = { userId: authState.userId, role: authState.role };
    return next();
  },
  optionalProtectedRoute: (req, _res, next) => {
    req.user = authState.authenticated
      ? { userId: authState.userId, role: authState.role }
      : null;
    return next();
  },
  adminOnly: (req, res, next) => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ success: false, message: "Yêu cầu quyền admin" });
    }
    return next();
  },
  noAdmin: (req, res, next) => {
    if (req.user?.role === "admin") {
      return res.status(403).json({ success: false, message: "Admin không được phép" });
    }
    return next();
  },
}));

jest.unstable_mockModule("../../../middlewares/rbac.middleware.js", () => ({
  authenticate: (req, res, next) => {
    if (!authState.authenticated) {
      return res.status(401).json({ success: false, message: "Vui lòng đăng nhập" });
    }
    req.user = {
      userId: authState.userId,
      role: authState.role,
      permissions: authState.permissions,
    };
    return next();
  },
  authorize: (perm) => (req, res, next) => {
    if (req.user?.role === "admin" || req.user?.permissions?.includes(perm)) {
      return next();
    }
    return res.status(403).json({ success: false, message: "Không đủ quyền hạn" });
  },
}));

const { resetValidateRateLimitStore } = await import(
  "../../../middlewares/rateLimit.middleware.js"
);
const { default: voucherRouter } = await import("../voucher.route.js");
const { default: voucherService } = await import("../voucher.service.js");
const { errorHandler } = await import("../../../middlewares/error.middleware.js");

const app = express();
app.use(express.json());
app.use("/api/vouchers", voucherRouter);
app.use(errorHandler);

function makeVoucher(overrides = {}) {
  const now = Date.now();
  return {
    _id: new mongoose.Types.ObjectId(),
    code: "ATELIER10",
    name: "Ưu đãi bộ sưu tập mới",
    description: "Giảm 10% tối đa 200.000đ cho đơn từ 1.000.000đ",
    voucherType: "order",
    discountType: "percentage",
    discountValue: 10,
    maxDiscountAmount: 200000,
    minOrderValue: 1000000,
    totalQuantity: 100,
    claimedQuantity: 0,
    usedQuantity: 0,
    remainingQuantity: 8,
    perUserLimit: 1,
    isPublic: true,
    startDate: new Date(now - 3600_000),
    endDate: new Date(now + 24 * 3600_000),
    status: "ACTIVE",
    isDeleted: false,
    targetAudience: "all",
    ...overrides,
  };
}

describe("Voucher System — Public Feed, Validation Edge Cases, Rate Limit & Admin RBAC", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redisStore.clear();
    mockRedis.status = "offline";
    resetValidateRateLimitStore();
    authState.authenticated = true;
    authState.userId = new mongoose.Types.ObjectId().toString();
    authState.role = "customer";
    authState.permissions = [];
    mockRepo.findOneUserVoucher.mockResolvedValue(null);
    mockRepo.countUsages.mockResolvedValue(0);
  });

  describe("GET /api/vouchers/public", () => {
    it("returns at most 4 public, active, valid vouchers with normalized fields and caches in Redis", async () => {
      mockRedis.status = "ready";
      const sampleDocs = [
        makeVoucher({ code: "ATELIER10", discountType: "percentage", discountValue: 10 }),
        makeVoucher({ code: "BESPOKE150K", discountType: "fixed", discountValue: 150000 }),
        makeVoucher({
          code: "FREESHIPATELIER",
          voucherType: "shipping",
          discountType: "fixed",
          discountValue: 30000,
          minOrderValue: 300000,
        }),
        makeVoucher({ code: "FLASH24H", discountType: "percentage", discountValue: 15 }),
        makeVoucher({ code: "FIFTH_EXTRA", discountType: "fixed", discountValue: 50000 }),
      ];
      mockRepo.find.mockResolvedValueOnce(sampleDocs.slice(0, 4));

      const res = await request(app).get("/api/vouchers/public");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(4);
      expect(res.body.data[0]).toMatchObject({
        code: "ATELIER10",
        title: "Ưu đãi bộ sưu tập mới",
        type: "percent",
        value: 10,
        maxDiscount: 200000,
        minOrder: 1000000,
        isPublic: true,
        active: true,
      });
      expect(res.body.data[2].type).toBe("freeship");
      expect(mockRedis.set).toHaveBeenCalledWith(
        "vouchers:public:home",
        expect.any(String),
        "EX",
        45
      );
    });

    it("filters out vouchers that expired while still inside short Redis cache window", async () => {
      mockRedis.status = "ready";
      const expiredCached = makeVoucher({
        code: "JUST_EXPIRED",
        endDate: new Date(Date.now() - 1000).toISOString(),
        remainingUses: 5,
      });
      const validCached = makeVoucher({
        code: "STILL_VALID",
        endDate: new Date(Date.now() + 3600_000).toISOString(),
        remainingUses: 5,
      });
      redisStore.set("vouchers:public:home", JSON.stringify([expiredCached, validCached]));

      const res = await request(app).get("/api/vouchers/public");
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].code).toBe("STILL_VALID");
    });
  });

  describe("POST /api/vouchers/validate — Discount Calculation & Edge Cases", () => {
    it("calculates percent (capped by maxDiscount), fixed, and freeship discounts accurately on server", async () => {
      // 1. Percent capped at maxDiscount (10% of 3.500.000 = 350.000 -> capped at 200.000)
      mockRepo.findOne.mockResolvedValueOnce(makeVoucher());
      const pctRes = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "atelier10", subtotal: 3500000 });
      expect(pctRes.status).toBe(200);
      expect(pctRes.body.data.discountAmount).toBe(200000);
      expect(pctRes.body.data.type).toBe("percent");

      // 2. Fixed 150.000đ
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "BESPOKE150K",
          discountType: "fixed",
          discountValue: 150000,
          maxDiscountAmount: 0,
          minOrderValue: 1200000,
        })
      );
      const fixedRes = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "BESPOKE150K", subtotal: 1850000 });
      expect(fixedRes.status).toBe(200);
      expect(fixedRes.body.data.discountAmount).toBe(150000);

      // 3. Freeship 30.000đ on order < 1.000.000đ (shippingFee = 30.000đ)
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "FREESHIPATELIER",
          voucherType: "shipping",
          discountType: "fixed",
          discountValue: 30000,
          minOrderValue: 300000,
        })
      );
      const shipRes = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "FREESHIPATELIER", subtotal: 790000 });
      expect(shipRes.status).toBe(200);
      expect(shipRes.body.data.discountAmount).toBe(30000);
      expect(shipRes.body.data.type).toBe("freeship");
    });

    it("rejects non-existent voucher code with 404 (mã không tồn tại)", async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);

      const res = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "DOES_NOT_EXIST", subtotal: 2000000 });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/không tồn tại/i);
    });

    it("rejects expired voucher with 400 (voucher hết hạn)", async () => {
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "EXPIRED20",
          startDate: new Date(Date.now() - 7 * 86400_000),
          endDate: new Date(Date.now() - 60_000),
        })
      );

      const res = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "EXPIRED20", subtotal: 2000000 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/hết hạn/i);
    });

    it("rejects exhausted voucher when usageLimit / remainingQuantity is 0 (hết lượt)", async () => {
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "SOLDOUT10",
          totalQuantity: 20,
          usedQuantity: 20,
          remainingQuantity: 0,
        })
      );

      const res = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "SOLDOUT10", subtotal: 2000000 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/hết lượt/i);
    });

    it("rejects order below minOrder threshold with 400 (chưa đủ điều kiện tối thiểu)", async () => {
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "MIN1M",
          minOrderValue: 1000000,
        })
      );

      const res = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "MIN1M", subtotal: 650000 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/tối thiểu/i);
    });

    it("rejects when user has already reached perUserLimit (vượt perUserLimit)", async () => {
      mockRepo.findOne.mockResolvedValueOnce(
        makeVoucher({
          code: "VIP2TIMES",
          perUserLimit: 2,
          totalQuantity: 50,
          usedQuantity: 2,
          remainingQuantity: 48,
        })
      );
      mockRepo.countUsages.mockResolvedValueOnce(2);

      const res = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "VIP2TIMES", subtotal: 2000000 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/vượt quá số lượt/i);
    });

    it("rate limits brute-force voucher enumeration after 15 attempts per minute with 429", async () => {
      mockRepo.findOne.mockResolvedValue(null);

      for (let i = 0; i < 15; i += 1) {
        const attempt = await request(app)
          .post("/api/vouchers/validate")
          .send({ code: `GUESS_${i}`, subtotal: 1000000 });
        expect(attempt.status).toBe(404);
      }

      const blocked = await request(app)
        .post("/api/vouchers/validate")
        .send({ code: "GUESS_16", subtotal: 1000000 });

      expect(blocked.status).toBe(429);
      expect(blocked.body.success).toBe(false);
    });
  });

  describe("Admin RBAC & Order Atomic Consumption", () => {
    it("blocks unauthorized users from creating vouchers and allows coupon:manage admins", async () => {
      authState.role = "customer";
      authState.permissions = [];

      const forbidden = await request(app).post("/api/vouchers/admin").send({
        code: "NEWCODE10",
        title: "Ưu đãi mới",
        type: "percent",
        value: 10,
        usageLimit: 50,
        startAt: new Date(Date.now() - 1000).toISOString(),
        endAt: new Date(Date.now() + 86400_000).toISOString(),
      });
      expect(forbidden.status).toBe(403);

      authState.role = "admin";
      authState.permissions = ["coupon:manage"];
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.create.mockImplementationOnce(async (doc) => ({
        _id: new mongoose.Types.ObjectId(),
        ...doc,
      }));
      mockRepo.createHistory.mockResolvedValueOnce({});

      const created = await request(app).post("/api/vouchers/admin").send({
        code: "newcode10",
        title: "Ưu đãi mới",
        type: "percent",
        value: 10,
        maxDiscount: 200000,
        minOrder: 1000000,
        usageLimit: 50,
        perUserLimit: 2,
        isPublic: true,
        startAt: new Date(Date.now() - 1000).toISOString(),
        endAt: new Date(Date.now() + 86400_000).toISOString(),
      });

      expect(created.status).toBe(201);
      expect(created.body.data.code).toBe("NEWCODE10");
      expect(created.body.data.perUserLimit).toBe(2);
      expect(created.body.data.isPublic).toBe(true);
    });

    it("enforces perUserLimit and atomic remainingQuantity decrement during server order consumption", async () => {
      const voucher = makeVoucher({
        code: "DIRECT10",
        perUserLimit: 1,
        totalQuantity: 10,
        usedQuantity: 0,
        remainingQuantity: 10,
      });

      mockRepo.findOne.mockResolvedValueOnce(voucher);
      mockRepo.countUsages.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
      mockRepo.findOneAndUpdateUserVoucher.mockResolvedValueOnce(null);
      mockRepo.findOneAndUpdate.mockResolvedValueOnce({
        ...voucher,
        usedQuantity: 1,
        remainingQuantity: 9,
      });
      mockRepo.createUsage.mockResolvedValueOnce({});
      mockRepo.createHistory.mockResolvedValueOnce({});

      const updated = await voucherService.applyVoucherWithPlaceholder(
        authState.userId,
        "DIRECT10",
        150000
      );
      expect(updated.usedQuantity).toBe(1);
      expect(updated.remainingQuantity).toBe(9);
      expect(mockRepo.findOneAndUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          _id: voucher._id,
          remainingQuantity: { $gt: 0 },
        }),
        { $inc: { usedQuantity: 1, remainingQuantity: -1 } },
        expect.any(Object)
      );
    });
  });

  describe("GET /api/vouchers/check & GET /api/vouchers/wallet", () => {
    it("returns normalized voucher and eligibility when code is valid", async () => {
      const voucher = makeVoucher({ code: "ATELIER15", discountType: "percentage", discountValue: 15 });
      mockRepo.findOne.mockResolvedValueOnce(voucher);
      mockRepo.findOneUserVoucher.mockResolvedValueOnce(null);
      mockRepo.countUsages.mockResolvedValueOnce(0);

      const res = await request(app).get("/api/vouchers/check?code=atelier15");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.eligible).toBe(true);
      expect(res.body.data.voucher.code).toBe("ATELIER15");
      expect(res.body.data.isSaved).toBe(false);
    });

    it("returns 200 with eligible=false and reason when voucher is expired", async () => {
      const expiredVoucher = makeVoucher({
        code: "OLDVOUCHER",
        endDate: new Date(Date.now() - 86400_000),
      });
      mockRepo.findOne.mockResolvedValueOnce(expiredVoucher);
      mockRepo.findOneUserVoucher.mockResolvedValueOnce(null);

      const res = await request(app).get("/api/vouchers/check?code=OLDVOUCHER");

      expect(res.status).toBe(200);
      expect(res.body.data.eligible).toBe(false);
      expect(res.body.data.reason).toMatch(/hết hạn/i);
    });

    it("returns 404 when voucher code does not exist", async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);

      const res = await request(app).get("/api/vouchers/check?code=KHONGTONTAI");

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it("returns empty wallet array without inserting mock vouchers", async () => {
      mockRepo.findUserWallet.mockResolvedValueOnce([]);

      const res = await request(app).get("/api/vouchers/wallet");

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(mockRepo.insertManyUserVouchers).not.toHaveBeenCalled();
    });
  });
});
