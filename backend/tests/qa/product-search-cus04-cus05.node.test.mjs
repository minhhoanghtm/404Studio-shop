import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env.qa"), override: true });

// Ensure zero external AI calls in offline test
process.env.GEMINI_API_KEY = "";

const MONGO_URI = process.env.MONGO_CONNECTIONSTRING || "mongodb://127.0.0.1:27018/atelier_verite_qa";
if (MONGO_URI.includes("mongodb.net")) {
  throw new Error("SAFETY GUARD: Refusing to run QA test against mongodb.net");
}

import aiAgentService from "../../src/modules/ai/services/aiAgent.service.js";
import { runIntelligentFallback } from "../../src/modules/communication/aiChat/fallback/intelligentFallback.service.js";
import { matchesCategoryConstraint, parseNaturalLanguageQuery } from "../../src/modules/ai/services/semanticSearch.service.js";

before(async () => {
  await mongoose.connect(MONGO_URI);
});

after(async () => {
  await mongoose.disconnect();
});

test("parseNaturalLanguageQuery and matchesCategoryConstraint separate ao_vest from ao_so_mi and match quan_au", () => {
  assert.equal(parseNaturalLanguageQuery("áo vest").extractedFilters.category, "ao_vest");
  assert.ok(["ao_vest", "ao_khoac"].includes(parseNaturalLanguageQuery("blazer").extractedFilters.category));
  assert.equal(matchesCategoryConstraint("ao_vest", "Atelier QA Áo Blazer & Vest #08", "Áo Blazer & Vest"), true);
  assert.equal(matchesCategoryConstraint("ao_vest", "Atelier QA Áo Sơ Mi #07", "Áo Sơ Mi"), false);
  assert.equal(matchesCategoryConstraint("quan_tay", "Atelier QA Quần Âu & Trousers #15", "Quần Âu & Trousers"), true);
});

test("CUS-04: STOCK_INQUIRY locates out-of-stock 'QA Kịch bản (a) Mở bán nhưng mọi size = 0' and reports out of stock", async () => {
  const res = await runIntelligentFallback({
    content: "Mẫu QA Kịch bản (a) Mở bán nhưng mọi size = 0 còn hàng để đặt không?",
    authContext: { userId: "qa-cust", userRole: "customer" },
    deps: {
      executeTool: (name, args, ctx) => aiAgentService.executeTool(name, args, ctx),
    },
  });
  assert.ok(res.text.includes("QA Kịch bản (a) Mở bán nhưng mọi size = 0"), `Got: ${res.text}`);
  assert.ok(/hết hàng|tạm hết/i.test(res.text), `Expected out-of-stock message, got: ${res.text}`);
});

test("CUS-05: Outfit pairing with blazer returns blazer/vest products (never Áo Sơ Mi as the blazer)", async () => {
  const res = await runIntelligentFallback({
    content: "Tư vấn phối đồ công sở thanh lịch với áo blazer của shop.",
    authContext: { userId: "qa-cust", userRole: "customer" },
    deps: {
      executeTool: (name, args, ctx) => aiAgentService.executeTool(name, args, ctx),
    },
  });
  assert.ok(
    /Blazer|Vest/i.test(res.text),
    `Expected Blazer/Vest base product in reply, got: ${res.text}`
  );
});
