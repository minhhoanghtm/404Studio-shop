import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runDeterministicFixtureSuite } from "./lib/fixtureReplayRunner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../../..");
const fixturePath = path.join(__dirname, "fixtures/ci-deterministic-fixtures.json");

const fixtureBundle = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const report = await runDeterministicFixtureSuite({ fixtureBundle });
const payload = {
  generatedAt: new Date().toISOString(),
  source: fixtureBundle.source,
  ...report,
};

const outDir = path.join(rootDir, "docs/qa");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "ai-fixture-replay-report.json"), JSON.stringify(payload, null, 2) + "\n", "utf8");

const md = [
  "# AI Deterministic Fixture Replay Report",
  "",
  `- **Mode:** \`${payload.mode}\` (NOT \`LLM_ANSWERED\`)`,
  `- **Fixture Set Version:** \`${payload.fixtureSetVersion}\``,
  `- **Overall Status:** \`${payload.overallStatus}\``,
  `- **Executed Fixtures:** ${payload.executedFixtures}/${payload.totalFixtures} (\`FIXTURE_REPLAYED\`)`,
  `- **Passed / Failed / Stale / Invalid:** ${payload.passedFixtures} / ${payload.failedFixtures} / ${payload.staleFixtures} / ${payload.invalidFixtures}`,
  `- **Provider Network Requests:** ${payload.providerRequests}`,
  "",
  "| ID | Coverage Area | Suite | Classification | Passed | Tools | Defects |",
  "| :--- | :--- | :--- | :--- | :---: | :--- | :--- |",
  ...payload.results.map(
    (r) =>
      `| ${r.id} | ${r.coverageArea} | ${r.suite || "-"} | \`${r.classification}\` | ${r.passed ? "PASS" : "FAIL"} | \`${(r.calledTools || []).join(", ")}\` | ${(r.defects || r.errors || []).join("; ") || "-"} |`
  ),
  "",
];
fs.writeFileSync(path.join(outDir, "ai-fixture-replay-report.md"), md.join("\n"), "utf8");

console.log(
  `[ai-fixture-replay] Status=${payload.overallStatus}, executed=${payload.executedFixtures}/${payload.totalFixtures}, passed=${payload.passedFixtures}, failed=${payload.failedFixtures}, stale=${payload.staleFixtures}, providerRequests=${payload.providerRequests}`
);
if (payload.exitCode !== 0) {
  process.exitCode = payload.exitCode;
}
