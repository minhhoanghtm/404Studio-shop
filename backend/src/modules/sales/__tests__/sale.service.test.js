import { jest } from "@jest/globals";
import mongoose from "mongoose";

// In-memory Redis mock capturing keys and TTLs accurately
const redisStore = new Map();
const redisMock = {
  get: jest.fn(async (key) => {
    const entry = redisStore.get(key);
    return entry ? entry.value : null;
  }),
  set: jest.fn(async (key, value, mode, ttl) => {
    redisStore.set(key, { value, mode, ttl });
    return "OK";
  }),
  del: jest.fn(async (...keys) => {
    let deleted = 0;
    for (const key of keys) {
      if (redisStore.delete(key)) deleted += 1;
    }
    return deleted;
  }),
  status: "ready",
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  getRedisConnection: () => redisMock,
  closeRedisConnection: jest.fn(),
  default: () => redisMock,
}));

jest.unstable_mockModule("../../inventory/inventoryReservation.service.js", () => ({
  default: {
    getReservation: jest.fn(async () => null),
    getAvailableStock: jest.fn(async () => 100),
    commitReservation: jest.fn(async () => {}),
    finalizeCommittedReservationRedis: jest.fn(async () => {}),
    getRedis: () => redisMock,
  },
}));

jest.unstable_mockModule("../../../common/utils/featureFlags.js", () => ({
  isFeatureEnabled: jest.fn(async () => true),
}));

jest.unstable_mockModule("../../../sockets/events.js", () => ({
  emitOrderNotification: jest.fn(),
  emitOrderStatusChanged: jest.fn(),
  emitPaymentUpdated: jest.fn(),
}));

jest.unstable_mockModule("../../tracking/tracking.service.js", () => ({
  default: {
    trackOrderPlaced: jest.fn(),
  },
}));

jest.unstable_mockModule("../../orders/orderEmail.service.js", () => ({
  sendOrderThankYouEmailForOrder: jest.fn(async () => ({ sent: false, reason: "test_mock" })),
}));

const { Product, ProductVariant } = await import("../../products/product.model.js");
const { default: Campaign } = await import("../../campaigns/campaign.model.js");
const { default: CampaignProduct } = await import("../../campaigns/campaignProduct.model.js");
const { default: CampaignPurchase } = await import("../../campaigns/campaignPurchase.model.js");
const { Cart, CartItem } = await import("../../carts/cart.model.js");
const { Order } = await import("../../orders/order.model.js");
const { default: cartRepository } = await import("../../carts/cart.repository.js");
const { default: productRepository } = await import("../../products/product.repository.js");
const { default: productFacade } = await import("../../products/product.facade.js");
const { default: orderRepository } = await import("../../orders/order.repository.js");
const { default: pricingService } = await import("../../campaigns/pricing.service.js");
const { default: saleService } = await import("../sale.service.js");
const { default: cartService } = await import("../../carts/cart.service.js");
const { quoteCheckout } = await import("../../orders/checkoutQuote.service.js");
const { createOrderWithoutTransaction } = await import("../../orders/commands/createOrder.command.js");
const { SALES_ACTIVE_CACHE_KEY } = await import("../sale.constants.js");
const { CAMPAIGN_CACHE_KEY } = await import("../../campaigns/campaign.constants.js");

// Helper creating Mongoose-style chainable query mocks
function mockQueryChain(resolvedValue) {
  const promise = Promise.resolve(resolvedValue);
  const chain = {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    session: jest.fn().mockReturnThis(),
    lean: jest.fn(() => promise),
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
  };
  return chain;
}

const oid = () => new mongoose.Types.ObjectId();

describe("Limited-Time Sale Feature Tests (Sale có hạn)", () => {
  beforeEach(() => {
    redisStore.clear();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. Schema Validation: salePrice >= price and saleEndAt <= saleStartAt
  // =========================================================================
  describe("1. Validation (giá sale >= giá gốc & thời gian không hợp lệ)", () => {
    test("Product schema rejects salePrice >= new_price and salePrice === new_price", async () => {
      const catId = oid();
      const tStart = new Date("2026-12-10T10:00:00Z");
      const tEnd = new Date("2026-12-10T12:00:00Z");

      const equalPriceProd = new Product({
        name: "Áo Linen",
        slug: "ao-linen-equal",
        category_id: catId,
        old_price: 600000,
        new_price: 500000,
        salePrice: 500000,
        saleStartAt: tStart,
        saleEndAt: tEnd,
      });
      await expect(equalPriceProd.validate()).rejects.toThrow(/nhỏ hơn giá gốc/i);

      const higherPriceProd = new Product({
        name: "Áo Linen",
        slug: "ao-linen-higher",
        category_id: catId,
        old_price: 600000,
        new_price: 500000,
        salePrice: 550000,
        saleStartAt: tStart,
        saleEndAt: tEnd,
      });
      await expect(higherPriceProd.validate()).rejects.toThrow(/nhỏ hơn giá gốc/i);
    });

    test("Product schema rejects saleEndAt <= saleStartAt", async () => {
      const catId = oid();
      const prod = new Product({
        name: "Quần Âu",
        slug: "quan-au-bad-time",
        category_id: catId,
        old_price: 700000,
        new_price: 500000,
        salePrice: 350000,
        saleStartAt: new Date("2026-12-10T12:00:00Z"),
        saleEndAt: new Date("2026-12-10T10:00:00Z"),
      });

      await expect(prod.validate()).rejects.toThrow(/saleEndAt.*saleStartAt/i);
    });

    test("Product schema still accepts regular products with null sale fields", async () => {
      const regularProd = new Product({
        name: "Áo Sơ Mi Classic",
        slug: "ao-so-mi-classic",
        category_id: oid(),
        old_price: 450000,
        new_price: 400000,
      });

      await expect(regularProd.validate()).resolves.toBeUndefined();
    });

    test("saleService.createSale rejects salePrice >= price with 400 AppError", async () => {
      const prodId = oid();
      jest.spyOn(Product, "find").mockReturnValue(
        mockQueryChain([{ _id: prodId, name: "Blazer", new_price: 500000 }])
      );
      jest.spyOn(Campaign, "create").mockResolvedValue({});

      await expect(
        saleService.createSale("admin-1", {
          name: "Bad Sale",
          saleStartAt: "2026-12-10T10:00:00Z",
          saleEndAt: "2026-12-10T12:00:00Z",
          products: [{ productId: String(prodId), salePrice: 500000, saleStock: 10 }],
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      expect(Campaign.create).not.toHaveBeenCalled();
    });

    test("saleService.updateSale rejects salePrice >= price and saleEndAt <= saleStartAt", async () => {
      const campId = oid();
      const prodId = oid();
      jest.spyOn(Campaign, "findOne").mockResolvedValue({
        _id: campId,
        name: "Existing",
        slug: "existing",
        type: "flash_sale",
        status: "active",
        startAt: new Date("2026-12-10T10:00:00Z"),
        endAt: new Date("2026-12-10T14:00:00Z"),
        save: jest.fn(),
      });
      jest.spyOn(Product, "find").mockReturnValue(
        mockQueryChain([{ _id: prodId, name: "Blazer", new_price: 500000 }])
      );

      await expect(
        saleService.updateSale("admin-1", String(campId), {
          saleStartAt: "2026-12-10T15:00:00Z",
          saleEndAt: "2026-12-10T14:00:00Z",
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      await expect(
        saleService.updateSale("admin-1", String(campId), {
          products: [{ productId: String(prodId), salePrice: 600000 }],
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test("pricingService.resolvePrice ignores invalid salePrice >= price defensively", async () => {
      const now = new Date("2026-12-10T11:00:00Z");
      const prodId = String(oid());
      const result = await pricingService.resolvePrice(
        {
          _id: prodId,
          name: "Váy Lụa",
          new_price: 500000,
          salePrice: 550000,
          saleStartAt: new Date("2026-12-10T10:00:00Z"),
          saleEndAt: new Date("2026-12-10T12:00:00Z"),
        },
        null,
        now,
        null,
        { campaigns: [], campaignProducts: [] }
      );

      expect(result.finalPrice).toBe(500000);
      expect(result.isSale).toBe(false);
    });
  });

  // =========================================================================
  // 2. Sale chưa bắt đầu & Sale đã hết hạn
  // =========================================================================
  describe("2. Sale chưa bắt đầu & Sale hết hạn", () => {
    test("Sale chưa bắt đầu (saleStartAt > now): excluded from GET /sales/active and resolvePrice uses original price", async () => {
      const now = new Date("2026-12-10T09:00:00Z");
      const prodId = oid();

      jest.spyOn(Campaign, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(Campaign, "findOne").mockReturnValue(
        mockQueryChain({ startAt: new Date("2026-12-10T10:00:00Z") })
      );
      jest.spyOn(Product, "find").mockReturnValue(mockQueryChain([]));

      const active = await saleService.getActiveSale(now);
      expect(active.campaign).toBeNull();
      expect(active.products).toEqual([]);
      expect(active.serverTime).toBe(now.toISOString());

      const pricing = await pricingService.resolvePrice(
        {
          _id: String(prodId),
          name: "Áo Khoác",
          new_price: 900000,
          salePrice: 600000,
          saleStartAt: new Date("2026-12-10T10:00:00Z"),
          saleEndAt: new Date("2026-12-10T12:00:00Z"),
          saleStock: 5,
        },
        null,
        now,
        null,
        { campaigns: [], campaignProducts: [] }
      );

      expect(pricing.finalPrice).toBe(900000);
      expect(pricing.isSale).toBe(false);
    });

    test("Sale đã hết hạn (saleEndAt <= now): excluded from GET /sales/active and resolvePrice marks saleExpired=true", async () => {
      const now = new Date("2026-12-10T13:00:00Z");
      const prodId = oid();

      jest.spyOn(Campaign, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(Campaign, "findOne").mockReturnValue(mockQueryChain(null));
      jest.spyOn(Product, "find").mockReturnValue(mockQueryChain([]));

      const active = await saleService.getActiveSale(now);
      expect(active.campaign).toBeNull();
      expect(active.products).toEqual([]);

      const pricing = await pricingService.resolvePrice(
        {
          _id: String(prodId),
          name: "Áo Khoác",
          new_price: 900000,
          salePrice: 600000,
          saleStartAt: new Date("2026-12-10T10:00:00Z"),
          saleEndAt: new Date("2026-12-10T12:00:00Z"),
          saleStock: 5,
        },
        null,
        now,
        null,
        { campaigns: [], campaignProducts: [] }
      );

      expect(pricing.finalPrice).toBe(900000);
      expect(pricing.isSale).toBe(false);
      expect(pricing.saleExpired).toBe(true);
    });
  });

  // =========================================================================
  // 3. Hết saleStock (saleStock === 0 hoặc vượt quá saleStock)
  // =========================================================================
  describe("3. Hết saleStock (saleStock === 0 hoặc qty > saleStock)", () => {
    test("Exhausted saleStock items are excluded from GET /sales/active", async () => {
      const now = new Date("2026-12-10T11:00:00Z");
      const campId = oid();
      const exhaustedProdId = oid();
      const inStockProdId = oid();

      jest.spyOn(Campaign, "find").mockReturnValue(
        mockQueryChain([
          {
            _id: campId,
            name: "Flash Sale Giờ Vàng",
            slug: "flash-sale-gio-vang",
            type: "flash_sale",
            status: "active",
            startAt: new Date("2026-12-10T10:00:00Z"),
            endAt: new Date("2026-12-10T12:00:00Z"),
            priority: 1,
          },
        ])
      );

      jest.spyOn(CampaignProduct, "find").mockReturnValue(
        mockQueryChain([
          {
            campaign_id: campId,
            product_id: exhaustedProdId,
            sale_price: 250000,
            quota: 5,
            sold: 5, // hết saleStock
          },
          {
            campaign_id: campId,
            product_id: inStockProdId,
            sale_price: 300000,
            quota: 10,
            sold: 2, // còn 8
          },
        ])
      );

      jest
        .spyOn(Product, "find")
        .mockReturnValueOnce(
          mockQueryChain([
            { _id: exhaustedProdId, name: "SP Hết SaleStock", slug: "het", new_price: 500000, displayProduct: ["a.jpg"] },
            { _id: inStockProdId, name: "SP Còn SaleStock", slug: "con", new_price: 500000, displayProduct: ["b.jpg"] },
          ])
        )
        .mockReturnValueOnce(mockQueryChain([]));

      const active = await saleService.getActiveSale(now);
      expect(active.campaign.name).toBe("Flash Sale Giờ Vàng");
      expect(active.products).toHaveLength(1);
      expect(active.products[0].productId).toBe(String(inStockProdId));
      expect(active.products[0].saleStock).toBe(8);
    });

    test("resolvePrice returns originalPrice and isQuotaExhausted=true when saleStock === 0 or quantity > saleStock", async () => {
      const now = new Date("2026-12-10T11:00:00Z");
      const prodId = String(oid());

      const zeroStockRes = await pricingService.resolvePrice(
        {
          _id: prodId,
          name: "Chân Váy",
          new_price: 500000,
          salePrice: 300000,
          saleStartAt: new Date("2026-12-10T10:00:00Z"),
          saleEndAt: new Date("2026-12-10T12:00:00Z"),
          saleStock: 0,
        },
        null,
        now,
        null,
        { campaigns: [], campaignProducts: [] },
        1
      );

      expect(zeroStockRes.finalPrice).toBe(500000);
      expect(zeroStockRes.isSale).toBe(false);
      expect(zeroStockRes.isQuotaExhausted).toBe(true);

      const exceedQtyRes = await pricingService.resolvePrice(
        {
          _id: prodId,
          name: "Chân Váy",
          new_price: 500000,
          salePrice: 300000,
          saleStartAt: new Date("2026-12-10T10:00:00Z"),
          saleEndAt: new Date("2026-12-10T12:00:00Z"),
          saleStock: 2,
        },
        null,
        now,
        null,
        { campaigns: [], campaignProducts: [] },
        3
      );

      expect(exceedQtyRes.finalPrice).toBe(500000);
      expect(exceedQtyRes.isSale).toBe(false);
      expect(exceedQtyRes.isQuotaExhausted).toBe(true);
    });
  });

  // =========================================================================
  // 4. GET /sales/active: nearest saleEndAt, max 8 products, Redis TTL & invalidation
  // =========================================================================
  describe("4. GET /sales/active, Redis Cache TTL & Admin Invalidation", () => {
    test("Picks campaign with nearest saleEndAt, caps at 8 products, computes % discount & caches in Redis until saleEndAt", async () => {
      const now = new Date("2026-12-10T10:00:00.000Z");
      const nearCampId = oid();
      const farCampId = oid();
      const nearEnd = new Date("2026-12-10T10:30:00.000Z"); // +1800s
      const farEnd = new Date("2026-12-10T20:00:00.000Z");

      const prodIds = Array.from({ length: 10 }, () => oid());

      jest.spyOn(Campaign, "find").mockReturnValue(
        mockQueryChain([
          {
            _id: nearCampId,
            name: "Sale Sắp Kết Thúc",
            slug: "sale-sap-ket-thuc",
            type: "flash_sale",
            status: "active",
            startAt: new Date("2026-12-10T09:00:00.000Z"),
            endAt: nearEnd,
            priority: 1,
          },
          {
            _id: farCampId,
            name: "Sale Tuần Lễ",
            slug: "sale-tuan-le",
            type: "flash_sale",
            status: "active",
            startAt: new Date("2026-12-10T09:00:00.000Z"),
            endAt: farEnd,
            priority: 10,
          },
        ])
      );

      jest.spyOn(CampaignProduct, "find").mockReturnValue(
        mockQueryChain(
          prodIds.map((pid, idx) => ({
            campaign_id: nearCampId,
            product_id: pid,
            sale_price: 400000,
            quota: 20,
            sold: idx,
          }))
        )
      );

      jest
        .spyOn(Product, "find")
        .mockReturnValueOnce(
          mockQueryChain(
            prodIds.map((pid, idx) => ({
              _id: pid,
              name: `Sản phẩm ${idx + 1}`,
              slug: `sp-${idx + 1}`,
              new_price: 500000,
              displayProduct: [`img-${idx + 1}.webp`],
            }))
          )
        )
        .mockReturnValueOnce(mockQueryChain([]));

      const first = await saleService.getActiveSale(now);

      expect(first.campaign.name).toBe("Sale Sắp Kết Thúc");
      expect(first.campaign.saleEndAt).toBe(nearEnd.toISOString());
      expect(first.endsAt).toBe(nearEnd.toISOString());
      expect(first.serverTime).toBe(now.toISOString());
      expect(first.products).toHaveLength(8);
      expect(first.products[0]).toMatchObject({
        name: "Sản phẩm 1",
        image: "img-1.webp",
        price: 500000,
        salePrice: 400000,
        discountPercent: 20,
        saleStock: 20,
      });

      // Redis cache set with exact TTL until saleEndAt (1800s)
      expect(redisMock.set).toHaveBeenCalledWith(
        SALES_ACTIVE_CACHE_KEY,
        expect.any(String),
        "EX",
        1800
      );

      // Second request hits Redis without calling DB again
      const laterNow = new Date("2026-12-10T10:05:00.000Z");
      const second = await saleService.getActiveSale(laterNow);
      expect(Campaign.find).toHaveBeenCalledTimes(1);
      expect(second.serverTime).toBe(laterNow.toISOString());
      expect(second.endsAt).toBe(nearEnd.toISOString());
      expect(second.campaign.remainingSeconds).toBe(1500);
    });

    test("Admin updateSale & disableSale invalidate both sales and campaign Redis caches", async () => {
      const campId = oid();
      redisStore.set(SALES_ACTIVE_CACHE_KEY, { value: JSON.stringify({ campaign: { id: String(campId) }, products: [] }), mode: "EX", ttl: 300 });
      redisStore.set(CAMPAIGN_CACHE_KEY, { value: JSON.stringify({ campaigns: [], campaignProducts: [] }), mode: "EX", ttl: 45 });

      const campDoc = {
        _id: campId,
        name: "Flash Sale",
        slug: "flash-sale",
        type: "flash_sale",
        status: "active",
        startAt: new Date("2026-12-10T10:00:00Z"),
        endAt: new Date("2026-12-10T12:00:00Z"),
        save: jest.fn(async function () {
          return this;
        }),
      };
      jest.spyOn(Campaign, "findOne").mockResolvedValue(campDoc);

      await saleService.updateSale("admin-1", String(campId), { name: "Flash Sale Updated" });
      expect(redisStore.has(SALES_ACTIVE_CACHE_KEY)).toBe(false);
      expect(redisStore.has(CAMPAIGN_CACHE_KEY)).toBe(false);

      redisStore.set(SALES_ACTIVE_CACHE_KEY, { value: "{}", mode: "EX", ttl: 300 });
      await saleService.disableSale("admin-1", String(campId));
      expect(campDoc.status).toBe("paused");
      expect(redisStore.has(SALES_ACTIVE_CACHE_KEY)).toBe(false);
    });
  });

  // =========================================================================
  // 5. Cart & Checkout Server-Side Repricing & Expired / Tampered Price Protection
  // =========================================================================
  describe("5. Cart & Checkout: server-side repricing, expired sale fallback & client price tamper protection", () => {
    test("Cart _recalculateCart recalculates expired sale item back to original price with clear notice", async () => {
      const cartId = oid();
      const itemId = oid();
      const prodId = oid();

      jest.spyOn(cartRepository, "findItemsWithDetails").mockResolvedValue([
        {
          _id: itemId,
          cart_id: cartId,
          quantity: 2,
          price: 300000, // stale sale price stored when sale was active
          product_id: {
            _id: prodId,
            name: "Áo Vest Dạ",
            new_price: 500000,
            salePrice: 300000,
            saleStartAt: new Date(Date.now() - 7200000),
            saleEndAt: new Date(Date.now() - 60000), // expired 1m ago
          },
          variant_id: null,
        },
      ]);

      jest.spyOn(Campaign, "find").mockReturnValue(mockQueryChain([]));
      const cartItemUpdateSpy = jest.spyOn(CartItem, "updateOne").mockResolvedValue({ modifiedCount: 1 });
      const cartUpdateSpy = jest.spyOn(Cart, "findByIdAndUpdate").mockResolvedValue({
        _id: cartId,
        total_items: 2,
        total_price: 1000000,
      });

      const result = await cartService._recalculateCart(cartId, true);

      expect(cartItemUpdateSpy).toHaveBeenCalledWith(
        { _id: itemId },
        { $set: { price: 500000 } }
      );
      expect(cartUpdateSpy).toHaveBeenCalledWith(
        cartId,
        { total_items: 2, total_price: 1000000 },
        { returnDocument: "after" }
      );
      expect(result.total).toBe(1000000);
      expect(result.items[0].price).toBe(500000);
      expect(result.items[0].price_changed).toBe(true);
      expect(result.items[0].sale_expired).toBe(true);
      expect(result.items[0].price_notice).toMatch(/hết hạn/i);
    });

    test("quoteCheckout ignores client tampered price, charges regular price when expired or out of saleStock, and emits clear priceNotices", async () => {
      const prodExpiredId = oid();
      const prodExhaustedId = oid();

      jest.spyOn(Product, "find").mockReturnValue(
        mockQueryChain([
          {
            _id: prodExpiredId,
            name: "Áo Trench",
            new_price: 800000,
            salePrice: 500000,
            saleStartAt: new Date(Date.now() - 7200000),
            saleEndAt: new Date(Date.now() - 60000),
            is_active: true,
          },
          {
            _id: prodExhaustedId,
            name: "Quần Jeans",
            new_price: 600000,
            salePrice: 400000,
            saleStartAt: new Date(Date.now() - 60000),
            saleEndAt: new Date(Date.now() + 3600000),
            saleStock: 0,
            is_active: true,
          },
        ])
      );
      jest.spyOn(ProductVariant, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(Campaign, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(CampaignProduct, "find").mockReturnValue(mockQueryChain([]));

      const quote = await quoteCheckout(null, {
        items: [
          { product_id: String(prodExpiredId), quantity: 1, price: 1 }, // tampered client price + expired sale
          { product_id: String(prodExhaustedId), quantity: 1, price: 400000 }, // exhausted saleStock
        ],
      });

      expect(quote.items[0].unitPrice).toBe(800000);
      expect(quote.items[1].unitPrice).toBe(600000);
      expect(quote.subtotal).toBe(1400000);
      expect(quote.hasPriceAdjusted).toBe(true);
      expect(quote.priceNotices.map((n) => n.code)).toEqual([
        "SALE_EXPIRED",
        "SALE_STOCK_EXHAUSTED",
      ]);
    });

    test("createOrderWithoutTransaction ignores client price, falls back to regular price on expired sale, and returns priceNotices", async () => {
      const prodId = oid();
      const orderId = oid();
      const userId = String(oid());

      const expiredProd = {
        _id: prodId,
        name: "Đầm Silk",
        slug: "dam-silk",
        displayProduct: ["silk.webp"],
        new_price: 1200000,
        salePrice: 700000,
        saleStartAt: new Date(Date.now() - 7200000),
        saleEndAt: new Date(Date.now() - 60000), // expired
        is_active: true,
      };

      jest.spyOn(Product, "find").mockReturnValue(mockQueryChain([expiredProd]));
      jest.spyOn(ProductVariant, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(Campaign, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(CampaignProduct, "find").mockReturnValue(mockQueryChain([]));
      jest.spyOn(productRepository, "findOne").mockResolvedValue(expiredProd);
      jest.spyOn(productFacade, "deductStock").mockResolvedValue();
      jest.spyOn(orderRepository, "create").mockImplementation(async (payload) => ({
        _id: orderId,
        ...payload,
      }));
      jest.spyOn(orderRepository, "insertManyItems").mockResolvedValue([]);
      jest.spyOn(Cart, "findOne").mockResolvedValue(null);
      jest.spyOn(CampaignPurchase, "create").mockResolvedValue({});

      const order = await createOrderWithoutTransaction(userId, {
        items: [{ product_id: String(prodId), quantity: 1, price: 700000 }], // client submits old salePrice
        payment_method: "cod",
        shipping_address: {
          full_name: "Minh Anh",
          phone: "0901234567",
          city: "HCM",
          district: "Q1",
          ward: "Bến Nghé",
          address_detail: "12 Đồng Khởi",
        },
      });

      expect(order.original_price).toBe(1200000);
      expect(order.total_price).toBe(1200000); // shipping free >= 1,000,000
      expect(order.priceNotices).toHaveLength(1);
      expect(order.priceNotices[0].code).toBe("SALE_EXPIRED");
      expect(order.priceNotices[0].appliedPrice).toBe(1200000);
    });
  });
});
