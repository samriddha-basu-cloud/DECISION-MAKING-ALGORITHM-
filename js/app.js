// Web replica of the DMA desktop application (main.qml, Electre1.qml, Topsis.qml, Promethee.qml, Table.qml ...).
import { electre1 } from './core/electre1.js';
import { topsis } from './core/topsis.js';
import { promethee } from './core/promethee.js';
import { EXAMPLES } from './core/examples.js';
import { renderChart } from './ui/chart.js';
import { plotGraph } from './ui/fdg.js';

const METHODS = {
  electre1: { title: 'M-polar fuzzy ELECTRE-1', run: electre1, multiDM: false, tableLabel: 'Decision Matrix' },
  topsis: { title: 'M-polar fuzzy TOPSIS', run: topsis, multiDM: true, tableLabel: 'Variables', chart: true },
  promethee: { title: 'M-polar fuzzy PROMETHEE', run: promethee, multiDM: true, tableLabel: 'Decision Maker Table', pf: true },
};
const PF_LABELS = ['LP(u,v,max)', 'CLP(q,max)', 'CCP(σ,max)', 'QCP(k,max)', 'LCP(l,m,max)', 'UCP(max)'];
const PF_FUNCTIONS = ['LP(0.02,0.1,max)', 'CLP(0.1,max)', 'CCP(0.01,min)', 'QCP(0.01,max)', 'LCP(0.05,0.1,min)', 'UCP(min)'];

const $ = (sel, root = document) => root.querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ------------------------------------------------------------------ TableListModel */
class TableModel {
  constructor() {
    this.rows = 0; this.columns = 0; this.listCount = 1; this.current = 0;
    this.defaultData = '0'; this.defaultV = 'Alternative'; this.defaultH = 'Criteria';
    this.data = [[]]; this.v = []; this.h = [];
  }
  setRows(n) {
    if (n === this.rows) return;
    if (n > this.rows) {
      for (let i = this.rows; i < n; i++) { this.v.push('null'); for (const l of this.data) l.push(Array(this.columns).fill(this.defaultData)); }
    } else {
      this.v.length = n;
      for (const l of this.data) l.length = n;
    }
    this.rows = n;
  }
  setColumns(n) {
    if (n === this.columns) return;
    if (n > this.columns) {
      for (let i = this.columns; i < n; i++) { this.h.push('null'); for (const l of this.data) for (const r of l) r.push(this.defaultData); }
    } else {
      this.h.length = n;
      for (const l of this.data) for (const r of l) r.length = n;
    }
    this.columns = n;
  }
  setListCount(n) {
    if (n <= 0 || n === this.listCount) return;
    if (n > this.listCount) {
      for (let i = this.listCount; i < n; i++) this.data.push(Array.from({ length: this.rows }, () => Array(this.columns).fill(this.defaultData)));
    } else this.data.length = n;
    this.listCount = n;
    if (this.current > n - 1) this.current = n - 1;
  }
  header(orientation, i) {
    const list = orientation === 'v' ? this.v : this.h;
    if (i < 0 || i >= list.length) return '';
    if (list[i] === 'null') list[i] = `${orientation === 'v' ? this.defaultV : this.defaultH} ${i + 1}`;
    return list[i];
  }
  setHeader(orientation, i, value) {
    const list = orientation === 'v' ? this.v : this.h;
    if (i >= 0 && i < list.length) list[i] = value;
  }
  get(r, c) { return this.data[this.current]?.[r]?.[c] ?? ''; }
  set(r, c, value) {
    if (r >= 0 && r < this.rows && c >= 0 && c < this.columns) { this.data[this.current][r][c] = value; return true; }
    return false;
  }
  headers(orientation) { return Array.from({ length: orientation === 'v' ? this.rows : this.columns }, (_, i) => this.header(orientation, i)); }
  copyText() {
    let text = '\t';
    let html = `
<style>
    td{
       text-align: center;
       margin : 0;
       padding:5px;
       border: 2px solid black;
       color:black;
       background-color:white;
    }
    table {
        border-collapse: collapse;
        border-spacing: 0px;
    }
   p{
        padding-left:3px;
        padding-right:3px;
        max-width: fit-content;
        font-weight: bold;
        color:black;
        background-color:white;
    }
    .htd{
        background-color:cyan;
    }
</style>
<table><tr><td class="htd"></td> `;
    for (let c = 0; c < this.columns; c++) { const hh = this.header('h', c); text += `\t${hh}`; html += `<td class="htd">${esc(hh)}</td>`; }
    html += '</tr>';
    for (let r = 0; r < this.rows; r++) {
      const vh = this.header('v', r);
      html += `<tr><td class="htd">${esc(vh)}</td>`;
      text += `\n${vh}`;
      for (let c = 0; c < this.columns; c++) { text += `\t${this.get(r, c)}`; html += `<td>${esc(this.get(r, c))}</td>`; }
      html += '</tr>';
    }
    html += '</table>';
    return { text, html };
  }
}

/* ------------------------------------------------------------------ helpers */
const clipboardText = (e) => (e.clipboardData?.getData('text/plain') ?? '').replace(/\r/g, '');

let measureCtx;
/** QFontMetrics::elidedText(..., Qt::ElideMiddle, width of "Alternative 10" / "Criteria 10") */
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

function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; }

/* ------------------------------------------------------------------ app shell */
const startEl = $('#start');
const appEl = $('#app');
const pageEl = $('#page');
const titleEl = $('#title');
const dim = $('#drawer-dim');
const drawer = $('#drawer');
let page = null;

function loadMethod(method) {
  titleEl.textContent = METHODS[method].title;
  page?.destroy();
  page = new MethodPage(method);
}

startEl.querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => {
  startEl.hidden = true;
  appEl.hidden = false;
  loadMethod(b.dataset.method);
}));

function layoutDrawer() {
  const w = Math.min(window.innerWidth, window.innerHeight) / 3 * 2 > 300 ? 300 : Math.min(window.innerWidth, window.innerHeight) / 3 * 2;
  drawer.style.width = `${w}px`;
  const ih = w * 0.2 > 100 ? 100 : w * 0.2 < 40 ? 40 : w * 0.2;
  drawer.querySelectorAll('.drawer-item').forEach((it) => { it.style.height = `${ih}px`; it.style.fontSize = `${(w - ih) * 0.9 * 0.08}px`; });
}
$('#menu-btn').addEventListener('click', () => { layoutDrawer(); dim.hidden = false; });
dim.addEventListener('click', (e) => { if (e.target === dim) dim.hidden = true; });
drawer.querySelectorAll('.drawer-item').forEach((b) => b.addEventListener('click', () => { loadMethod(b.dataset.method); dim.hidden = true; }));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dim.hidden) dim.hidden = true; });
addEventListener('resize', () => { if (!dim.hidden) layoutDrawer(); });

/* ------------------------------------------------------------------ MSpinLabel */
function spinLabel(text, min, max, value, onChange) {
  const el = h(`<div class="spinlabel"><div class="mlabel">${esc(text)}</div>
    <div class="spinbox"><button class="down" aria-label="Decrease ${esc(text)}" tabindex="-1"></button>
    <input inputmode="numeric" aria-label="${esc(text)}"><button class="up" aria-label="Increase ${esc(text)}" tabindex="-1"></button></div></div>`);
  const input = $('input', el), down = $('.down', el), up = $('.up', el);
  let v = value;
  const show = () => { input.value = String(v); down.disabled = v <= min; up.disabled = v >= max; };
  const set = (nv, notify = true) => {
    nv = Math.min(max, Math.max(min, Math.trunc(nv)));
    if (Number.isNaN(nv)) { show(); return; }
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
      t1 = setTimeout(() => { t2 = setInterval(() => set(v + step), 100); }, 300);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  };
  repeat(down, -1);
  repeat(up, 1);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); set(v + 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); set(v - 1); }
    else if (e.key === 'Enter') { set(parseInt(input.value, 10)); input.select(); }
  });
  input.addEventListener('input', () => { input.value = input.value.replace(/[^\d]/g, ''); });
  input.addEventListener('blur', () => set(parseInt(input.value, 10)));
  show();
  return { el, get value() { return v; }, set value(nv) { set(nv); }, setSilently(nv) { set(nv, false); } };
}

/* ------------------------------------------------------------------ Method page */
class MethodPage {
  constructor(method) {
    this.method = method;
    this.cfg = METHODS[method];
    this.model = new TableModel();
    this.output = '';
    this.hasSteps = false;
    this.stepsHtml = null;
    this.lastRun = null;
    this.maximized = false;
    this.build();
  }

  destroy() { this.closeOverlays(); pageEl.replaceChildren(); }

  build() {
    const cfg = this.cfg;
    const el = h(`<div class="page-inner" style="display:contents">
      <div class="scroll">
        <div class="col input">
          <div class="row spins"></div>
          <div class="line"></div>
          <div class="mlabel cyan">Weights</div>
          <div class="ta-wrap"><textarea class="mtextarea weights" rows="1" spellcheck="false" aria-label="Weights"></textarea></div>
          ${cfg.pf ? `<div class="row">
              <div class="mlabel cyan">Criteria wise preference function</div>
              <div class="mcombo"><button aria-haspopup="listbox"></button></div>
              <label class="mcheck mcheckbox"><input type="checkbox" class="multi" checked><span class="box"></span>Multiple P.F.</label>
            </div>
            <div class="ta-wrap"><textarea class="mtextarea pf" rows="1" spellcheck="false" aria-label="Preference functions"></textarea></div>` : ''}
          <div class="table-slot"></div>
        </div>
        <div class="col output">
          <div class="line"></div>
          <div class="mlabel cyan">Solution</div>
          <div class="ta-wrap"><textarea class="mtextarea out" rows="1" readonly aria-label="Solution"></textarea></div>
        </div>
      </div>
      <footer class="footer"><div class="footer-row">
        <button class="mbutton" data-a="example"><span>See example</span></button>
        <button class="mbutton" data-a="calc"><span>Calculate</span></button>
        <button class="mbutton" data-a="clear"><span>Clear</span></button>
        <button class="mbutton" data-a="steps"><span>Show Steps</span></button>
        <button class="mbutton" data-a="plot"><span>Plot Graph</span></button>
        <label class="mcheck result-only"><input type="checkbox" class="ro" checked><span class="box"></span>Result Only</label>
      </div></footer>
      <div class="toast" role="status" aria-live="polite"></div>
    </div>`);
    pageEl.replaceChildren(...el.childNodes);
    this.root = pageEl;
    this.toastEl = $('.toast', pageEl);

    // spin boxes
    const spins = $('.spins', pageEl);
    this.alt = spinLabel('Alternatives', 0, 500, 0, (v) => { this.model.setRows(v); this.renderTable(); });
    this.crit = spinLabel('Criteria', 0, 500, 0, (v) => { this.model.setColumns(v); this.renderTable(); });
    this.sub = spinLabel('Sub Group', 1, 500, 1, () => this.renderTable());
    spins.append(this.alt.el, this.crit.el, this.sub.el);
    if (cfg.multiDM) {
      this.dm = spinLabel('Decision Maker', 1, 500, 1, (v) => { this.model.setListCount(v); this.renderTable(); });
      spins.append(this.dm.el);
    }

    // weights
    this.weights = $('.weights', pageEl);
    this.weights.addEventListener('input', () => autoGrow(this.weights));
    this.weights.addEventListener('paste', (e) => {
      const t = clipboardText(e);
      let r = '';
      if (t.includes('\t')) r = t.replaceAll('\t', ' , ');
      else if (t.includes('\n')) r = t.replaceAll('\n', ' , ');
      if (r) { e.preventDefault(); this.weights.value = r; autoGrow(this.weights); }
    });

    // preference functions
    if (cfg.pf) {
      this.pf = $('.pf', pageEl);
      this.multi = $('.multi', pageEl);
      this.comboIndex = 0;
      const combo = $('.mcombo', pageEl);
      const comboBtn = $('button', combo);
      comboBtn.textContent = PF_LABELS[0];
      comboBtn.addEventListener('click', () => this.openCombo(combo, comboBtn));
      this.multi.addEventListener('change', () => {
        if (!this.multi.checked && this.pf.value !== '') { this.pf.value = PF_FUNCTIONS[this.comboIndex]; autoGrow(this.pf); }
      });
      this.pf.addEventListener('input', () => autoGrow(this.pf));
      this.pf.addEventListener('paste', (e) => {
        const t = clipboardText(e);
        let r = '';
        if (t.includes('\t')) r = t.replaceAll('\t', ' ,, ');
        else if (t.includes('\n')) r = t.replaceAll('\n', ' ,, ');
        if (r) { e.preventDefault(); this.pf.value = r; autoGrow(this.pf); }
      });
    }

    this.out = $('.out', pageEl);
    this.ro = $('.ro', pageEl);
    this.btn = Object.fromEntries([...pageEl.querySelectorAll('.footer [data-a]')].map((b) => [b.dataset.a, b]));
    this.ro.addEventListener('change', () => this.syncButtons());
    this.btn.example.addEventListener('click', () => this.example());
    this.btn.calc.addEventListener('click', () => this.calculate());
    this.btn.clear.addEventListener('click', () => this.clear());
    this.btn.steps.addEventListener('click', () => this.showSteps());
    this.btn.plot.addEventListener('click', () => this.plot());
    this.syncButtons();
    this.renderTable();
    autoGrow(this.weights);
    autoGrow(this.out);
    if (this.pf) autoGrow(this.pf);
  }

  syncButtons() {
    this.btn.steps.disabled = this.ro.checked;
    if (this.cfg.pf) this.btn.clear.disabled = !!this.stepsView;
  }

  toast(text, duration = 3000) {
    const t = this.toastEl;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), Math.max(duration, 600) - 300);
  }

  openCombo(combo, btn) {
    if ($('.mcombo-list', combo)) return;
    const list = h(`<ul class="mcombo-list" role="listbox">${PF_LABELS.map((l, i) => `<li role="option" data-i="${i}" class="${i === this.comboIndex ? 'current' : ''}">${esc(l)}</li>`).join('')}</ul>`);
    combo.append(list);
    const close = () => { list.remove(); removeEventListener('pointerdown', outside, true); };
    const outside = (e) => { if (!list.contains(e.target)) close(); };
    setTimeout(() => addEventListener('pointerdown', outside, true));
    list.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      const i = Number(li.dataset.i);
      this.comboIndex = i;
      btn.textContent = PF_LABELS[i];
      const fn = PF_FUNCTIONS[i];
      if (!this.multi.checked) this.pf.value = fn;
      else this.pf.value = this.pf.value === '' ? fn : `${this.pf.value} ,, ${fn}`;
      autoGrow(this.pf);
      close();
    });
  }

  /* ---------------- table (Table.qml) */
  cellWidth() {
    const s = this.sub.value;
    let w = s <= 2 ? 100 : s * 50;
    if (w > 500) w = 500;
    return w;
  }

  renderTable() {
    const m = this.model;
    const cfg = this.cfg;
    const host = this.maximized ? this.maxHost : $('.table-slot', pageEl);
    const head = h('<div class="table-head"></div>');
    head.append(h(`<div class="mlabel cyan">${esc(cfg.tableLabel)}</div>`));
    if (cfg.multiDM) {
      const prev = h('<button class="mbtn">Prev</button>');
      const next = h('<button class="mbtn">Next</button>');
      prev.disabled = !(m.current > 0);
      next.disabled = !(m.current < this.dm.value - 1);
      prev.addEventListener('click', () => { m.current--; this.renderTable(); });
      next.addEventListener('click', () => { m.current++; this.renderTable(); });
      head.append(prev, h(`<div class="mlabel cyan">Table ${m.current + 1}</div>`), next);
    }
    const table = h('<div class="table"></div>');
    table.append(head);
    if (m.rows > 0 && m.columns > 0) {
      const cw = this.cellWidth();
      const scroll = h('<div class="grid-scroll"></div>');
      const grid = h('<div class="grid"></div>');
      grid.style.gridTemplateColumns = `130px repeat(${m.columns}, ${cw}px)`;
      const corner = h(`<div class="c h corner">
        <button class="img-btn" data-a="max" title="${this.maximized ? 'Minimize' : 'Maximize'}"><img src="icons/${this.maximized ? 'minimize' : 'maximize'}.svg" alt=""></button>
        <button class="img-btn" data-a="copy" title="Copy table"><img src="icons/copyAll.svg" alt=""></button></div>`);
      grid.append(corner);
      for (let c = 0; c < m.columns; c++) {
        const cell = h(`<div class="c h top"><input data-k="h" data-i="${c}" spellcheck="false" aria-label="Criteria name ${c + 1}"></div>`);
        cell.firstChild.value = m.header('h', c);
        grid.append(cell);
      }
      const frag = document.createDocumentFragment();
      for (let r = 0; r < m.rows; r++) {
        const vh = h(`<div class="c h left"><input data-k="v" data-i="${r}" spellcheck="false" aria-label="Alternative name ${r + 1}"></div>`);
        vh.firstChild.value = m.header('v', r);
        frag.append(vh);
        for (let c = 0; c < m.columns; c++) {
          const cell = h(`<div class="c"><input data-r="${r}" data-c="${c}" spellcheck="false" autocomplete="off"></div>`);
          cell.firstChild.value = m.get(r, c);
          frag.append(cell);
        }
      }
      grid.append(frag);
      scroll.append(grid);
      table.append(scroll);
      this.bindGrid(grid, corner);
    }
    host.replaceChildren(table);
  }

  bindGrid(grid, corner) {
    const m = this.model;
    corner.querySelector('[data-a=max]').addEventListener('click', () => this.toggleMax());
    corner.querySelector('[data-a=copy]').addEventListener('click', async () => {
      const { text, html } = m.copyText();
      try {
        if (window.ClipboardItem && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
        } else await navigator.clipboard.writeText(text);
      } catch { try { await navigator.clipboard.writeText(text); } catch { /* clipboard unavailable */ } }
    });
    const focusCell = (r, c) => {
      const i = grid.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
      if (i) { i.focus(); }
    };
    let shiftPaste = false;
    grid.addEventListener('focusin', (e) => {
      const t = e.target;
      if (t.tagName !== 'INPUT') return;
      const n = t.value.length;
      requestAnimationFrame(() => { try { t.setSelectionRange(n, n); } catch { /* ignore */ } });
    });
    grid.addEventListener('focusout', (e) => {
      const t = e.target;
      if (t.dataset.r !== undefined) t.parentElement.classList.remove('err');
      else if (t.dataset.k && t.value === '') { m.setHeader(t.dataset.k, Number(t.dataset.i), 'null'); t.value = m.header(t.dataset.k, Number(t.dataset.i)); }
      try { t.setSelectionRange(0, 0); } catch { /* ignore */ }
    });
    grid.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.r !== undefined) m.set(Number(t.dataset.r), Number(t.dataset.c), t.value);
      else if (t.dataset.k) m.setHeader(t.dataset.k, Number(t.dataset.i), t.value);
    });
    grid.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key.toLowerCase() === 'v' && (e.ctrlKey || e.metaKey)) { shiftPaste = e.shiftKey; return; }
      if (t.dataset.r !== undefined) {
        let r = Number(t.dataset.r), c = Number(t.dataset.c);
        if (e.key === 'Tab' && !e.shiftKey) { c++; if (c === m.columns) { c = 0; r++; if (r === m.rows) r = 0; } }
        else if (e.key === 'Tab' && e.shiftKey) { c--; if (c < 0) { c = m.columns - 1; r--; if (r < 0) r = m.rows - 1; } }
        else if (e.key === 'ArrowUp') { r--; if (r < 0) r = m.rows - 1; }
        else if (e.key === 'ArrowDown') { r++; if (r === m.rows) r = 0; }
        else return;
        e.preventDefault();
        focusCell(r, c);
      } else if (t.dataset.k && e.key === 'Tab') {
        const k = t.dataset.k;
        const count = k === 'h' ? m.columns : m.rows;
        let i = Number(t.dataset.i) + (e.shiftKey ? -1 : 1);
        if (i >= count) i = 0;
        if (i < 0) i = count - 1;
        e.preventDefault();
        grid.querySelector(`input[data-k="${k}"][data-i="${i}"]`)?.focus();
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
      if (t.dataset.r !== undefined) {
        const row = Number(t.dataset.r), column = Number(t.dataset.c);
        const put = (r, c, v) => (inverted ? m.set(c, r, v) : m.set(r, c, v));
        if (!inverted) {
          if (hasCols && hasRows) rowsOf().forEach((rw, r) => rw.trim().split('\t').forEach((v, c) => put(r + row, c + column, v)));
          else if (hasCols) data.trim().split('\t').forEach((v, c) => put(row, c + column, v));
          else rowsOf().forEach((v, r) => put(r + row, column, v));
        } else {
          // pasteDataFronClipboard(row, column, true)
          if (hasCols && hasRows) rowsOf().forEach((rw, r) => rw.trim().split('\t').forEach((v, c) => m.set(c + column, r + row, v)));
          else if (hasCols) data.trim().split('\t').forEach((v, c) => m.set(c + column, row, v));
          else rowsOf().forEach((v, r) => m.set(column, r + row, v));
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
      const sel = active.k ? `input[data-k="${active.k}"][data-i="${active.i}"]` : `input[data-r="${active.r}"][data-c="${active.c}"]`;
      this.currentGrid()?.querySelector(sel)?.focus();
    });
  }

  currentGrid() { return (this.maximized ? this.maxHost : $('.table-slot', pageEl))?.querySelector('.grid'); }

  toggleMax() {
    if (this.maximized) {
      this.maximized = false;
      this.maxEl?.remove();
      this.maxEl = null;
      removeEventListener('keydown', this.maxKey);
      removeEventListener('pointerdown', this.maxOutside, true);
      this.renderTable();
      return;
    }
    this.maximized = true;
    $('.table-slot', pageEl).replaceChildren();
    const box = pageEl.getBoundingClientRect();
    this.maxEl = h('<div class="table-max"></div>');
    Object.assign(this.maxEl.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    this.maxHost = this.maxEl;
    document.body.append(this.maxEl);
    this.maxKey = (e) => { if (e.key === 'Escape') this.toggleMax(); };
    this.maxOutside = (e) => { if (this.maxEl && !this.maxEl.contains(e.target)) this.toggleMax(); };
    addEventListener('keydown', this.maxKey);
    setTimeout(() => addEventListener('pointerdown', this.maxOutside, true));
    this.renderTable();
  }

  highlight(cell) {
    const m = this.model;
    if (cell.dm !== undefined && cell.dm !== m.current && this.cfg.multiDM) { m.current = cell.dm; this.renderTable(); }
    const i = this.currentGrid()?.querySelector(`input[data-r="${cell.row}"][data-c="${cell.column}"]`);
    if (i) {
      i.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      i.focus();
      i.parentElement.classList.add('err');
    }
  }

  /* ---------------- footer actions */
  example() {
    document.activeElement?.blur?.();
    const ex = EXAMPLES[this.method];
    this.weights.value = ex.weights;
    autoGrow(this.weights);
    if (this.cfg.pf) { this.multi.checked = true; this.pf.value = ex.preferenceFunctions; autoGrow(this.pf); }
    this.alt.setSilently(ex.alternatives); this.model.setRows(ex.alternatives);
    this.crit.setSilently(ex.criteria); this.model.setColumns(ex.criteria);
    if (this.cfg.multiDM) { this.dm.setSilently(ex.decisionMakers); this.model.setListCount(ex.decisionMakers); }
    this.sub.setSilently(ex.subgroups);
    this.model.data = ex.tables.map((t) => t.map((r) => [...r]));
    this.model.listCount = this.model.data.length;
    if (this.model.current > this.model.listCount - 1) this.model.current = 0;
    this.renderTable();
  }

  params() {
    const m = this.model;
    return {
      alternatives: this.alt.value, criteria: this.crit.value, subgroups: this.sub.value,
      decisionMakers: this.cfg.multiDM ? this.dm.value : 1,
      weights: this.weights.value, tables: m.data, vHeaders: m.headers('v'), hHeaders: m.headers('h'),
      resultOnly: this.ro.checked, singlePf: this.cfg.pf ? !this.multi.checked : false, pfText: this.cfg.pf ? this.pf.value : '', elide,
    };
  }

  calculate() {
    document.activeElement?.blur?.();
    this.hasSteps = false;
    this.stepsHtml = null;
    this.lastRun = null;
    let r;
    try {
      r = this.cfg.run(this.params());
    } catch (e) {
      this.out.value = '';
      autoGrow(this.out);
      this.toast(e.message, 4000);
      if (e.cell) this.highlight(e.cell);
      if (!e.cell && e.name !== 'MethodError') console.error(e);
      return;
    }
    this.out.value = r.result;
    autoGrow(this.out);
    if (r.result) this.lastRun = r;
    if (r.steps) { this.hasSteps = true; this.stepsHtml = r.steps; }
  }

  clear() {
    document.activeElement?.blur?.();
    this.out.value = '';
    this.alt.setSilently(0); this.model.setRows(0);
    this.crit.setSilently(0); this.model.setColumns(0);
    this.sub.setSilently(1);
    if (this.cfg.multiDM) { this.model.current = 0; this.dm.setSilently(1); this.model.setListCount(1); }
    this.weights.value = '';
    if (this.cfg.pf) this.pf.value = '';
    this.hasSteps = false;
    this.stepsHtml = null;
    this.lastRun = null;
    [this.weights, this.out, this.pf].forEach((t) => t && autoGrow(t));
    this.renderTable();
  }

  showSteps() {
    if (this.stepsView) return;
    if (!this.hasSteps) { this.toast('No data found,try after calculate.', 3000); return; }
    const scroll = $('.scroll', pageEl);
    const v = h(`<div class="steps-view"><iframe title="Calculation steps" sandbox="allow-same-origin"></iframe>
      <div class="btns"><button class="mbutton" data-a="back"><span>Back</span></button><button class="mbutton" data-a="save"><span>Save</span></button></div></div>`);
    v.style.bottom = `${pageEl.clientHeight - scroll.offsetTop - scroll.clientHeight}px`;
    v.style.top = `${scroll.offsetTop}px`;
    $('iframe', v).srcdoc = this.stepsHtml;
    $('[data-a=back]', v).addEventListener('click', () => { v.remove(); this.stepsView = null; this.syncButtons(); });
    $('[data-a=save]', v).addEventListener('click', () => this.saveSteps());
    pageEl.append(v);
    this.stepsView = v;
    this.syncButtons();
  }

  async saveSteps() {
    const blob = new Blob([this.stepsHtml], { type: 'text/html' });
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: 'steps.html', types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.HTML'] } }] });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = h(`<a href="${url}" download="steps.html"></a>`);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  plot() {
    if (this.cfg.chart) {
      const r = this.lastRun;
      if (this.out.value !== '' && r && r.ranks.length > 1) this.openChart(r);
      else this.toast('No data found,try after calculate.', 3000);
      return;
    }
    const r = this.lastRun;
    if (!r || !r.order.length) { this.toast('No data found,try after calculate.', 4000); return; }
    if (this.alt.value > 100) { this.toast("Can't plot,too much alternatives.", 4000); return; }
    plotGraph(r.order, this.model.headers('v'));
  }

  openChart(r) {
    this.closeChart();
    const pop = h('<div class="chart-popup"><div class="chart-scroll"><div class="chart-host"></div></div><button class="mbutton back"><span>Back</span></button></div>');
    pageEl.append(pop);
    const scroll = $('.chart-scroll', pop);
    scroll.style.left = '9px';
    scroll.style.top = '9px';
    renderChart($('.chart-host', pop), r.scores, r.ranks, this.model.headers('v'), pageEl.clientHeight);
    scroll.style.maxWidth = `${pageEl.clientWidth - 18}px`;
    $('.back', pop).addEventListener('click', () => this.closeChart());
    this.chartKey = (e) => { if (e.key === 'Escape') this.closeChart(); };
    this.chartOutside = (e) => { if (!pageEl.contains(e.target)) this.closeChart(); };
    addEventListener('keydown', this.chartKey);
    setTimeout(() => addEventListener('pointerdown', this.chartOutside, true));
    this.chart = pop;
  }

  closeChart() {
    if (!this.chart) return;
    this.chart.remove();
    this.chart = null;
    removeEventListener('keydown', this.chartKey);
    removeEventListener('pointerdown', this.chartOutside, true);
  }

  closeOverlays() {
    this.closeChart();
    if (this.maximized) this.toggleMax();
    clearTimeout(this.toastTimer);
  }
}
