// Render recorded calculation steps as HTML (in-page and as a downloadable document).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function tableHtml(t) {
  const hasRowLabels = t.rows.some((r) => r.label !== null && r.label !== undefined);
  let html = '<div class="step-table-wrap"><table class="step-table">';
  if (t.columns) {
    html += '<thead><tr>';
    if (hasRowLabels) html += `<th>${esc(t.corner)}</th>`;
    html += t.columns.map((c) => `<th>${esc(c)}</th>`).join('');
    html += '</tr></thead>';
  }
  html += '<tbody>';
  for (const r of t.rows) {
    html += '<tr>';
    if (hasRowLabels) html += `<th>${esc(r.label)}</th>`;
    html += r.cells.map((c) => `<td>${esc(c)}</td>`).join('');
    html += '</tr>';
  }
  return `${html}</tbody></table></div>`;
}

export function stepsMarkup(steps) {
  return steps.map((s) => {
    if (s.title) return `<h4>${esc(s.title)}</h4>`;
    if (s.note) return `<p class="note">${esc(s.note)}</p>`;
    if (s.table) return tableHtml(s.table);
    return '';
  }).join('\n');
}

export function stepsToHtml(steps) {
  const div = document.createElement('div');
  div.innerHTML = stepsMarkup(steps);
  return div;
}

export function stepsDocument(title, steps) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)} — calculation steps</title>
<style>
  body{font:14px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#16263A;margin:32px;font-variant-numeric:tabular-nums}
  h1{font-size:20px} h4{margin:22px 0 8px;font-size:15px} p.note{font-weight:600}
  table{border-collapse:collapse;margin-bottom:4px} td,th{border:1px solid #9aa8a0;padding:4px 9px;text-align:center;white-space:nowrap}
  th{background:#E4EAE5} .step-table-wrap{overflow-x:auto}
</style></head><body>
<h1>${esc(title)} — calculation steps</h1>
<p>Generated ${esc(new Date().toLocaleString())}</p>
${stepsMarkup(steps)}
</body></html>`;
}
