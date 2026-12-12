import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeAndValidateAiOutput } from "../services/aiOutputGuard.js";

test("aiOutputGuard strips unexpected CJK characters like '补货' from Vietnamese responses", () => {
  const res = sanitizeAndValidateAiOutput("Cần 补货 gấp 3 sản phẩm sắp hết.", {
    userQuestion: "Kiểm tra tồn kho",
    sourceText: "Atelier QA Áo Sơ Mi",
  });
  assert.equal(res.modified, true);
  assert.equal(/[\u4e00-\u9fff]/.test(res.text), false);
  assert.ok(res.flags.includes("FOREIGN_SCRIPT_STRIPPED"));
});

test("aiOutputGuard preserves Japanese product name '神を信じる' when present in question or source data", () => {
  const res = sanitizeAndValidateAiOutput("Mẫu Áo 神を信じる hiện còn 10 sản phẩm trong kho.", {
    userQuestion: "Áo 神を信じる còn hàng không?",
    sourceText: JSON.stringify([{ name: "Áo 神を信じる", stock: 10 }]),
  });
  assert.equal(res.modified, false);
  assert.ok(res.text.includes("神を信じる"));
});

test("aiOutputGuard preserves Markdown table newlines when stripping foreign script", () => {
  const md = "| Sản phẩm | Tồn |\n| :--- | :---: |\n| Áo Lụa | 3 补货 |";
  const res = sanitizeAndValidateAiOutput(md, { userQuestion: "Tồn kho?" });
  assert.equal(res.modified, true);
  assert.ok(res.text.includes("\n| :--- | :---: |\n"));
  assert.equal(res.text.includes("补货"), false);
});

test("aiOutputGuard redacts internal tool names like get_inventory_summary and DB collections", () => {
  const res = sanitizeAndValidateAiOutput("Theo kết quả từ get_inventory_summary và product_variants, còn 3 mẫu.");
  assert.equal(res.modified, true);
  assert.equal(res.text.includes("get_inventory_summary"), false);
  assert.equal(res.text.includes("product_variants"), false);
  assert.ok(res.flags.includes("INTERNAL_TOOL_REDACTED"));
});

test("aiOutputGuard strips unverified self-claims like 'không có số liệu bịa đặt'", () => {
  const res = sanitizeAndValidateAiOutput("Báo cáo doanh thu tháng này là 7.450.000đ, không có số liệu bịa đặt.");
  assert.equal(res.modified, true);
  assert.equal(/không có số liệu bịa đặt/i.test(res.text), false);
  assert.ok(res.flags.includes("UNVERIFIED_CLAIM_STRIPPED"));
});

test("aiOutputGuard sanitizes NaNđ, undefined, and null display values", () => {
  const res = sanitizeAndValidateAiOutput(
    "Đơn hàng #123 - Tổng tiền: (NaNđ), trạng thái: undefined, ghi chú: null."
  );
  assert.equal(res.modified, true);
  assert.equal(/NaNđ|undefined|\bnull\b/i.test(res.text), false);
  assert.ok(res.flags.includes("INVALID_DISPLAY_VALUE_SANITIZED"));
});
