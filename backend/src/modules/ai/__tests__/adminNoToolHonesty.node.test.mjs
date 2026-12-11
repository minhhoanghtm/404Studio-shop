import { test, mock } from "node:test";
import assert from "node:assert/strict";
import adminAiAgentService from "../services/adminAiAgent.service.js";
import aiRouter from "../services/aiRouter.service.js";
import AdminAiConversation from "../models/adminAiConversation.model.js";

test("Admin AI Copilot honors no-tool honesty rule in prompt when TOOL_RESULTS is empty", async () => {
  let capturedSystemOrUser = "";
  const findConv = mock.method(AdminAiConversation, "findOne", async () => ({
    _id: "conv-honest-1",
    messages: [],
    save: async () => {},
  }));
  const saveProto = mock.method(AdminAiConversation.prototype, "save", async function () {
    return this;
  });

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
    capturedSystemOrUser = messages.map((m) => m.content).join("\n");
    return {
      message: "Tôi chưa có công cụ tra cứu trực tiếp mã voucher. Vui lòng xem tại trang Quản lý Voucher (/admin/coupons).",
      model: "mock",
      primaryProvider: "gemini",
    };
  });

  try {
    const res = await adminAiAgentService.processAdminChat(
      "Hiện tại có những mã voucher nào đang hoạt động?",
      { conversationId: "000000000000000000000002" },
      { userId: "000000000000000000000001", role: "admin", email: "qa@atelier.local" }
    );
    assert.ok(capturedSystemOrUser.includes("Tôi chưa có công cụ tra cứu trực tiếp dữ liệu này"));
    assert.ok(res.message.includes("chưa có công cụ tra cứu"));
  } finally {
    findConv.mock.restore();
    saveProto.mock.restore();
    chatMock.mock.restore();
  }
});
