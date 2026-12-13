import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toGeminiFunctionDeclarations,
  serializeMessagesToGemini,
  parseGeminiResponse,
} from "../providers/geminiFunctionCalling.js";
import { GeminiProvider as CustomerGeminiProvider } from "../../communication/aiChat/providers/GeminiProvider.js";
import aiAgentService from "../services/aiAgent.service.js";

test("toGeminiFunctionDeclarations converts real shopTools to valid Gemini functionDeclarations", () => {
  const shopTools = aiAgentService.getToolDefinitions();
  const decls = toGeminiFunctionDeclarations(shopTools);
  assert.ok(Array.isArray(decls));
  assert.equal(decls.length, 1);
  const fns = decls[0].functionDeclarations;
  assert.ok(fns.length >= 6);
  const names = new Set(fns.map((f) => f.name));
  for (const req of ["search_products", "get_product_price", "get_product_details", "get_vouchers", "check_order_status", "get_my_orders"]) {
    assert.ok(names.has(req), `Missing tool declaration: ${req}`);
  }
});

test("parseGeminiResponse extracts single & multiple functionCall parts and handles missing args", () => {
  const single = parseGeminiResponse({
    candidates: [
      {
        content: {
          parts: [{ functionCall: { name: "get_product_price", args: { keyword: "#13" } } }],
        },
      },
    ],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
  });
  assert.equal(single.toolCalls.length, 1);
  assert.equal(single.toolCalls[0].name, "get_product_price");
  assert.deepEqual(single.toolCalls[0].args, { keyword: "#13" });

  const multiAndInvalidArgs = parseGeminiResponse({
    candidates: [
      {
        content: {
          parts: [
            { functionCall: { name: "search_products", args: { keyword: "blazer" } } },
            { functionCall: { name: "get_vouchers", args: null } },
          ],
        },
      },
    ],
  });
  assert.equal(multiAndInvalidArgs.toolCalls.length, 2);
  assert.deepEqual(multiAndInvalidArgs.toolCalls[1].args, {});
});

test("serializeMessagesToGemini groups consecutive tool responses and maps systemInstruction", () => {
  const { systemInstruction, contents } = serializeMessagesToGemini([
    { role: "system", content: "You are a fashion stylist." },
    { role: "user", content: "Tìm áo sơ mi và voucher" },
    {
      role: "assistant",
      tool_calls: [
        { id: "c1", name: "search_products", args: { keyword: "áo sơ mi" } },
        { id: "c2", name: "get_vouchers", args: {} },
      ],
    },
    { role: "tool", name: "search_products", tool_call_id: "c1", content: JSON.stringify([{ id: "p1" }]) },
    { role: "tool", name: "get_vouchers", tool_call_id: "c2", content: JSON.stringify([{ code: "WELCOME10" }]) },
  ]);

  assert.equal(systemInstruction.parts[0].text, "You are a fashion stylist.");
  assert.equal(contents.length, 3);
  assert.equal(contents[1].role, "model");
  assert.equal(contents[1].parts.length, 2);
  assert.equal(contents[2].role, "user");
  assert.equal(contents[2].parts.length, 2);
  assert.equal(contents[2].parts[0].functionResponse.name, "search_products");
  assert.equal(contents[2].parts[1].functionResponse.name, "get_vouchers");
});

test("CustomerGeminiProvider.chat sends tools and parses functionCall -> functionResponse roundtrip (mocked fetch)", async () => {
  const origFetch = globalThis.fetch;
  const capturedBodies = [];
  let turn = 0;

  globalThis.fetch = async (url, init) => {
    turn += 1;
    capturedBodies.push(JSON.parse(init.body));
    if (turn === 1) {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ functionCall: { name: "get_vouchers", args: {} } }] } }],
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: "Shop đang có mã QAWELCOME10." }] } }],
      }),
      { status: 200 }
    );
  };

  try {
    const provider = new CustomerGeminiProvider({ apiKey: "fake-qa-key", model: "gemini-3.5-flash-lite" });
    const tools = aiAgentService.getToolDefinitions();
    const r1 = await provider.chat({
      messages: [{ role: "system", content: "Sys" }, { role: "user", content: "Có voucher nào?" }],
      tools,
    });
    assert.equal(r1.toolCalls.length, 1);
    assert.equal(r1.toolCalls[0].name, "get_vouchers");
    assert.ok(Array.isArray(capturedBodies[0].tools?.[0]?.functionDeclarations));

    const r2 = await provider.chat({
      messages: [
        { role: "system", content: "Sys" },
        { role: "user", content: "Có voucher nào?" },
        { role: "assistant", tool_calls: r1.toolCalls },
        { role: "tool", name: "get_vouchers", content: JSON.stringify([{ code: "QAWELCOME10" }]) },
      ],
      tools,
    });
    assert.equal(r2.content, "Shop đang có mã QAWELCOME10.");
    assert.equal(r2.toolCalls.length, 0);
    assert.equal(capturedBodies[1].contents.at(-1).parts[0].functionResponse.name, "get_vouchers");
  } finally {
    globalThis.fetch = origFetch;
  }
});
