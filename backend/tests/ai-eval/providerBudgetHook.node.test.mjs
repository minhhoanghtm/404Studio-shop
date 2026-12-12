import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("providerBudgetHook enforces hard request cap at provider fetch layer and redacts API keys", async () => {
  const tmpLog = path.join(os.tmpdir(), `provider-budget-test-${Date.now()}.json`);
  let networkCalls = 0;

  // Stub global fetch before importing hook
  globalThis.fetch = async (url) => {
    networkCalls += 1;
    return new Response(JSON.stringify({ ok: true, url: String(url) }), { status: 200 });
  };

  process.env.AI_EVAL_PROVIDER_LOG_FILE = tmpLog;
  process.env.AI_EVAL_MAX_CALLS = "2";
  process.env.AI_EVAL_MIN_INTERVAL_MS = "10";
  process.env.AI_EVAL_BLOCK_PAID_PROVIDERS = "true";

  await import(`./lib/providerBudgetHook.mjs?t=${Date.now()}`);

  const r1 = await fetch("https://generativelanguage.googleapis.com/v1beta/models?key=SECRET123");
  assert.equal(r1.status, 200);

  const r2 = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=SECRET123");
  assert.equal(r2.status, 200);

  // 3rd call must be blocked BEFORE hitting network
  const r3 = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=SECRET123");
  assert.equal(r3.status, 429);
  assert.equal(networkCalls, 2);

  // Paid provider must be blocked BEFORE hitting network
  const rPaid = await fetch("https://openrouter.ai/api/v1/chat/completions");
  assert.equal(rPaid.status, 403);
  assert.equal(networkCalls, 2);

  const log = JSON.parse(fs.readFileSync(tmpLog, "utf8"));
  assert.equal(log.requestsUsed, 2);
  assert.equal(log.blockedCount, 2);
  const rawLogText = fs.readFileSync(tmpLog, "utf8");
  assert.equal(rawLogText.includes("SECRET123"), false);

  fs.unlinkSync(tmpLog);
});
