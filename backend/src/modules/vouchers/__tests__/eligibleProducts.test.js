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

const mockProductQuery = {
  sort: jest.fn(),
  limit: jest.fn(),
  populate: jest.fn(),
  lean: jest.fn(),
};
mockProductQuery.sort.mockReturnValue(mockProductQuery);
mockProductQuery.limit.mockReturnValue(mockProductQuery);
mockProductQuery.populate.mockReturnValue(mockProductQuery);

const mockProductFind = jest.fn(() => mockProductQuery);

const redisStore = new Map();
const mockRedis = {
  status: "ready",
  get: jest.fn(async (key) => redisStore.get(key) ?? null),
  set: jest.fn(async (key, val) => {
    redisStore.set(key, val);
    return "OK";
  }),
  del: jest.fn(async (...keys) => {
    keys.forEach((k) => redisStore.delete(k));
    return keys.length;
  }),
};

jest.unstable_mockModule("../voucher.repository.js", () => ({
  default: mockRepo,
}));

jest.unstable_mockModule("../../products/product.model.js", () => ({
  default: { find: mockProductFind },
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
  protectedRoute: (_req, _res, next) => next(),
  optionalProtectedRoute: (_req, _res, next) => next(),
  noAdmin: (_req, _res, next) => next(),
}));

jest.unstable_mockModule("../../../middlewares/rbac.middleware.js", () => ({
  authenticate: (_req, _res, next) => next(),
  authorize: () => (_req, _res, next) => next(),
}));

const { default: voucherRouter } = await import("../voucher.route.js");
const errorHandler = (await import("../../../middlewares/error.middleware.js")).default;

const app = express();
app.use(express.json());
app.use("/api/vouchers", voucherRouter);
app.use(errorHandler);

const makeVoucher = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  code: "ATELIER10",
  name: "Ưu đãi 10%",
  voucherType: "discount",
  discountType: "percentage",
  discountValue: 10,
  maxDiscountAmount: 150000,
  minOrderValue: 0,
  totalQuantity: 100,
  usedQuantity: 10,
  remainingQuantity: 90,
  status: "ACTIVE",
  startDate: new Date(Date.now() - 86400000),
  endDate: new Date(Date.now() + 86400000 * 7),
  applicableProducts: [],
  applicableCategories: [],
  isDeleted: false,
  ...overrides,
});

describe("GET /api/vouchers/:id/eligible-products", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redisStore.clear();
  });

  test("returns up to 8 best-selling eligible products with server-computed priceAfterVoucher", async () => {
    const voucher = makeVoucher();
    const catId = new mongoose.Types.ObjectId();
    voucher.applicableCategories = [catId];
    mockRepo.findOne.mockResolvedValue(voucher);
    mockProductQuery.lean.mockResolvedValue([
      { _id: new mongoose.Types.ObjectId(), name: "Áo Blazer Lụa", slug: "ao-blazer-lua", new_price: 2000000, old_price: 2500000, stock: 5, soldCount: 20 },
      { _id: new mongoose.Types.ObjectId(), name: "Váy Midi Tơ Tằm", slug: "vay-midi", new_price: 1000000, old_price: 1000000, stock: 3, soldCount: 12 },
    ]);

    const res = await request(app).get(`/api/vouchers/${voucher._id}/eligible-products`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.eligible).toBe(true);
    expect(res.body.data.products).toHaveLength(2);
    // 10% of 2,000,000 = 200,000 capped at maxDiscountAmount 150,000
    expect(res.body.data.products[0].voucherDiscount).toBe(150000);
    expect(res.body.data.products[0].priceAfterVoucher).toBe(1850000);
    // 10% of 1,000,000 = 100,000 (below cap)
    expect(res.body.data.products[1].voucherDiscount).toBe(100000);
    expect(res.body.data.products[1].priceAfterVoucher).toBe(900000);

    expect(mockProductFind).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: true, stock: { $gt: 0 }, category_id: { $in: [catId] } })
    );
    expect(mockProductQuery.limit).toHaveBeenCalledWith(8);
    expect(mockRedis.set).toHaveBeenCalledTimes(1);
  });

  test("returns empty products with reason EXPIRED when voucher is expired", async () => {
    const voucher = makeVoucher({ endDate: new Date(Date.now() - 3600000) });
    mockRepo.findOne.mockResolvedValue(voucher);

    const res = await request(app).get(`/api/vouchers/${voucher._id}/eligible-products`);

    expect(res.status).toBe(200);
    expect(res.body.data.eligible).toBe(false);
    expect(res.body.data.reason).toBe("EXPIRED");
    expect(res.body.data.products).toEqual([]);
    expect(mockProductFind).not.toHaveBeenCalled();
  });

  test("returns empty products with reason EXHAUSTED when voucher has no remaining uses", async () => {
    const voucher = makeVoucher({ totalQuantity: 50, usedQuantity: 50, remainingQuantity: 0 });
    mockRepo.findOne.mockResolvedValue(voucher);

    const res = await request(app).get(`/api/vouchers/${voucher._id}/eligible-products`);

    expect(res.status).toBe(200);
    expect(res.body.data.eligible).toBe(false);
    expect(res.body.data.reason).toBe("EXHAUSTED");
    expect(res.body.data.products).toEqual([]);
    expect(mockProductFind).not.toHaveBeenCalled();
  });

  test("returns empty products with reason NO_PRODUCTS when no in-stock products match", async () => {
    const voucher = makeVoucher();
    mockRepo.findOne.mockResolvedValue(voucher);
    mockProductQuery.lean.mockResolvedValue([]);

    const res = await request(app).get(`/api/vouchers/${voucher._id}/eligible-products`);

    expect(res.status).toBe(200);
    expect(res.body.data.eligible).toBe(false);
    expect(res.body.data.reason).toBe("NO_PRODUCTS");
    expect(res.body.data.products).toEqual([]);
  });

  test("returns 404 when voucher does not exist", async () => {
    const missingId = new mongoose.Types.ObjectId();
    mockRepo.findOne.mockResolvedValue(null);

    const res = await request(app).get(`/api/vouchers/${missingId}/eligible-products`);
    expect(res.status).toBe(404);
  });
});
