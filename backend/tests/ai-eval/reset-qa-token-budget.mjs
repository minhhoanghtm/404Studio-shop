import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evalRoot = __dirname;
const backendRoot = path.resolve(__dirname, "../..");
const require = createRequire(path.join(backendRoot, "package.json"));
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const { default: Redis } = await import("../../src/configs/redis.js").then(async (m) => ({
  default: m.getRedisConnection,
}));

dotenv.config({ path: path.join(backendRoot, ".env.qa"), override: true });

const mongoUri = process.env.MONGO_CONNECTIONSTRING || "";
const redisUrl = process.env.REDIS_URL || "";
if (process.env.APP_ENV !== "qa" || /mongodb\.net/i.test(mongoUri)) {
  throw new Error("QA_GUARD_ABORT: Must run against local QA environment only.");
}
if (!/127\.0\.0\.1|localhost/i.test(redisUrl)) {
  throw new Error(`QA_GUARD_ABORT: Refusing non-local REDIS_URL: ${redisUrl}`);
}

const { default: User } = await import("../../src/modules/users/user.model.js");

await mongoose.connect(mongoUri);
const redis = Redis();

const targetEmails = ["qa.customer.a@atelier.local"];
const dateKey = new Date().toISOString().slice(0, 10);
const backupEntries = [];

try {
  const allTokenKeys = await redis.keys(`ai-chat:token-budget:${dateKey}:*`);

  for (const email of targetEmails) {
    const user = await User.findOne({ email }).select("_id email role").lean();
    if (!user) continue;
    const key = `ai-chat:token-budget:${dateKey}:${String(user._id)}`;
    const value = await redis.get(key);
    const ttlSeconds = await redis.ttl(key);
    backupEntries.push({
      email,
      userId: String(user._id),
      key,
      previousValue: value !== null ? Number(value) : 0,
      ttlSeconds,
      backedUpAt: new Date().toISOString(),
    });
    if (value !== null) {
      await redis.del(key);
    }
  }

  const backupPath = path.join(evalRoot, "qa-token-budget-backup.json");
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        redisUrl,
        totalBudgetKeysFoundToday: allTokenKeys.length,
        resetEntries: backupEntries,
      },
      null,
      2
    )
  );
  console.log("QA_TOKEN_RESET:", JSON.stringify({ totalBudgetKeysFoundToday: allTokenKeys.length, resetEntries: backupEntries }));
} finally {
  await redis.quit().catch(() => {});
  await mongoose.disconnect();
}
