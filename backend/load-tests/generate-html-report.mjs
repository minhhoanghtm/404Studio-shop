import fs from "node:fs";
import path from "node:path";

const jsonPath = path.resolve("load-tests/results/perf_baseline.json");
const htmlPath = path.resolve("load-tests/results/perf_baseline_report.html");
const d = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

const loads = (d.loadTests || [])
  .map(
    (l) =>
      `<tr><td>${l.vus} VUs</td><td>${l.totalRequests}</td><td>${l.rps}</td><td>${l.p50Ms} ms</td><td>${l.p95Ms} ms</td><td>${l.errorRatePct}%</td></tr>`
  )
  .join("");

const s1000 = d.scaleBenchmarks?.["1000"] || {};
const rows = Object.entries(s1000)
  .map(([k, v]) => `<tr><td>${k}</td><td>${v.queryCount}</td><td>${v.p50Ms} ms</td><td>${v.p95Ms} ms</td></tr>`)
  .join("");

const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>404Studio Staging Performance Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; background: #faf8f3; color: #1a1a17; }
    h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
    .meta { color: #5c584e; margin-bottom: 1.5rem; font-size: 0.9rem; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0 2rem; background: #fff; }
    th, td { border: 1px solid #e5dfd3; padding: 0.6rem 0.8rem; text-align: left; font-size: 0.9rem; }
    th { background: #f3efe6; }
  </style>
</head>
<body>
  <h1>404Studio Staging Performance &amp; N+1 Report</h1>
  <div class="meta">DB: ${d.dbName} | Timestamp: ${d.timestamp} | Node: ${d.nodeVersion}</div>
  <h2>1000-Item Scale Query Count &amp; Latency</h2>
  <table>
    <thead><tr><th>Endpoint / Service</th><th>Query Count</th><th>p50</th><th>p95</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Concurrent Load Benchmarks</h2>
  <table>
    <thead><tr><th>Concurrency</th><th>Total Requests</th><th>RPS</th><th>p50</th><th>p95</th><th>Error Rate</th></tr></thead>
    <tbody>${loads}</tbody>
  </table>
</body>
</html>`;

fs.writeFileSync(htmlPath, html, "utf8");
console.log("Generated:", htmlPath);
