// Small ports of the Qt behaviour the original desktop app relies on.

/** Error shown in the toast. `cell` = { dm, row, column } marks the table cell to highlight. */
export class MethodError extends Error {
  constructor(message, cell = null) {
    super(message);
    this.name = 'MethodError';
    this.cell = cell;
  }
}

/** qFuzzyCompare(double, double) */
export function fuzzyEqual(a, b) {
  return Math.abs(a - b) * 1e12 <= Math.min(Math.abs(a), Math.abs(b));
}

const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** QString::toDouble(&ok) — leading/trailing whitespace ignored. Returns NaN when not ok. */
export function toDouble(text) {
  const t = String(text ?? '').trim();
  return NUMBER_RE.test(t) ? Number(t) : NaN;
}

/** true when value is in [0,1] using the same test as the C++ code. */
export function inUnitRange(v) {
  return fuzzyEqual(v, 0) || fuzzyEqual(v, 1) || !(v < 0 || v > 1);
}

/** QString::number(v, 'f', p) */
export function qF(v, p) {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf';
  return v.toFixed(p); // matches Qt, including "-0.000" for tiny negatives and "0.000" for -0
}

/** QString::number(v) — format 'g', precision 6 */
export function qG(v) {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf';
  if (v === 0) return '0';
  let exp = Math.floor(Math.log10(Math.abs(v)));
  // correct exp after rounding to 6 significant digits (e.g. 999999.7 -> 1e+06)
  const rounded = Number(v.toPrecision(6));
  exp = Math.floor(Math.log10(Math.abs(rounded)));
  if (exp < -4 || exp >= 6) {
    let [mant, e] = rounded.toExponential(5).split('e');
    if (mant.includes('.')) mant = mant.replace(/0+$/, '').replace(/\.$/, '');
    const sign = e.startsWith('-') ? '-' : '+';
    const digits = e.replace(/^[+-]/, '').padStart(2, '0');
    return `${mant}e${sign}${digits}`;
  }
  let s = rounded.toFixed(Math.max(0, 5 - exp));
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

/** QString::number(int) */
export const qI = (v) => String(Math.trunc(v));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Port of TableWriter (tableWriter.cpp). */
export class TableWriter {
  constructor(rows, columns, isVheader, isHheader) {
    this.resize(rows, columns, isVheader, isHheader);
  }
  resize(rows, columns, isVheader, isHheader) {
    this.rows = Math.max(0, rows);
    this.columns = Math.max(0, columns);
    this.isVheader = isVheader;
    this.isHheader = isHheader;
    this.t = Array.from({ length: this.rows }, () => Array(this.columns).fill(''));
  }
  _append(x, y, value) {
    if (x < 0 || y < 0 || x >= this.rows || y >= this.columns) return; // out of range: ignored
    const cell = this.t[x][y];
    this.t[x][y] = cell === '' ? value : `${cell},${value}`;
  }
  /** value: string | {f:number,p:number} | number (int) */
  static fmt(value, precision) {
    if (typeof value === 'string') return esc(value);
    if (precision !== undefined) return qF(value, precision);
    return qI(value);
  }
  insertDataAt(x, y, value, precision) {
    if (this.isVheader) y += 1;
    if (this.isHheader) x += 1;
    this._append(x, y, TableWriter.fmt(value, precision));
  }
  insertHheaderAt(index, value, precision) {
    if (!this.isHheader) return;
    if (this.isVheader) index += 1;
    this._append(0, index, TableWriter.fmt(value, precision));
  }
  insertVheaderAt(index, value, precision) {
    if (!this.isVheader) return;
    if (this.isHheader) index += 1;
    this._append(index, 0, TableWriter.fmt(value, precision));
  }
  insertTopLeft(value) {
    if (this.isVheader && this.isHheader) this.t[0][0] = esc(value);
  }
  clearAll() {
    this.t = Array.from({ length: this.rows }, () => Array(this.columns).fill(''));
  }
  clearData() {
    const r0 = this.isHheader ? 1 : 0;
    const c0 = this.isVheader ? 1 : 0;
    for (let r = r0; r < this.rows; r++) for (let c = c0; c < this.columns; c++) this.t[r][c] = '';
  }
  getTable() {
    let s = '<table>';
    for (let r = 0; r < this.rows; r++) {
      s += '<tr>';
      for (let c = 0; c < this.columns; c++) {
        const head = (this.isVheader && c === 0) || (this.isHheader && r === 0);
        s += head ? `<td class="htd" >${this.t[r][c]}</td>` : `<td>${this.t[r][c]}</td>`;
      }
      s += '</tr>';
    }
    return `${s}</table>`;
  }
}

/** Style block written at the top of every steps file (same text as the C++ clear()). */
export const STEPS_STYLE = `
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
    body {
    background-color: black;
    }
</style>
`;

/** Collects the steps HTML exactly like writeStep(). */
export class StepsFile {
  constructor(enabled) {
    this.enabled = enabled;
    this.html = enabled ? STEPS_STYLE : '';
  }
  write(data, para = false) {
    if (!this.enabled) return;
    this.html += para ? `<br><p>${data}</p>` : data;
  }
  para(text) { this.write(esc(text), true); }
}

/** Split a comma separated weight string and validate it like verifyWeights(). */
export function parseWeights(text, expected) {
  let parts = String(text ?? '').split(',');
  if (parts.length > expected) parts = parts.slice(0, expected);
  if (!(parts.length === expected && String(text ?? '') !== '')) {
    throw new MethodError(`Insufficient Weight Data! ,Weights should have ${expected} value separated by comma.`);
  }
  return parts.map((p, w) => {
    const v = toDouble(p);
    if (Number.isNaN(v)) throw new MethodError(`Invalid weight data for criteria ${w + 1}, should be floating point value`);
    if (!inUnitRange(v)) throw new MethodError(`Invalid weight data for criteria ${w + 1} ,should be in range of [0,1]`);
    return v;
  });
}

/**
 * std::multimap<double,int> iterated in reverse: highest key first;
 * equal keys come out in reverse insertion order.
 * @returns {{score:number, index:number}[]}
 */
export function reverseMultimap(pairs) {
  return pairs
    .map(([score, index], order) => ({ score, index, order }))
    .sort((a, b) => (b.score - a.score) || (b.order - a.order));
}
