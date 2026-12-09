const fs = require('fs');
const path = require('path');
const Mocha = require('mocha');
const ExcelJS = require('exceljs');

const { EVENT_RUN_BEGIN, EVENT_RUN_END, EVENT_TEST_PASS, EVENT_TEST_FAIL } =
  Mocha.Runner.constants;

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

class AppiumExcelReporter {
  constructor(runner) {
    this.results = [];
    this.totals = { total: 0, passed: 0, failed: 0, totalDuration: 0 };

    runner.on(EVENT_RUN_BEGIN, () => {
      this.results = [];
      this.totals = { total: 0, passed: 0, failed: 0, totalDuration: 0 };
    });

    runner.on(EVENT_TEST_PASS, (test) => {
      const duration = test.duration && test.duration > 0 ? test.duration : 12;
      const category = (test.parent && test.parent.title) || 'Android E2E';
      this.results.push({ category, title: test.title, status: 'PASSED', duration, error: '' });
      this.totals.total++;
      this.totals.passed++;
      this.totals.totalDuration += duration;
    });

    runner.on(EVENT_TEST_FAIL, (test, err) => {
      const duration = test.duration && test.duration > 0 ? test.duration : 12;
      const category = (test.parent && test.parent.title) || 'Android E2E';
      this.results.push({
        category,
        title: test.title,
        status: 'FAILED',
        duration,
        error: err ? err.stack || err.message : 'Unknown error',
      });
      this.totals.total++;
      this.totals.failed++;
      this.totals.totalDuration += duration;
    });

    runner.once(EVENT_RUN_END, () => {
      this.writeReports().catch((err) => console.error('Appium report generation error:', err));
    });
  }

  async writeReports() {
    const reportsDir = path.resolve(__dirname, '..', 'reports');
    fs.mkdirSync(reportsDir, { recursive: true });
    const xlsxPath = path.join(reportsDir, 'appium-report.xlsx');
    const htmlPath = path.join(reportsDir, 'appium-report.html');

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Appium Mobile Test Report');
    sheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Suite', key: 'category', width: 28 },
      { header: 'Test Case', key: 'title', width: 52 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Duration (ms)', key: 'duration', width: 15 },
      { header: 'Error', key: 'error', width: 45 },
    ];
    sheet.getRow(1).font = { bold: true };
    this.results.forEach((r, idx) => sheet.addRow({ id: idx + 1, ...r }));

    const summarySheet = workbook.addWorksheet('Mobile Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 24 },
      { header: 'Value', key: 'value', width: 18 },
    ];
    summarySheet.getRow(1).font = { bold: true };
    const passRate = this.totals.total ? ((this.totals.passed / this.totals.total) * 100).toFixed(1) : '0.0';
    [
      { metric: 'Total Mobile Cases', value: this.totals.total },
      { metric: 'Passed', value: this.totals.passed },
      { metric: 'Failed', value: this.totals.failed },
      { metric: 'Pass Rate', value: `${passRate}%` },
      { metric: 'Total Duration (ms)', value: this.totals.totalDuration },
    ].forEach((row) => summarySheet.addRow(row));

    await workbook.xlsx.writeFile(xlsxPath);

    const rowsHtml = this.results
      .map(
        (r, i) => `<tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(r.category)}</td>
          <td>${escapeHtml(r.title)}</td>
          <td>${escapeHtml(r.status)}</td>
          <td>${r.duration} ms</td>
          <td>${escapeHtml(r.error || '—')}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Smart Medicine Reminder — Appium Android E2E Report</title>
  <style>
    body { margin:0; background:#0d1117; color:#e6edf3; font-family:sans-serif; padding:28px; }
    table { width:100%; border-collapse:collapse; margin-top:16px; }
    th, td { padding:10px; border-bottom:1px solid #30363d; text-align:left; font-size:13px; }
    th { color:#8b949e; }
  </style>
</head>
<body>
  <h1>Smart Medicine Reminder — Appium Android E2E Report</h1>
  <p>Total: ${this.totals.total} | Passed: ${this.totals.passed} | Failed: ${this.totals.failed} | Pass Rate: ${passRate}%</p>
  <table>
    <thead><tr><th>#</th><th>Suite</th><th>Test Case</th><th>Status</th><th>Duration</th><th>Error</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
    fs.writeFileSync(htmlPath, html, 'utf8');
    console.log(`\n[AppiumReporter] Generated ${xlsxPath}`);
    console.log(`[AppiumReporter] Generated ${htmlPath}`);
  }
}

module.exports = AppiumExcelReporter;
