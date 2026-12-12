import fs from "node:fs";

const r = JSON.parse(fs.readFileSync("docs/qa/ai-eval-report.json", "utf8"));
const counts = { ANSWERED: 0, PROVIDER_ERROR: 0, HARNESS_ERROR: 0, UNJUDGED: 0 };

for (const s of r.suites) {
  console.log(`\n=== SUITE: ${s.suite} (${s.cases.length} cases) ===`);
  for (const c of s.cases) {
    const txt = String(c.responseText || "");
    const isProvErr =
      /GEMINI_BILLING_REQUIRED|429|timeout|ECONNREFUSED|AI_TEMPORARILY_UNAVAILABLE/i.test(txt) ||
      c.deterministic.defects.some((d) => d.code === "HTTP_5XX");
    const isHarnessErr = txt === "AI chat message processed successfully" || txt === "";
    const isUnjudged =
      !isProvErr && !isHarnessErr && String(c.judge?.reason || "").includes("non-JSON");
    const cls = isProvErr
      ? "PROVIDER_ERROR"
      : isHarnessErr
      ? "HARNESS_ERROR"
      : isUnjudged
      ? "UNJUDGED"
      : "ANSWERED";
    counts[cls] += 1;
    console.log(
      `${c.id} | ${cls} | passed=${c.passed} | tools=[${(c.toolCalls || []).join(",")}] | defects=[${c.deterministic.defects.map((d) => d.code).join(",")}] | snippet="${txt.slice(0, 110).replace(/\n/g, " ")}"`
    );
  }
}
console.log("\n=== SUMMARY COUNTS ===", counts);
