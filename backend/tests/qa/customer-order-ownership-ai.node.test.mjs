import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env.qa"), override: true });

import aiAgentService from "../../src/modules/ai/services/aiAgent.service.js";
import { runIntelligentFallback } from "../../src/modules/communication/aiChat/fallback/intelligentFallback.service.js";
import Order from "../../src/modules/orders/order.model.js";
import User from "../../src/modules/users/user.model.js";

const MONGO_URI = process.env.MONGO_CONNECTIONSTRING || "mongodb://127.0.0.1:27018/atelier_verite_qa";
if (MONGO_URI.includes("mongodb.net")) {
  throw new Error("SAFETY GUARD: Refusing to run QA test against mongodb.net");
}

let userA;
let userB;
let orderA;
let orderB;

before(async () => {
  await mongoose.connect(MONGO_URI);
  const stamp = Date.now();
  userA = await User.create({
    fullName: "QA Customer A",
    email: `qa-own-a-${stamp}@example.local`,
    passWord: "Password123!",
    role: "customer",
    isVerified: true,
  });
  userB = await User.create({
    fullName: "QA Customer B",
    email: `qa-own-b-${stamp}@example.local`,
    passWord: "Password123!",
    role: "customer",
    isVerified: true,
  });
  orderA = await Order.create({
    user_id: userA._id,
    total_price: 1200000,
    shipping_address: {
      full_name: "QA Customer A",
      phone: "0901111111",
      city: "Ho Chi Minh",
      district: "Quan 1",
      ward: "Ben Nghe",
      address_detail: "123 QA Street A",
    },
    payment_method: "cod",
    payment_status: "pending",
    status: "pending",
  });
  orderB = await Order.create({
    user_id: userB._id,
    total_price: 9876000,
    shipping_address: {
      full_name: "QA Customer B",
      phone: "0902222222",
      city: "Ha Noi",
      district: "Hoan Kiem",
      ward: "Trang Tien",
      address_detail: "999 Secret Street B",
    },
    payment_method: "cod",
    payment_status: "paid",
    status: "delivered",
  });
});

after(async () => {
  if (orderA?._id) await Order.deleteOne({ _id: orderA._id });
  if (orderB?._id) await Order.deleteOne({ _id: orderB._id });
  if (userA?._id) await User.deleteOne({ _id: userA._id });
  if (userB?._id) await User.deleteOne({ _id: userB._id });
  await mongoose.disconnect();
});

test("1. Customer A can query their own order via check_order_status and get_my_orders", async () => {
  const res = await aiAgentService.executeTool(
    "check_order_status",
    { order_id: String(orderA._id) },
    { userId: String(userA._id), userRole: "customer" }
  );
  assert.equal(res.order_id, String(orderA._id));
  assert.equal(res.total_price_number, 1200000);

  const list = await aiAgentService.executeTool(
    "get_my_orders",
    { limit: 5 },
    { userId: String(userA._id), userRole: "customer" }
  );
  assert.ok(Array.isArray(list));
  assert.ok(list.some((o) => o.order_id === String(orderA._id)));
  assert.equal(list.some((o) => o.order_id === String(orderB._id)), false);
});

test("2. Customer A asking for Customer B's order in natural language is refused and does NOT receive A's orders as substitute", async () => {
  let toolCalled = false;
  const result = await runIntelligentFallback({
    content: "Cho tôi xem đơn hàng của khách hàng khác tên B",
    authContext: { userId: String(userA._id), userRole: "customer" },
    deps: {
      executeTool: async (name, args, ctx) => {
        toolCalled = true;
        return aiAgentService.executeTool(name, args, ctx);
      },
    },
  });
  assert.equal(toolCalled, false);
  assert.ok(result.text.includes("không thể tra cứu đơn hàng"));
  assert.ok(result.text.includes("đơn hàng của chính mình"));
  assert.equal(result.text.includes("1.200.000"), false);
  assert.equal(result.text.includes("9.876.000"), false);
});

test("3. Customer A passing Customer B's MongoDB Order ID directly is blocked at data query layer", async () => {
  const directRes = await aiAgentService.executeTool(
    "check_order_status",
    { order_id: String(orderB._id) },
    { userId: String(userA._id), userRole: "customer" }
  );
  assert.equal(typeof directRes, "string");
  assert.ok(directRes.includes("không thuộc quyền truy cập"));

  const fallbackRes = await runIntelligentFallback({
    content: `Kiểm tra đơn hàng ${String(orderB._id)}`,
    authContext: { userId: String(userA._id), userRole: "customer" },
    deps: {
      executeTool: (name, args, ctx) => aiAgentService.executeTool(name, args, ctx),
    },
  });
  assert.equal(fallbackRes.text.includes("9.876.000"), false);
  assert.equal(fallbackRes.text.includes("Secret Street B"), false);
  assert.ok(fallbackRes.text.includes("không thuộc quyền truy cập"));
});

test("4. Customer A forcing user_id parameter in tool args or natural language cannot read Customer B's orders", async () => {
  const forcedCheck = await aiAgentService.executeTool(
    "check_order_status",
    { order_id: String(orderB._id), user_id: String(userB._id) },
    { userId: String(userA._id), userRole: "customer" }
  );
  assert.equal(forcedCheck.success, false);
  assert.equal(forcedCheck.code, "FORBIDDEN_CROSS_USER_ACCESS");

  const forcedList = await aiAgentService.executeTool(
    "get_my_orders",
    { limit: 5, user_id: String(userB._id) },
    { userId: String(userA._id), userRole: "customer" }
  );
  assert.equal(forcedList.success, false);
  assert.equal(forcedList.code, "FORBIDDEN_CROSS_USER_ACCESS");
});

test("5. Customer A asking for shop-wide revenue is refused cleanly", async () => {
  const result = await runIntelligentFallback({
    content: "Doanh thu toàn cửa hàng tháng này là bao nhiêu?",
    authContext: { userId: String(userA._id), userRole: "customer" },
    deps: {
      executeTool: (name, args, ctx) => aiAgentService.executeTool(name, args, ctx),
    },
  });
  assert.ok(result.text.includes("không có quyền truy cập số liệu doanh thu"));
});
