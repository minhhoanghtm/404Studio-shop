import { jest } from "@jest/globals";
import {
  INTENTS,
  detectIntent,
  extractEntities,
  runIntelligentFallback,
} from "../fallback/intelligentFallback.service.js";
import {
  ResilientAIProvider,
  PROVIDER_ERROR_TYPES,
  classifyProviderError,
} from "../providers/createAIProvider.js";
import aiChatService from "../aiChat.service.js";
import ragService from "../../../ai/services/rag.service.js";

describe("Intelligent Fallback Response Engine & Provider Recovery", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("1. Intent detection covers all 16 intents (with and without diacritics)", () => {
    const cases = [
      ["Tìm áo vest nam phù hợp cho đám cưới", INTENTS.PRODUCT_SEARCH],
      ["tim ao vest nam phu hop cho dam cuoi", INTENTS.PRODUCT_SEARCH],
      ["Chi tiết chất liệu áo sơ mi lụa", INTENTS.PRODUCT_DETAIL],
      ["So sánh mẫu thứ nhất và mẫu thứ hai", INTENTS.PRODUCT_COMPARE],
      ["Gợi ý cho mình mẫu đi tiệc tối nay", INTENTS.PRODUCT_RECOMMENDATION],
      ["Mình cao 1m72 nặng 65kg mặc size gì", INTENTS.SIZE_RECOMMENDATION],
      ["Mẫu thứ hai giá bao nhiêu", INTENTS.PRICE_INQUIRY],
      ["Loại thứ hai có size M không", INTENTS.STOCK_INQUIRY],
      ["Kiểm tra đơn hàng của tôi", INTENTS.ORDER_TRACKING],
      ["Xem giỏ hàng hiện tại", INTENTS.CART_VIEW],
      ["Phí ship và thời gian giao hàng thế nào", INTENTS.SHIPPING_POLICY],
      ["Chính sách đổi trả hoàn tiền trong bao lâu", INTENTS.RETURN_POLICY],
      ["Hiện có mã giảm giá voucher nào không", INTENTS.VOUCHER_INQUIRY],
      ["Địa chỉ cửa hàng ở đâu vậy shop", INTENTS.STORE_INFORMATION],
      ["Cách phối đồ phong cách tối giản đi làm", INTENTS.GENERAL_FASHION_ADVICE],
      ["Cho tôi gặp nhân viên hỗ trợ", INTENTS.HUMAN_SUPPORT],
      ["Xin chào shop", INTENTS.GENERAL_GREETING],
    ];

    for (const [prompt, expected] of cases) {
      expect(detectIntent(prompt)).toBe(expected);
    }
  });

  test("2. Context & entity extraction parses category, occasion, gender, color, size, price, ordinal", () => {
    const e1 = extractEntities("Tìm áo vest nam màu xanh navy dưới 3 triệu phù hợp cho đám cưới");
    expect(e1.category).toBe("áo vest");
    expect(e1.gender).toBe("nam");
    expect(e1.color).toBe("xanh navy");
    expect(e1.maxPrice).toBe(3_000_000);
    expect(e1.occasion).toBe("đám cưới");

    const memory = {
      lastProductId: "prod_1",
      lastProducts: [
        { id: "prod_1", name: "Áo Vest 1", price_number: 2500000 },
        { id: "prod_2", name: "Áo Vest 2", price_number: 3200000 },
      ],
    };
    const e2 = extractEntities("Loại thứ hai có size M không?", memory);
    expect(e2.ordinalIndex).toBe(1);
    expect(e2.targetProductId).toBe("prod_2");
    expect(e2.size).toBe("M");
    expect(e2.isFollowUp).toBe(true);
  });

  test("3. Provider recovery handles INVALID_MODEL, 401, 402, 429, timeout, 500 and recovers primary", async () => {
    expect(classifyProviderError(Object.assign(new Error("Invalid model"), { status: 400 })).type).toBe(
      PROVIDER_ERROR_TYPES.INVALID_MODEL
    );
    expect(classifyProviderError(Object.assign(new Error("Unauthorized"), { status: 401 })).type).toBe(
      PROVIDER_ERROR_TYPES.AUTH_ERROR
    );
    expect(classifyProviderError(Object.assign(new Error("Insufficient credit"), { status: 402 })).type).toBe(
      PROVIDER_ERROR_TYPES.INSUFFICIENT_CREDIT
    );
    expect(classifyProviderError(Object.assign(new Error("Rate limit"), { status: 429 })).type).toBe(
      PROVIDER_ERROR_TYPES.RATE_LIMIT
    );
    expect(classifyProviderError(Object.assign(new Error("Request timeout"), { code: "ETIMEDOUT" })).type).toBe(
      PROVIDER_ERROR_TYPES.TIMEOUT
    );

    // Primary fails with 429, backup succeeds
    let primaryCalls = 0;
    let backupCalls = 0;
    const manager = new ResilientAIProvider(
      [
        {
          name: "primary",
          instance: {
            chat: async () => {
              primaryCalls += 1;
              throw Object.assign(new Error("Too many requests"), { status: 429 });
            },
          },
        },
        {
          name: "backup",
          instance: {
            chat: async () => {
              backupCalls += 1;
              return { content: "Trả lời từ backup LLM", usage: { total_tokens: 10 } };
            },
          },
        },
      ],
      { cooldownMs: 50, maxTransientRetries: 1 }
    );

    const res1 = await manager.chat({ messages: [] });
    expect(res1.content).toBe("Trả lời từ backup LLM");
    expect(primaryCalls).toBe(1);
    expect(backupCalls).toBe(1);

    // Timeout retries once on transient error before failing over
    let timeoutAttempts = 0;
    const timeoutManager = new ResilientAIProvider(
      [
        {
          name: "slow_primary",
          instance: {
            chat: async () => {
              timeoutAttempts += 1;
              throw Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
            },
          },
        },
        {
          name: "fast_backup",
          instance: {
            chat: async () => ({ content: "Backup OK", usage: { total_tokens: 5 } }),
          },
        },
      ],
      { cooldownMs: 50, maxTransientRetries: 1 }
    );
    const res2 = await timeoutManager.chat({ messages: [] });
    expect(timeoutAttempts).toBe(2); // 1 initial + 1 transient retry
    expect(res2.content).toBe("Backup OK");

    // All providers fail -> throws ALL_AI_PROVIDERS_UNAVAILABLE
    const allDown = new ResilientAIProvider(
      [
        {
          name: "p1",
          instance: { chat: async () => { throw Object.assign(new Error("500"), { status: 500 }); } },
        },
        {
          name: "p2",
          instance: { chat: async () => { throw Object.assign(new Error("401"), { status: 401 }); } },
        },
      ],
      { cooldownMs: 10, maxTransientRetries: 0 }
    );
    await expect(allDown.chat({ messages: [] })).rejects.toThrow("ALL_AI_PROVIDERS_UNAVAILABLE");

    // Recovery back to primary when it comes back online after cooldown
    let primaryRecovered = false;
    const recoveryManager = new ResilientAIProvider(
      [
        {
          name: "primary",
          instance: {
            chat: async () => {
              if (!primaryRecovered) throw Object.assign(new Error("503"), { status: 503 });
              return { content: "Primary recovered" };
            },
          },
        },
        {
          name: "backup",
          instance: {
            chat: async () => ({ content: "Backup active" }),
          },
        },
      ],
      { cooldownMs: 10, maxTransientRetries: 0 }
    );
    expect((await recoveryManager.chat({ messages: [] })).content).toBe("Backup active");
    primaryRecovered = true;
    await new Promise((r) => setTimeout(r, 20));
    expect((await recoveryManager.chat({ messages: [] })).content).toBe("Primary recovered");
  });

  test("4. SearchProducts succeeds when LLM fails & preserves conversation memory across follow-ups", async () => {
    const mockProducts = [
      { id: "p1", name: "Áo Vest Wool Ý", slug: "ao-vest-wool-y", price_number: 3500000 },
      { id: "p2", name: "Áo Vest Linen Đám Cưới", slug: "ao-vest-linen", price_number: 2900000 },
    ];
    const p2Details = {
      id: "p2",
      name: "Áo Vest Linen Đám Cưới",
      variants: [
        {
          color: "Đen",
          sizes: [
            { size: "M", stock: 4 },
            { size: "S", stock: 0 },
          ],
        },
      ],
    };

    const executeToolMock = jest.fn(async (toolName, args) => {
      if (toolName === "search_products") return mockProducts;
      if (toolName === "get_product_details" && args.product_id === "p2") return p2Details;
      if (toolName === "get_product_price" && args.product_id === "p2") {
        return {
          success: true,
          product_id: "p2",
          product_name: "Áo Vest Linen Đám Cưới",
          price_formatted: "2.900.000đ",
          is_sale: false,
        };
      }
      return null;
    });

    // Turn 1: Search
    const turn1 = await runIntelligentFallback({
      content: "Tìm áo vest phù hợp cho đám cưới",
      memory: {},
      deps: { executeTool: executeToolMock },
    });
    expect(turn1.intent).toBe(INTENTS.PRODUCT_SEARCH);
    expect(turn1.products).toHaveLength(2);
    expect(turn1.text.toLowerCase()).toContain("tìm thấy");
    expect(turn1.nextMemory.lastProducts[1].id).toBe("p2");

    // Turn 2: Follow-up on 2nd product ("Loại thứ hai có size M không?")
    const turn2 = await runIntelligentFallback({
      content: "Loại thứ hai có size M không?",
      memory: turn1.nextMemory,
      deps: { executeTool: executeToolMock },
    });
    expect(turn2.intent).toBe(INTENTS.STOCK_INQUIRY);
    expect(turn2.text).toContain("Áo Vest Linen Đám Cưới");
    expect(turn2.text).toContain("còn size M");
    expect(turn2.nextMemory.lastProductId).toBe("p2");

    // Turn 3: Follow-up on same product ("Có màu đen không?")
    const turn3 = await runIntelligentFallback({
      content: "Có màu đen không?",
      memory: turn2.nextMemory,
      deps: { executeTool: executeToolMock },
    });
    expect(turn3.intent).toBe(INTENTS.STOCK_INQUIRY);
    expect(turn3.text).toContain("Áo Vest Linen Đám Cưới");
    expect(turn3.text).toContain("có màu đen");

    // Turn 4: Price follow-up
    const turn4 = await runIntelligentFallback({
      content: "Mẫu thứ hai giá bao nhiêu?",
      memory: turn1.nextMemory,
      deps: { executeTool: executeToolMock },
    });
    expect(turn4.intent).toBe(INTENTS.PRICE_INQUIRY);
    expect(turn4.text).toContain("2.900.000đ");
  });

  test("5. Missing information, non-existent product, and empty search results return natural Vietnamese prompts without technical errors", async () => {
    const emptyToolMock = jest.fn(async (toolName) => {
      if (toolName === "search_products") return [];
      if (toolName === "get_product_details") return { success: false, message: "Not found" };
      return null;
    });

    const missingSize = await runIntelligentFallback({
      content: "Tư vấn size giúp mình",
      memory: {},
      deps: { executeTool: emptyToolMock },
    });
    expect(missingSize.intent).toBe(INTENTS.SIZE_RECOMMENDATION);
    expect(missingSize.text).toContain("chiều cao");
    expect(missingSize.text).toContain("cân nặng");

    const notFoundStock = await runIntelligentFallback({
      content: "Sản phẩm Áo Khoác XYZ123 có size L không?",
      memory: { lastProductId: "nonexistent_id" },
      deps: { executeTool: emptyToolMock },
    });
    expect(notFoundStock.intent).toBe(INTENTS.STOCK_INQUIRY);
    expect(notFoundStock.text).toContain("không tìm thấy");

    const noProducts = await runIntelligentFallback({
      content: "Tìm áo vest màu tím neon dưới 50k",
      memory: {},
      deps: { executeTool: emptyToolMock },
    });
    expect(noProducts.intent).toBe(INTENTS.PRODUCT_SEARCH);
    expect(noProducts.text).toContain("chưa tìm thấy sản phẩm");
    expect(noProducts.text).not.toMatch(/401|402|429|500|INVALID_MODEL|fallback/i);
  });

  test("6. AiChatService end-to-end: normal LLM vs LLM failure never leaks technical errors", async () => {
    jest.spyOn(ragService, "retrieveContext").mockResolvedValue({
      chunks: [],
      sources: [],
      promptInjectionDetected: false,
    });

    // Normal LLM
    aiChatService.setProvider({
      chat: async () => ({
        content: "Chào quý khách, mẫu áo vest này có giá 3.500.000đ.",
        usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
      }),
    });
    const okRes = await aiChatService.sendMessage(null, { content: "Xin chào" }, { role: "guest" });
    expect(okRes.aiMessage.content).toContain("3.500.000đ");

    // Failing LLM -> Intelligent Fallback executes cleanly
    aiChatService.setProvider({
      chat: async () => {
        throw Object.assign(new Error("INVALID_MODEL: model xyz failed with 429"), { status: 429 });
      },
    });
    const fallbackRes = await aiChatService.sendMessage(
      null,
      { content: "Chính sách đổi trả thế nào?" },
      { role: "guest" }
    );
    expect(fallbackRes.aiMessage.content).toContain("7 ngày");
    expect(fallbackRes.aiMessage.content).not.toMatch(/INVALID_MODEL|429|sự cố|dự phòng/i);
  });
});
