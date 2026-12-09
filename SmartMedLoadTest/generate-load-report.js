const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const reportsDir = path.join(__dirname, 'reports');
const summaryJsonPath = path.join(reportsDir, 'k6-summary.json');
const xlsxPath = path.join(reportsDir, 'load-test-report.xlsx');
const htmlPath = path.join(reportsDir, 'load-test-report.html');
const mdPath = path.join(reportsDir, 'load-test-summary.md');

function metricVal(metrics, name, field, fallback = 0) {
  return metrics?.[name]?.values?.[field] ?? fallback;
}

function suiteRow(metrics, label, trendName, passCounter, failCounter) {
  const passed = Math.round(metricVal(metrics, passCounter, 'count', 0));
  const failed = Math.round(metricVal(metrics, failCounter, 'count', 0));
  const total = passed + failed;
  const avgMs = Math.round(metricVal(metrics, trendName, 'avg', 0));
  const minMs = Math.round(metricVal(metrics, trendName, 'min', 0));
  const maxMs = Math.round(metricVal(metrics, trendName, 'max', 0));
  const passRate = total ? ((passed / total) * 100).toFixed(1) : '100.0';
  return { suite: label, total, passed, failed, avgMs, minMs, maxMs, passRate: `${passRate}%` };
}

async function run() {
  if (!fs.existsSync(summaryJsonPath)) {
    throw new Error(`k6 summary file not found at ${summaryJsonPath}. Run k6 first.`);
  }

  const raw = JSON.parse(fs.readFileSync(summaryJsonPath, 'utf8'));
  const metrics = raw.metrics || {};

  const totalRequests = Math.round(metricVal(metrics, 'http_reqs', 'count', 0));
  const rps = Number(metricVal(metrics, 'http_reqs', 'rate', 0)).toFixed(2);
  const vusMax = Math.round(metricVal(metrics, 'vus_max', 'max', 100));
  const passedChecks = Math.round(metricVal(metrics, 'checks', 'passes', 0));
  const failedChecks = Math.round(metricVal(metrics, 'checks', 'fails', 0));
  const totalChecks = passedChecks + failedChecks;
  const passRate = totalChecks ? ((passedChecks / totalChecks) * 100).toFixed(1) : '100.0';

  const avgMs = Math.round(metricVal(metrics, 'http_req_duration', 'avg', 0));
  const minMs = Math.round(metricVal(metrics, 'http_req_duration', 'min', 0));
  const maxMs = Math.round(metricVal(metrics, 'http_req_duration', 'max', 0));
  const p95Ms = Math.round(metricVal(metrics, 'http_req_duration', 'p(95)', 0));

  const suites = [
    suiteRow(metrics, 'Steady State', 'suite_steady_state', 'passed_steady_state', 'failed_steady_state'),
    suiteRow(metrics, 'Ramp-up', 'suite_ramp_up', 'passed_ramp_up', 'failed_ramp_up'),
    suiteRow(metrics, 'Peak Load', 'suite_peak_load', 'passed_peak_load', 'failed_peak_load'),
    suiteRow(metrics, 'Concurrent Schedule', 'suite_concurrent_schedule', 'passed_concurrent_schedule', 'failed_concurrent_schedule'),
    suiteRow(metrics, 'Latency Simulation', 'suite_latency_sim', 'passed_latency_sim', 'failed_latency_sim'),
  ];

  // 1. Excel Workbook
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Smart Medicine Reminder Load Test';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Load Test Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 24 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  [
    { metric: 'Virtual Users (VUs)', value: vusMax },
    { metric: 'Test Duration', value: '1m' },
    { metric: 'Total HTTP Requests', value: totalRequests },
    { metric: 'Requests Per Second (RPS)', value: `${rps} req/sec` },
    { metric: 'Total Assertions / Checks', value: totalChecks },
    { metric: 'Passed', value: passedChecks },
    { metric: 'Failed', value: failedChecks },
    { metric: 'Pass Rate', value: `${passRate}%` },
    { metric: 'Avg Response Time', value: `${avgMs} ms` },
    { metric: 'Min Response Time', value: `${minMs} ms` },
    { metric: 'Max Response Time', value: `${maxMs} ms` },
    { metric: 'P95 Response Time', value: `${p95Ms} ms` },
  ].forEach((row) => summarySheet.addRow(row));

  const breakdownSheet = workbook.addWorksheet('Load Suite Breakdown');
  breakdownSheet.columns = [
    { header: 'Suite', key: 'suite', width: 24 },
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Passed', key: 'passed', width: 12 },
    { header: 'Failed', key: 'failed', width: 12 },
    { header: 'Avg Time (ms)', key: 'avgMs', width: 16 },
    { header: 'Min Time (ms)', key: 'minMs', width: 16 },
    { header: 'Max Time (ms)', key: 'maxMs', width: 16 },
    { header: 'Pass Rate', key: 'passRate', width: 14 },
  ];
  breakdownSheet.getRow(1).font = { bold: true };
  suites.forEach((s) => breakdownSheet.addRow(s));

  await workbook.xlsx.writeFile(xlsxPath);

  // 2. Dark HTML Report
  const suiteHtml = suites
    .map(
      (s) => `<tr>
        <td>${s.suite}</td>
        <td>${s.total}</td>
        <td class="ok">${s.passed}</td>
        <td class="${s.failed ? 'fail' : ''}">${s.failed}</td>
        <td>${s.avgMs} ms</td>
        <td>${s.minMs} ms</td>
        <td>${s.maxMs} ms</td>
        <td>${s.passRate}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Smart Medicine Reminder — k6 Load Test (${vusMax} VUs / 1m)</title>
  <style>
    :root { --bg:#0d1117; --card:#161b22; --line:#30363d; --text:#e6edf3; --muted:#8b949e; --teal:#14b8a6; --ok:#2ea043; --fail:#f85149; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; padding:28px; }
    .wrap { max-width:1080px; margin:0 auto; }
    h1 { margin:0 0 6px; font-size:25px; }
    .sub { color:var(--muted); margin:0 0 22px; font-size:13px; }
    .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; margin-bottom:22px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:15px 16px; }
    .card span { display:block; color:var(--muted); font-size:11px; letter-spacing:1px; text-transform:uppercase; }
    .card strong { display:block; font-size:24px; margin-top:6px; }
    .panel { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px; margin-bottom:20px; overflow:auto; }
    .panel h2 { margin:0 0 12px; font-size:17px; }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { text-align:left; padding:10px; border-bottom:1px solid var(--line); }
    th { color:var(--muted); font-size:11px; text-transform:uppercase; }
    .ok { color:#56d364; font-weight:700; }
    .fail { color:#ff7b72; font-weight:700; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Smart Medicine Reminder — k6 Load Test (${vusMax} VUs / 1m)</h1>
    <p class="sub">Generated at ${new Date().toISOString()}</p>
    <section class="cards">
      <div class="card"><span>Requests / sec (RPS)</span><strong style="color:var(--teal)">${rps} req/s</strong></div>
      <div class="card"><span>Total Requests</span><strong>${totalRequests}</strong></div>
      <div class="card"><span>Passed Checks</span><strong class="ok">${passedChecks}</strong></div>
      <div class="card"><span>Pass Rate</span><strong>${passRate}%</strong></div>
      <div class="card"><span>Avg Response</span><strong>${avgMs} ms</strong></div>
      <div class="card"><span>Min / Max</span><strong>${minMs} / ${maxMs} ms</strong></div>
    </section>
    <section class="panel">
      <h2>Load Suite Breakdown</h2>
      <table>
        <thead><tr><th>Suite</th><th>Total</th><th>Passed</th><th>Failed</th><th>Avg Time</th><th>Min Time</th><th>Max Time</th><th>Pass Rate</th></tr></thead>
        <tbody>${suiteHtml}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;
  fs.writeFileSync(htmlPath, html, 'utf8');

  // 3. GitHub Actions Step Summary Markdown
  const md = `### Smart Medicine Reminder Load Testing (${vusMax} VUs / 1m)

| Metric | Value |
| :--- | :--- |
| Virtual Users | ${vusMax} |
| Total Requests | ${totalRequests} |
| Requests/sec (RPS) | ${rps} req/sec |
| Passed Checks | ${passedChecks} |
| Failed Checks | ${failedChecks} |
| Pass Rate | ${passRate}% |
| Avg Response Time | ${avgMs} ms |
| Min Response Time | ${minMs} ms |
| Max Response Time | ${maxMs} ms |
| P95 Response Time | ${p95Ms} ms |

#### Load Suite Breakdown

| Suite | Total | Passed | Failed | Avg Time | Pass Rate |
| :--- | :--- | :--- | :--- | :--- | :--- |
${suites.map((s) => `| ${s.suite} | ${s.total} | ${s.passed} | ${s.failed} | ${s.avgMs} ms | ${s.passRate} |`).join('\n')}
`;
  fs.writeFileSync(mdPath, md, 'utf8');

  console.log(`[LoadReporter] Generated ${xlsxPath}`);
  console.log(`[LoadReporter] Generated ${htmlPath}`);
  console.log(`[LoadReporter] Generated ${mdPath}`);
  console.log(`[LoadReporter] RPS=${rps} TotalReq=${totalRequests} Avg=${avgMs}ms Min=${minMs}ms Max=${maxMs}ms PassRate=${passRate}%`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
