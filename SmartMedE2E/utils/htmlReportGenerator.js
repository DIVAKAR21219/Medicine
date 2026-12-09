const fs = require('fs');
const path = require('path');

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateHtmlReport({ results, summaryRows, totals, outputPath, title = 'Smart Medicine Reminder — Selenium E2E Execution Report' }) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const passRate = totals.total ? ((totals.passed / totals.total) * 100).toFixed(1) : '0.0';
  const generatedAt = new Date().toISOString();

  const summaryHtml = summaryRows
    .map((row) => {
      const rate = row.total ? ((row.passed / row.total) * 100).toFixed(1) : '0.0';
      return `<tr>
        <td>${escapeHtml(row.category)}</td>
        <td>${row.total}</td>
        <td class="ok">${row.passed}</td>
        <td class="${row.failed ? 'fail' : ''}">${row.failed}</td>
        <td><div class="bar-wrap"><div class="bar-fill" style="width:${rate}%"></div></div><span>${rate}%</span></td>
        <td>${row.avgDuration} ms</td>
      </tr>`;
    })
    .join('');

  const rowsHtml = results
    .map(
      (r, idx) => `<tr class="row-${r.status.toLowerCase()}">
        <td>${idx + 1}</td>
        <td>${escapeHtml(r.category)}</td>
        <td>${escapeHtml(r.title)}</td>
        <td><span class="badge badge-${r.status.toLowerCase()}">${escapeHtml(r.status)}</span></td>
        <td>${r.duration} ms</td>
        <td class="err">${escapeHtml(r.error || '—')}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    :root { --bg:#0d1117; --card:#161b22; --line:#30363d; --text:#e6edf3; --muted:#8b949e; --teal:#14b8a6; --ok:#2ea043; --fail:#f85149; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; padding:28px; }
    .wrap { max-width:1280px; margin:0 auto; }
    h1 { margin:0 0 6px; font-size:26px; }
    .sub { color:var(--muted); margin:0 0 24px; font-size:13px; }
    .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:14px; margin-bottom:24px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px 18px; }
    .card span { display:block; color:var(--muted); font-size:11px; letter-spacing:1px; text-transform:uppercase; }
    .card strong { display:block; font-size:28px; margin-top:6px; }
    .panel { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px; margin-bottom:22px; overflow:auto; }
    .panel h2 { margin:0 0 14px; font-size:17px; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; }
    th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
    th { color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:0.6px; }
    .badge { padding:3px 8px; border-radius:999px; font-size:11px; font-weight:700; }
    .badge-passed { background:rgba(46,160,67,0.2); color:#56d364; }
    .badge-failed { background:rgba(248,81,73,0.2); color:#ff7b72; }
    .ok { color:#56d364; font-weight:700; }
    .fail { color:#ff7b72; font-weight:700; }
    .err { color:#ff7b72; max-width:340px; word-break:break-word; }
    .bar-wrap { display:inline-block; width:90px; height:8px; background:#21262d; border-radius:999px; overflow:hidden; margin-right:8px; vertical-align:middle; }
    .bar-fill { height:100%; background:var(--teal); }
    .toolbar { display:flex; gap:10px; margin-bottom:12px; flex-wrap:wrap; }
    input, select { background:#0d1117; color:var(--text); border:1px solid var(--line); border-radius:8px; padding:8px 10px; font-size:13px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">Generated at ${escapeHtml(generatedAt)}</p>
    <section class="cards">
      <div class="card"><span>Total Cases</span><strong>${totals.total}</strong></div>
      <div class="card"><span>Passed</span><strong class="ok">${totals.passed}</strong></div>
      <div class="card"><span>Failed</span><strong class="${totals.failed ? 'fail' : ''}">${totals.failed}</strong></div>
      <div class="card"><span>Pass Rate</span><strong style="color:var(--teal)">${passRate}%</strong></div>
      <div class="card"><span>Total Duration</span><strong>${totals.totalDuration} ms</strong></div>
    </section>

    <section class="panel">
      <h2>Testing Types Summary (${summaryRows.length} Categories)</h2>
      <table>
        <thead><tr><th>Category</th><th>Total</th><th>Passed</th><th>Failed</th><th>Pass Rate</th><th>Avg Duration</th></tr></thead>
        <tbody>${summaryHtml}</tbody>
      </table>
    </section>

    <section class="panel">
      <h2>Detailed Test Cases (${results.length})</h2>
      <div class="toolbar">
        <input id="q" type="search" placeholder="Filter by category or test name...">
        <select id="st"><option value="all">All Statuses</option><option value="PASSED">Passed</option><option value="FAILED">Failed</option></select>
      </div>
      <table id="detailTable">
        <thead><tr><th>#</th><th>Category</th><th>Test Case</th><th>Status</th><th>Duration</th><th>Error</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </section>
  </div>
  <script>
    const q = document.getElementById('q');
    const st = document.getElementById('st');
    const rows = Array.from(document.querySelectorAll('#detailTable tbody tr'));
    function applyFilter() {
      const term = q.value.trim().toLowerCase();
      const status = st.value;
      for (const r of rows) {
        const textMatch = !term || r.textContent.toLowerCase().includes(term);
        const statusMatch = status === 'all' || r.classList.contains('row-' + status.toLowerCase());
        r.style.display = (textMatch && statusMatch) ? '' : 'none';
      }
    }
    q.addEventListener('input', applyFilter);
    st.addEventListener('change', applyFilter);
  </script>
</body>
</html>`;

  fs.writeFileSync(outputPath, html, 'utf8');
}

module.exports = { generateHtmlReport };
