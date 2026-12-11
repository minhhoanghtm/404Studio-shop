import { test, mock } from "node:test";
import assert from "node:assert/strict";
import adminAiAgentService from "../services/adminAiAgent.service.js";
import aiRouter from "../services/aiRouter.service.js";
import AdminAiConversation from "../models/adminAiConversation.model.js";
import AdminAiAuditLog from "../models/adminAiAuditLog.model.js";

test("Admin AI Copilot honors no-tool honesty rule when toolCalls is empty (no tool for domain)", async () => {
  let capturedFinalPrompt = "";
  const findConv = mock.method(AdminAiConversation, "findOne", async () => ({
    _id: "conv-honest-1",
    messages: [],
    save: async () => {},
  }));
  const saveProto = mock.method(AdminAiConversation.prototype, "save", async function () {
    return this;
  });
  const auditMock = mock.method(AdminAiAuditLog, "create", async () => ({}));

  let callNum = 0;
  const chatMock = mock.method(aiRouter, "executeChatWithFallback", async ({ messages }) => {
    callNum += 1;
    if (callNum === 1) {
      return {
        message: JSON.stringify({ intent: "GENERAL_CHAT", toolCalls: [] }),
        model: "mock",
        primaryProvider: "gemini",
      };
    }
    capturedFinalPrompt = messages.map((m) => m.content).join("\n");
    return {
      message: "Tôi chưa có công cụ tra cứu trực tiếp nhật ký kiểm toán. Vui lòng xem tại trang Nhật ký hệ thống (/admin/audit-logs).",
      model: "mock",
      primaryProvider: "gemini",
    };
  });

  try {
    const res = await adminAiAgentService.processAdminChat(
      "Kiểm tra chi tiết nhật ký đối soát cổng thanh toán hôm nay?",
      { conversationId: "000000000000000000000002" },
      { userId: "000000000000000000000001", role: "admin", email: "qa@atelier.local" }
    );
    assert.ok(capturedFinalPrompt.includes("STRICT GROUNDING RULE"));
    assert.ok(capturedFinalPrompt.includes("do not have a direct lookup tool for that domain"));
    assert.ok(capturedFinalPrompt.includes("TOOL_RESULTS: []"));
    assert.ok(capturedFinalPrompt.includes("strictly read-only"));
    assert.equal((res.toolCalls || []).length, 0);
    assert.ok(res.message.includes("chưa có công cụ tra cứu"));
  } finally {
    findConv.mock.restore();
    saveProto.mock.restore();
    chatMock.mock.restore();
  }
});

test("Admin AI Copilot fails closed when planner requests a non-existent tool and never claims data was queried", async () => {
  let capturedFinalPrompt = "";
  const findConv = mock.method(AdminAiConversation, "findOne", async () => ({
    _id: "conv-honest-2",
    messages: [],
    save: async () => {},
  }));
  const saveProto = mock.method(AdminAiConversation.prototype, "save", async function () {
    return this;
  });
  const auditMock = mock.method(AdminAiAuditLog, "create", async () => ({}));

  let callNum = 0;
  const chatMock = mock.method(aiRouter, "executeChatWithFallback", async ({ messages }) => {
    callNum += 1;
    if (callNum === 1) {
      return {
        message: JSON.stringify({
          intent: "BUSINESS_ANALYTICS",
          toolCalls: [{ name: "non_existent_lookup_tool", args: {} }],
        }),
        model: "mock",
        primaryProvider: "gemini",
      };
    }
    capturedFinalPrompt = messages.map((m) => m.content).join("\n");
    return {
      message: "Tôi chưa có công cụ tra cứu trực tiếp dữ liệu này nên không thể cung cấp số liệu.",
      model: "mock",
      primaryProvider: "gemini",
    };
  });

  try {
    const res = await adminAiAgentService.processAdminChat(
      "Cho tôi xem dữ liệu giả định từ tool không tồn tại",
      { conversationId: "000000000000000000000003" },
      { userId: "000000000000000000000001", role: "admin", email: "qa@atelier.local" }
    );
    assert.equal((res.toolCalls || []).length, 0);
    assert.ok(capturedFinalPrompt.includes("TOOL_RESULTS: []"));
    assert.ok(capturedFinalPrompt.includes("STRICT GROUNDING RULE"));
    assert.ok(res.message.includes("chưa có công cụ") || res.message.includes("không thể"));
    await assert.rejects(
      () => adminAiAgentService.executeTool("non_existent_lookup_tool", {}, { userId: "000000000000000000000001", role: "admin" }),
      /chưa được hỗ trợ|không tồn tại|not found|UNKNOWN_TOOL/i
    );
  } finally {
    findConv.mock.restore();
    saveProto.mock.restore();
    auditMock.mock.restore();
    chatMock.mock.restore();
  }
});
