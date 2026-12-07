import { ENV } from "../config.js";

function num(val, digits = 2) {
  return Number.isFinite(Number(val)) ? Number(val).toFixed(digits) : "0.00";
}

export function buildPerformanceSummary(scenarioName, data) {
  const reqs = data.metrics?.http_reqs?.values?.count || 0;
  const rps = data.metrics?.http_reqs?.values?.rate || 0;
  const failRate = data.metrics?.http_req_failed?.values?.rate || 0;
  const failedCount = Math.round(reqs * failRate);
  const successCount = Math.max(0, reqs - failedCount);
  const dur = data.metrics?.http_req_duration?.values || {};
  const vusMax = data.metrics?.vus_max?.values?.max || data.metrics?.vus?.values?.max || 0;

  const summary = {
    scenario: scenarioName,
    generatedAt: new Date().toISOString(),
    targetApi: ENV.API_URL,
    totalRequests: reqs,
    successfulRequests: successCount,
    failedRequests: failedCount,
    errorRatePct: Number((failRate * 100).toFixed(2)),
    rps: Number(num(rps)),
    vusMax,
    latencyMs: {
      avg: Number(num(dur.avg)),
      p90: Number(num(dur["p(90)"])),
      p95: Number(num(dur["p(95)"])),
      p99: Number(num(dur["p(99)"])),
      max: Number(num(dur.max)),
    },
    thresholds: data.root_group ? undefined : undefined,
  };

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>404Studio k6 ${scenarioName.toUpperCase()} Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; background: #faf8f3; color: #1a1a17; }
    h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
    .meta { color: #5c584e; margin-bottom: 1.5rem; font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .card { background: #fff; border: 1px solid #e6e0d4; border-radius: 10px; padding: 1rem; }
    .label { font-size: 0.72rem; text-transform: uppercase; color: #6e6a5e; }
    .val { font-size: 1.35rem; font-weight: 600; margin-top: 0.25rem; }
    pre { background: #141411; color: #f6f2ea; padding: 1rem; border-radius: 10px; overflow: auto; font-size: 0.8rem; }
  </style>
</head>
<body>
  <h1>404Studio k6 Performance Report — ${scenarioName.toUpperCase()}</h1>
  <div class="meta">API Target: ${ENV.API_URL} | Generated: ${summary.generatedAt}</div>
  <div class="grid">
    <div class="card"><div class="label">Total Requests</div><div class="val">${summary.totalRequests}</div></div>
    <div class="card"><div class="label">Success / Failed</div><div class="val">${summary.successfulRequests} / ${summary.failedRequests}</div></div>
    <div class="card"><div class="label">Error Rate</div><div class="val">${summary.errorRatePct}%</div></div>
    <div class="card"><div class="label">Throughput</div><div class="val">${summary.rps} req/s</div></div>
    <div class="card"><div class="label">Max VUs</div><div class="val">${summary.vusMax}</div></div>
    <div class="card"><div class="label">Avg / p90</div><div class="val">${summary.latencyMs.avg} / ${summary.latencyMs.p90} ms</div></div>
    <div class="card"><div class="label">p95 / p99</div><div class="val">${summary.latencyMs.p95} / ${summary.latencyMs.p99} ms</div></div>
    <div class="card"><div class="label">Max Latency</div><div class="val">${summary.latencyMs.max} ms</div></div>
  </div>
  <h2>Summary JSON</h2>
  <pre>${JSON.stringify(summary, null, 2)}</pre>
</body>
</html>`;

  return {
    [`${ENV.REPORT_DIR}/${scenarioName}-summary.json`]: JSON.stringify({ summary, metrics: data.metrics }, null, 2),
    [`${ENV.REPORT_DIR}/${scenarioName}-report.html`]: html,
  };
}
