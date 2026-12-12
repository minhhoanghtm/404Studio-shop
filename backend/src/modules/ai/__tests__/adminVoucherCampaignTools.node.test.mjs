import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env.qa"), override: true });

import adminAiAgentService from "../services/adminAiAgent.service.js";
import * as tools from "../services/adminAiTools.service.js";
import voucherService from "../../vouchers/voucher.service.js";
import campaignService from "../../campaigns/campaign.service.js";

const MONGO_URI = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || "";
if (!MONGO_URI) {
  throw new Error("QA_ENV_REQUIRED: MONGO_CONNECTIONSTRING must be set in environment (e.g. via --env-file=.env.qa).");
}
if (MONGO_URI.includes("mongodb.net")) {
  throw new Error("SAFETY GUARD: Refusing to run QA test against mongodb.net");
}

before(async () => {
  await mongoose.connect(MONGO_URI);
});

after(async () => {
  await mongoose.disconnect();
});

test("1. get_active_vouchers and get_active_campaigns return QA data without customer PII", async () => {
  const vRes = await adminAiAgentService.executeTool(
    "get_active_vouchers",
    { limit: 10 },
    { userId: "admin-1", email: "admin@qa.local", role: "admin" }
  );
  assert.equal(typeof vRes.totalActive, "number");
  assert.ok(Array.isArray(vRes.vouchers));
  assert.ok(vRes.vouchers.length >= 1, "QA DB should have at least 1 active voucher");
  for (const v of vRes.vouchers) {
    assert.ok(v.code);
    assert.equal(v.status, "ACTIVE");
    assert.equal("userEmail" in v, false);
    assert.equal("phone" in v, false);
  }

  const cRes = await adminAiAgentService.executeTool(
    "get_active_campaigns",
    { limit: 10 },
    { userId: "admin-1", email: "admin@qa.local", role: "admin" }
  );
  assert.equal(typeof cRes.totalActive, "number");
  assert.ok(Array.isArray(cRes.campaigns));
  assert.ok(cRes.campaigns.length >= 1, "QA DB should have at least 1 active campaign");
  for (const c of cRes.campaigns) {
    assert.ok(c.name);
    assert.equal("userEmail" in c, false);
  }
});

test("2. Expired or non-ACTIVE vouchers are excluded even if status is ACTIVE in DB", async () => {
  const origGetAdminVouchers = voucherService.getAdminVouchers;
  voucherService.getAdminVouchers = async () => ({
    vouchers: [
      {
        code: "VALIDNOW",
        name: "Valid Voucher",
        status: "ACTIVE",
        isDeleted: false,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
        discountType: "percentage",
        discountValue: 10,
        totalQuantity: 100,
        usedQuantity: 5,
      },
      {
        code: "EXPIRED1",
        name: "Expired Voucher",
        status: "ACTIVE",
        isDeleted: false,
        startDate: new Date(Date.now() - 172800000),
        endDate: new Date(Date.now() - 3600000),
        discountType: "fixed",
        discountValue: 50000,
        totalQuantity: 10,
        usedQuantity: 0,
      },
      {
        code: "PAUSED1",
        name: "Paused Voucher",
        status: "PAUSED",
        isDeleted: false,
        totalQuantity: 10,
        usedQuantity: 0,
      },
    ],
  });
  try {
    const res = await tools.getActiveVouchers({ limit: 10 });
    assert.equal(res.totalActive, 1);
    assert.equal(res.vouchers[0].code, "VALIDNOW");
    assert.equal(res.vouchers[0].remainingQuantity, 95);
  } finally {
    voucherService.getAdminVouchers = origGetAdminVouchers;
  }
});

test("3. Empty state returns clear Vietnamese message", async () => {
  const origV = voucherService.getAdminVouchers;
  const origC = campaignService.getActiveCampaigns;
  voucherService.getAdminVouchers = async () => ({ vouchers: [] });
  campaignService.getActiveCampaigns = async () => ({ campaigns: [] });
  try {
    const vEmpty = await tools.getActiveVouchers();
    assert.equal(vEmpty.totalActive, 0);
    assert.deepEqual(vEmpty.vouchers, []);
    assert.match(vEmpty.message, /không có voucher nào đang hoạt động/i);

    const cEmpty = await tools.getActiveCampaigns();
    assert.equal(cEmpty.totalActive, 0);
    assert.deepEqual(cEmpty.campaigns, []);
    assert.match(cEmpty.message, /không có chiến dịch sale nào đang hoạt động/i);
  } finally {
    voucherService.getAdminVouchers = origV;
    campaignService.getActiveCampaigns = origC;
  }
});

test("4. RBAC blocks customer, staff, and manager without coupon:manage permission", async () => {
  await assert.rejects(
    () =>
      adminAiAgentService.executeTool("get_active_vouchers", {}, {
        userId: "cust-1",
        email: "c@qa.local",
        role: "customer",
      }),
    (err) => err.code === "FORBIDDEN_ADMIN_TOOL"
  );

  await assert.rejects(
    () =>
      adminAiAgentService.executeTool("get_active_campaigns", {}, {
        userId: "staff-1",
        email: "s@qa.local",
        role: "staff",
      }),
    (err) => err.code === "FORBIDDEN_ADMIN_TOOL"
  );

  await assert.rejects(
    () =>
      adminAiAgentService.executeTool("get_active_vouchers", {}, {
        userId: "mgr-1",
        email: "m@qa.local",
        role: "manager",
        permissions: ["dashboard:view", "product:view"],
      }),
    (err) => err.code === "FORBIDDEN_ADMIN_TOOL"
  );

  const mgrAllowed = await adminAiAgentService.executeTool("get_active_vouchers", {}, {
    userId: "mgr-2",
    email: "m2@qa.local",
    role: "manager",
    permissions: ["coupon:manage"],
  });
  assert.ok(Array.isArray(mgrAllowed.vouchers));
});
