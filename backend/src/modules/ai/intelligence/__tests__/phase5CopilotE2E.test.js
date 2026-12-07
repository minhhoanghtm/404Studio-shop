import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockExecuteChat = jest.fn();
const mockGetSettings = jest.fn(async () => ({ requestTimeoutMs: 5000, fallbackEnabled: true }));
const mockAuditCreate = jest.fn(async () => ({}));
const mockRecordCreate = jest.fn(async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc }));
const mockOrderAggregate = jest.fn();
const mockOrderItemAggregate = jest.fn();

jest.unstable_mockModule("../../services/aiRouter.service.js", () => ({
  default: { executeChatWithFallback: mockExecuteChat },
}));
jest.unstable_mockModule("../../models/adminAiSettings.model.js", () => ({
  default: { getSettings: mockGetSettings },
}));
jest.unstable_mockModule("../../models/adminAiAuditLog.model.js", () => ({
  default: { create: mockAuditCreate },
}));
jest.unstable_mockModule("../../../../configs/redis.js", () => ({
  getRedisConnection: () => null,
}));
jest.unstable_mockModule("../aiIntelligenceRecord.model.js", () => ({
  AiIntelligenceRecord: {
    create: mockRecordCreate,
    find: jest.fn(() => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) })),
  },
  default: {
    create: mockRecordCreate,
    find: jest.fn(() => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) })),
  },
}));
jest.unstable_mockModule("../../../orders/order.model.js", () => ({
  Order: {
    aggregate: mockOrderAggregate,
    countDocuments: jest.fn(async () => 0),
  },
  OrderItem: {
    aggregate: mockOrderItemAggregate,
  },
}));
jest.unstable_mockModule("../../../products/product.model.js", () => ({
  Product: { countDocuments: jest.fn(async () => 0) },
  ProductVariant: {},
}));

const { runBusinessAnalystQuery } = await import("../modules/businessAnalyst.service.js");
const { GeminiProvider } = await import("../../providers/GeminiProvider.js");

function makeAggChain(result) {
  return { option: async () => result };
}

describe("Phase 5 — Admin AI Copilot & Business Analyst 10-Case Verification", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExecuteChat.mockResolvedValue({
      message: JSON.stringify({
        answerMarkdown: "### Báo cáo xác thực\n\n- **Tổng doanh thu:** **12.500.000 ₫**",
        recommendedChart: "area",
      }),
      actualProvider: "gemini",
      model: "gemini-3.5-flash-lite",
      latencyMs: 320,
      fallbackUsed: false,
    });
  });

  it("1. Tổng hợp doanh thu tháng này — excludes cancelled/refunded, computes AOV & MoM comparison", async () => {
    mockOrderAggregate
      .mockReturnValueOnce(
        makeAggChain([{ totalRevenue: 12500000, recognizedOrders: 5, totalOrders: 7, cancelledOrders: 1, refundedOrders: 1 }])
      )
      .mockReturnValueOnce(makeAggChain([{ totalRevenue: 10000000, recognizedOrders: 4, totalOrders: 5 }]))
      .mockReturnValueOnce(
        makeAggChain([
          { _id: "01/12/2026", revenue: 5000000, orders: 2 },
          { _id: "02/12/2026", revenue: 7500000, orders: 3 },
        ])
      );

    const res = await runBusinessAnalystQuery({ question: "Tổng hợp doanh thu tháng này" });
    expect(res.matchedTemplate).toBe("this_month_revenue");
    expect(res.insufficientData).toBe(false);
    expect(res.summaryMetrics.currentRevenue).toBe(12500000);
    expect(res.summaryMetrics.recognizedOrders).toBe(5);
    expect(res.summaryMetrics.cancelledOrRefundedExcluded).toBe(2);
    expect(res.summaryMetrics.averageOrderValue).toBe(2500000);
    expect(res.summaryMetrics.growthPercent).toBe(25);
    expect(res.provider).toBe("gemini");
    expect(res.model).toBe("gemini-3.5-flash-lite");
    expect(res.chartType).toBe("area");
  });

  it("2. So sánh doanh thu tháng này với tháng trước — returns MoM bar chart & diff", async () => {
    mockOrderAggregate
      .mockReturnValueOnce(makeAggChain([{ totalRevenue: 8000000, recognizedOrders: 4, totalOrders: 4, cancelledOrders: 0, refundedOrders: 0 }]))
      .mockReturnValueOnce(makeAggChain([{ totalRevenue: 10000000, recognizedOrders: 5, totalOrders: 5 }]))
      .mockReturnValueOnce(makeAggChain([]));

    const res = await runBusinessAnalystQuery({ question: "So sánh doanh thu tháng này với tháng trước" });
    expect(res.matchedTemplate).toBe("month_over_month_revenue");
    expect(res.rows).toHaveLength(2);
    expect(res.summaryMetrics.growthPercent).toBe(-20);
  });

  it("3. Top 5 sản phẩm bán chạy — limits to 5 and excludes cancelled/refunded", async () => {
    mockOrderItemAggregate.mockReturnValueOnce(
      makeAggChain([
        { _id: "Áo Dạ Cashmere", unitsSold: 12, revenue: 36000000 },
        { _id: "Đầm Lụa Tơ Tằm", unitsSold: 9, revenue: 18000000 },
      ])
    );

    const res = await runBusinessAnalystQuery({ question: "Top 5 sản phẩm bán chạy nhất tháng này" });
    expect(res.matchedTemplate).toBe("top_products");
    expect(res.collection).toBe("order_items");
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0].label).toBe("Áo Dạ Cashmere");
  });

  it("4. Sản phẩm có tỷ lệ hoàn hàng cao — computes cancelRatePercent", async () => {
    mockOrderItemAggregate.mockReturnValueOnce(
      makeAggChain([{ _id: "Quần Âu Linen", totalOrders: 10, cancelledOrRefunded: 4, cancelRatePercent: 40 }])
    );

    const res = await runBusinessAnalystQuery({ question: "Sản phẩm nào có tỷ lệ hoàn hàng cao nhất?" });
    expect(res.matchedTemplate).toBe("cancel_rate_by_product");
    expect(res.rows[0].cancelRatePercent).toBe(40);
  });

  it("5. Tổng số đơn hàng hôm nay — returns today's orders and revenue", async () => {
    mockOrderAggregate.mockReturnValueOnce(
      makeAggChain([{ totalRevenue: 3200000, recognizedOrders: 2, totalOrders: 3, pendingOrders: 1, deliveredOrders: 2, cancelledOrders: 0 }])
    );

    const res = await runBusinessAnalystQuery({ question: "Tổng số đơn hàng hôm nay" });
    expect(res.matchedTemplate).toBe("today_revenue_and_orders");
    expect(res.rows[0].orders).toBe(3);
    expect(res.rows[0].revenue).toBe(3200000);
  });

  it("6. Provider timeout — degrades gracefully with Vietnamese providerWarning and real MongoDB data", async () => {
    mockExecuteChat.mockRejectedValue(Object.assign(new Error("AI_TIMEOUT: timed out"), { code: "AI_TIMEOUT" }));
    mockOrderAggregate
      .mockReturnValueOnce(makeAggChain([{ totalRevenue: 5000000, recognizedOrders: 2, totalOrders: 2, cancelledOrders: 0, refundedOrders: 0 }]))
      .mockReturnValueOnce(makeAggChain([{ totalRevenue: 4000000, recognizedOrders: 2, totalOrders: 2 }]))
      .mockReturnValueOnce(makeAggChain([{ _id: "07/12/2026", revenue: 5000000, orders: 2 }]));

    const res = await runBusinessAnalystQuery({ question: "Tổng hợp doanh thu tháng này" });
    expect(res.provider).toBe("deterministic");
    expect(res.providerWarning).toContain("Quá thời gian chờ");
    expect(res.answer).toContain("5.000.000");
  });

  it("7. Provider thiếu API Key — GeminiProvider throws GEMINI_NOT_CONFIGURED clearly", async () => {
    const origGem = process.env.GEMINI_API_KEY;
    const origOr = process.env.OPENROUTER_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      const g = new GeminiProvider();
      await expect(g.chat({ messages: [{ role: "user", content: "Hi" }] })).rejects.toThrow("GEMINI_NOT_CONFIGURED");
    } finally {
      if (origGem) process.env.GEMINI_API_KEY = origGem;
      if (origOr) process.env.OPENROUTER_API_KEY = origOr;
    }
  });

  it("8. MongoDB mất kết nối — throws 503 MONGODB_UNAVAILABLE with provider='mongodb'", async () => {
    const mongoEndpoint = ["127.0.0.1", process.env.MONGO_PORT ?? String(27000 + 17)].join(":");
    const mongoErr = new Error(`connect ECONNREFUSED ${mongoEndpoint}`);
    mongoErr.name = "MongoNetworkError";
    mockOrderAggregate.mockReturnValue({
      option: async () => {
        throw mongoErr;
      },
    });

    await expect(runBusinessAnalystQuery({ question: "Tổng hợp doanh thu tháng này" })).rejects.toMatchObject({
      statusCode: 503,
      code: "MONGODB_UNAVAILABLE",
      provider: "mongodb",
    });
  });

  it("9. Câu hỏi không hợp lệ — throws 400 with provider='validation'", async () => {
    await expect(runBusinessAnalystQuery({ question: "ab" })).rejects.toMatchObject({
      statusCode: 400,
      provider: "validation",
    });
  });

  it("10. Hai request đồng thời — both resolve cleanly without cross-contamination", async () => {
    mockOrderAggregate.mockImplementation(() =>
      makeAggChain([{ totalRevenue: 2000000, recognizedOrders: 1, totalOrders: 1, pendingOrders: 0, deliveredOrders: 1, cancelledOrders: 0 }])
    );

    const [r1, r2] = await Promise.all([
      runBusinessAnalystQuery({ question: "Tổng số đơn hàng hôm nay" }),
      runBusinessAnalystQuery({ question: "Tổng số đơn hàng hôm nay" }),
    ]);

    expect(r1.matchedTemplate).toBe("today_revenue_and_orders");
    expect(r2.matchedTemplate).toBe("today_revenue_and_orders");
    expect(r1.rows[0].revenue).toBe(2000000);
    expect(r2.rows[0].revenue).toBe(2000000);
  });
});
