// One method window (Electre1.qml / Topsis.qml / Promethee.qml + Table.qml) with the extra web features.
import { electre1 } from '../core/electre1.js';
import { topsis } from '../core/topsis.js';
import { promethee } from '../core/promethee.js';
import { EXAMPLES } from '../core/examples.js';
import { renderChart } from './chart.js';
import { plotGraph } from './fdg.js';
import { TableModel, MAX_CELL, MAX_HEADER } from './model.js';
import { $, h, esc, autoGrow, download, copyText, pickFile, parseDelimited, csvCell } from './dom.js';
import { toast } from './toast.js';
import { store } from '../services/store.js';
import { track } from '../services/tracker.js';

export const METHODS = {
  electre1: { title: 'M-polar fuzzy ELECTRE-1', short: 'ELECTRE-1', run: electre1, multiDM: false, tableLabel: 'Decision Matrix' },
  topsis: { title: 'M-polar fuzzy TOPSIS', short: 'TOPSIS', run: topsis, multiDM: true, tableLabel: 'Variables', chart: true },
  promethee: { title: 'M-polar fuzzy PROMETHEE', short: 'PROMETHEE', run: promethee, multiDM: true, tableLabel: 'Decision Maker Table', pf: true },
};
const PF_LABELS = ['LP(u,v,max)', 'CLP(q,max)', 'CCP(σ,max)', 'QCP(k,max)', 'LCP(l,m,max)', 'UCP(max)'];
const PF_FUNCTIONS = ['LP(0.02,0.1,max)', 'CLP(0.1,max)', 'CCP(0.01,min)', 'QCP(0.01,max)', 'LCP(0.05,0.1,min)', 'UCP(min)'];
const MAX_SIZE = 500;
const ROW_H = 25;
const VIRTUAL_CELLS = 2500;
const CALC_TIMEOUT = 120000;

const clipboardText = (e) => (e.clipboardData?.getData('text/plain') ?? '').replace(/\r/g, '').slice(0, 5_000_000);
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/* ------------------------------------------------------------------ calculation runner */
let measureCtx;
function elide(text, kind) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  measureCtx.font = '12px "Segoe UI", Roboto, Arial, sans-serif';
  const w = (s) => measureCtx.measureText(s).width;
  const max = w(kind === 'alt' ? 'Alternative 10' : 'Criteria 10');
  if (w(text) <= max) return text;
  const chars = [...text];
  for (let keep = chars.length - 1; keep > 0; keep--) {
    const left = Math.ceil(keep / 2);
    const cand = `${chars.slice(0, left).join('')}…${chars.slice(chars.length - (keep - left)).join('')}`;
    if (w(cand) <= max) return cand;
  }
  return '…';
}

const runner = {
  worker: null, broken: false, seq: 0, pending: new Map(),
  ensure() {
    if (this.worker || this.broken || typeof Worker === 'undefined') return this.worker;
    try {
      this.worker = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        clearTimeout(p.timer);
        if (e.data.ok) p.resolve({ result: e.data.result, ms: e.data.ms });
        else p.reject(Object.assign(new Error(e.data.error.message), e.data.error));
      };
      this.worker.onerror = (e) => {
        e.preventDefault?.();
        this.broken = true; // e.g. module workers not supported: use the main thread from now on
        const waiting = [...this.pending.values()];
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
        waiting.forEach((p) => { clearTimeout(p.timer); this.runLocal(p.method, p.params).then(p.resolve, p.reject); });
      };
    } catch { this.broken = true; this.worker = null; }
    return this.worker;
  },
  runLocal(method, params) {
    return new Promise((resolve, reject) => setTimeout(() => {
      const t0 = performance.now();
      try { resolve({ result: METHODS[method].run({ ...params, elide }), ms: performance.now() - t0 }); } catch (e) { reject(e); }
    }, 30));
  },
  run(method, params) {
    const w = this.ensure();
    if (!w) return this.runLocal(method, params);
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.cancel();
        reject(Object.assign(new Error('The calculation took too long and was stopped. Try a smaller problem.'), { name: 'Timeout' }));
      }, CALC_TIMEOUT);
      this.pending.set(id, { resolve, reject, timer, method, params });
      try { w.postMessage({ id, method, params }); } catch (e) { this.pending.delete(id); clearTimeout(timer); reject(e); }
    });
  },
  cancel() {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(Object.assign(new Error('Calculation cancelled.'), { name: 'Cancelled' })); }
    this.pending.clear();
  },
};

/* ------------------------------------------------------------------ MSpinLabel */
function spinLabel(text, min, max, value, onChange) {
  const el = h(`<div class="spinlabel"><div class="mlabel">${esc(text)}</div>
    <div class="spinbox"><button class="down" aria-label="Decrease ${esc(text)}" tabindex="-1"></button>
    <input inputmode="numeric" aria-label="${esc(text)}" maxlength="3"><button class="up" aria-label="Increase ${esc(text)}" tabindex="-1"></button></div></div>`);
  const input = $('input', el), down = $('.down', el), up = $('.up', el);
  let v = value;
  const show = () => { input.value = String(v); down.disabled = v <= min; up.disabled = v >= max; };
  const set = (nv, notify = true) => {
    if (!Number.isFinite(nv)) { show(); return; }
    nv = Math.min(max, Math.max(min, Math.trunc(nv)));
    const changed = nv !== v;
    v = nv; show();
    if (changed && notify) onChange(v);
  };
  const repeat = (btn, step) => {
    let t1, t2;
    const stop = () => { clearTimeout(t1); clearInterval(t2); };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      set(v + step);
      t1 = setTimeout(() => { t2 = setInterval(() => set(v + step), 80); }, 350);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  };
  repeat(down, -1);
  repeat(up, 1);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); set(v + 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); set(v - 1); }
    else if (e.key === 'Enter') { set(parseInt(input.value, 10)); input.select(); }
    else if (e.key === 'Escape') { show(); input.blur(); }
  });
  input.addEventListener('input', () => { input.value = input.value.replace(/[^\d]/g, ''); });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', () => {
    const typed = parseInt(input.value, 10);
    if (Number.isFinite(typed) && (typed > max || typed < min)) toast(`${text} must be between ${min} and ${max}.`, 3000);
    set(typed);
  });
  show();
  return { el, get value() { return v; }, set value(nv) { set(nv); }, setSilently(nv) { set(nv, false); } };
}

/* ------------------------------------------------------------------ Method page */
export class MethodPage {
  constructor(method, host, { userId = 'anon' } = {}) {
    this.method = method;
    this.cfg = METHODS[method];
    this.host = host;
    this.userId = userId;
    this.model = new TableModel();
    this.hasSteps = false;
    this.stepsHtml = null;
    this.lastRun = null;
    this.maximized = false;
    this.busy = false;
    this.draftKey = `dma.draft.v1.${userId}.${method}`;
    this.build();
    this.restoreDraft();
    track('method_open', { method });
  }

  destroy() {
    this.saveDraftNow();
    this.closeOverlays();
    if (this.busy) runner.cancel();
    this.host.replaceChildren();
  }

  /* ---------------- markup */
  build() {
    const cfg = this.cfg;
    const el = h(`<div style="display:contents">
      <div class="scroll">
        <div class="col input">
          <div class="row spins"></div>
          <div class="line"></div>
          <div class="row label-row">
            <div class="mlabel cyan">Weights</div>
            <button class="chip" data-a="equal" title="Fill equal weights">Equal weights</button>
            <span class="status weights-status" aria-live="polite"></span>
          </div>
          <div class="ta-wrap"><textarea class="mtextarea weights" rows="1" spellcheck="false" aria-label="Weights" maxlength="20000"
            placeholder="${cfg.multiDM && !cfg.pf ? 'One weight per decision maker, e.g. 0.3 , 0.3 , 0.4' : 'One weight per criterion, e.g. 0.25 , 0.25 , 0.25 , 0.25'}"></textarea></div>
          ${cfg.pf ? `<div class="row">
              <div class="mlabel cyan">Criteria wise preference function</div>
              <div class="mcombo"><button aria-haspopup="listbox" title="Insert a preference function"></button></div>
              <label class="mcheck mcheckbox" title="One function per criterion, separated by ,,"><input type="checkbox" class="multi" checked><span class="box"></span>Multiple P.F.</label>
              <span class="status pf-status" aria-live="polite"></span>
            </div>
            <div class="ta-wrap"><textarea class="mtextarea pf" rows="1" spellcheck="false" aria-label="Preference functions" maxlength="20000" placeholder="e.g. LP(0.02,0.1,max) ,, UCP(min)"></textarea></div>` : ''}
          <div class="table-slot"></div>
        </div>
        <div class="col output">
          <div class="line"></div>
          <div class="row label-row">
            <div class="mlabel cyan">Solution</div>
            <button class="chip" data-a="copy-result" disabled title="Copy the ranking">Copy</button>
            <button class="chip" data-a="csv-result" disabled title="Download the ranking as CSV">Download CSV</button>
            <span class="status calc-status"></span>
          </div>
          <div class="ta-wrap"><textarea class="mtextarea out" rows="1" readonly aria-label="Solution" placeholder="Results appear here after you click CALCULATE."></textarea></div>
        </div>
      </div>
      <footer class="footer"><div class="footer-row">
        <button class="mbutton" data-a="example" title="Load the worked example"><span>See example</span></button>
        <button class="mbutton" data-a="calc" title="Calculate the ranking (Ctrl+Enter)"><span>Calculate</span></button>
        <button class="mbutton" data-a="clear" title="Clear all inputs"><span>Clear</span></button>
        <button class="mbutton" data-a="steps" title="Show the step-by-step working of the calculation"><span>Show Steps</span></button>
        <button class="mbutton" data-a="plot" title="Plot the result"><span>Plot Graph</span></button>
        <label class="mcheck result-only" title="Untick to record the calculation steps"><input type="checkbox" class="ro" checked><span class="box"></span>Result Only</label>
      </div></footer>
    </div>`);
    this.host.replaceChildren(...el.childNodes);
    const root = this.host;

    const spins = $('.spins', root);
    this.alt = spinLabel('Alternatives', 0, MAX_SIZE, 0, (v) => { this.model.setRows(v); this.renderTable(); this.changed(); });
    this.crit = spinLabel('Criteria', 0, MAX_SIZE, 0, (v) => { this.model.setColumns(v); this.renderTable(); this.changed(); });
    this.sub = spinLabel('Sub Group', 1, MAX_SIZE, 1, () => { this.renderTable(); this.changed(); });
    spins.append(this.alt.el, this.crit.el, this.sub.el);
    if (cfg.multiDM) {
      this.dm = spinLabel('Decision Maker', 1, MAX_SIZE, 1, (v) => { this.model.setListCount(v); this.renderTable(); this.changed(); });
      spins.append(this.dm.el);
    }

    this.weights = $('.weights', root);
    this.weights.addEventListener('input', () => { autoGrow(this.weights); this.changed(); });
    this.weights.addEventListener('paste', (e) => {
      const t = clipboardText(e);
      let r = '';
      if (t.includes('\t')) r = t.replaceAll('\t', ' , ');
      else if (t.includes('\n')) r = t.replaceAll('\n', ' , ');
      if (r) { e.preventDefault(); this.weights.value = r; autoGrow(this.weights); this.changed(); }
    });
    $('[data-a=equal]', root).addEventListener('click', () => this.equalWeights());

    if (cfg.pf) {
      this.pf = $('.pf', root);
      this.multi = $('.multi', root);
      this.comboIndex = 0;
      const combo = $('.mcombo', root);
      this.comboBtn = $('button', combo);
      this.comboBtn.textContent = PF_LABELS[0];
      this.comboBtn.addEventListener('click', () => this.openCombo(combo));
      this.comboBtn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.openCombo(combo); } });
      this.multi.addEventListener('change', () => {
        if (!this.multi.checked && this.pf.value !== '') { this.pf.value = PF_FUNCTIONS[this.comboIndex]; autoGrow(this.pf); }
        this.changed();
      });
      this.pf.addEventListener('input', () => { autoGrow(this.pf); this.changed(); });
      this.pf.addEventListener('paste', (e) => {
        const t = clipboardText(e);
        let r = '';
        if (t.includes('\t')) r = t.replaceAll('\t', ' ,, ');
        else if (t.includes('\n')) r = t.replaceAll('\n', ' ,, ');
        if (r) { e.preventDefault(); this.pf.value = r; autoGrow(this.pf); this.changed(); }
      });
    }

    this.out = $('.out', root);
    this.ro = $('.ro', root);
    this.btn = Object.fromEntries([...root.querySelectorAll('.footer [data-a]')].map((b) => [b.dataset.a, b]));
    this.copyBtn = $('[data-a=copy-result]', root);
    this.csvBtn = $('[data-a=csv-result]', root);
    this.calcStatus = $('.calc-status', root);
    this.ro.addEventListener('change', () => { this.syncButtons(); this.changed(); });
    this.btn.example.addEventListener('click', () => this.example());
    this.btn.calc.addEventListener('click', () => this.calculate());
    this.btn.clear.addEventListener('click', () => this.clear());
    this.btn.steps.addEventListener('click', () => this.showSteps());
    this.btn.plot.addEventListener('click', () => this.plot());
    this.copyBtn.addEventListener('click', () => this.copyResult());
    this.csvBtn.addEventListener('click', () => this.downloadResult());
    this.syncButtons();
    this.renderTable();
    this.refreshStatus();
    [this.weights, this.out, this.pf].forEach((t) => t && autoGrow(t));
  }

  /* ---------------- state (drafts, history, save/open) */
  getState() {
    const m = this.model;
    return {
      app: 'dma', version: 1, method: this.method,
      alternatives: this.alt.value, criteria: this.crit.value, subgroups: this.sub.value,
      decisionMakers: this.cfg.multiDM ? this.dm.value : 1,
      weights: this.weights.value,
      pfText: this.cfg.pf ? this.pf.value : undefined,
      multiplePf: this.cfg.pf ? this.multi.checked : undefined,
      comboIndex: this.cfg.pf ? this.comboIndex : undefined,
      resultOnly: this.ro.checked,
      vHeaders: m.headers('v'), hHeaders: m.headers('h'),
      tables: m.data.map((t) => t.map((r) => [...r])),
      output: this.out.value,
    };
  }

  setState(s, { keepOutput = true } = {}) {
    if (!s || typeof s !== 'object') throw new Error('This file does not contain a DMA problem.');
    const A = clampInt(s.alternatives, 0, MAX_SIZE, 0);
    const C = clampInt(s.criteria, 0, MAX_SIZE, 0);
    const S = clampInt(s.subgroups, 1, MAX_SIZE, 1);
    const D = this.cfg.multiDM ? clampInt(s.decisionMakers, 1, MAX_SIZE, 1) : 1;
    this.closeOverlays();
    this.alt.setSilently(A); this.crit.setSilently(C); this.sub.setSilently(S);
    if (this.cfg.multiDM) this.dm.setSilently(D);
    const m = this.model;
    m.setRows(A); m.setColumns(C); m.setListCount(D);
    m.current = 0;
    m.setTables(Array.isArray(s.tables) ? s.tables : []);
    m.setHeaders(s.vHeaders, s.hHeaders);
    this.weights.value = String(s.weights ?? '').slice(0, 20000);
    if (this.cfg.pf) {
      this.pf.value = String(s.pfText ?? '').slice(0, 20000);
      this.multi.checked = s.multiplePf !== false;
      this.comboIndex = clampInt(s.comboIndex, 0, PF_LABELS.length - 1, 0);
      this.comboBtn.textContent = PF_LABELS[this.comboIndex];
    }
    this.ro.checked = s.resultOnly !== false;
    this.out.value = keepOutput ? String(s.output ?? '') : '';
    this.hasSteps = false;
    this.stepsHtml = null;
    this.lastRun = null;
    this.calcStatus.textContent = '';
    [this.weights, this.out, this.pf].forEach((t) => t && autoGrow(t));
    this.syncButtons();
    this.renderTable();
    this.changed();
  }

  changed() {
    this.refreshStatus();
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.saveDraftNow(), 700);
  }

  saveDraftNow() {
    clearTimeout(this.draftTimer);
    try {
      const s = this.getState();
      const empty = !s.alternatives && !s.criteria && !s.weights && !s.pfText;
      if (empty) store.remove(this.draftKey);
      else if (!store.set(this.draftKey, { ...s, savedAt: Date.now() })) {
        store.set(this.draftKey, { ...s, tables: [], savedAt: Date.now(), tablesDropped: true });
      }
    } catch { /* never let autosave break the page */ }
  }

  restoreDraft() {
    const d = store.get(this.draftKey);
    if (!d || d.method !== this.method) return;
    try {
      this.setState(d);
      track('restore_draft', { method: this.method });
      const when = d.savedAt ? new Date(d.savedAt).toLocaleString() : 'your last visit';
      toast(`Restored your unsaved work from ${when}.`, 6000, 'info', { label: 'Start fresh', fn: () => { store.remove(this.draftKey); this.clear({ silent: true }); } });
    } catch {
      store.remove(this.draftKey);
    }
  }

  /* ---------------- status lines */
  refreshStatus() {
    const st = $('.weights-status', this.host);
    const expected = this.cfg.multiDM && !this.cfg.pf ? this.dm.value : this.crit.value;
    const what = this.cfg.multiDM && !this.cfg.pf ? 'decision maker' : 'criterion';
    const raw = this.weights.value;
    let text = '', kind = '';
    if (raw.trim() && expected > 0) {
      const parts = raw.split(',').map((p) => p.trim());
      const nums = parts.map((p) => (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(p) ? Number(p) : NaN));
      const badIdx = nums.findIndex((n) => Number.isNaN(n));
      const outIdx = nums.findIndex((n) => n < 0 || n > 1);
      if (badIdx >= 0 && badIdx < expected) { text = `Weight ${badIdx + 1} is not a number`; kind = 'bad'; }
      else if (outIdx >= 0 && outIdx < expected) { text = `Weight ${outIdx + 1} must be between 0 and 1`; kind = 'bad'; }
      else if (parts.length < expected) { text = `${parts.length} of ${expected} weights (one per ${what})`; kind = 'warn'; }
      else {
        const sum = nums.slice(0, expected).reduce((a, b) => a + b, 0);
        text = `${expected} of ${expected} weights · sum ${sum.toFixed(3)}${parts.length > expected ? ` · extra values ignored` : ''}`;
        kind = Math.abs(sum - 1) < 0.0015 ? 'good' : 'warn';
      }
    } else if (expected > 0) { text = `${expected} weight${expected > 1 ? 's' : ''} needed (one per ${what})`; kind = 'muted'; }
    st.textContent = text;
    st.dataset.kind = kind;

    if (this.cfg.pf) {
      const ps = $('.pf-status', this.host);
      const list = this.pf.value.trim() ? this.pf.value.trim().split(',,') : [];
      const need = this.multi.checked ? this.crit.value : 1;
      if (!list.length) { ps.textContent = need ? `${need} function${need > 1 ? 's' : ''} needed` : ''; ps.dataset.kind = 'muted'; }
      else if (list.length < need) { ps.textContent = `${list.length} of ${need} functions`; ps.dataset.kind = 'warn'; }
      else if (!this.multi.checked && list.length > 1) { ps.textContent = 'Only one function is needed'; ps.dataset.kind = 'warn'; }
      else { ps.textContent = `${need} of ${need} functions`; ps.dataset.kind = 'good'; }
    }
  }

  syncButtons() {
    this.btn.steps.disabled = false;
    if (this.cfg.pf) this.btn.clear.disabled = !!this.stepsView;
    const has = this.out.value.trim() !== '';
    this.copyBtn.disabled = !has;
    this.csvBtn.disabled = !has;
  }

  openCombo(combo) {
    if ($('.mcombo-list', combo)) return;
    const list = h(`<ul class="mcombo-list" role="listbox" tabindex="-1">${PF_LABELS.map((l, i) => `<li role="option" tabindex="-1" data-i="${i}" aria-selected="${i === this.comboIndex}" class="${i === this.comboIndex ? 'current' : ''}">${esc(l)}</li>`).join('')}</ul>`);
    combo.append(list);
    let active = this.comboIndex;
    const items = [...list.children];
    const focus = (i) => { active = (i + items.length) % items.length; items[active].focus(); };
    focus(active);
    const close = () => { list.remove(); removeEventListener('pointerdown', outside, true); this.comboBtn.focus(); };
    const outside = (e) => { if (!list.contains(e.target)) close(); };
    setTimeout(() => addEventListener('pointerdown', outside, true));
    const choose = (i) => {
      this.comboIndex = i;
      this.comboBtn.textContent = PF_LABELS[i];
      const fn = PF_FUNCTIONS[i];
      if (!this.multi.checked) this.pf.value = fn;
      else this.pf.value = this.pf.value === '' ? fn : `${this.pf.value} ,, ${fn}`;
      autoGrow(this.pf);
      this.changed();
      close();
    };
    list.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) choose(Number(li.dataset.i)); });
    list.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); focus(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); focus(active - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
    });
  }

  /* ---------------- table (Table.qml) */
  cellWidth() {
    const s = this.sub.value;
    let w = s <= 2 ? 100 : s * 50;
    if (w > 500) w = 500;
    return w;
  }

  tableHost() { return this.maximized ? this.maxEl : $('.table-slot', this.host); }

  renderTable() {
    const m = this.model;
    const cfg = this.cfg;
    const host = this.tableHost();
    if (!host) return;
    this.vt = null;
    const head = h('<div class="table-head"></div>');
    head.append(h(`<div class="mlabel cyan">${esc(cfg.tableLabel)}</div>`));
    if (cfg.multiDM) {
      const prev = h('<button class="mbtn" title="Previous decision maker">Prev</button>');
      const next = h('<button class="mbtn" title="Next decision maker">Next</button>');
      prev.disabled = !(m.current > 0);
      next.disabled = !(m.current < this.dm.value - 1);
      prev.addEventListener('click', () => { if (m.current > 0) { m.current--; this.renderTable(); } });
      next.addEventListener('click', () => { if (m.current < m.listCount - 1) { m.current++; this.renderTable(); } });
      head.append(prev, h(`<div class="mlabel cyan">Table ${m.current + 1}</div>`), next);
    }
    const table = h('<div class="table"></div>');
    table.append(head);
    if (m.rows > 0 && m.columns > 0) {
      const cw = this.cellWidth();
      const virtual = m.rows * m.columns > VIRTUAL_CELLS;
      const scroll = h('<div class="grid-scroll"></div>');
      const grid = h('<div class="grid"></div>');
      grid.style.gridTemplateColumns = `130px repeat(${m.columns}, ${cw}px)`;
      if (virtual) grid.style.gridTemplateRows = `${ROW_H}px repeat(${m.rows}, ${ROW_H}px)`;
      const corner = h(`<div class="c h corner">
        <button class="img-btn" data-a="max" title="${this.maximized ? 'Minimize table' : 'Maximize table'}" aria-label="${this.maximized ? 'Minimize table' : 'Maximize table'}"><img src="icons/${this.maximized ? 'minimize' : 'maximize'}.svg" alt=""></button>
        <button class="img-btn" data-a="copy" title="Copy table (paste into Excel)" aria-label="Copy table"><img src="icons/copyAll.svg" alt=""></button>
        <button class="img-btn" data-a="import" title="Import table from a CSV file" aria-label="Import CSV"><img src="icons/upload.svg" alt=""></button>
        <button class="img-btn" data-a="export" title="Download table as CSV" aria-label="Download CSV"><img src="icons/download.svg" alt=""></button></div>`);
      if (virtual) { corner.style.gridRow = '1'; corner.style.gridColumn = '1'; }
      grid.append(corner);
      for (let c = 0; c < m.columns; c++) {
        const cell = this.makeCell('h', 0, c, m.header('h', c), 'c h top');
        if (virtual) { cell.style.gridRow = '1'; cell.style.gridColumn = String(c + 2); }
        grid.append(cell);
      }
      if (!virtual) {
        const frag = document.createDocumentFragment();
        for (let r = 0; r < m.rows; r++) this.makeRow(r, false).forEach((x) => frag.append(x));
        grid.append(frag);
      }
      scroll.append(grid);
      table.append(scroll);
      host.replaceChildren(table);
      if (virtual) {
        this.vt = { grid, scroll, rendered: new Map() };
        let raf = 0;
        scroll.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => this.renderRange()); }, { passive: true });
        this.renderRange();
      }
      this.bindGrid(grid, corner);
    } else {
      table.append(h(`<div class="empty-hint">${m.rows === 0 && m.columns === 0
        ? 'Set <b>Alternatives</b> and <b>Criteria</b> above to create the table, or click <b>SEE EXAMPLE</b> to load a worked example.'
        : `Set <b>${m.rows === 0 ? 'Alternatives' : 'Criteria'}</b> to at least 1 to show the table.`}</div>`));
      host.replaceChildren(table);
    }
  }

  makeCell(kind, r, c, value, cls) {
    const div = document.createElement('div');
    div.className = cls;
    const input = document.createElement('input');
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.value = value;
    if (kind === 'h') { input.dataset.k = 'h'; input.dataset.i = c; input.maxLength = MAX_HEADER; input.setAttribute('aria-label', `Criteria name ${c + 1}`); }
    else if (kind === 'v') { input.dataset.k = 'v'; input.dataset.i = r; input.maxLength = MAX_HEADER; input.setAttribute('aria-label', `Alternative name ${r + 1}`); }
    else { input.dataset.r = r; input.dataset.c = c; input.maxLength = MAX_CELL; input.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`); }
    div.append(input);
    return div;
  }

  makeRow(r, placed) {
    const m = this.model;
    const out = [this.makeCell('v', r, 0, m.header('v', r), 'c h left')];
    for (let c = 0; c < m.columns; c++) out.push(this.makeCell('d', r, c, m.get(r, c), 'c'));
    if (placed) out.forEach((el, i) => { el.style.gridRow = String(r + 2); el.style.gridColumn = String(i + 1); });
    return out;
  }

  renderRange() {
    const vt = this.vt;
    if (!vt) return;
    const m = this.model;
    const top = vt.scroll.scrollTop;
    const first = Math.max(0, Math.floor(top / ROW_H) - 10);
    const last = Math.min(m.rows - 1, Math.floor((top + (vt.scroll.clientHeight || 300)) / ROW_H) + 10);
    const active = document.activeElement;
    for (const [r, els] of vt.rendered) {
      if (r >= first && r <= last) continue;
      if (els.some((e) => e.contains(active))) continue; // never drop the cell being edited
      els.forEach((e) => e.remove());
      vt.rendered.delete(r);
    }
    const frag = document.createDocumentFragment();
    for (let r = first; r <= last; r++) {
      if (vt.rendered.has(r)) continue;
      const els = this.makeRow(r, true);
      els.forEach((e) => frag.append(e));
      vt.rendered.set(r, els);
    }
    vt.grid.append(frag);
  }

  currentGrid() { return this.tableHost()?.querySelector('.grid'); }

  focusCell(r, c, select = false) {
    let i = this.currentGrid()?.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
    if (!i && this.vt) {
      this.vt.scroll.scrollTop = Math.max(0, r * ROW_H - this.vt.scroll.clientHeight / 2);
      this.renderRange();
      i = this.currentGrid()?.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
    }
    if (i) { i.focus(); if (select) i.select(); }
    return i;
  }

  bindGrid(grid, corner) {
    const m = this.model;
    corner.querySelector('[data-a=max]').addEventListener('click', () => this.toggleMax());
    corner.querySelector('[data-a=copy]').addEventListener('click', async () => {
      const { text, html } = m.copyText();
      const ok = await copyText(text, html);
      toast(ok ? 'Table copied. Paste it into Excel or Google Sheets.' : 'Could not copy. Your browser blocked clipboard access.', 2500, ok ? 'info' : 'error');
      if (ok) track('copy_table', { method: this.method });
    });
    corner.querySelector('[data-a=import]').addEventListener('click', () => this.importCsv());
    corner.querySelector('[data-a=export]').addEventListener('click', () => this.exportCsv());
    let shiftPaste = false;
    grid.addEventListener('focusin', (e) => {
      const t = e.target;
      if (t.tagName !== 'INPUT') return;
      const n = t.value.length;
      requestAnimationFrame(() => { try { if (document.activeElement === t && t.selectionStart === t.selectionEnd) t.setSelectionRange(n, n); } catch { /* ignore */ } });
    });
    grid.addEventListener('focusout', (e) => {
      const t = e.target;
      if (t.dataset.r !== undefined) t.parentElement.classList.remove('err');
      else if (t.dataset.k && t.value.trim() === '') { m.setHeader(t.dataset.k, Number(t.dataset.i), 'null'); t.value = m.header(t.dataset.k, Number(t.dataset.i)); this.changed(); }
    });
    grid.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.r !== undefined) m.set(Number(t.dataset.r), Number(t.dataset.c), t.value);
      else if (t.dataset.k) m.setHeader(t.dataset.k, Number(t.dataset.i), t.value);
      this.changed();
    });
    grid.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key.toLowerCase() === 'v' && (e.ctrlKey || e.metaKey)) { shiftPaste = e.shiftKey; return; }
      if (t.dataset.r !== undefined) {
        let r = Number(t.dataset.r), c = Number(t.dataset.c);
        if (e.key === 'Tab' && !e.shiftKey) { c++; if (c === m.columns) { c = 0; r++; if (r === m.rows) r = 0; } }
        else if (e.key === 'Tab' && e.shiftKey) { c--; if (c < 0) { c = m.columns - 1; r--; if (r < 0) r = m.rows - 1; } }
        else if (e.key === 'ArrowUp') { r--; if (r < 0) r = m.rows - 1; }
        else if (e.key === 'ArrowDown' || e.key === 'Enter') { r++; if (r === m.rows) r = 0; }
        else return;
        e.preventDefault();
        this.focusCell(r, c);
      } else if (t.dataset.k && (e.key === 'Tab' || e.key === 'Enter')) {
        const k = t.dataset.k;
        const count = k === 'h' ? m.columns : m.rows;
        let i = Number(t.dataset.i) + (e.shiftKey ? -1 : 1);
        if (i >= count) i = 0;
        if (i < 0) i = count - 1;
        e.preventDefault();
        let next = grid.querySelector(`input[data-k="${k}"][data-i="${i}"]`);
        if (!next && k === 'v' && this.vt) { this.focusCell(i, 0); next = grid.querySelector(`input[data-k="v"][data-i="${i}"]`); }
        next?.focus();
      }
    });
    grid.addEventListener('paste', (e) => {
      const t = e.target;
      const data = clipboardText(e);
      const hasRows = data.includes('\n');
      const hasCols = data.includes('\t');
      const inverted = shiftPaste;
      shiftPaste = false;
      if (!hasRows && !hasCols) return; // normal single value paste
      e.preventDefault();
      const rowsOf = () => data.trim().split('\n');
      let outside = 0;
      const put = (r, c, v) => { if (!m.set(r, c, v)) outside++; };
      if (t.dataset.r !== undefined) {
        const row = Number(t.dataset.r), column = Number(t.dataset.c);
        if (!inverted) {
          if (hasCols && hasRows) rowsOf().forEach((rw, r) => rw.trim().split('\t').forEach((v, c) => put(r + row, c + column, v)));
          else if (hasCols) data.trim().split('\t').forEach((v, c) => put(row, c + column, v));
          else rowsOf().forEach((v, r) => put(r + row, column, v));
        } else {
          if (hasCols && hasRows) rowsOf().forEach((rw, r) => rw.trim().split('\t').forEach((v, c) => put(c + column, r + row, v)));
          else if (hasCols) data.trim().split('\t').forEach((v, c) => put(c + column, row, v));
          else rowsOf().forEach((v, r) => put(column, r + row, v));
        }
      } else if (t.dataset.k) {
        const o = t.dataset.k, index = Number(t.dataset.i);
        if (hasCols && hasRows) {
          const rows = rowsOf();
          if (o === 'h') rows[0].trim().split('\t').forEach((v, c) => m.setHeader('h', c + index, v));
          else rows.forEach((rw, r) => m.setHeader('v', r + index, rw.trim().split('\t')[0]));
        } else if (hasCols) data.trim().split('\t').forEach((v, c) => m.setHeader(o, c + index, v));
        else rowsOf().forEach((v, r) => m.setHeader(o, r + index, v));
      }
      const active = { r: t.dataset.r, c: t.dataset.c, k: t.dataset.k, i: t.dataset.i };
      this.renderTable();
      if (active.k) this.currentGrid()?.querySelector(`input[data-k="${active.k}"][data-i="${active.i}"]`)?.focus();
      else this.focusCell(Number(active.r), Number(active.c));
      if (outside) toast(`${outside} pasted value${outside > 1 ? 's were' : ' was'} outside the table and ignored. Increase Alternatives or Criteria to fit.`, 4500, 'warn');
      this.changed();
    });
  }

  toggleMax() {
    if (this.maximized) {
      this.maximized = false;
      this.maxEl?.remove();
      this.maxEl = null;
      removeEventListener('keydown', this.maxKey);
      removeEventListener('pointerdown', this.maxOutside, true);
      removeEventListener('resize', this.maxResize);
      this.renderTable();
      return;
    }
    this.maximized = true;
    $('.table-slot', this.host).replaceChildren();
    this.maxEl = h('<div class="table-max" role="dialog" aria-label="Table"></div>');
    this.maxResize = () => {
      const box = this.host.getBoundingClientRect();
      Object.assign(this.maxEl.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    };
    this.maxResize();
    document.body.append(this.maxEl);
    this.maxKey = (e) => { if (e.key === 'Escape') this.toggleMax(); };
    this.maxOutside = (e) => { if (this.maxEl && !this.maxEl.contains(e.target) && !e.target.closest?.('.toast, .modal-dim')) this.toggleMax(); };
    addEventListener('keydown', this.maxKey);
    addEventListener('resize', this.maxResize);
    setTimeout(() => addEventListener('pointerdown', this.maxOutside, true));
    this.renderTable();
  }

  highlight(cell) {
    const m = this.model;
    if (cell.dm !== undefined && cell.dm !== m.current && this.cfg.multiDM && cell.dm < m.listCount) { m.current = cell.dm; this.renderTable(); }
    const i = this.focusCell(cell.row, cell.column);
    if (i) {
      i.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      i.parentElement.classList.add('err');
    }
  }

  /* ---------------- CSV import / export of the current table */
  async importCsv() {
    let file;
    try { file = await pickFile('.csv,.tsv,.txt,text/csv,text/tab-separated-values', 10 * 1024 * 1024); } catch (e) { toast(e.message, 4000); return; }
    if (!file) return;
    let rows;
    try { rows = parseDelimited(file.text); } catch { rows = []; }
    if (!rows.length) { toast('That file has no rows to import.', 4000); return; }
    const isText = (s) => /[A-Za-zÀ-￿]/.test(String(s ?? '')) && !/^\s*[-+]?\d/.test(String(s ?? ''));
    const width = Math.max(...rows.map((r) => r.length));
    rows = rows.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').trim()));
    const headRow = rows.length > 1 && rows[0].slice(1).every((x) => x === '' || isText(x)) && rows[0].slice(1).some(isText);
    const headCol = width > 1 && rows.slice(headRow ? 1 : 0).every((r) => r[0] === '' || isText(r[0])) && rows.slice(headRow ? 1 : 0).some((r) => isText(r[0]));
    const body = rows.slice(headRow ? 1 : 0).map((r) => r.slice(headCol ? 1 : 0));
    let A = body.length, C = body[0]?.length ?? 0;
    if (!A || !C) { toast('No data cells were found in that file.', 4000); return; }
    let capped = false;
    if (A > MAX_SIZE) { A = MAX_SIZE; capped = true; }
    if (C > MAX_SIZE) { C = MAX_SIZE; capped = true; }
    this.alt.setSilently(A); this.crit.setSilently(C);
    this.model.setRows(A); this.model.setColumns(C);
    for (let r = 0; r < A; r++) for (let c = 0; c < C; c++) this.model.set(r, c, body[r][c]);
    if (headRow) rows[0].slice(headCol ? 1 : 0, (headCol ? 1 : 0) + C).forEach((v, c) => this.model.setHeader('h', c, v || 'null'));
    if (headCol) rows.slice(headRow ? 1 : 0, (headRow ? 1 : 0) + A).forEach((r, i) => this.model.setHeader('v', i, r[0] || 'null'));
    this.renderTable();
    this.changed();
    track('import_csv', { method: this.method, summary: `${A}×${C} from ${file.name}` });
    toast(`Imported a ${A} × ${C} table from ${file.name}${this.cfg.multiDM ? ` into Table ${this.model.current + 1}` : ''}.${capped ? ` Only the first ${MAX_SIZE} rows/columns were kept.` : ''}`, 4500, 'info');
  }

  exportCsv() {
    const m = this.model;
    const lines = [['', ...m.headers('h')].map(csvCell).join(',')];
    for (let r = 0; r < m.rows; r++) lines.push([m.header('v', r), ...m.data[m.current][r]].map(csvCell).join(','));
    download(`${this.method}-table${this.cfg.multiDM ? `-${m.current + 1}` : ''}.csv`, `﻿${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
    track('export_csv', { method: this.method });
  }

  /* ---------------- footer actions */
  example() {
    document.activeElement?.blur?.();
    const ex = EXAMPLES[this.method];
    this.setState({
      alternatives: ex.alternatives, criteria: ex.criteria, subgroups: ex.subgroups, decisionMakers: ex.decisionMakers,
      weights: ex.weights, pfText: ex.preferenceFunctions, multiplePf: true, comboIndex: this.comboIndex ?? 0,
      tables: ex.tables, resultOnly: this.ro.checked, output: '',
      vHeaders: this.model.v.slice(0, ex.alternatives), hHeaders: this.model.h.slice(0, ex.criteria),
    });
    track('example', { method: this.method });
  }

  params() {
    const m = this.model;
    return {
      alternatives: this.alt.value, criteria: this.crit.value, subgroups: this.sub.value,
      decisionMakers: this.cfg.multiDM ? this.dm.value : 1,
      weights: this.weights.value, tables: m.data, vHeaders: m.headers('v'), hHeaders: m.headers('h'),
      resultOnly: this.ro.checked, singlePf: this.cfg.pf ? !this.multi.checked : false, pfText: this.cfg.pf ? this.pf.value : '',
    };
  }

  setBusy(on) {
    this.busy = on;
    clearTimeout(this.busyTimer);
    const b = this.btn.calc;
    if (on) {
      this.busyTimer = setTimeout(() => { b.classList.add('busy'); b.querySelector('span').textContent = 'Cancel'; b.title = 'Calculating… click to cancel'; }, 250);
    } else {
      b.classList.remove('busy');
      b.querySelector('span').textContent = 'Calculate';
      b.title = 'Calculate the ranking (Ctrl+Enter)';
    }
  }

  /** Signature of the inputs, so steps computed earlier can be reused only for the same data. */
  inputSig(params = this.params()) {
    const { resultOnly, ...rest } = params;
    return JSON.stringify(rest);
  }

  async calculate({ withSteps = false } = {}) {
    if (this.busy) { runner.cancel(); return false; }
    document.activeElement?.blur?.();
    this.hasSteps = false;
    this.stepsHtml = null;
    this.stepsSig = null;
    this.lastRun = null;
    this.calcStatus.textContent = '';
    if (!(this.alt.value > 0 && this.crit.value > 0)) {
      this.out.value = '';
      autoGrow(this.out);
      this.syncButtons();
      toast(withSteps ? 'There is nothing to show yet. Enter your data or click SEE EXAMPLE, then try again.' : 'Set Alternatives and Criteria to at least 1, or click SEE EXAMPLE.', 3500, 'warn');
      return false;
    }
    const params = this.params();
    if (withSteps) params.resultOnly = false;
    const sig = this.inputSig(params);
    const state = this.getState();
    this.setBusy(true);
    const t0 = performance.now();
    let r, ms;
    try {
      ({ result: r, ms } = await runner.run(this.method, params));
    } catch (e) {
      this.setBusy(false);
      if (e.name === 'Cancelled') { toast('Calculation cancelled.', 2000, 'info'); return false; }
      this.out.value = '';
      autoGrow(this.out);
      this.syncButtons();
      const known = e.name === 'MethodError' || e.name === 'Timeout';
      toast(known ? e.message : `Something went wrong while calculating: ${e.message}`, 4500);
      if (e.cell) this.highlight(e.cell);
      track('calculate', { method: this.method, ok: false, duration: performance.now() - t0, summary: e.message, payload: { ...state, output: undefined, error: e.message } });
      if (!known) track('error', { method: this.method, summary: `calculate: ${e.message}`, payload: { stack: String(e.stack || '').slice(0, 2000) } });
      return false;
    }
    this.setBusy(false);
    this.out.value = r.result;
    autoGrow(this.out);
    if (r.result) this.lastRun = r;
    if (r.steps) { this.hasSteps = true; this.stepsHtml = r.steps; this.stepsSig = sig; }
    this.calcStatus.textContent = r.result ? `Calculated in ${ms < 1 ? '<1' : Math.round(ms)} ms` : '';
    this.syncButtons();
    this.changed();
    const first = (r.result.split('\n')[1] || '').trim();
    track('calculate', { method: this.method, ok: true, duration: ms, summary: first, payload: { ...state, output: r.result } });
    return !!r.result;
  }

  clear({ silent = false } = {}) {
    document.activeElement?.blur?.();
    const snapshot = this.getState();
    const hadData = snapshot.alternatives || snapshot.criteria || snapshot.weights || snapshot.output;
    this.setState({ alternatives: 0, criteria: 0, subgroups: 1, decisionMakers: 1, weights: '', pfText: '', multiplePf: this.cfg.pf ? this.multi.checked : true, comboIndex: this.comboIndex ?? 0, resultOnly: this.ro.checked, tables: [], output: '' });
    if (silent || !hadData) return;
    track('clear', { method: this.method });
    toast('Cleared.', 6000, 'info', { label: 'Undo', fn: () => { this.setState(snapshot); track('undo_clear', { method: this.method }); } });
  }

  equalWeights() {
    const n = this.cfg.multiDM && !this.cfg.pf ? this.dm.value : this.crit.value;
    if (!n) { toast('Set the number of criteria first.', 3000, 'warn'); return; }
    const w = 1 / n;
    const parts = Array.from({ length: n }, (_, i) => (i === n - 1 ? 1 - Number(w.toFixed(4)) * (n - 1) : w).toFixed(4));
    this.weights.value = parts.join(' , ');
    autoGrow(this.weights);
    this.changed();
    track('equal_weights', { method: this.method });
  }

  async showSteps() {
    if (this.stepsView || this.busy) return;
    // Steps are produced on demand: "Result Only" skips them for speed, and data may have changed since the last run.
    if (!this.hasSteps || !this.stepsHtml || this.stepsSig !== this.inputSig()) {
      const ok = await this.calculate({ withSteps: true });
      if (!ok || !this.hasSteps) {
        if (ok) toast('This calculation produced no steps to show.', 3000, 'warn');
        return;
      }
      if (this.stepsView || !this.host.isConnected) return;
    }
    const scroll = $('.scroll', this.host);
    const v = h(`<div class="steps-view" role="dialog" aria-label="Calculation steps"><iframe title="Calculation steps" sandbox="allow-same-origin allow-modals"></iframe>
      <div class="btns"><button class="mbutton" data-a="back"><span>Back</span></button><button class="mbutton" data-a="print"><span>Print</span></button><button class="mbutton" data-a="save"><span>Save</span></button></div></div>`);
    v.style.top = `${scroll.offsetTop}px`;
    v.style.bottom = `${this.host.clientHeight - scroll.offsetTop - scroll.clientHeight}px`;
    $('iframe', v).srcdoc = this.stepsHtml;
    const close = () => { v.remove(); this.stepsView = null; removeEventListener('keydown', key); this.syncButtons(); };
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-dim')) close(); };
    addEventListener('keydown', key);
    $('[data-a=back]', v).addEventListener('click', close);
    $('[data-a=save]', v).addEventListener('click', () => this.saveSteps());
    $('[data-a=print]', v).addEventListener('click', () => {
      try { $('iframe', v).contentWindow.print(); track('print_steps', { method: this.method }); } catch { toast('Printing is not available in this browser. Use SAVE and print the file instead.', 4000); }
    });
    this.host.append(v);
    this.stepsView = v;
    this.stepsClose = close;
    this.syncButtons();
    track('show_steps', { method: this.method });
  }

  async saveSteps() {
    const blob = new Blob([this.stepsHtml], { type: 'text/html' });
    const name = `${this.method}-steps.html`;
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.HTML'] } }] });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        toast('Steps saved.', 2000, 'info');
        track('save_steps', { method: this.method });
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    download(name, blob);
    track('save_steps', { method: this.method });
  }

  resultRows() {
    return this.out.value.split('\n').slice(1).map((l) => /^(\d+)\.\s(.*)\s\(([^()]*)\)$/.exec(l.trim())).filter(Boolean).map((m) => ({ rank: m[1], name: m[2], score: m[3] }));
  }

  async copyResult() {
    const ok = await copyText(this.out.value);
    toast(ok ? 'Ranking copied.' : 'Could not copy. Your browser blocked clipboard access.', 2000, ok ? 'info' : 'error');
    if (ok) track('copy_result', { method: this.method });
  }

  downloadResult() {
    const rows = this.resultRows();
    if (!rows.length) { toast('No ranking to download yet. Click CALCULATE first.', 3000, 'warn'); return; }
    const csv = ['Rank,Alternative,Score', ...rows.map((r) => [r.rank, r.name, r.score].map(csvCell).join(','))].join('\r\n');
    download(`${this.method}-ranking.csv`, `﻿${csv}`, 'text/csv;charset=utf-8');
    track('download_result', { method: this.method });
  }

  plot() {
    const r = this.lastRun;
    if (this.cfg.chart) {
      if (this.out.value !== '' && r && r.ranks.length > 1) { this.openChart(r); track('plot', { method: this.method }); }
      else toast('No data found,try after calculate.', 3000);
      return;
    }
    if (!r || !r.order.length) { toast('No data found,try after calculate.', 4000); return; }
    if (this.alt.value > 100) { toast("Can't plot,too much alternatives.", 4000); return; }
    try { plotGraph(r.order, this.model.headers('v')); track('plot', { method: this.method }); } catch (e) { toast(`Could not draw the graph: ${e.message}`, 4000); }
  }

  openChart(r) {
    this.closeChart();
    const pop = h(`<div class="chart-popup" role="dialog" aria-modal="true" aria-label="TOPSIS chart">
      <div class="chart-panel">
        <div class="chart-head"><span>Closeness coefficient by alternative</span><button class="chart-x" type="button" aria-label="Close chart" title="Close (Esc)">&#x2715;</button></div>
        <div class="chart-scroll"><div class="chart-host"></div></div>
        <div class="chart-foot"><button class="mbutton dl" type="button"><span>Save PNG</span></button><button class="mbutton back" type="button"><span>Close</span></button></div>
      </div></div>`);
    this.host.append(pop);
    const panel = $('.chart-panel', pop);
    const scroll = $('.chart-scroll', pop);
    // fit the chart into the visible part of the page so the close controls are always on screen
    const avail = Math.max(220, this.host.clientHeight - 24 - $('.chart-head', pop).offsetHeight - $('.chart-foot', pop).offsetHeight - 8);
    renderChart($('.chart-host', pop), r.scores, r.ranks, this.model.headers('v'), avail, { fit: true });
    panel.style.maxWidth = `${this.host.clientWidth - 24}px`;
    const close = () => this.closeChart();
    $('.chart-x', pop).addEventListener('click', close);
    $('.back', pop).addEventListener('click', close);
    $('.dl', pop).addEventListener('click', () => this.saveChartPng());
    pop.addEventListener('pointerdown', (e) => { if (e.target === pop) close(); });
    this.chartKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    this.chartOutside = (e) => { if (!this.host.contains(e.target)) close(); };
    addEventListener('keydown', this.chartKey);
    setTimeout(() => addEventListener('pointerdown', this.chartOutside, true));
    this.chart = pop;
    $('.chart-x', pop).focus({ preventScroll: true });
  }

  async saveChartPng() {
    const el = this.chart && $('.chart-host svg', this.chart);
    if (!el) return;
    try {
      const w = Number(el.getAttribute('width')), hgt = Number(el.getAttribute('height'));
      const src = new XMLSerializer().serializeToString(el);
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w * 2; c.height = hgt * 2;
      const ctx = c.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (!blob) throw new Error('empty image');
      download(`${this.method}-chart.png`, blob);
      track('save_chart', { method: this.method });
    } catch (e) { toast(`Could not save the chart: ${e.message}`, 3500); }
  }

  closeChart() {
    if (!this.chart) return;
    this.chart.remove();
    this.chart = null;
    removeEventListener('keydown', this.chartKey);
    removeEventListener('pointerdown', this.chartOutside, true);
    this.btn.plot?.focus?.({ preventScroll: true });
  }

  closeOverlays() {
    this.closeChart();
    this.stepsClose?.();
    if (this.maximized) this.toggleMax();
  }
}
