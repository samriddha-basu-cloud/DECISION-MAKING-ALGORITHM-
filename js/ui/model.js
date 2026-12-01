// Port of TableListModel: one rows × columns table of strings per decision maker, plus header names.
import { esc } from './dom.js';

export const MAX_CELL = 2000;
export const MAX_HEADER = 100;

export class TableModel {
  constructor() {
    this.rows = 0; this.columns = 0; this.listCount = 1; this.current = 0;
    this.defaultData = '0'; this.defaultV = 'Alternative'; this.defaultH = 'Criteria';
    this.data = [[]]; this.v = []; this.h = [];
  }
  setRows(n) {
    n = Math.max(0, n | 0);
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
    n = Math.max(0, n | 0);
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
  /** Replace all tables, padding/truncating to the current size so the model can never be inconsistent. */
  setTables(tables) {
    const list = Array.from({ length: this.listCount }, (_, d) => Array.from({ length: this.rows }, (_, r) =>
      Array.from({ length: this.columns }, (_, c) => {
        const v = tables?.[d]?.[r]?.[c];
        return v === undefined || v === null ? this.defaultData : String(v).slice(0, MAX_CELL);
      })));
    this.data = list;
    if (this.current > this.listCount - 1) this.current = 0;
  }
  setHeaders(v, h) {
    this.v = Array.from({ length: this.rows }, (_, i) => (v?.[i] ? String(v[i]).slice(0, MAX_HEADER) : 'null'));
    this.h = Array.from({ length: this.columns }, (_, i) => (h?.[i] ? String(h[i]).slice(0, MAX_HEADER) : 'null'));
  }
  header(orientation, i) {
    const list = orientation === 'v' ? this.v : this.h;
    if (i < 0 || i >= list.length) return '';
    if (list[i] === 'null') list[i] = `${orientation === 'v' ? this.defaultV : this.defaultH} ${i + 1}`;
    return list[i];
  }
  setHeader(orientation, i, value) {
    const list = orientation === 'v' ? this.v : this.h;
    if (i >= 0 && i < list.length) list[i] = String(value).slice(0, MAX_HEADER);
  }
  get(r, c) { return this.data[this.current]?.[r]?.[c] ?? ''; }
  set(r, c, value) {
    if (r >= 0 && r < this.rows && c >= 0 && c < this.columns) { this.data[this.current][r][c] = String(value).slice(0, MAX_CELL); return true; }
    return false;
  }
  headers(orientation) { return Array.from({ length: orientation === 'v' ? this.rows : this.columns }, (_, i) => this.header(orientation, i)); }
  hasData() { return this.data.some((t) => t.some((r) => r.some((v) => v !== '' && v !== this.defaultData))); }

  /** Same text + HTML that copyTableToClipboard() put on the clipboard. */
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
