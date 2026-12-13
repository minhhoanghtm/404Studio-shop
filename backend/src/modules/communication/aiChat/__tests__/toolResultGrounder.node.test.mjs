import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureToolResultGrounding } from "../utils/toolResultGrounder.js";

test("CUS-02: intro-only LLM reply after get_product_price gets exact price & discount appended deterministically", () => {
  const res = ensureToolResultGrounding({
    finalResponse: "Dưới đây là thông tin giá bán của sản phẩm Atelier QA Áo Sơ Mi #13 tại 404Studio:",
    userQuestion: "Sản phẩm Atelier QA Áo Sơ Mi #13 hiện giá bao nhiêu, có đang giảm giá không?",
    toolExecutions: [
      {
        name: "get_product_price",
        result: {
          success: true,
          product_name: "Atelier QA Áo Sơ Mi #13",
          price_number: 1612500,
          price_formatted: "1.612.500đ",
          old_price_formatted: "2.150.000đ",
          is_sale: true,
          discount_percent: 25,
        },
      },
    ],
  });
  assert.equal(res.groundedFallbackApplied, true);
  assert.ok(res.text.includes("1.612.500đ"));
  assert.ok(res.text.includes("2.150.000đ"));
  assert.ok(res.text.includes("25%"));
});

test("Already-grounded LLM reply is left untouched", () => {
  const original = "Sản phẩm Atelier QA Áo Sơ Mi #13 hiện đang bán với giá 1.612.500đ (giảm 25%).";
  const res = ensureToolResultGrounding({
    finalResponse: original,
    userQuestion: "Giá bao nhiêu?",
    toolExecutions: [
      {
        name: "get_product_price",
        result: {
          success: true,
          product_name: "Atelier QA Áo Sơ Mi #13",
          price_number: 1612500,
          price_formatted: "1.612.500đ",
          old_price_formatted: "2.150.000đ",
          is_sale: true,
          discount_percent: 25,
        },
      },
    ],
  });
  assert.equal(res.groundedFallbackApplied, false);
  assert.equal(res.text, original);
});

test("CUS-04 & CUS-07: intro-only replies after get_product_details and get_vouchers get grounded facts", () => {
  const oos = ensureToolResultGrounding({
    finalResponse: "Dưới đây là thông tin tồn kho sản phẩm:",
    userQuestion: "Mẫu QA Kịch bản (a) còn hàng để đặt không?",
    toolExecutions: [
      {
        name: "get_product_details",
        result: { name: "QA Kịch bản (a) Mở bán nhưng mọi size = 0", stock: 0, variants: [{ color: "Đen", sizes: [{ size: "M", stock: 0 }] }] },
      },
    ],
  });
  assert.equal(oos.groundedFallbackApplied, true);
  assert.ok(oos.text.includes("tạm hết hàng"));

  const vouchers = ensureToolResultGrounding({
    finalResponse: "Dưới đây là các mã ưu đãi của shop:",
    userQuestion: "Có voucher nào không?",
    toolExecutions: [
      {
        name: "get_vouchers",
        result: [{ code: "QAWELCOME10", discount: "Giảm 10%", min_order: "Đơn tối thiểu 500.000đ" }],
      },
    ],
  });
  assert.equal(vouchers.groundedFallbackApplied, true);
  assert.ok(vouchers.text.includes("QAWELCOME10"));
});
