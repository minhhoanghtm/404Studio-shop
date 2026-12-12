import fs from "node:fs";
import path from "node:path";

const dir = "backend/tests/ai-eval/recordings";
let kept = 0;
let removed = 0;
for (const f of fs.readdirSync(dir)) {
  const full = path.join(dir, f);
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  const msg = String(data.message || "");
  const isErr =
    f.startsWith("judge_") ||
    data.status >= 500 ||
    /GEMINI_BILLING_REQUIRED|AI_TEMPORARILY_UNAVAILABLE/i.test(msg) ||
    msg === "AI chat message processed successfully" ||
    !msg.trim();
  if (isErr) {
    fs.unlinkSync(full);
    removed++;
  } else {
    kept++;
  }
}
console.log({ kept, removed });
