import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeAndValidateAiOutput } from "../services/aiOutputGuard.js";

test("aiOutputGuard strips CJK characters like '补货' from Vietnamese responses", () => {
  const res = sanitizeAndValidateAiOutput("Cần 补货 gấp 3 sản phẩm sắp hết.");
  assert.equal(res.modified, true);
  assert.equal(/[\u4e00-\u9fff]/.test(res.text), false);
  assert.ok(res.flags.includes("FOREIGN_SCRIPT_STRIPPED"));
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
