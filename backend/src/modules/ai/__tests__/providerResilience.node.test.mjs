import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { adminAiChatController } from "../adminAi.controller.js";
import adminAiAgentService from "../services/adminAiAgent.service.js";
import aiRouter from "../services/aiRouter.service.js";
import providerRegistry from "../providers/ProviderRegistry.js";
import AdminAiSettings from "../models/adminAiSettings.model.js";
import usageCostTracker from "../services/usageCostTracker.service.js";

test("adminAiChatController returns friendly Vietnamese AI_TEMPORARILY_UNAVAILABLE without leaking GEMINI_BILLING_REQUIRED", async () => {
  const procMock = mock.method(adminAiAgentService, "processAdminChat", async () => {
    const err = new Error("GEMINI_BILLING_REQUIRED: Provider billing or credits are required.");
    err.statusCode = 502;
    err.provider = "gemini";
    throw err;
  });

  const req = {
    body: { message: "Doanh thu hôm nay?" },
    user: { userId: "u1", role: "admin", email: "qa@atelier.local" },
    protocol: "http",
    get: () => process.env.QA_API_HOST || "127.0.0.1",
    headers: {},
    ip: "127.0.0.1",
  };
  let statusCode = 200;
  let body = null;
  const res = {
    status(s) {
      statusCode = s;
      return this;
    },
    json(j) {
      body = j;
      return this;
    },
  };

  try {
    await adminAiChatController(req, res, (err) => {
      throw err;
    });
    assert.equal(statusCode, 503);
    assert.equal(body.success, false);
    assert.equal(body.code, "AI_TEMPORARILY_UNAVAILABLE");
    assert.equal(body.retryable, true);
    assert.equal(/GEMINI_BILLING_REQUIRED|502/i.test(body.message), false);
  } finally {
    procMock.mock.restore();
  }
});

test("aiRouter.executeChatWithFallback retries transient 429 error and succeeds on 2nd attempt", async () => {
  let calls = 0;
  const fakeProvider = {
    id: "gemini",
    chat: async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error("429 Too Many Requests");
      }
      return { message: "OK", model: "gemini-test", usage: { inputTokens: 1, outputTokens: 1 } };
    },
  };

  const resolveMock = mock.method(aiRouter, "resolveProvider", async () => fakeProvider);
  const settingsMock = mock.method(AdminAiSettings, "getSettings", async () => ({ fallbackEnabled: false }));
  const usageMock = mock.method(usageCostTracker, "recordUsage", async () => {});

  try {
    const res = await aiRouter.executeChatWithFallback({
      messages: [{ role: "user", content: "hi" }],
      requestedProvider: "gemini",
    });
    assert.equal(calls, 2);
    assert.equal(res.message, "OK");
  } finally {
    resolveMock.mock.restore();
    settingsMock.mock.restore();
    usageMock.mock.restore();
  }
});

test("aiRouter does NOT retry BILLING_REQUIRED and trips circuit breaker for subsequent calls", async () => {
  aiRouter.providerCooldowns.clear();
  let calls = 0;
  const billingProvider = {
    id: "gemini",
    chat: async () => {
      calls += 1;
      const err = new Error("GEMINI_BILLING_REQUIRED: Provider billing or credits are required.");
      err.code = "BILLING_REQUIRED";
      throw err;
    },
  };

  const resolveMock = mock.method(aiRouter, "resolveProvider", async () => billingProvider);
  const settingsMock = mock.method(AdminAiSettings, "getSettings", async () => ({ fallbackEnabled: false }));

  try {
    await assert.rejects(
      aiRouter.executeChatWithFallback({ messages: [{ role: "user", content: "hi" }], requestedProvider: "gemini" }),
      /BILLING_REQUIRED/
    );
    assert.equal(calls, 1, "Billing error must NOT retry");
    assert.equal(aiRouter.isProviderCoolingDown("gemini"), true, "Circuit breaker must trip for gemini");

    await assert.rejects(
      aiRouter.executeChatWithFallback({ messages: [{ role: "user", content: "hi2" }], requestedProvider: "gemini" }),
      /AI_TEMPORARILY_UNAVAILABLE/
    );
    assert.equal(calls, 1, "Second call must fail fast via circuit breaker without calling provider");
  } finally {
    aiRouter.providerCooldowns.clear();
    resolveMock.mock.restore();
    settingsMock.mock.restore();
  }
});
