import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAiChatResponse } from "./lib/responseParser.mjs";

test("parseAiChatResponse extracts customer-stylist data.aiMessage.content and ignores outer status message", () => {
  const res = parseAiChatResponse({
    success: true,
    message: "AI chat message processed successfully",
    data: {
      conversationId: "conv-1",
      aiMessage: {
        content: "Mẫu Áo Sơ Mi #13 đang có giá ưu đãi 1.612.500đ.",
        metadata: { toolCalls: [{ name: "searchProducts" }] },
      },
    },
  });
  assert.equal(res.message, "Mẫu Áo Sơ Mi #13 đang có giá ưu đãi 1.612.500đ.");
  assert.equal(res.conversationId, "conv-1");
  assert.equal(res.toolCalls.length, 1);
});

test("parseAiChatResponse extracts admin-copilot data.message and data.toolCalls", () => {
  const res = parseAiChatResponse({
    success: true,
    message: "Admin AI Copilot đã xử lý yêu cầu thành công",
    data: {
      message: "Hiện có 3 sản phẩm hết hàng.",
      toolCalls: [{ name: "get_inventory_summary" }],
      conversationId: "adm-1",
    },
  });
  assert.equal(res.message, "Hiện có 3 sản phẩm hết hàng.");
  assert.deepEqual(res.toolCalls, [{ name: "get_inventory_summary" }]);
});

test("parseAiChatResponse does not return outer success message when data has no reply", () => {
  const res = parseAiChatResponse({
    success: true,
    message: "AI chat message processed successfully",
    data: {},
  });
  assert.equal(res.message, "");
});
