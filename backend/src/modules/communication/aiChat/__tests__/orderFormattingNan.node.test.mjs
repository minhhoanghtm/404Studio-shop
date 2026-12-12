import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatVnd,
  runIntelligentFallback,
} from "../fallback/intelligentFallback.service.js";
import { sanitizeAndValidateAiOutput } from "../../../ai/services/aiOutputGuard.js";

test("formatVnd handles formatted currency strings, numbers, null, undefined, and NaN without emitting NaNđ", () => {
  assert.equal(formatVnd(3150000), "3.150.000đ");
  assert.equal(formatVnd("3.150.000đ"), "3.150.000đ");
  assert.equal(formatVnd("3,150,000 VND"), "3.150.000đ");
  assert.equal(formatVnd(null), "Chưa cập nhật");
  assert.equal(formatVnd(undefined), "Chưa cập nhật");
  assert.equal(formatVnd(Number.NaN), "Chưa cập nhật");
  assert.equal(formatVnd("NaNđ"), "Chưa cập nhật");
});

test("ORDER_TRACKING fallback never renders (NaNđ) even when tool returns formatted string or missing total_price", async () => {
  const mockExecuteTool = async (name) => {
    if (name === "get_my_orders") {
      return {
        orders: [
          {
            order_id: "ORD-1001",
            status: "Pending",
            total_price: "3.150.000đ",
            total_price_number: 3150000,
            total_price_formatted: "3.150.000đ",
            created_at: "2026-12-10T00:00:00Z",
          },
          {
            order_id: "ORD-1002",
            status: "Processing",
            total_price: null,
            created_at: "2026-12-11T00:00:00Z",
          },
        ],
      };
    }
    return {};
  };

  const result = await runIntelligentFallback({
    content: "Kiểm tra đơn hàng của tôi",
    authContext: { userId: "user-123", isAuthenticated: true },
    deps: { executeTool: mockExecuteTool },
    memory: {},
  });

  const guarded = sanitizeAndValidateAiOutput(result.text);
  assert.equal(/NaN|undefined|null/i.test(guarded.text), false, `Unexpected invalid token in: ${guarded.text}`);
  assert.ok(guarded.text.includes("3.150.000đ"));
  assert.ok(guarded.text.includes("Chưa cập nhật"));
});
