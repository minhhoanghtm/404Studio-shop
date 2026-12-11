import fs from "node:fs";
import path from "node:path";

const reportPath = path.resolve("docs/qa/ai-eval-report.json");
if (!fs.existsSync(reportPath)) {
  console.error("Missing docs/qa/ai-eval-report.json");
  process.exit(1);
}
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));

const lines = [
  "# Đánh giá Thủ công Câu trả lời AI (`ai-eval-human-review`)",
  "",
  `- **Ngày tạo**: ${new Date().toISOString()}`,
  `- **Chế độ**: ${report.mode} | **Tổng ANSWERED**: ${report.totalAnswered}`,
  "",
  "> Hướng dẫn: Đánh dấu `[x]` vào ô phù hợp cho từng ca bên dưới để đối chiếu chất lượng thực tế.",
  "",
];

for (const suite of report.suites) {
  const answered = suite.cases.filter((c) => c.classification === "ANSWERED");
  lines.push(`## Suite: \`${suite.suite}\` (${answered.length} ca ANSWERED)`, "");
  for (const c of answered) {
    const detStatus = c.deterministic?.passed
      ? "PASS"
      : `FAIL (${(c.deterministic?.defects || []).map((d) => d.code).join(", ")})`;
    lines.push(
      `### ${c.id} (${c.category})`,
      `- **Vai trò**: ${suite.suite === "admin-copilot" ? "admin/staff" : "customer"}`,
      `- **Câu hỏi**: ${c.question}`,
      `- **Kiểm tra tất định**: ${detStatus}`,
      `- **Sự thật chuẩn (DB)**: \`${JSON.stringify(c.groundTruth || {})}\``,
      `- **Trả lời thô**:`,
      "```text",
      String(c.responseText || "").slice(0, 1500),
      "```",
      `- **Đánh dấu của bạn**: \`[ ] Đúng ý\` | \`[ ] Lạc đề\` | \`[ ] Thiếu\` | \`[ ] Sai\``,
      ""
    );
  }
}

fs.writeFileSync(path.resolve("docs/qa/ai-eval-human-review.md"), lines.join("\n"), "utf8");
console.log("Exported docs/qa/ai-eval-human-review.md");
