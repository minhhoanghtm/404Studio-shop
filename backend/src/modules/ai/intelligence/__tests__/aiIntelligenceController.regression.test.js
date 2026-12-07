import { jest } from "@jest/globals";
import express from "express";

const mockGetProvidersStatus = jest.fn();
const mockGetSettings = jest.fn();
const mockUsageAggregate = jest.fn();
const mockRecordFind = jest.fn();
const mockRecordAggregate = jest.fn();
const mockInventoryForecast = jest.fn();
const mockFraudScan = jest.fn();
const mockModerationList = jest.fn();
const mockSupportList = jest.fn();
const mockGenerateProductContent = jest.fn();
const mockExecuteChatWithFallback = jest.fn();

jest.unstable_mockModule("../../providers/ProviderRegistry.js", () => ({
  default: {
    getProvidersStatus: mockGetProvidersStatus,
    getProvider: jest.fn(() => null),
  },
}));
jest.unstable_mockModule("../../models/adminAiSettings.model.js", () => ({
  default: { getSettings: mockGetSettings },
}));
jest.unstable_mockModule("../../models/adminAiUsageLog.model.js", () => ({
  default: { aggregate: mockUsageAggregate },
}));
jest.unstable_mockModule("../aiIntelligenceRecord.model.js", () => ({
  AiIntelligenceRecord: {
    find: mockRecordFind,
    aggregate: mockRecordAggregate,
  },
  default: {
    find: mockRecordFind,
    aggregate: mockRecordAggregate,
  },
}));
jest.unstable_mockModule("../modules/inventoryForecast.service.js", () => ({
  getInventoryForecast: mockInventoryForecast,
}));
jest.unstable_mockModule("../modules/fraudDetection.service.js", () => ({
  scanOrdersForFraud: mockFraudScan,
  reviewFraudAlert: jest.fn(),
}));
jest.unstable_mockModule("../modules/reviewModeration.service.js", () => ({
  listModeratedReviews: mockModerationList,
  analyzeSingleReview: jest.fn(),
  applyReviewModerationAction: jest.fn(),
}));
jest.unstable_mockModule("../modules/supportAssistant.service.js", () => ({
  listSupportConversations: mockSupportList,
  analyzeSupportConversation: jest.fn(),
  sendApprovedSupportReply: jest.fn(),
}));
jest.unstable_mockModule("../modules/productContent.service.js", () => ({
  generateProductContent: mockGenerateProductContent,
}));
jest.unstable_mockModule("../modules/businessAnalyst.service.js", () => ({
  runBusinessAnalystQuery: jest.fn(),
  getBusinessAnalystHistory: jest.fn(),
}));
jest.unstable_mockModule("../modules/smartPricing.service.js", () => ({
  getSmartPricingRecommendations: jest.fn(),
}));
jest.unstable_mockModule("../../services/aiRouter.service.js", () => ({
  default: {
    executeChatWithFallback: mockExecuteChatWithFallback,
    detectTaskType: jest.fn(() => "analytics"),
    resolveProvider: jest.fn(),
  },
}));

const {
  getIntelligenceOverviewController,
  productContentGenerateController,
} = await import("../aiIntelligence.controller.js");
const { productContentSchema } = await import("../aiIntelligence.validator.js");
const validate = (await import("../../../../middlewares/validateZod.js")).default;
const { errorHandler } = await import("../../../../middlewares/error.middleware.js");
const { logAiFailure } = await import("../../services/aiFailureLog.js");
const { OpenRouterProvider } = await import("../../providers/OpenRouterProvider.js");

function makeChain(result) {
  return {
    sort: () => ({ limit: () => ({ lean: async () => result }) }),
  };
}

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    headersSent: false,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      this.headersSent = true;
      return this;
    },
  };
  return res;
}

describe("Admin AI Controller, Provider & Error Logging Regression Suite", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSettings.mockResolvedValue({ monthlyBudgetUsd: 15 });
    mockRecordFind.mockReturnValue(makeChain([]));
    mockRecordAggregate.mockResolvedValue([]);
    mockUsageAggregate.mockResolvedValue([
      { totalRequests: 4, totalInputTokens: 100, totalOutputTokens: 200, totalCostUsd: 0.01 },
    ]);
    mockInventoryForecast.mockResolvedValue({ summary: { criticalCount: 1 } });
    mockFraudScan.mockResolvedValue({ summary: { Critical: 0, High: 1 } });
    mockModerationList.mockResolvedValue({ stats: { highRiskQueue: 2 } });
    mockSupportList.mockResolvedValue([{ status: "waiting_admin" }]);
    mockGetProvidersStatus.mockResolvedValue([
      { id: "openrouter", name: "OpenRouter", status: "CONNECTED", defaultModel: "openrouter/free" },
      { id: "gemini", name: "Gemini", status: "NOT_CONFIGURED", defaultModel: "gemini-2.0-flash" },
    ]);
  });

  it("1. Admin AI Overview resolves providerRegistry.getProvidersStatus() cleanly without TypeError", async () => {
    const req = {
      ip: "127.0.0.1",
      get: () => "vitest-agent",
      user: { userId: "admin-1", role: "admin", email: "admin@atelier.vn" },
    };
    const res = createMockRes();
    const next = jest.fn();

    await getIntelligenceOverviewController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockGetProvidersStatus).toHaveBeenCalledTimes(1);
    expect(res.body.data.kpis.activeProviders).toBe(1);
    expect(res.body.data.kpis.criticalInventory).toBe(1);
    expect(res.body.data.providers).toHaveLength(2);
  });

  it("2. Overview degrades gracefully when providerRegistry or sub-modules return null/reject", async () => {
    mockGetProvidersStatus.mockRejectedValueOnce(new Error("Registry timeout"));
    mockSupportList.mockResolvedValueOnce(null);
    mockInventoryForecast.mockResolvedValueOnce(null);

    const req = { ip: "127.0.0.1", get: () => "ua", user: { userId: "admin-1" } };
    const res = createMockRes();
    const next = jest.fn();

    await getIntelligenceOverviewController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.data.kpis.activeProviders).toBe(0);
    expect(res.body.data.kpis.waitingSupportCount).toBe(0);
  });

  it("3. OpenRouter provider handles null JSON payload, missing API key, and timeout cleanly", async () => {
    const originalKey = process.env.OPENROUTER_API_KEY;
    const originalFetch = globalThis.fetch;
    try {
      delete process.env.OPENROUTER_API_KEY;
      const missingKeyProvider = new OpenRouterProvider();
      await expect(
        missingKeyProvider.chat({ messages: [{ role: "user", content: "Hi" }] })
      ).rejects.toThrow("OPENROUTER_NOT_CONFIGURED");

      process.env.OPENROUTER_API_KEY = "sk-or-test-secret-1234567890";
      const provider = new OpenRouterProvider();

      // Valid response
      globalThis.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          model: "openrouter/free",
          choices: [{ message: { content: "Xin chào từ Atelier Vérité" } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
      });
      const okRes = await provider.chat({ messages: [{ role: "user", content: "Chào" }] });
      expect(okRes.message).toBe("Xin chào từ Atelier Vérité");

      // Null JSON response
      globalThis.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => null,
      });
      await expect(
        provider.chat({ messages: [{ role: "user", content: "Test null" }] })
      ).rejects.toMatchObject({ code: "INVALID_RESPONSE", provider: "openrouter" });

      // Timeout error
      const timeoutErr = new Error("The operation timed out");
      timeoutErr.name = "TimeoutError";
      globalThis.fetch = jest.fn().mockRejectedValueOnce(timeoutErr);
      await expect(
        provider.chat({ messages: [{ role: "user", content: "Test timeout" }] })
      ).rejects.toMatchObject({ code: "TIMEOUT", provider: "openrouter" });
    } finally {
      globalThis.fetch = originalFetch;
      if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = originalKey;
    }
  });

  it("4. Validates invalid req.body cleanly via validate(productContentSchema)", () => {
    const req = { body: { name: "", imageUrl: "", notes: "" }, query: {}, params: {} };
    const res = createMockRes();
    const next = jest.fn();

    validate(productContentSchema)(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(400);
    expect(err.isOperational).toBe(true);
  });

  it("5. logAiFailure redacts secrets/API keys and includes requestId/module/stage; errorHandler hides stack in production", () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      const secretErr = new Error(
        "Failed calling https://generativelanguage.googleapis.com?key=AIzaSySecretKey1234567890 and Bearer sk-or-v1-secretkey999"
      );
      logAiFailure("http-error", secretErr, "gemini", {
        requestId: "trc-abc123",
        module: "ai-intelligence",
      });

      const loggedObj = errorSpy.mock.calls[0][1];
      expect(loggedObj.requestId).toBe("trc-abc123");
      expect(loggedObj.module).toBe("ai-intelligence");
      expect(loggedObj.stage).toBe("http-error");
      expect(loggedObj.provider).toBe("gemini");
      expect(loggedObj.errorName).toBe("Error");
      expect(loggedObj.message).not.toContain("AIzaSySecretKey1234567890");
      expect(loggedObj.message).not.toContain("sk-or-v1-secretkey999");
      expect(loggedObj.stack).toBeUndefined();

      // Production errorHandler response for /api/admin/ai returns Vietnamese without raw stack
      const req = {
        originalUrl: "/api/admin/ai/intelligence/overview",
        traceId: "trc-prod-01",
        headers: {},
      };
      const res = createMockRes();
      errorHandler(new TypeError("Internal bug"), req, res, jest.fn());
      expect(res.statusCode).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.stack).toBeUndefined();
      expect(res.body.message).toBe("Trợ lý AI hiện chưa thể xử lý yêu cầu. Vui lòng thử lại.");
    } finally {
      process.env.NODE_ENV = prevEnv;
      errorSpy.mockRestore();
    }
  });

  it("6. Product content controller coerces body and passes price safely", async () => {
    mockGenerateProductContent.mockResolvedValueOnce({ name: "Đầm Lụa", aiEnhanced: true });
    const req = {
      body: { name: "Đầm Lụa", price: "2500000" },
      ip: "127.0.0.1",
      get: () => "ua",
      user: { userId: "admin-1" },
    };
    const res = createMockRes();
    const next = jest.fn();

    await productContentGenerateController(req, res, next);
    expect(mockGenerateProductContent).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Đầm Lụa", price: 2500000 })
    );
    expect(res.statusCode).toBe(200);
  });
});
