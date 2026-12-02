import express from "express";
import request from "supertest";
import { jest } from "@jest/globals";
import mongoose from "mongoose";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  SYSTEM_ROLES,
} from "../../roles/role.constant.js";

const authState = {
  authenticated: true,
  role: SYSTEM_ROLES.CUSTOMER,
  userId: "user-1",
};

const mockSaleService = {
  getActiveSale: jest.fn(),
  listAdminSales: jest.fn(),
  getAdminSaleById: jest.fn(),
  createSale: jest.fn(),
  updateSale: jest.fn(),
  disableSale: jest.fn(),
  deleteSale: jest.fn(),
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => ({
    get: jest.fn(async () => null),
    set: jest.fn(async () => "OK"),
    del: jest.fn(async () => 0),
    status: "ready",
  }),
  closeRedisConnection: jest.fn(async () => {}),
  default: () => null,
}));

const realRbac = await import("../../../middlewares/rbac.middleware.js");
const { default: Role } = await import("../../roles/role.model.js");

jest.unstable_mockModule("../sale.service.js", () => ({
  default: mockSaleService,
}));

// Use REAL authorize() logic so RBAC permissions are verified against DEFAULT_ROLE_PERMISSIONS
jest.unstable_mockModule("../../../middlewares/rbac.middleware.js", () => ({
  ...realRbac,
  authenticate: (req, res, next) => {
    if (!authState.authenticated) {
      return res.status(401).json({
        success: false,
        message: "Vui lòng đăng nhập để tiếp tục",
      });
    }
    req.user = {
      userId: authState.userId,
      role: authState.role,
      permissionOverrides: { allow: [], deny: [] },
    };
    return next();
  },
}));

const { saleRouter, adminSaleRouter } = await import("../sale.route.js");
const { default: errorHandler } = await import("../../../middlewares/error.middleware.js");

const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api/sales", saleRouter);
  app.use("/api/admin/sales", adminSaleRouter);
  app.use(errorHandler);
  return app;
};

describe("Limited-Time Sale Routes & RBAC Tests", () => {
  let app;
  const prodId = new mongoose.Types.ObjectId().toString();
  const saleId = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    app = createTestApp();
    authState.authenticated = true;
    authState.role = SYSTEM_ROLES.CUSTOMER;
    authState.userId = "user-1";
    realRbac.invalidateRoleCache();
    jest.restoreAllMocks();
    jest.clearAllMocks();

    jest.spyOn(Role, "findOne").mockImplementation(({ name }) => ({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          permissions: DEFAULT_ROLE_PERMISSIONS[name] || [],
        }),
      }),
    }));
  });

  test("GET /api/sales/active is publicly accessible without authentication", async () => {
    authState.authenticated = false;
    const sample = {
      campaign: {
        id: saleId,
        name: "Flash Sale Tối",
        saleStartAt: "2026-12-10T10:00:00.000Z",
        saleEndAt: "2026-12-10T12:00:00.000Z",
        remainingSeconds: 3600,
      },
      products: [
        {
          productId: prodId,
          name: "Áo Vest",
          image: "vest.webp",
          price: 1000000,
          salePrice: 650000,
          discountPercent: 35,
          saleStock: 5,
        },
      ],
      serverTime: "2026-12-10T11:00:00.000Z",
    };
    mockSaleService.getActiveSale.mockResolvedValue(sample);

    const res = await request(app).get("/api/sales/active");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual(sample);
  });

  test("Unauthenticated request to /api/admin/sales returns 401", async () => {
    authState.authenticated = false;

    const res = await request(app).get("/api/admin/sales");
    expect(res.status).toBe(401);
    expect(mockSaleService.listAdminSales).not.toHaveBeenCalled();
  });

  test("Regular user (customer) calling admin sale APIs is rejected with 403 Forbidden", async () => {
    authState.role = SYSTEM_ROLES.CUSTOMER;

    const createPayload = {
      name: "Sale Giả Mạo",
      saleStartAt: "2026-12-10T10:00:00.000Z",
      saleEndAt: "2026-12-10T12:00:00.000Z",
      products: [{ productId: prodId, salePrice: 300000, saleStock: 5 }],
    };

    const [listRes, getRes, createRes, updateRes, disableRes, deleteRes] =
      await Promise.all([
        request(app).get("/api/admin/sales"),
        request(app).get(`/api/admin/sales/${saleId}`),
        request(app).post("/api/admin/sales").send(createPayload),
        request(app).put(`/api/admin/sales/${saleId}`).send({ name: "Hack" }),
        request(app).patch(`/api/admin/sales/${saleId}/disable`),
        request(app).delete(`/api/admin/sales/${saleId}`),
      ]);

    for (const res of [listRes, getRes, createRes, updateRes, disableRes, deleteRes]) {
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }

    expect(mockSaleService.listAdminSales).not.toHaveBeenCalled();
    expect(mockSaleService.createSale).not.toHaveBeenCalled();
    expect(mockSaleService.updateSale).not.toHaveBeenCalled();
    expect(mockSaleService.disableSale).not.toHaveBeenCalled();
    expect(mockSaleService.deleteSale).not.toHaveBeenCalled();
  });

  test("Staff role (has coupon:manage) can create, update, list, and disable sales", async () => {
    authState.role = SYSTEM_ROLES.STAFF;
    expect(DEFAULT_ROLE_PERMISSIONS[SYSTEM_ROLES.STAFF]).toContain(PERMISSIONS.COUPON_MANAGE);

    mockSaleService.createSale.mockResolvedValue({ id: saleId, name: "Flash Sale Cuối Tuần" });
    mockSaleService.updateSale.mockResolvedValue({ id: saleId, name: "Flash Sale Đã Sửa" });
    mockSaleService.listAdminSales.mockResolvedValue({ sales: [{ id: saleId }], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } });
    mockSaleService.disableSale.mockResolvedValue({ id: saleId, status: "paused" });

    const createRes = await request(app)
      .post("/api/admin/sales")
      .send({
        name: "Flash Sale Cuối Tuần",
        saleStartAt: "2026-12-10T10:00:00.000Z",
        saleEndAt: "2026-12-10T14:00:00.000Z",
        products: [{ productId: prodId, salePrice: 350000, saleStock: 10 }],
      });
    expect(createRes.status).toBe(201);

    const listRes = await request(app).get("/api/admin/sales");
    expect(listRes.status).toBe(200);

    const updateRes = await request(app)
      .put(`/api/admin/sales/${saleId}`)
      .send({ name: "Flash Sale Đã Sửa" });
    expect(updateRes.status).toBe(200);

    const disableRes = await request(app).patch(`/api/admin/sales/${saleId}/disable`);
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.status).toBe("paused");
  });

  test("Admin sale validation rejects saleEndAt <= saleStartAt, empty products, and invalid salePrice/saleStock with 400", async () => {
    authState.role = SYSTEM_ROLES.ADMIN;

    const badTime = await request(app)
      .post("/api/admin/sales")
      .send({
        name: "Bad Time",
        saleStartAt: "2026-12-10T14:00:00.000Z",
        saleEndAt: "2026-12-10T10:00:00.000Z",
        products: [{ productId: prodId, salePrice: 300000 }],
      });
    expect(badTime.status).toBe(400);

    const emptyProds = await request(app)
      .post("/api/admin/sales")
      .send({
        name: "No Products",
        saleStartAt: "2026-12-10T10:00:00.000Z",
        saleEndAt: "2026-12-10T14:00:00.000Z",
        products: [],
      });
    expect(emptyProds.status).toBe(400);

    const negativeStock = await request(app)
      .post("/api/admin/sales")
      .send({
        name: "Negative Stock",
        saleStartAt: "2026-12-10T10:00:00.000Z",
        saleEndAt: "2026-12-10T14:00:00.000Z",
        products: [{ productId: prodId, salePrice: 300000, saleStock: -1 }],
      });
    expect(negativeStock.status).toBe(400);

    expect(mockSaleService.createSale).not.toHaveBeenCalled();
  });
});
