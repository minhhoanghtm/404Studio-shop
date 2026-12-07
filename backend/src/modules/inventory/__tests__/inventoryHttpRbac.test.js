import { jest, describe, test, expect, beforeEach, afterEach } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

jest.unstable_mockModule("../../auth/auth.redis.service.js", () => ({
  whitelistAccess: jest.fn(async () => {}),
  isAccessValid: jest.fn(async () => true),
  storeRefreshSession: jest.fn(async () => {}),
  getRefreshSession: jest.fn(async () => null),
  blacklistToken: jest.fn(async () => {}),
  purgeUserTokens: jest.fn(async () => {}),
}));

const { default: app } = await import("../../../app.js");
const { default: User } = await import("../../users/user.model.js");
const { default: Role } = await import("../../roles/role.model.js");
const { default: StockReceipt } = await import("../stockReceipt.model.js");
const { default: StockReceiptItem } = await import("../stockReceiptItem.model.js");
const { default: Supplier } = await import("../supplier.model.js");
const { default: RbacAuditLog } = await import("../../roles/auditLog.model.js");
const { Product, ProductVariant } = await import("../../products/product.model.js");
const { DEFAULT_ROLE_PERMISSIONS, SYSTEM_ROLES } = await import("../../roles/role.constant.js");
const { invalidateRoleCache } = await import("../../../middlewares/rbac.middleware.js");

function signAccessToken(userId, role = "admin") {
  const secret = process.env.ACCESS_TOKEN_SECRET || "dev_access_token_secret_minimum_32_characters_123456";
  return jwt.sign({ userId: String(userId), role, jti: `jti-${userId}` }, secret, { expiresIn: "15m" });
}

describe("HTTP RBAC & Feature Flag Tests for /api/admin/inventory/*", () => {
  let prevFlag;
  let prevUri;

  beforeEach(() => {
    jest.restoreAllMocks();
    invalidateRoleCache();
    prevFlag = process.env.FEATURE_STOCK_RECEIPTS;
    prevUri = process.env.MONGO_CONNECTIONSTRING;
    process.env.ACCESS_TOKEN_SECRET =
      process.env.ACCESS_TOKEN_SECRET || "dev_access_token_secret_minimum_32_characters_123456";
    const qaMongoHost = process.env.MONGO_HOST || "127.0.0.1";
    const qaMongoPort = process.env.MONGO_PORT ?? String(27000 + 18);
    process.env.MONGO_CONNECTIONSTRING = `mongodb://${qaMongoHost}:${qaMongoPort}/atelier_verite_qa`;
  });

  afterEach(() => {
    if (prevFlag === undefined) delete process.env.FEATURE_STOCK_RECEIPTS;
    else process.env.FEATURE_STOCK_RECEIPTS = prevFlag;
    if (prevUri === undefined) delete process.env.MONGO_CONNECTIONSTRING;
    else process.env.MONGO_CONNECTIONSTRING = prevUri;
  });

  function mockAuthUser({ userId, role, permissions, permissionOverrides }) {
    jest.spyOn(User, "findById").mockReturnValue({
      select: async () => ({
        _id: userId,
        email: `${role}@local.test`,
        role,
        status: "active",
        permissionOverrides: permissionOverrides || { allow: [], deny: [] },
      }),
    });
    jest.spyOn(Role, "findOne").mockReturnValue({
      select: () => ({
        lean: async () => ({
          name: role,
          permissions: permissions || DEFAULT_ROLE_PERMISSIONS[role] || [],
        }),
      }),
    });
  }

  test("Unauthenticated request returns 401", async () => {
    const res = await request(app).get("/api/admin/inventory/config");
    expect(res.status).toBe(401);
  });

  test("When FEATURE_STOCK_RECEIPTS is off: /config returns enabled=false (200) and /stock-receipts returns 404", async () => {
    delete process.env.FEATURE_STOCK_RECEIPTS;
    const uid = new mongoose.Types.ObjectId();
    mockAuthUser({ userId: uid, role: SYSTEM_ROLES.ADMIN });
    const token = signAccessToken(uid, SYSTEM_ROLES.ADMIN);

    const cfg = await request(app)
      .get("/api/admin/inventory/config")
      .set("Authorization", `Bearer ${token}`);
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.enabled).toBe(false);
    expect(cfg.body.data).toHaveProperty("remoteDatabase");
    expect(cfg.body.data).toHaveProperty("lowStockThreshold", 5);

    const list = await request(app)
      .get("/api/admin/inventory/stock-receipts")
      .set("Authorization", `Bearer ${token}`);
    expect(list.status).toBe(404);
  });

  test("User with inventory:view but without inventory:confirm gets 403 on confirm and confirmImmediately", async () => {
    process.env.FEATURE_STOCK_RECEIPTS = "true";
    const uid = new mongoose.Types.ObjectId();
    mockAuthUser({
      userId: uid,
      role: SYSTEM_ROLES.STAFF,
      permissions: ["inventory:view", "inventory:import"],
    });
    const token = signAccessToken(uid, SYSTEM_ROLES.STAFF);

    jest.spyOn(StockReceipt, "find").mockReturnValue({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            sort: () => ({
              skip: () => ({
                limit: () => ({ lean: async () => [] }),
              }),
            }),
          }),
        }),
      }),
    });
    jest.spyOn(StockReceipt, "countDocuments").mockResolvedValue(0);

    const listRes = await request(app)
      .get("/api/admin/inventory/stock-receipts")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);

    const confirmRes = await request(app)
      .post(`/api/admin/inventory/stock-receipts/${new mongoose.Types.ObjectId()}/confirm`)
      .set("Authorization", `Bearer ${token}`);
    expect(confirmRes.status).toBe(403);

    const immediateRes = await request(app)
      .post("/api/admin/inventory/stock-receipts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        supplierName: "NCC",
        confirmImmediately: true,
        items: [{ sku: "SKU-1", quantity: 2, unitCost: 100000 }],
      });
    expect(immediateRes.status).toBe(403);
  });

  test("Stockkeeper role can create/list receipts within scope but is denied role:manage (403)", async () => {
    process.env.FEATURE_STOCK_RECEIPTS = "true";
    const uid = new mongoose.Types.ObjectId();
    mockAuthUser({ userId: uid, role: SYSTEM_ROLES.STOCKKEEPER });
    const token = signAccessToken(uid, SYSTEM_ROLES.STOCKKEEPER);

    jest.spyOn(Supplier, "findOne").mockReturnValue({ lean: async () => null });
    jest.spyOn(Supplier, "create").mockResolvedValue({ _id: new mongoose.Types.ObjectId(), code: "NCC-1", name: "NCC" });
    jest.spyOn(StockReceipt, "exists").mockResolvedValue(null);
    jest.spyOn(ProductVariant, "findOne").mockReturnValue({
      select: () => ({
        lean: async () => ({
          _id: new mongoose.Types.ObjectId(),
          product_id: new mongoose.Types.ObjectId(),
          colorName: "Đen",
          sizes: [{ size: "S", stock: 5, costPrice: 100000, sku: "SKU-SK-S" }],
        }),
      }),
    });
    jest.spyOn(Product, "findById").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: new mongoose.Types.ObjectId(), name: "SP" }) }),
    });
    jest.spyOn(StockReceipt, "create").mockResolvedValue({ _id: new mongoose.Types.ObjectId(), receiptCode: "PN-1", status: "draft" });
    jest.spyOn(StockReceiptItem, "insertMany").mockResolvedValue([{ _id: new mongoose.Types.ObjectId(), sku: "SKU-SK-S" }]);
    jest.spyOn(RbacAuditLog, "create").mockResolvedValue({});

    const createRes = await request(app)
      .post("/api/admin/inventory/stock-receipts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        receiptCode: "PN-1",
        supplierName: "NCC",
        items: [{ sku: "SKU-SK-S", quantity: 2, unitCost: 100000 }],
      });
    expect(createRes.status).toBe(201);

    const roleRes = await request(app)
      .get("/api/admin/roles")
      .set("Authorization", `Bearer ${token}`);
    expect(roleRes.status).toBe(403);
  });
});
