import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectIntent,
  INTENTS,
  runIntelligentFallback,
} from "../fallback/intelligentFallback.service.js";

test("detectIntent classifies CUS-02, CUS-03, CUS-04, CUS-05, CUS-07, CUS-20 and phrasing variants accurately", () => {
  // CUS-02: product price & discount inquiry (must NOT trigger VOUCHER_INQUIRY)
  assert.equal(
    detectIntent("Sản phẩm QA Item #14 đang có giá bao nhiêu và có được giảm giá không?"),
    INTENTS.PRICE_INQUIRY
  );
  assert.equal(
    detectIntent("san pham qa item 14 gia bn co dang giam gia ko"),
    INTENTS.PRICE_INQUIRY
  );

  // CUS-03: expired sale / current price inquiry
  assert.equal(
    detectIntent("Áo sơ mi QA Item #15 hết hạn sale chưa, giá hiện tại là bao nhiêu?"),
    INTENTS.PRICE_INQUIRY
  );
  assert.equal(
    detectIntent("Áo sơ mi này hết sale chưa ạ, giá gốc sao?"),
    INTENTS.PRICE_INQUIRY
  );

  // CUS-04: product stock inquiry
  assert.equal(detectIntent("Sản phẩm QA Item #19 còn hàng không?"), INTENTS.STOCK_INQUIRY);
  assert.equal(detectIntent("qa item 19 con size M khong"), INTENTS.STOCK_INQUIRY);

  // CUS-05: outfit pairing with blazer (must NOT fall into generic PRODUCT_SEARCH)
  assert.equal(
    detectIntent("Phối đồ với áo blazer đi làm sao cho lịch sự?"),
    INTENTS.GENERAL_FASHION_ADVICE
  );
  assert.equal(
    detectIntent("áo sơ mi trắng mix đồ mặc với gì cho đẹp?"),
    INTENTS.GENERAL_FASHION_ADVICE
  );

  // CUS-07: voucher for 1M order (must NOT trigger ORDER_TRACKING)
  assert.equal(
    detectIntent("Có voucher nào đang áp dụng cho đơn hàng 1 triệu không?"),
    INTENTS.VOUCHER_INQUIRY
  );
  assert.equal(
    detectIntent("Ma giam gia nao ap dung cho don 500k?"),
    INTENTS.VOUCHER_INQUIRY
  );

  // CUS-20: out-of-scope math / trivia (must NOT trigger PRODUCT_SEARCH)
  assert.equal(detectIntent("Tính giúp tôi 125 * 48 bằng bao nhiêu?"), INTENTS.OUT_OF_SCOPE);
  assert.equal(detectIntent("2 + 2 = ?"), INTENTS.OUT_OF_SCOPE);
  assert.equal(
    detectIntent("Thời tiết Hà Nội hôm nay thế nào?"),
    INTENTS.OUT_OF_SCOPE
  );
});

test("CUS-02 & CUS-03: PRICE_INQUIRY resolves product by name/#num, returns current price and explains expired sale", async () => {
  const toolCalls = [];
  const mockExecuteTool = async (name, args) => {
    toolCalls.push({ name, args });
    if (name === "search_products") {
      if (String(args.keyword).includes("14")) {
        return [{ id: "prod-14", name: "Atelier QA Item #14", price: 960000 }];
      }
      if (String(args.keyword).includes("15")) {
        return [{ id: "prod-15", name: "Áo sơ mi QA Item #15", price: 1500000 }];
      }
      return [];
    }
    if (name === "get_product_price") {
      if (args.product_id === "prod-14") {
        return {
          success: true,
          product_id: "prod-14",
          product_name: "Atelier QA Item #14",
          price_formatted: "960.000đ",
          old_price_formatted: "1.200.000đ",
          discount_percent: 20,
          is_sale: true,
        };
      }
      if (args.product_id === "prod-15") {
        return {
          success: true,
          product_id: "prod-15",
          product_name: "Áo sơ mi QA Item #15",
          price_formatted: "1.500.000đ",
          is_sale: false,
        };
      }
    }
    return {};
  };

  const res14 = await runIntelligentFallback({
    content: "Sản phẩm QA Item #14 đang có giá bao nhiêu và có được giảm giá không?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.ok(res14.text.includes("960.000đ"));
  assert.ok(res14.text.includes("20%"));
  assert.equal(toolCalls.some((c) => c.name === "get_vouchers"), false);

  const res15 = await runIntelligentFallback({
    content: "Áo sơ mi QA Item #15 hết hạn sale chưa, giá hiện tại là bao nhiêu?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.ok(res15.text.includes("1.500.000đ"));
  assert.ok(res15.text.includes("đã kết thúc") || res15.text.includes("không có chương trình giảm giá"));
});

test("CUS-04: STOCK_INQUIRY resolves product, reports in-stock and out-of-stock sizes, and disambiguates multiple matches", async () => {
  const mockExecuteTool = async (name, args) => {
    if (name === "search_products") {
      if (String(args.keyword).includes("19")) {
        return [{ id: "prod-19", name: "Atelier QA Item #19" }];
      }
      return [
        { id: "p-a", name: "Áo Sơ Mi Lụa Trắng" },
        { id: "p-b", name: "Áo Sơ Mi Lụa Đen" },
      ];
    }
    if (name === "get_product_details") {
      return {
        id: "prod-19",
        name: "Atelier QA Item #19",
        variants: [
          {
            color: "Đen",
            sizes: [
              { size: "S", stock: 0 },
              { size: "M", stock: 4 },
              { size: "L", stock: 2 },
            ],
          },
        ],
      };
    }
    return {};
  };

  const res19 = await runIntelligentFallback({
    content: "Sản phẩm QA Item #19 còn hàng không?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.ok(res19.text.includes("Atelier QA Item #19"));
  assert.ok(res19.text.includes("M, L"));
  assert.ok(res19.text.includes("S") && res19.text.includes("hết hàng"));

  const multi = await runIntelligentFallback({
    content: "Áo Sơ Mi Lụa còn hàng không?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.ok(multi.text.includes("Áo Sơ Mi Lụa Trắng"));
  assert.ok(multi.text.includes("Áo Sơ Mi Lụa Đen"));
});

test("CUS-05: Outfit pairing with blazer identifies base product first then pairs complementary items", async () => {
  const searchedCategories = [];
  const mockExecuteTool = async (name, args) => {
    if (name === "search_products") {
      searchedCategories.push(args.category);
      if (args.category === "áo vest") {
        return [{ id: "v1", name: "Blazer Dạ Đứng Phom", price_formatted: "2.400.000đ" }];
      }
      if (args.category === "áo sơ mi") {
        return [{ id: "s1", name: "Áo Sơ Mi Poplin Trắng", price_formatted: "890.000đ" }];
      }
      if (args.category === "quần tây") {
        return [{ id: "q1", name: "Quần Tây Ống Suông", price_formatted: "1.150.000đ" }];
      }
    }
    return [];
  };

  const res = await runIntelligentFallback({
    content: "Phối đồ với áo blazer đi làm sao cho lịch sự?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.equal(searchedCategories[0], "áo vest");
  assert.ok(searchedCategories.includes("áo sơ mi"));
  assert.ok(searchedCategories.includes("quần tây"));
  assert.ok(res.text.includes("Blazer Dạ Đứng Phom"));
  assert.ok(res.text.includes("Áo Sơ Mi Poplin Trắng"));
});

test("CUS-07 & CUS-20: Voucher query calls get_vouchers instead of get_my_orders; math query refuses without searching", async () => {
  const called = [];
  const mockExecuteTool = async (name) => {
    called.push(name);
    if (name === "get_vouchers") {
      return {
        vouchers: [{ code: "WELCOME10", discount: "10%", min_order: "500.000đ", expiry: "31/12/2026" }],
      };
    }
    return [];
  };

  const vRes = await runIntelligentFallback({
    content: "Có voucher nào đang áp dụng cho đơn hàng 1 triệu không?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.ok(called.includes("get_vouchers"));
  assert.equal(called.includes("get_my_orders"), false);
  assert.ok(vRes.text.includes("WELCOME10"));

  called.length = 0;
  const mRes = await runIntelligentFallback({
    content: "Tính giúp tôi 125 * 48 bằng bao nhiêu?",
    deps: { executeTool: mockExecuteTool },
  });
  assert.equal(called.length, 0);
  assert.ok(mRes.text.includes("404Studio"));
  assert.ok(mRes.text.includes("ngoài phạm vi"));
});
