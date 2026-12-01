import { topsis } from './core/topsis.js';
import { electre1 } from './core/electre1.js';
import { promethee } from './core/promethee.js';
import { PREFERENCE_FUNCTIONS } from './core/preference.js';
import { EXAMPLES } from './core/examples.js';
import { renderGraph } from './ui/graph.js';
import { stepsToHtml, stepsDocument } from './ui/steps.js';

const METHODS = {
  electre1: {
    run: electre1,
    title: 'm-polar fuzzy ELECTRE-I',
    blurb: 'Outranking method. Builds concordance and discordance matrices from one decision matrix and ranks alternatives by their net score.',
    multiDM: false,
    weightsLabel: 'Criteria weights',
    weightsHint: (s) => `${s.criteria} values in [0, 1], one per criterion, separated by commas.`,
    cellRule: (s) => `exactly ${s.subgroups} comma-separated number${s.subgroups > 1 ? 's' : ''}`,
  },
  topsis: {
    run: topsis,
    title: 'm-polar fuzzy TOPSIS',
    blurb: 'Ranks alternatives by their closeness to the positive ideal solution, combining one table per decision maker.',
    multiDM: true,
    weightsLabel: 'Decision maker weights',
    weightsHint: (s) => `${s.decisionMakers} value${s.decisionMakers > 1 ? 's' : ''} in [0, 1], one per decision maker, separated by commas.`,
    cellRule: (s) => `up to ${s.subgroups} comma-separated value${s.subgroups > 1 ? 's' : ''} in [0, 1] (missing values take the cell's largest value)`,
  },
  promethee: {
    run: promethee,
    title: 'm-polar fuzzy PROMETHEE',
    blurb: 'Pairwise preference method. Averages the decision makers, applies a preference function per criterion and ranks by net outranking flow.',
    multiDM: true,
    weightsLabel: 'Criteria weights',
    weightsHint: (s) => `${s.criteria} values in [0, 1], one per criterion, separated by commas.`,
    cellRule: (s) => `exactly ${s.subgroups} comma-separated value${s.subgroups > 1 ? 's' : ''} in [0, 1]`,
  },
};

const STORAGE_KEY = 'dma-web-state-v1';
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- state
function blankState(method) {
  return {
    alternatives: 3, criteria: 3, subgroups: 1, decisionMakers: 1,
    weights: '', preferenceFunctions: method === 'promethee' ? 'UCP(max)' : '', singleFunction: method === 'promethee',
    tables: [], alternativeNames: [], criteriaNames: [], current: 0,
  };
}
function exampleState(method) {
  const ex = structuredClone(EXAMPLES[method]);
  return { ...blankState(method), ...ex, singleFunction: !!ex.singleFunction, current: 0 };
}

let app = loadState();
let lastResult = null;

function loadState() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { /* storage unavailable */ }
  const fromHash = readHash();
  const base = { method: 'electre1', data: {} };
  const s = saved && saved.data ? saved : base;
  for (const m of Object.keys(METHODS)) if (!s.data[m]) s.data[m] = exampleState(m);
  if (fromHash) { s.method = fromHash.method; s.data[fromHash.method] = { ...exampleState(fromHash.method), ...fromHash.data, current: 0 }; }
  if (!METHODS[s.method]) s.method = 'electre1';
  return s;
}
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(app)); } catch { /* ignore */ }
  }, 250);
}
const S = () => app.data[app.method];
const M = () => METHODS[app.method];
const dmCount = () => (M().multiDM ? S().decisionMakers : 1);

/** Make the tables array match the current dimensions, keeping existing values. */
function normalizeTables() {
  const s = S();
  const D = dmCount();
  const zero = Array(s.subgroups).fill('0').join(',');
  s.tables = Array.from({ length: D }, (_, d) =>
    Array.from({ length: s.alternatives }, (_, a) =>
      Array.from({ length: s.criteria }, (_, c) => s.tables?.[d]?.[a]?.[c] ?? zero)));
  if (s.current >= D) s.current = D - 1;
  if (s.current < 0) s.current = 0;
}

// ---------------------------------------------------------------- share link
function readHash() {
  const m = location.hash.match(/^#s=(.+)$/);
  if (!m) return null;
  try {
    const json = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
    const obj = JSON.parse(json);
    if (!METHODS[obj.method]) return null;
    return obj;
  } catch { return null; }
}
function shareLink() {
  const { current, ...data } = S();
  const json = JSON.stringify({ method: app.method, data });
  const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}#s=${b64}`;
}

// ---------------------------------------------------------------- UI helpers
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function setError(msg) { $('error').textContent = msg || ''; }
async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(done); } catch { toast('Copy failed. Select and copy manually.'); }
    ta.remove();
  }
}
const clampInt = (v, lo, hi, fallback) => {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? fallback : Math.min(hi, Math.max(lo, n));
};
function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) e.append(c);
  return e;
}

// ---------------------------------------------------------------- render
function render() {
  normalizeTables();
  const s = S();
  const m = M();
  document.querySelectorAll('.methods button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.method === app.method)));
  $('method-title').textContent = m.title;
  $('method-blurb').textContent = m.blurb;
  $('in-alternatives').value = s.alternatives;
  $('in-criteria').value = s.criteria;
  $('in-subgroups').value = s.subgroups;
  $('in-dms').value = s.decisionMakers;
  $('dm-field').hidden = !m.multiDM;
  $('in-weights').value = s.weights;
  $('pf-block').hidden = app.method !== 'promethee';
  $('in-pf').value = s.preferenceFunctions;
  $('pf-single').checked = s.singleFunction;
  setError('');
  renderMeta();
  renderGrid();
  hideResults();
}

function renderMeta() {
  const s = S();
  const m = M();
  $('weights-label').textContent = m.weightsLabel;
  $('weights-hint').textContent = m.weightsHint(s);
  $('cell-rule').textContent = m.cellRule(s);
  $('pf-hint').textContent = s.singleFunction
    ? 'One function applied to every criterion.'
    : `One function per criterion (${s.criteria}), separated by a double comma ",,". Pick from the list to append.`;
  const D = dmCount();
  $('dm-switch').hidden = D <= 1;
  $('dm-label').textContent = `Decision maker ${s.current + 1} of ${D}`;
  $('btn-prev').disabled = s.current <= 0;
  $('btn-next').disabled = s.current >= D - 1;
  $('matrix-title').textContent = D > 1 ? '' : 'Decision matrix';
}

function poleBars(container, text) {
  const s = S();
  container.replaceChildren();
  const vals = String(text).split(',').map((t) => t.trim()).filter((t) => t !== '').map(Number);
  const valid = vals.length > 0 && vals.length <= s.subgroups && vals.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  if (!valid) return false;
  const max = Math.max(...vals);
  for (let i = 0; i < s.subgroups; i++) {
    const v = i < vals.length ? vals[i] : max;
    const bar = el('i', { class: i < vals.length ? '' : 'pad' });
    bar.style.height = `${Math.max(v * 100, 6)}%`;
    container.append(bar);
  }
  return true;
}

function renderGrid() {
  const s = S();
  const grid = $('grid');
  const d = s.current;
  const thead = el('thead');
  const hr = el('tr');
  hr.append(el('th', { class: 'corner', scope: 'col', text: 'Alternative \\ Criteria' }));
  for (let c = 0; c < s.criteria; c++) {
    const inp = el('input', { class: 'head', 'aria-label': `Name of criterion ${c + 1}`, 'data-kind': 'crit', 'data-c': c, placeholder: `Criteria ${c + 1}` });
    inp.value = s.criteriaNames[c] || '';
    hr.append(el('th', { scope: 'col' }, [inp]));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (let a = 0; a < s.alternatives; a++) {
    const tr = el('tr');
    const hin = el('input', { class: 'head', 'aria-label': `Name of alternative ${a + 1}`, 'data-kind': 'alt', 'data-a': a, placeholder: `Alternative ${a + 1}` });
    hin.value = s.alternativeNames[a] || '';
    tr.append(el('th', { scope: 'row' }, [hin]));
    for (let c = 0; c < s.criteria; c++) {
      const inp = el('input', { 'data-a': a, 'data-c': c, 'aria-label': `Alternative ${a + 1}, criteria ${c + 1}`, spellcheck: 'false', autocomplete: 'off' });
      inp.value = s.tables[d][a][c];
      const poles = el('span', { class: 'poles', 'aria-hidden': 'true' });
      const td = el('td', { class: 'cell' }, [inp, poles]);
      if (!poleBars(poles, inp.value)) td.classList.add('invalid');
      tr.append(td);
    }
    tbody.append(tr);
  }
  // Size cells to the number of sub-group values
  const w = Math.min(Math.max(s.subgroups * 46, 92), 340);
  grid.style.setProperty('--cell-w', `${w}px`);
  grid.replaceChildren(thead, tbody);
  grid.querySelectorAll('.cell input').forEach((i) => { i.style.minWidth = `${w}px`; });
  grid.querySelectorAll('thead input.head').forEach((i) => { i.style.minWidth = `${w}px`; });
}

function hideResults() {
  lastResult = null;
  $('results').hidden = true;
}

function showResults(result) {
  lastResult = result;
  const ladder = $('ladder');
  ladder.replaceChildren();
  const scores = result.ranking.map((r) => r.score);
  const lo = Math.min(0, ...scores);
  const hi = Math.max(0, ...scores);
  const span = hi - lo || 1;
  const zeroPos = ((0 - lo) / span) * 100;
  for (const r of result.ranking) {
    const bar = el('div', { class: 'bar', 'aria-hidden': 'true' });
    const fill = el('span');
    const pos = ((r.score - lo) / span) * 100;
    fill.style.left = `${Math.min(pos, zeroPos)}%`;
    fill.style.width = `${Math.max(Math.abs(pos - zeroPos), 0.5)}%`;
    bar.append(fill);
    if (lo < 0) { const z = el('i', { class: 'zero' }); z.style.left = `${zeroPos}%`; bar.append(z); }
    ladder.append(el('li', { class: r.rank === 1 ? 'first' : '' }, [
      el('span', { class: 'rank', text: String(r.rank) }),
      el('span', { class: 'name', text: r.name, title: r.name }),
      bar,
      el('span', { class: 'score', text: r.score.toFixed(4) }),
    ]));
  }
  $('score-note').textContent = `${result.scoreLabel}, highest first.`;

  const fig = $('graph-figure');
  if (result.edges && result.ranking.length <= 30) {
    fig.hidden = false;
    renderGraph($('graph'), result.ranking, result.edges);
  } else {
    fig.hidden = true;
  }
  $('steps').open = false;
  $('steps-body').replaceChildren();
  $('results').hidden = false;
  $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

// ---------------------------------------------------------------- actions
function calculate() {
  setError('');
  document.querySelectorAll('.cell.flag').forEach((c) => c.classList.remove('flag'));
  const s = S();
  try {
    const result = M().run({ ...s, decisionMakers: dmCount(), steps: true });
    showResults(result);
  } catch (e) {
    hideResults();
    setError(e.message || String(e));
    if (e.cell) {
      if (s.current !== e.cell.dm) { s.current = e.cell.dm; renderMeta(); renderGrid(); }
      const inp = document.querySelector(`.cell input[data-a="${e.cell.alternative}"][data-c="${e.cell.criteria}"]`);
      if (inp) { inp.parentElement.classList.add('flag'); inp.focus(); inp.select(); }
    }
    if (!(e && e.name === 'InputError')) console.error(e);
  }
}

function setSize(key, value) {
  const s = S();
  const limits = { alternatives: [2, 60], criteria: [1, 40], subgroups: [1, 20], decisionMakers: [1, 20] };
  const [lo, hi] = limits[key];
  const v = clampInt(value, lo, hi, s[key]);
  if (v === s[key]) return;
  s[key] = v;
  normalizeTables();
  renderMeta();
  renderGrid();
  hideResults();
  save();
}

function pasteGrid(startA, startC, text) {
  const s = S();
  const rows = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((r) => r.split('\t'));
  let changed = 0;
  rows.forEach((cols, r) => cols.forEach((val, c) => {
    const a = startA + r;
    const cc = startC + c;
    if (a < s.alternatives && cc < s.criteria) { s.tables[s.current][a][cc] = val.trim(); changed++; }
  }));
  renderGrid();
  hideResults();
  save();
  toast(`Pasted ${changed} cell${changed === 1 ? '' : 's'}.`);
}

function pasteHeaders(kind, start, text) {
  const s = S();
  const rows = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((r) => r.split('\t'));
  const list = kind === 'crit' ? (rows.length > 1 && rows[0].length === 1 ? rows.map((r) => r[0]) : rows[0]) : rows.map((r) => r[0]);
  const target = kind === 'crit' ? s.criteriaNames : s.alternativeNames;
  const limit = kind === 'crit' ? s.criteria : s.alternatives;
  list.forEach((v, i) => { if (start + i < limit) target[start + i] = v.trim(); });
  renderGrid();
  save();
}

function tableAsTsv() {
  const s = S();
  const crit = Array.from({ length: s.criteria }, (_, c) => s.criteriaNames[c] || `Criteria ${c + 1}`);
  const lines = [['', ...crit].join('\t')];
  for (let a = 0; a < s.alternatives; a++) lines.push([s.alternativeNames[a] || `Alternative ${a + 1}`, ...s.tables[s.current][a]].join('\t'));
  return lines.join('\n');
}

// ---------------------------------------------------------------- events
function bind() {
  document.querySelectorAll('.methods button').forEach((b) => b.addEventListener('click', () => {
    if (app.method === b.dataset.method) return;
    app.method = b.dataset.method;
    save();
    render();
  }));

  for (const [id, key] of [['in-alternatives', 'alternatives'], ['in-criteria', 'criteria'], ['in-subgroups', 'subgroups'], ['in-dms', 'decisionMakers']]) {
    $(id).addEventListener('change', (e) => { setSize(key, e.target.value); e.target.value = S()[key]; });
  }

  const weights = $('in-weights');
  weights.addEventListener('input', () => { S().weights = weights.value; hideResults(); save(); });
  weights.addEventListener('paste', (e) => {
    const t = e.clipboardData?.getData('text') || '';
    if (/[\t\n]/.test(t.trim())) {
      e.preventDefault();
      weights.value = t.trim().split(/[\t\r\n]+/).map((x) => x.trim()).filter(Boolean).join(', ');
      weights.dispatchEvent(new Event('input'));
    }
  });

  const pf = $('in-pf');
  pf.addEventListener('input', () => { S().preferenceFunctions = pf.value; hideResults(); save(); });
  pf.addEventListener('paste', (e) => {
    const t = e.clipboardData?.getData('text') || '';
    if (/[\t\n]/.test(t.trim())) {
      e.preventDefault();
      pf.value = t.trim().split(/[\t\r\n]+/).map((x) => x.trim()).filter(Boolean).join(' ,, ');
      pf.dispatchEvent(new Event('input'));
    }
  });
  const sel = $('pf-select');
  sel.append(el('option', { value: '', text: 'Insert a function…' }));
  PREFERENCE_FUNCTIONS.forEach((f, i) => sel.append(el('option', { value: String(i), text: `${f.label} — ${f.description}` })));
  sel.addEventListener('change', () => {
    if (sel.value === '') return;
    const fn = PREFERENCE_FUNCTIONS[+sel.value].example;
    const s = S();
    if (s.singleFunction || !pf.value.trim()) pf.value = fn;
    else pf.value = `${pf.value.trim()} ,, ${fn}`;
    sel.value = '';
    pf.dispatchEvent(new Event('input'));
  });
  $('pf-single').addEventListener('change', (e) => {
    const s = S();
    s.singleFunction = e.target.checked;
    if (s.singleFunction && s.preferenceFunctions.includes(',,')) {
      s.preferenceFunctions = s.preferenceFunctions.split(',,')[0].trim();
      pf.value = s.preferenceFunctions;
    }
    renderMeta();
    hideResults();
    save();
  });

  const grid = $('grid');
  grid.addEventListener('input', (e) => {
    const t = e.target;
    const s = S();
    if (t.classList.contains('head')) {
      if (t.dataset.kind === 'crit') s.criteriaNames[+t.dataset.c] = t.value;
      else s.alternativeNames[+t.dataset.a] = t.value;
    } else if (t.dataset.a !== undefined) {
      s.tables[s.current][+t.dataset.a][+t.dataset.c] = t.value;
      const td = t.parentElement;
      td.classList.remove('flag');
      td.classList.toggle('invalid', !poleBars(td.querySelector('.poles'), t.value));
    }
    hideResults();
    save();
  });
  grid.addEventListener('paste', (e) => {
    const t = e.target;
    const text = e.clipboardData?.getData('text') || '';
    if (!/[\t\n]/.test(text.replace(/\n+$/, ''))) return; // single value: let the browser paste normally
    e.preventDefault();
    if (t.classList.contains('head')) pasteHeaders(t.dataset.kind, +(t.dataset.kind === 'crit' ? t.dataset.c : t.dataset.a), text);
    else if (t.dataset.a !== undefined) pasteGrid(+t.dataset.a, +t.dataset.c, text);
  });
  grid.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t.tagName !== 'INPUT' || t.classList.contains('head')) return;
    const a = +t.dataset.a;
    const c = +t.dataset.c;
    let na = a;
    let nc = c;
    if (e.key === 'Enter' || e.key === 'ArrowDown') na = e.shiftKey && e.key === 'Enter' ? a - 1 : a + 1;
    else if (e.key === 'ArrowUp') na = a - 1;
    else return;
    const next = grid.querySelector(`.cell input[data-a="${na}"][data-c="${nc}"]`);
    if (next) { e.preventDefault(); next.focus(); next.select(); }
  });

  $('btn-prev').addEventListener('click', () => { S().current--; renderMeta(); renderGrid(); save(); });
  $('btn-next').addEventListener('click', () => { S().current++; renderMeta(); renderGrid(); save(); });
  $('btn-calc').addEventListener('click', calculate);
  $('btn-example').addEventListener('click', () => { app.data[app.method] = exampleState(app.method); save(); render(); toast('Example loaded.'); });
  $('btn-reset').addEventListener('click', () => {
    if (!confirmReset()) return;
    app.data[app.method] = blankState(app.method); save(); render(); toast('Reset.');
  });
  $('btn-copy').addEventListener('click', () => copyText(tableAsTsv(), 'Table copied. Paste it into Excel or Sheets.'));
  $('btn-share').addEventListener('click', () => {
    const link = shareLink();
    copyText(link, link.length > 8000 ? 'Link copied (long: large tables make long links).' : 'Share link copied.');
  });
  $('btn-copy-rank').addEventListener('click', () => {
    if (!lastResult) return;
    const text = ['Rank\tAlternative\t' + lastResult.scoreLabel, ...lastResult.ranking.map((r) => `${r.rank}\t${r.name}\t${r.score}`)].join('\n');
    copyText(text, 'Ranking copied.');
  });
  $('steps').addEventListener('toggle', () => {
    if ($('steps').open && lastResult && !$('steps-body').childElementCount) $('steps-body').append(stepsToHtml(lastResult.steps));
  });
  $('btn-download-steps').addEventListener('click', () => {
    if (!lastResult) return;
    const html = stepsDocument(M().title, lastResult.steps);
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = el('a', { href: url, download: `${app.method}-steps.html` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); calculate(); }
  });
}

function confirmReset() {
  const s = S();
  const hasData = s.tables.some((t) => t.some((r) => r.some((v) => v && v !== '0')));
  return !hasData || window.confirm('Clear all data for this method? This cannot be undone.');
}

bind();
render();
if (location.hash.startsWith('#s=')) {
  history.replaceState(null, '', location.pathname);
  toast('Shared data loaded.');
}
