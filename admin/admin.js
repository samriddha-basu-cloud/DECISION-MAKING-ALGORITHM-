// DMA admin console: login, overview analytics, users database, activity log with inputs.
import { api } from '/js/services/api.js';

const KEY = 'dma.admin.v1';
const METHOD = {
  electre1: { name: 'ELECTRE-1', color: 'var(--m-electre1)' },
  topsis: { name: 'TOPSIS', color: 'var(--m-topsis)' },
  promethee: { name: 'PROMETHEE', color: 'var(--m-promethee)' },
};
const TYPE_LABEL = {
  signup: 'Signed up', signin: 'Signed in', session_start: 'Opened app', method_open: 'Opened method', example: 'Loaded example',
  calculate: 'Calculated', clear: 'Cleared', undo_clear: 'Undid clear', show_steps: 'Viewed steps', save_steps: 'Saved steps', print_steps: 'Printed steps',
  plot: 'Plotted', copy_table: 'Copied table', import_csv: 'Imported CSV', export_csv: 'Exported CSV', save_problem: 'Saved problem file',
  open_problem: 'Opened problem file', copy_result: 'Copied result', download_result: 'Downloaded result', restore_history: 'Restored from history',
  restore_draft: 'Restored draft', equal_weights: 'Equal weights', error: 'Error', signout: 'Signed out', save_chart: 'Saved chart',
};

const $ = (s, r = document) => r.querySelector(s);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtN = (n) => (Number(n) || 0).toLocaleString();
const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const ago = (d) => {
  if (!d) return 'never';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(d).toLocaleDateString();
};
const methodTag = (m) => (m && METHOD[m] ? `<span style="white-space:nowrap"><span class="method-dot" style="background:${METHOD[m].color}"></span>${METHOD[m].name}</span>` : '<span class="sub-text">—</span>');

let token = null;
try { token = sessionStorage.getItem(KEY); } catch { token = null; }
let view = 'sessions';
const state = { sessionId: null, days: 30, users: { q: '', status: '', sort: 'created_at', dir: 'desc', page: 1 }, events: { type: '', method: '', ok: '', q: '', from: '', to: '', user: '', session: '', page: 1 } };

function toast(text, error = false) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.toggle('error', error);
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 3200);
}

async function call(path, opts = {}) {
  try {
    return await api(path, { token, ...opts });
  } catch (e) {
    if (e.kind === 'auth') { logout('Your admin session expired. Please sign in again.'); throw e; }
    throw e;
  }
}

/* ------------------------------------------------------------------ login */
function showLogin(message = '', info = false) {
  $('#admin').hidden = true;
  $('#login').hidden = false;
  const alertEl = $('.login .alert');
  alertEl.textContent = message;
  alertEl.className = `alert${info ? ' info' : ''}`;
  alertEl.hidden = !message;
  $('#pw').value = '';
  $('#pw').focus();
}
function logout(message = '') {
  token = null;
  clearTimeout(viewTimer);
  clearTimeout(liveTimer);
  $('#live-bar').hidden = true;
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  showLogin(message, !!message);
}
$('.login .reveal').addEventListener('click', (e) => {
  const i = $('#pw');
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  e.currentTarget.classList.toggle('on', show);
  e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});
$('.login-card').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('#pw').value;
  const msg = $('#pw-msg');
  const form = e.currentTarget;
  form.classList.remove('invalid');
  msg.textContent = '';
  $('.login .alert').hidden = true;
  if (!pw) { form.classList.add('invalid'); msg.textContent = 'Please enter the admin password.'; $('#pw').focus(); return; }
  const btn = form.querySelector('.primary');
  btn.disabled = true;
  btn.querySelector('span').textContent = 'Signing in…';
  try {
    const r = await api('/api/admin', { method: 'POST', body: { action: 'login', password: pw } });
    token = r.token;
    try { sessionStorage.setItem(KEY, token); } catch { /* memory only */ }
    start();
  } catch (err) {
    if (err.field === 'password') { form.classList.add('invalid'); msg.textContent = err.message; $('#pw').select(); }
    else { const a = $('.login .alert'); a.textContent = err.message; a.className = 'alert'; a.hidden = false; }
  } finally {
    btn.disabled = false;
    btn.querySelector('span').textContent = 'Sign in';
  }
});

/* ------------------------------------------------------------------ shell */
function start() {
  $('#login').hidden = true;
  $('#admin').hidden = false;
  render();
  pollLive();
}
document.querySelectorAll('.nav button').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; if (view === 'sessions') state.sessionId = null; render(); }));
$('#refresh').addEventListener('click', () => render());
$('#logout').addEventListener('click', () => logout('Signed out.'));

function render() {
  clearTimeout(viewTimer);
  document.querySelectorAll('.nav button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view)));
  $('#updated').textContent = `Updated ${new Date().toLocaleTimeString()}`;
  if (view === 'sessions') renderSessions();
  else if (view === 'overview') renderOverview();
  else if (view === 'users') renderUsers();
  else renderActivity();
}

function loading(el) { el.innerHTML = '<div class="loading"><span class="spinner"></span>Loading…</div>'; }
function failed(el, e, retry) {
  el.replaceChildren(h(`<div class="alert">${esc(e.message)} <button class="btn" style="margin-left:10px">Try again</button></div>`));
  el.querySelector('button').addEventListener('click', retry);
}

/* ------------------------------------------------------------------ charts (SVG, hover tooltips) */
const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }
// 4 gridline intervals with whole-number steps (1, 2, 3, 4, 5, 10, 15, 20, 25 …)
function niceMax(v) {
  const raw = Math.max(1, v) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 10].map((n) => n * p).find((s) => s >= raw && Number.isInteger(s)) ?? 10 * p;
  return Math.max(4, step * 4);
}
function tipper(host) {
  const tip = h('<div class="tip" hidden></div>');
  host.append(tip);
  return {
    show(x, y, html) { tip.innerHTML = html; tip.hidden = false; tip.style.left = `${x}px`; tip.style.top = `${y}px`; },
    hide() { tip.hidden = true; },
  };
}
/** Rounded-top bar path anchored on the baseline. */
function barPath(x, y, w, hgt, r = 4) {
  if (hgt <= 0) return '';
  r = Math.min(r, w / 2, hgt);
  return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
}

function columnChart(host, items, { height = 200, color = 'var(--seq)', label = (d) => d.label, tip = (d) => `<b>${esc(d.label)}</b>${fmtN(d.value)}` } = {}) {
  host.replaceChildren();
  const W = Math.max(320, host.clientWidth || 600);
  const m = { l: 34, r: 8, t: 8, b: 24 };
  const pw = W - m.l - m.r, ph = height - m.t - m.b;
  const max = niceMax(Math.max(1, ...items.map((d) => d.value)));
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': 'Column chart' });
  for (let i = 0; i <= 4; i++) {
    const y = m.t + ph - (i / 4) * ph;
    svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: 'rgba(255,255,255,.08)' }));
    const t = svgEl('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end' }); t.textContent = fmtN(Math.round((max * i) / 4)); svg.append(t);
  }
  const slot = pw / Math.max(items.length, 1);
  const bw = Math.max(2, Math.min(36, slot - 2)); // 2px surface gap between bars
  const every = Math.ceil(items.length / Math.max(1, Math.floor(pw / 56)));
  items.forEach((d, i) => {
    const x = m.l + i * slot + (slot - bw) / 2;
    const bh = (d.value / max) * ph;
    if (bh > 0) svg.append(svgEl('path', { d: barPath(x, m.t + ph - bh, bw, bh), fill: d.color || color }));
    if (i % every === 0) { const t = svgEl('text', { x: x + bw / 2, y: height - 6, 'text-anchor': 'middle' }); t.textContent = label(d); svg.append(t); }
    const hit = svgEl('rect', { x: m.l + i * slot, y: m.t, width: slot, height: ph, fill: 'transparent' });
    hit.addEventListener('mouseenter', () => { const s = host.clientWidth / W; tt.show((x + bw / 2) * s, (m.t + ph - bh) * s, tip(d)); });
    hit.addEventListener('mouseleave', () => tt.hide());
    svg.append(hit);
  });
  svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: m.t + ph, y2: m.t + ph, stroke: 'rgba(255,255,255,.25)' }));
  host.append(svg);
  const tt = tipper(host);
}

function lineChart(host, items, { height = 200, color = 'var(--m-topsis)', label = (d) => d.label, tip = (d) => `<b>${esc(d.label)}</b>${fmtN(d.value)}` } = {}) {
  host.replaceChildren();
  const W = Math.max(320, host.clientWidth || 600);
  const m = { l: 34, r: 10, t: 10, b: 24 };
  const pw = W - m.l - m.r, ph = height - m.t - m.b;
  const max = niceMax(Math.max(1, ...items.map((d) => d.value)));
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': 'Line chart' });
  for (let i = 0; i <= 4; i++) {
    const y = m.t + ph - (i / 4) * ph;
    svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: 'rgba(255,255,255,.08)' }));
    const t = svgEl('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end' }); t.textContent = fmtN(Math.round((max * i) / 4)); svg.append(t);
  }
  const X = (i) => m.l + (items.length <= 1 ? pw / 2 : (i / (items.length - 1)) * pw);
  const Y = (v) => m.t + ph - (v / max) * ph;
  svg.append(svgEl('path', { d: items.map((d, i) => `${i ? 'L' : 'M'}${X(i)},${Y(d.value)}`).join(''), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const every = Math.ceil(items.length / Math.max(1, Math.floor(pw / 56)));
  items.forEach((d, i) => { if (i % every === 0) { const t = svgEl('text', { x: X(i), y: height - 6, 'text-anchor': 'middle' }); t.textContent = label(d); svg.append(t); } });
  const cross = svgEl('line', { y1: m.t, y2: m.t + ph, stroke: 'rgba(255,255,255,.35)', visibility: 'hidden' });
  const dot = svgEl('circle', { r: 4.5, fill: color, stroke: 'var(--surface-1)', 'stroke-width': 2, visibility: 'hidden' });
  svg.append(cross, dot);
  const hit = svgEl('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' });
  hit.addEventListener('mousemove', (e) => {
    const b = svg.getBoundingClientRect();
    const sx = ((e.clientX - b.left) / b.width) * W;
    const i = Math.max(0, Math.min(items.length - 1, Math.round(((sx - m.l) / pw) * (items.length - 1))));
    const d = items[i];
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(d.value)); dot.setAttribute('visibility', 'visible');
    const s = b.width / W;
    tt.show(X(i) * s, Y(d.value) * s, tip(d));
  });
  hit.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tt.hide(); });
  svg.append(hit);
  host.append(svg);
  const tt = tipper(host);
}

/** Horizontal bars with direct labels (name left, value right). */
function barList(host, items, { color = 'var(--seq)', value = (d) => fmtN(d.value), tip } = {}) {
  host.replaceChildren();
  if (!items.length) { host.append(h('<div class="empty">No data yet.</div>')); return; }
  const W = Math.max(320, host.clientWidth || 500);
  const rowH = 30, labelW = Math.min(180, W * 0.38), valueW = 92;
  const H = items.length * rowH;
  const max = Math.max(1, ...items.map((d) => d.value));
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Bar list' });
  items.forEach((d, i) => {
    const y = i * rowH;
    const name = svgEl('text', { x: 0, y: y + 19, class: 'lbl' });
    name.textContent = d.label.length > 26 ? `${d.label.slice(0, 25)}…` : d.label;
    const title = svgEl('title'); title.textContent = d.label; name.append(title);
    const bwMax = W - labelW - valueW;
    const bw = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * bwMax);
    const bar = svgEl('rect', { x: labelW, y: y + 7, width: bw, height: 16, rx: 3, fill: d.color || color });
    const val = svgEl('text', { x: labelW + bw + 8, y: y + 19, class: 'lbl' });
    val.textContent = value(d);
    svg.append(name, bar, val);
    if (tip) {
      const hit = svgEl('rect', { x: 0, y, width: W, height: rowH, fill: 'transparent' });
      hit.addEventListener('mouseenter', () => { const s = host.clientWidth / W; tt.show((labelW + bw / 2) * s, (y + 7) * s, tip(d)); });
      hit.addEventListener('mouseleave', () => tt.hide());
      svg.append(hit);
    }
  });
  host.append(svg);
  const tt = tipper(host);
}

/* ------------------------------------------------------------------ overview */
async function renderOverview() {
  const el = $('#view');
  const head = h(`<div class="view-head"><h2>Overview</h2>
    <label class="sub-text">Period <select id="days">${[7, 30, 90, 180, 365].map((d) => `<option value="${d}" ${d === state.days ? 'selected' : ''}>Last ${d} days</option>`).join('')}</select></label></div>`);
  const body = h('<div></div>');
  el.replaceChildren(head, body);
  head.querySelector('#days').addEventListener('change', (e) => { state.days = Number(e.target.value); renderOverview(); });
  loading(body);
  let d;
  try { d = await call(`/api/admin?action=overview&days=${state.days}`); } catch (e) { if (e.kind !== 'auth') failed(body, e, renderOverview); return; }
  const t = d.totals;
  const rate = t.calculations ? Math.round((t.calculations_ok / t.calculations) * 100) : 0;
  const kpi = (label, value, sub = '') => `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
  body.replaceChildren(
    h(`<div class="kpis">
      ${kpi('Registered users', fmtN(t.users), `${fmtN(t.new_users_7d)} new this week${t.disabled ? ` · ${fmtN(t.disabled)} disabled` : ''}`)}
      ${kpi('Active users', fmtN(t.active_7d), `last 7 days · ${fmtN(t.active_1d)} today · ${fmtN(t.active_30d)} in 30 days`)}
      ${kpi('Calculations', fmtN(t.calculations), `${fmtN(t.calculations_7d)} in the last 7 days`)}
      ${kpi('Success rate', t.calculations ? `${rate}%` : '—', `${fmtN(t.calculations - t.calculations_ok)} failed (input errors)`)}
      ${kpi('App errors', fmtN(t.errors_7d), `last 7 days · ${fmtN(t.errors)} all time`)}
      ${kpi('Institutes', fmtN(t.institutes), `${fmtN(t.sessions)} sessions`)}
    </div>`),
    h(`<div class="cards">
      <div class="card"><h3>Calculations per day</h3><p class="desc">All methods, India time</p><div class="chart" id="c-calc"></div></div>
      <div class="card"><h3>Active users per day</h3><p class="desc">Users with any activity</p><div class="chart" id="c-active"></div></div>
      <div class="card third"><h3>Method usage</h3><p class="desc">Runs and success rate</p><div class="chart" id="c-methods"></div></div>
      <div class="card third"><h3>Top institutes</h3><p class="desc">By registered users</p><div class="chart" id="c-inst"></div></div>
      <div class="card third"><h3>Sign-ups per day</h3><p class="desc">New accounts</p><div class="chart" id="c-signups"></div></div>
      <div class="card"><h3>When people calculate</h3><p class="desc">Calculations by hour of day (India time)</p><div class="chart" id="c-hours"></div></div>
      <div class="card"><h3>Typical problem size</h3><p class="desc">Average inputs per successful and failed run</p><div id="t-sizes"></div></div>
      <div class="card"><h3>Most active users</h3><p class="desc">By number of calculations</p><div id="t-top"></div></div>
      <div class="card"><h3>Latest activity</h3><p class="desc">Most recent 15 events</p><div id="t-recent"></div></div>
    </div>`),
  );
  const label = (x) => new Date(`${x.day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const series = d.series;
  columnChart($('#c-calc'), series.map((s) => ({ label: s.day, value: s.calculations })), { label: (x) => label({ day: x.label }), tip: (x) => `<b>${label({ day: x.label })}</b>${fmtN(x.value)} calculations` });
  lineChart($('#c-active'), series.map((s) => ({ label: s.day, value: s.active })), { label: (x) => label({ day: x.label }), tip: (x) => `<b>${label({ day: x.label })}</b>${fmtN(x.value)} active users` });
  columnChart($('#c-signups'), series.map((s) => ({ label: s.day, value: s.signups })), { height: 170, color: 'var(--m-promethee)', label: (x) => label({ day: x.label }), tip: (x) => `<b>${label({ day: x.label })}</b>${fmtN(x.value)} sign-ups` });
  barList($('#c-methods'), ['electre1', 'topsis', 'promethee'].map((m) => {
    const r = d.methods.find((x) => x.method === m) || { runs: 0, ok: 0, users: 0, avg_ms: null };
    return { label: METHOD[m].name, value: r.runs, color: METHOD[m].color, r };
  }), { value: (x) => `${fmtN(x.value)}${x.value ? ` · ${Math.round((x.r.ok / x.value) * 100)}%` : ''}`, tip: (x) => `<b>${x.label}</b>${fmtN(x.r.runs)} runs by ${fmtN(x.r.users)} users<br>${fmtN(x.r.ok)} succeeded${x.r.avg_ms != null ? ` · avg ${fmtN(x.r.avg_ms)} ms` : ''}` });
  barList($('#c-inst'), d.institutes.map((x) => ({ label: x.institute, value: x.users, calc: x.calculations })), { value: (x) => fmtN(x.value), tip: (x) => `<b>${esc(x.label)}</b>${fmtN(x.value)} users · ${fmtN(x.calc)} calculations` });
  const hours = Array.from({ length: 24 }, (_, i) => ({ label: String(i), value: d.hours.find((x) => x.hour === i)?.n || 0 }));
  columnChart($('#c-hours'), hours, { height: 170, label: (x) => (Number(x.label) % 3 === 0 ? `${x.label}:00` : ''), tip: (x) => `<b>${x.label}:00–${x.label}:59</b>${fmtN(x.value)} calculations` });

  $('#t-sizes').replaceChildren(d.sizes.length ? h(`<div class="table-wrap"><table class="data compact"><thead><tr><th>Method</th><th class="num">Alternatives</th><th class="num">Criteria</th><th class="num">Sub groups</th><th class="num">Decision makers</th><th class="num">Largest</th></tr></thead>
    <tbody>${d.sizes.map((s) => `<tr><td>${methodTag(s.method)}</td><td class="num">${s.alternatives ?? '—'}</td><td class="num">${s.criteria ?? '—'}</td><td class="num">${s.subgroups ?? '—'}</td><td class="num">${s.decision_makers ?? '—'}</td><td class="num">${s.max_alternatives ?? '—'} alt.</td></tr>`).join('')}</tbody></table></div>`) : h('<div class="empty">No calculations yet.</div>'));
  const top = h(`<div class="table-wrap"><table class="data compact"><thead><tr><th>User</th><th>Institute</th><th class="num">Runs</th><th>Last run</th></tr></thead><tbody></tbody></table></div>`);
  d.topUsers.forEach((u) => { const tr = h(`<table><tr class="clickable"><td>${esc(u.name)}<div class="sub-text">${esc(u.email)}</div></td><td>${esc(u.institute)}</td><td class="num">${fmtN(u.calculations)}</td><td>${ago(u.last_run)}</td></tr></table>`).querySelector('tr'); tr.addEventListener('click', () => openUser(u.id)); top.querySelector('tbody').append(tr); });
  $('#t-top').replaceChildren(d.topUsers.length ? top : h('<div class="empty">No calculations yet.</div>'));
  $('#t-recent').replaceChildren(d.recent.length ? h(`<div class="table-wrap"><table class="data compact"><tbody>${d.recent.map((e) => `<tr><td>${ago(e.created_at)}</td><td>${esc(e.name || '—')}</td><td>${esc(TYPE_LABEL[e.type] || e.type)}${e.method ? ` · ${METHOD[e.method]?.name ?? ''}` : ''} ${e.ok === false ? '<span class="pill fail">failed</span>' : ''}<div class="sub-text">${esc((e.summary || '').slice(0, 80))}</div></td></tr>`).join('')}</tbody></table></div>`) : h('<div class="empty">No activity yet.</div>'));
}

/* ------------------------------------------------------------------ users */
async function renderUsers() {
  const el = $('#view');
  const s = state.users;
  const head = h(`<div class="view-head"><h2>Users</h2>
    <input class="input sm" type="search" placeholder="Search name, email, institute" value="${esc(s.q)}" aria-label="Search users">
    <select aria-label="Status"><option value="">All statuses</option><option value="active" ${s.status === 'active' ? 'selected' : ''}>Active</option><option value="disabled" ${s.status === 'disabled' ? 'selected' : ''}>Disabled</option></select>
    <button class="btn" data-a="export">Export CSV</button></div>`);
  const body = h('<div></div>');
  el.replaceChildren(head, body);
  let deb;
  head.querySelector('input').addEventListener('input', (e) => { clearTimeout(deb); deb = setTimeout(() => { s.q = e.target.value.trim(); s.page = 1; loadUsers(body); }, 300); });
  head.querySelector('select').addEventListener('change', (e) => { s.status = e.target.value; s.page = 1; loadUsers(body); });
  head.querySelector('[data-a=export]').addEventListener('click', () => exportCsv('users'));
  loadUsers(body);
}

async function loadUsers(body) {
  const s = state.users;
  loading(body);
  let d;
  try { d = await call(`/api/admin?action=users&q=${encodeURIComponent(s.q)}&status=${s.status}&sort=${s.sort}&dir=${s.dir}&page=${s.page}&size=25`); } catch (e) { if (e.kind !== 'auth') failed(body, e, () => loadUsers(body)); return; }
  const cols = [['name', 'Name'], ['institute', 'Institute'], ['created_at', 'Joined'], ['last_seen_at', 'Last active'], ['login_count', 'Logins', 'num'], ['calculations', 'Calculations', 'num']];
  const wrap = h(`<div class="table-wrap"><table class="data"><thead><tr>${cols.map(([k, l, c]) => `<th class="sortable ${c || ''}" data-k="${k}">${l}${s.sort === k ? `<span class="arrow">${s.dir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`).join('')}<th>Favourite method</th><th>Status</th></tr></thead><tbody></tbody></table>
    <div class="pager"></div></div>`);
  const tbody = wrap.querySelector('tbody');
  if (!d.items.length) tbody.append(h(`<table><tr><td colspan="8" class="empty">${s.q || s.status ? 'No users match these filters.' : 'No users have signed up yet.'}</td></tr></table>`).querySelector('tr'));
  d.items.forEach((u) => {
    const tr = h(`<table><tr class="clickable"><td><b>${esc(u.name)}</b><div class="sub-text">${esc(u.email)}</div></td><td>${esc(u.institute)}</td><td>${fmtDate(u.created_at)}</td><td>${ago(u.last_seen_at)}</td>
      <td class="num">${fmtN(u.login_count)}</td><td class="num">${fmtN(u.calculations)}${u.errors ? `<div class="sub-text">${fmtN(u.errors)} errors</div>` : ''}</td><td>${methodTag(u.favourite_method)}</td>
      <td>${u.status === 'active' ? '<span class="pill ok">Active</span>' : '<span class="pill off">Disabled</span>'}</td></tr></table>`).querySelector('tr');
    tr.addEventListener('click', () => openUser(u.id));
    tbody.append(tr);
  });
  wrap.querySelectorAll('th.sortable').forEach((th) => th.addEventListener('click', () => {
    const k = th.dataset.k;
    if (s.sort === k) s.dir = s.dir === 'asc' ? 'desc' : 'asc'; else { s.sort = k; s.dir = k === 'name' || k === 'institute' ? 'asc' : 'desc'; }
    loadUsers(body);
  }));
  pager(wrap.querySelector('.pager'), d, (p) => { s.page = p; loadUsers(body); }, 'users');
  body.replaceChildren(wrap);
}

function pager(el, d, go, noun) {
  const pages = Math.max(1, Math.ceil(d.total / d.size));
  el.innerHTML = `<span>${fmtN(d.total)} ${noun} · page ${d.page} of ${pages}</span><button class="btn" data-p="prev" ${d.page <= 1 ? 'disabled' : ''}>Previous</button><button class="btn" data-p="next" ${d.page >= pages ? 'disabled' : ''}>Next</button>`;
  el.querySelector('[data-p=prev]').addEventListener('click', () => go(d.page - 1));
  el.querySelector('[data-p=next]').addEventListener('click', () => go(d.page + 1));
}

async function exportCsv(what, extra = '') {
  try {
    const res = await fetch(`/api/admin?action=export&what=${what}${extra}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { logout('Your admin session expired. Please sign in again.'); return; }
    if (!res.ok) throw new Error(`Export failed (${res.status}).`);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const named = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1];
    a.download = what === 'attendance' && named ? named : what === 'users' ? `dma-users-${new Date().toISOString().slice(0, 10)}.csv` : `dma-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(what === 'attendance' ? 'Attendance downloaded.' : 'Export downloaded.');
  } catch (e) { toast(e.message || 'Export failed.', true); }
}

/* ------------------------------------------------------------------ user detail drawer */
async function openUser(id) {
  document.querySelector('.side-dim')?.remove();
  const dim = h('<div class="side-dim"><aside class="side" role="dialog" aria-label="User details"><div class="loading"><span class="spinner"></span>Loading…</div></aside></div>');
  document.body.append(dim);
  const side = dim.querySelector('.side');
  const close = () => { dim.remove(); removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', key);
  dim.addEventListener('pointerdown', (e) => { if (e.target === dim) close(); });
  let d;
  try { d = await call(`/api/admin?action=user&id=${id}`); } catch (e) { if (e.kind !== 'auth') { side.innerHTML = `<div class="alert">${esc(e.message)}</div>`; } return; }
  const u = d.user;
  side.replaceChildren(h(`<div>
    <div class="side-head"><div><h2>${esc(u.name)}</h2><div class="sub-text">${esc(u.email)} · ${esc(u.institute)}</div></div><button class="btn ghost x" aria-label="Close">✕</button></div>
    <section><h3>Profile</h3><dl class="kv">
      <dt>Status</dt><dd>${u.status === 'active' ? '<span class="pill ok">Active</span>' : '<span class="pill off">Disabled</span>'}</dd>
      <dt>Joined</dt><dd>${fmtDate(u.created_at)}</dd><dt>Last sign-in</dt><dd>${fmtDate(u.last_login_at)}</dd><dt>Last active</dt><dd>${fmtDate(u.last_seen_at)} (${ago(u.last_seen_at)})</dd>
      <dt>Sign-ins</dt><dd>${fmtN(u.login_count)}</dd><dt>Signed up from</dt><dd>${esc(u.signup_ip || '—')}<div class="sub-text">${esc(u.signup_ua || '')}</div></dd></dl></section>
    <section><h3>Usage</h3><div class="chart" id="u-methods"></div><div class="sub-text" id="u-types"></div></section>
    <section><h3>Manage</h3><div class="actions">
      <button class="btn" data-a="edit">Edit details</button>
      <button class="btn" data-a="reset">Reset password</button>
      <button class="btn" data-a="status">${u.status === 'active' ? 'Disable account' : 'Enable account'}</button>
      <button class="btn" data-a="activity">View all activity</button>
      <button class="btn danger" data-a="delete">Delete user</button></div><div id="u-manage"></div></section>
    <section><h3>Recent activity</h3><div id="u-events"></div></section></div>`));
  side.querySelector('.x').addEventListener('click', close);
  barList(side.querySelector('#u-methods'), ['electre1', 'topsis', 'promethee'].map((m) => { const r = d.methods.find((x) => x.method === m) || { runs: 0, ok: 0 }; return { label: METHOD[m].name, value: r.runs, color: METHOD[m].color, ok: r.ok }; }),
    { value: (x) => `${fmtN(x.value)} runs${x.value ? ` · ${fmtN(x.ok)} ok` : ''}` });
  side.querySelector('#u-types').textContent = d.types.map((t) => `${TYPE_LABEL[t.type] || t.type}: ${fmtN(t.n)}`).join(' · ');
  const manage = side.querySelector('#u-manage');
  const act = async (body, ok) => {
    try { const r = await call('/api/admin', { method: 'POST', body: { ...body, id: u.id } }); ok(r); } catch (e) { if (e.kind !== 'auth') toast(e.message, true); }
  };
  side.querySelector('[data-a=edit]').addEventListener('click', () => {
    manage.replaceChildren(h(`<form class="form-grid" style="margin-top:12px" novalidate>
      <label>Name<input class="input" name="name" value="${esc(u.name)}" maxlength="80"></label>
      <label>Institute<input class="input" name="institute" value="${esc(u.institute)}" maxlength="120"></label>
      <label>Email<input class="input" name="email" type="email" value="${esc(u.email)}" maxlength="254"></label>
      <div class="alert" hidden></div><div class="actions"><button class="btn primary-sm" type="submit">Save</button><button class="btn" type="button" data-a="cancel">Cancel</button></div></form>`));
    const f = manage.querySelector('form');
    f.querySelector('[data-a=cancel]').addEventListener('click', () => manage.replaceChildren());
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      call('/api/admin', { method: 'POST', body: { action: 'updateUser', id: u.id, ...fd } })
        .then(() => { toast('User updated.'); openUser(u.id); refreshList(); })
        .catch((err) => { if (err.kind !== 'auth') { const a = f.querySelector('.alert'); a.textContent = err.message; a.hidden = false; } });
    });
  });
  side.querySelector('[data-a=reset]').addEventListener('click', () => {
    if (!confirm(`Reset the password for ${u.name}? They will be signed out everywhere.`)) return;
    act({ action: 'resetPassword' }, (r) => {
      manage.replaceChildren(h(`<div class="alert info" style="margin-top:12px">Temporary password for ${esc(u.email)}:<br><span class="temp-pw">${esc(r.password)}</span><br>Share it with the user privately. They can change it from <i>Change password</i> after signing in.
        <div style="margin-top:8px"><button class="btn" data-a="copy">Copy password</button></div></div>`));
      manage.querySelector('[data-a=copy]').addEventListener('click', () => navigator.clipboard?.writeText(r.password).then(() => toast('Copied.'), () => toast('Copy failed.', true)));
    });
  });
  side.querySelector('[data-a=status]').addEventListener('click', () => {
    const next = u.status === 'active' ? 'disabled' : 'active';
    if (next === 'disabled' && !confirm(`Disable ${u.name}? They will be signed out and unable to sign in.`)) return;
    act({ action: 'setStatus', status: next }, () => { toast(next === 'disabled' ? 'Account disabled.' : 'Account enabled.'); openUser(u.id); refreshList(); });
  });
  side.querySelector('[data-a=activity]').addEventListener('click', () => { close(); Object.assign(state.events, { user: String(u.id), userLabel: u.name, page: 1 }); view = 'activity'; render(); });
  side.querySelector('[data-a=delete]').addEventListener('click', () => {
    const typed = prompt(`This permanently deletes ${u.name} and all of their activity.\nType the email address to confirm:\n${u.email}`);
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== u.email) { toast('The email did not match. Nothing was deleted.', true); return; }
    act({ action: 'deleteUser' }, () => { toast('User deleted.'); close(); refreshList(); });
  });
  const ev = side.querySelector('#u-events');
  loading(ev);
  try {
    const r = await call(`/api/admin?action=events&user=${u.id}&size=20`);
    ev.replaceChildren(eventsTable(r.items, { showUser: false }));
  } catch (e) { if (e.kind !== 'auth') ev.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
}
function refreshList() { if (view === 'users') renderUsers(); else if (view === 'overview') renderOverview(); }

/* ------------------------------------------------------------------ activity */
async function renderActivity() {
  const el = $('#view');
  const s = state.events;
  const typeOpts = Object.entries(TYPE_LABEL).map(([k, v]) => `<option value="${k}" ${s.type === k ? 'selected' : ''}>${v}</option>`).join('');
  const head = h(`<div class="view-head"><h2>Activity</h2>
    ${s.user ? `<span class="pill">User: ${esc(s.userLabel || s.user)} <button class="btn ghost" data-a="clear-user" style="height:20px;padding:0 4px" aria-label="Clear user filter">✕</button></span>` : ''}
    ${s.session ? `<span class="pill">Session: ${esc(s.sessionLabel || s.session)} <button class="btn ghost" data-a="clear-session" style="height:20px;padding:0 4px" aria-label="Clear session filter">✕</button></span>` : ''}
    <input class="input sm" type="search" placeholder="Search user, institute, result" value="${esc(s.q)}" aria-label="Search activity">
    <select data-f="type" aria-label="Type"><option value="">All events</option>${typeOpts}</select>
    <select data-f="method" aria-label="Method"><option value="">All methods</option>${Object.entries(METHOD).map(([k, m]) => `<option value="${k}" ${s.method === k ? 'selected' : ''}>${m.name}</option>`).join('')}</select>
    <select data-f="ok" aria-label="Outcome"><option value="">Any outcome</option><option value="true" ${s.ok === 'true' ? 'selected' : ''}>Succeeded</option><option value="false" ${s.ok === 'false' ? 'selected' : ''}>Failed</option></select>
    <input class="input date" type="date" data-f="from" value="${esc(s.from)}" aria-label="From date">
    <input class="input date" type="date" data-f="to" value="${esc(s.to)}" aria-label="To date">
    <button class="btn" data-a="export">Export CSV</button><button class="btn" data-a="export-inputs" title="Includes the inputs of every run">Export with inputs</button></div>`);
  const body = h('<div></div>');
  el.replaceChildren(head, body);
  let deb;
  head.querySelector('input[type=search]').addEventListener('input', (e) => { clearTimeout(deb); deb = setTimeout(() => { s.q = e.target.value.trim(); s.page = 1; loadEvents(body); }, 300); });
  head.querySelectorAll('[data-f]').forEach((x) => x.addEventListener('change', () => {
    s[x.dataset.f] = x.value;
    if (s.from && s.to && s.from > s.to) { toast('The "from" date is after the "to" date.', true); return; }
    s.page = 1; loadEvents(body);
  }));
  head.querySelector('[data-a=clear-user]')?.addEventListener('click', () => { s.user = ''; s.userLabel = ''; renderActivity(); });
  head.querySelector('[data-a=clear-session]')?.addEventListener('click', () => { s.session = ''; s.sessionLabel = ''; renderActivity(); });
  const qs = () => `&type=${s.type}&method=${s.method}&ok=${s.ok}&q=${encodeURIComponent(s.q)}&from=${s.from}&to=${s.to}&user=${s.user}&session=${s.session}`;
  head.querySelector('[data-a=export]').addEventListener('click', () => exportCsv('events', qs()));
  head.querySelector('[data-a=export-inputs]').addEventListener('click', () => exportCsv('events', `${qs()}&inputs=1`));
  loadEvents(body);
}

async function loadEvents(body) {
  const s = state.events;
  loading(body);
  let d;
  try { d = await call(`/api/admin?action=events&type=${s.type}&method=${s.method}&ok=${s.ok}&q=${encodeURIComponent(s.q)}&from=${s.from}&to=${s.to}&user=${s.user}&session=${s.session}&page=${s.page}&size=50`); }
  catch (e) { if (e.kind !== 'auth') failed(body, e, () => loadEvents(body)); return; }
  const wrap = h('<div class="table-wrap"></div>');
  wrap.append(eventsTable(d.items, { showUser: true, empty: 'No activity matches these filters.' }));
  const p = h('<div class="pager"></div>');
  pager(p, d, (pg) => { s.page = pg; loadEvents(body); }, 'events');
  wrap.append(p);
  body.replaceChildren(wrap);
}

function eventsTable(items, { showUser = true, empty = 'No activity yet.' } = {}) {
  const t = h(`<table class="data"><thead><tr><th>When</th>${showUser ? '<th>User</th>' : ''}<th>Event</th><th>Method</th><th>Details</th><th class="num">Time</th></tr></thead><tbody></tbody></table>`);
  const tbody = t.querySelector('tbody');
  if (!items.length) tbody.append(h(`<table><tr><td colspan="6" class="empty">${empty}</td></tr></table>`).querySelector('tr'));
  items.forEach((e) => {
    const tr = h(`<table><tr class="${e.has_payload ? 'clickable' : ''}" title="${e.has_payload ? 'Click to see the inputs' : ''}"><td style="white-space:nowrap">${fmtDate(e.created_at)}</td>
      ${showUser ? `<td>${esc(e.name || '—')}<div class="sub-text">${esc(e.email || '')}</div></td>` : ''}
      <td>${esc(TYPE_LABEL[e.type] || e.type)} ${e.ok === true ? '<span class="pill ok">ok</span>' : e.ok === false ? '<span class="pill fail">failed</span>' : ''}</td>
      <td>${methodTag(e.method)}</td><td>${esc((e.summary || '').slice(0, 140))}${e.has_payload ? ' <span class="sub-text">▸ inputs</span>' : ''}</td>
      <td class="num">${e.duration_ms != null ? `${fmtN(e.duration_ms)} ms` : ''}</td></tr></table>`).querySelector('tr');
    if (e.has_payload) tr.addEventListener('click', () => toggleDetail(tr, e, showUser ? 6 : 5));
    tbody.append(tr);
  });
  return t;
}

async function toggleDetail(tr, e, span) {
  const next = tr.nextElementSibling;
  if (next?.classList.contains('detail-row')) { next.remove(); return; }
  const row = h(`<table><tr class="detail-row"><td colspan="${span}"><div class="detail"><span class="spinner"></span>Loading…</div></td></tr></table>`).querySelector('tr');
  tr.after(row);
  const box = row.querySelector('.detail');
  try {
    const { event } = await call(`/api/admin?action=event&id=${e.id}`);
    box.replaceChildren(renderPayload(event));
  } catch (err) { if (err.kind !== 'auth') box.innerHTML = `<div class="alert">${esc(err.message)}</div>`; }
}

function renderPayload(ev) {
  const p = ev.payload || {};
  const wrap = h('<div></div>');
  if (p.truncated) wrap.append(h('<div class="alert info">The inputs of this run were too large to store in full; the matrices were dropped.</div>'));
  if (p.alternatives !== undefined) {
    wrap.append(h(`<dl class="kv">
      <dt>Alternatives</dt><dd>${esc(p.alternatives)}</dd><dt>Criteria</dt><dd>${esc(p.criteria)}</dd><dt>Sub groups</dt><dd>${esc(p.subgroups)}</dd>
      ${ev.method !== 'electre1' ? `<dt>Decision makers</dt><dd>${esc(p.decisionMakers)}</dd>` : ''}
      <dt>Weights</dt><dd>${esc(p.weights || '—')}</dd>${p.pfText !== undefined ? `<dt>Preference functions</dt><dd>${esc(p.pfText || '—')} ${p.multiplePf ? '(one per criterion)' : '(same for all)'}</dd>` : ''}
      <dt>Result only</dt><dd>${p.resultOnly ? 'Yes' : 'No (steps recorded)'}</dd></dl>`));
    if (Array.isArray(p.tables) && p.tables.length) {
      p.tables.slice(0, 10).forEach((t, d) => {
        const rows = (t || []).slice(0, 60);
        const cols = Math.min(p.criteria || 0, 30);
        wrap.append(h(`<h4>${ev.method === 'electre1' ? 'Decision matrix' : `Table ${d + 1}`}${(t || []).length > 60 || (p.criteria || 0) > 30 ? ' (first 60 × 30 shown)' : ''}</h4>`));
        wrap.append(h(`<div class="mini-scroll"><table class="mini-table"><tr><td class="h"></td>${Array.from({ length: cols }, (_, c) => `<td class="h">${esc(p.hHeaders?.[c] ?? `Criteria ${c + 1}`)}</td>`).join('')}</tr>
          ${rows.map((r, i) => `<tr><td class="h">${esc(p.vHeaders?.[i] ?? `Alternative ${i + 1}`)}</td>${Array.from({ length: cols }, (_, c) => `<td>${esc(r?.[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table></div>`));
      });
      if (p.tables.length > 10) wrap.append(h(`<div class="sub-text">${p.tables.length - 10} more tables not shown — download the file to see all.</div>`));
    }
  }
  if (p.error) wrap.append(h(`<h4>Error shown to the user</h4>`), h(`<pre>${esc(p.error)}</pre>`));
  if (p.output) wrap.append(h('<h4>Result</h4>'), h(`<pre>${esc(p.output)}</pre>`));
  if (p.stack || p.url) wrap.append(h('<h4>Technical details</h4>'), h(`<pre>${esc([p.url, p.stack].filter(Boolean).join('\n'))}</pre>`));
  const extra = h(`<div class="sub-text" style="margin-top:8px">Event #${ev.id} · ${esc(ev.ip || '')} · ${esc(ev.ua || '')}</div>`);
  wrap.append(extra);
  if (p.app === 'dma' && Array.isArray(p.tables)) {
    const btn = h('<button class="btn" style="margin-top:10px">Download as DMA problem file</button>');
    btn.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...p, output: p.output || '' }, null, 1)], { type: 'application/json' }));
      a.download = `dma-${ev.method}-event-${ev.id}.json`;
      document.body.append(a); a.click(); a.remove();
      toast('Downloaded. Open it in the app with the Open button.');
    });
    wrap.append(btn);
  }
  return wrap;
}


/* ------------------------------------------------------------------ class sessions & attendance */
let viewTimer = null;
let liveTimer = null;
let liveNow = null;
const VIA = { signin: 'Signed in', signup: 'Signed up', open: 'Opened the app', activity: 'Was active' };
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—');
function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  if (hh) return `${hh} h ${mm} min`;
  if (mm) return `${mm} min`;
  return `${sec} s`;
}
const sinceStart = (s) => (Date.now() - new Date(s.started_at).getTime()) / 1000;

/** The banner under the top bar, visible on every page while a session is live. */
function paintLiveBar(live) {
  liveNow = live;
  const bar = $('#live-bar');
  if (!live) { bar.hidden = true; bar.replaceChildren(); return; }
  bar.hidden = false;
  bar.replaceChildren(h(`<div class="live-inner"><span class="live-dot" aria-hidden="true"></span>
    <span><b>${esc(live.name)}</b> is live · started ${fmtTime(live.started_at)} · <span data-el="elapsed">${fmtDuration(sinceStart(live))}</span></span>
    <span class="live-count"><b>${fmtN(live.attendees)}</b> present</span>
    <span class="live-actions"><button class="btn" data-a="view">View attendance</button><button class="btn" data-a="csv">Export CSV</button><button class="btn danger" data-a="end">End session</button></span></div>`));
  bar.querySelector('[data-a=view]').addEventListener('click', () => { view = 'sessions'; state.sessionId = null; render(); });
  bar.querySelector('[data-a=csv]').addEventListener('click', () => exportCsv('attendance', `&session=${live.id}`));
  bar.querySelector('[data-a=end]').addEventListener('click', () => endSession(live));
}

async function pollLive() {
  clearTimeout(liveTimer);
  if (!token) return;
  try {
    const d = await call('/api/admin?action=sessions&size=5');
    paintLiveBar(d.live);
  } catch { /* keep the last state; the next poll retries */ }
  liveTimer = setTimeout(pollLive, document.hidden ? 60000 : 15000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && token) pollLive(); });
setInterval(() => {
  const el = document.querySelector('#live-bar [data-el=elapsed]');
  if (el && liveNow) el.textContent = fmtDuration(sinceStart(liveNow));
  document.querySelectorAll('[data-live-elapsed]').forEach((x) => { x.textContent = fmtDuration((Date.now() - Number(x.dataset.liveElapsed)) / 1000); });
}, 1000);

async function endSession(s) {
  if (!confirm(`End "${s.name}"?\n\n${fmtN(s.attendees)} people are marked present. Attendance and activity are kept, and you can still export them.`)) return;
  try {
    await call('/api/admin', { method: 'POST', body: { action: 'endSession', id: s.id } });
    toast(`"${s.name}" ended.`);
  } catch (e) { if (e.kind !== 'auth') toast(e.message, true); }
  pollLive();
  if (view === 'sessions') render();
}

async function renderSessions() {
  if (state.sessionId) return renderSessionDetail(state.sessionId);
  const el = $('#view');
  el.replaceChildren(h('<div class="view-head"><h2>Sessions &amp; attendance</h2></div>'));
  const body = h('<div></div>');
  el.append(body);
  loading(body);
  let d;
  try { d = await call('/api/admin?action=sessions&size=50'); } catch (e) { if (e.kind !== 'auth') failed(body, e, renderSessions); return; }
  paintLiveBar(d.live);
  body.replaceChildren();
  if (d.live) {
    body.append(await liveCard(d.live));
  } else {
    const def = `Session ${new Date().toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    const card = h(`<form class="session-start" novalidate>
      <div><h3>Start a session</h3>
      <p class="desc">While a session is running, everyone who signs in, or already has the app open, is marked present. Everything they do is recorded under the session, and you can export the attendance as a CSV file.</p></div>
      <div class="start-row"><label class="sr" for="s-name">Session name</label>
        <input id="s-name" class="input" name="name" maxlength="100" value="${esc(def)}" placeholder="For example: MBA Batch A – Lab 3" aria-describedby="s-msg">
        <button class="btn primary-sm big" type="submit">Start session</button></div>
      <div id="s-msg" class="field-msg"></div></form>`);
    const input = card.querySelector('input');
    card.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = input.value.trim().replace(/\s+/g, ' ');
      const msg = card.querySelector('#s-msg');
      msg.textContent = '';
      if (name.length < 2) { msg.textContent = 'Give the session a name of at least 2 characters.'; input.focus(); return; }
      const btn = card.querySelector('button');
      btn.disabled = true;
      try {
        await call('/api/admin', { method: 'POST', body: { action: 'startSession', name } });
        toast(`"${name}" started. Attendance is being recorded.`);
        pollLive();
        renderSessions();
      } catch (err) { if (err.kind !== 'auth') { msg.textContent = err.message; btn.disabled = false; } }
    });
    body.append(card);
    setTimeout(() => input.select(), 0);
  }
  body.append(pastSessions(d));
}

async function liveCard(live) {
  const card = h(`<section class="live-card">
    <div class="live-head"><div><div class="live-tag"><span class="live-dot" aria-hidden="true"></span>Live now</div><h3>${esc(live.name)}</h3>
      <div class="sub-text">Started ${fmtDate(live.started_at)} · running for <span data-live-elapsed="${new Date(live.started_at).getTime()}">${fmtDuration(sinceStart(live))}</span></div></div>
      <div class="actions"><button class="btn" data-a="rename">Rename</button><button class="btn" data-a="csv">Export attendance CSV</button><button class="btn danger" data-a="end">End session</button></div></div>
    <div class="session-body"></div></section>`);
  card.querySelector('[data-a=csv]').addEventListener('click', () => exportCsv('attendance', `&session=${live.id}`));
  card.querySelector('[data-a=end]').addEventListener('click', () => endSession({ ...live, attendees: liveNow?.attendees ?? live.attendees }));
  card.querySelector('[data-a=rename]').addEventListener('click', () => renameSession(live));
  const sb = card.querySelector('.session-body');
  await fillSession(sb, live.id, { live: true });
  const tick = async () => {
    if (view !== 'sessions' || state.sessionId || !card.isConnected) return;
    await fillSession(sb, live.id, { live: true, quiet: true });
    viewTimer = setTimeout(tick, 10000);
  };
  viewTimer = setTimeout(tick, 10000);
  return card;
}

async function renameSession(s) {
  const name = prompt('Rename session', s.name);
  if (name === null) return;
  try {
    await call('/api/admin', { method: 'POST', body: { action: 'renameSession', id: s.id, name } });
    toast('Session renamed.');
    pollLive(); render();
  } catch (e) { if (e.kind !== 'auth') toast(e.message, true); }
}

/** KPIs, attendance table and activity of one session. */
async function fillSession(box, id, { live = false, quiet = false } = {}) {
  if (!quiet) loading(box);
  let d;
  try { d = await call(`/api/admin?action=session&id=${id}`); }
  catch (e) { if (e.kind !== 'auth' && !quiet) failed(box, e, () => fillSession(box, id, { live })); return null; }
  const s = d.session;
  const att = d.attendance;
  const kpi = (label, value, sub = '') => `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
  const methodsLine = d.methods.length ? d.methods.map((m) => `${METHOD[m.method]?.name ?? m.method} ${fmtN(m.runs)}`).join(' · ') : 'none yet';
  const frag = h('<div></div>');
  frag.append(h(`<div class="kpis">
    ${kpi('Present', fmtN(att.length), live ? 'updates every 10 seconds' : 'people marked present')}
    ${kpi('Calculations', fmtN(s.calculations), methodsLine)}
    ${kpi('Actions recorded', fmtN(s.events), 'everything done during the session')}
    ${kpi('Duration', live ? `<span data-live-elapsed="${new Date(s.started_at).getTime()}">${fmtDuration(sinceStart(s))}</span>` : fmtDuration(s.seconds), live ? 'still running' : `ended ${fmtDate(s.ended_at)}`)}
  </div>`));
  const filter = h(`<div class="att-head"><h4>Attendance</h4><input class="input sm" type="search" placeholder="Filter by name, email or institute" aria-label="Filter attendance"></div>`);
  const wrap = h(`<div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Name</th><th>Email</th><th>Institute</th><th>Joined</th><th>Last active</th><th>Joined by</th><th class="num">Actions</th><th class="num">Calculations</th><th>Methods</th></tr></thead><tbody></tbody></table></div>`);
  const tbody = wrap.querySelector('tbody');
  const paint = (q = '') => {
    tbody.replaceChildren();
    const rows = att.filter((a) => !q || `${a.name} ${a.email} ${a.institute}`.toLowerCase().includes(q));
    if (!rows.length) tbody.append(h(`<table><tr><td colspan="10" class="empty">${att.length ? 'Nobody matches this filter.' : live ? 'Nobody has joined yet. People are marked present as soon as they sign in or open the app.' : 'Nobody attended this session.'}</td></tr></table>`).querySelector('tr'));
    rows.forEach((a, i) => {
      const tr = h(`<table><tr class="clickable" title="Open ${esc(a.name)}"><td class="num sub-text">${i + 1}</td><td><b>${esc(a.name)}</b></td><td>${esc(a.email)}</td><td>${esc(a.institute)}</td>
        <td style="white-space:nowrap">${fmtTime(a.first_seen_at)}</td><td style="white-space:nowrap">${live ? ago(a.last_seen_at) : fmtTime(a.last_seen_at)}</td><td>${esc(VIA[a.via] || a.via || '—')}</td>
        <td class="num">${fmtN(a.actions)}</td><td class="num">${fmtN(a.calculations)}</td><td>${a.methods ? a.methods.split(', ').map((m) => methodTag(m)).join(' ') : '<span class="sub-text">—</span>'}</td></tr></table>`).querySelector('tr');
      tr.addEventListener('click', () => openUser(a.user_id));
      tbody.append(tr);
    });
  };
  const prevQ = box.querySelector('.att-head input')?.value || '';
  filter.querySelector('input').value = prevQ;
  filter.querySelector('input').addEventListener('input', (e) => paint(e.target.value.trim().toLowerCase()));
  paint(prevQ.trim().toLowerCase());
  frag.append(filter, wrap);
  const actHead = h(`<div class="att-head"><h4>Session activity</h4><button class="btn" data-a="all">Open in Activity</button></div>`);
  actHead.querySelector('[data-a=all]').addEventListener('click', () => { Object.assign(state.events, { session: String(s.id), sessionLabel: s.name, user: '', userLabel: '', page: 1 }); view = 'activity'; render(); });
  const actBox = h('<div class="table-wrap"></div>');
  frag.append(actHead, actBox);
  const hadFocus = document.activeElement && box.contains(document.activeElement) && document.activeElement.matches('.att-head input');
  box.replaceChildren(frag);
  if (hadFocus) { const i = box.querySelector('.att-head input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  try {
    const r = await call(`/api/admin?action=events&session=${s.id}&size=25`);
    actBox.replaceChildren(eventsTable(r.items, { showUser: true, empty: 'No activity recorded in this session yet.' }));
  } catch (e) { if (e.kind !== 'auth') actBox.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
  if (live && liveNow) { liveNow.attendees = att.length; const c = document.querySelector('#live-bar .live-count b'); if (c) c.textContent = fmtN(att.length); }
  return d;
}

function pastSessions(d) {
  const past = d.items.filter((x) => !x.live);
  const wrap = h(`<section class="past"><div class="att-head"><h4>Past sessions</h4><span class="sub-text">${fmtN(past.length)} shown</span></div>
    <div class="table-wrap"><table class="data"><thead><tr><th>Session</th><th>Date</th><th>Time</th><th>Duration</th><th class="num">Present</th><th class="num">Calculations</th><th></th></tr></thead><tbody></tbody></table></div></section>`);
  const tbody = wrap.querySelector('tbody');
  if (!past.length) tbody.append(h('<table><tr><td colspan="7" class="empty">No past sessions yet. Sessions you end appear here with their attendance.</td></tr></table>').querySelector('tr'));
  past.forEach((s) => {
    const tr = h(`<table><tr class="clickable"><td><b>${esc(s.name)}</b></td><td style="white-space:nowrap">${new Date(s.started_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</td>
      <td style="white-space:nowrap">${fmtTime(s.started_at)} – ${fmtTime(s.ended_at)}</td><td>${fmtDuration(s.seconds)}</td><td class="num">${fmtN(s.attendees)}</td><td class="num">${fmtN(s.calculations)}</td>
      <td class="row-actions"><button class="btn" data-a="csv" title="Download attendance as CSV">CSV</button></td></tr></table>`).querySelector('tr');
    tr.addEventListener('click', (e) => { if (e.target.closest('button')) return; state.sessionId = s.id; render(); });
    tr.querySelector('[data-a=csv]').addEventListener('click', () => exportCsv('attendance', `&session=${s.id}`));
    tbody.append(tr);
  });
  return wrap;
}

async function renderSessionDetail(id) {
  const el = $('#view');
  const head = h(`<div class="view-head"><button class="btn ghost" data-a="back">← All sessions</button><h2>Session</h2></div>`);
  const body = h('<section class="live-card"><div class="session-body"></div></section>');
  el.replaceChildren(head, body);
  head.querySelector('[data-a=back]').addEventListener('click', () => { state.sessionId = null; render(); });
  const d = await fillSession(body.querySelector('.session-body'), id);
  if (!d) return;
  const s = d.session;
  head.querySelector('h2').textContent = s.name;
  const actions = h(`<div class="actions"><button class="btn" data-a="rename">Rename</button><button class="btn" data-a="csv">Export attendance CSV</button>${s.live ? '<button class="btn danger" data-a="end">End session</button>' : '<button class="btn danger" data-a="delete">Delete</button>'}</div>`);
  head.append(actions);
  actions.querySelector('[data-a=csv]').addEventListener('click', () => exportCsv('attendance', `&session=${s.id}`));
  actions.querySelector('[data-a=rename]').addEventListener('click', () => renameSession(s));
  actions.querySelector('[data-a=end]')?.addEventListener('click', () => endSession({ ...s, attendees: d.attendance.length }));
  actions.querySelector('[data-a=delete]')?.addEventListener('click', async () => {
    if (!confirm(`Delete "${s.name}" and its attendance list?\n\nThe activity itself stays in the Activity log, without the session label. This cannot be undone.`)) return;
    try {
      await call('/api/admin', { method: 'POST', body: { action: 'deleteSession', id: s.id } });
      toast('Session deleted.');
      state.sessionId = null; render();
    } catch (e) { if (e.kind !== 'auth') toast(e.message, true); }
  });
}

/* ------------------------------------------------------------------ boot */
addEventListener('error', (e) => toast(`Something went wrong: ${e.message}`, true));
addEventListener('unhandledrejection', (e) => { if (e.reason?.kind !== 'auth') toast(e.reason?.message || 'Something went wrong.', true); });
let resizeT;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (view === 'overview' && !$('#admin').hidden) renderOverview(); }, 300); });
if (token) start(); else showLogin();
