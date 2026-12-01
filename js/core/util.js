// Shared helpers that mirror the behaviour of the original Qt/C++ implementation.

/** Error raised for invalid user input. `cell` (optional) points at the offending table cell. */
export class InputError extends Error {
  constructor(message, cell = null) {
    super(message);
    this.name = 'InputError';
    this.cell = cell; // { dm, alternative, criteria }
  }
}

/** Port of Qt's qFuzzyCompare(double, double). */
export function fuzzyEqual(a, b) {
  return Math.abs(a - b) * 1e12 <= Math.min(Math.abs(a), Math.abs(b));
}

const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Strict float parse, like QString::toDouble(&ok). Returns NaN when invalid. */
export function parseNumber(text) {
  const t = String(text ?? '').trim();
  if (!NUMBER_RE.test(t)) return NaN;
  return Number(t);
}

/** True when value lies in [0, 1] (with the same fuzzy edges as the C++ code). */
export function inUnitRange(v) {
  if (fuzzyEqual(v, 0) || fuzzyEqual(v, 1)) return true;
  return v >= 0 && v <= 1;
}

/** Round to 4 decimals, like QString::number(v,'f',4).toDouble(). */
export function round4(v) {
  return Number(v.toFixed(4));
}

/** Format with a fixed number of decimals for step tables. */
export function fmt(v, digits = 3) {
  if (typeof v === 'number') return Number.isFinite(v) ? v.toFixed(digits) : String(v);
  return String(v);
}

/**
 * Parse a comma separated weight list.
 * @param {string} text
 * @param {number} expected number of weights required
 * @param {string} label  wording used in error messages
 */
export function parseWeights(text, expected, label = 'criteria') {
  const raw = String(text ?? '').trim();
  let parts = raw.split(',');
  if (parts.length > expected) parts = parts.slice(0, expected);
  if (!raw || parts.length !== expected) {
    throw new InputError(
      `Insufficient weight data: weights should have ${expected} value${expected === 1 ? '' : 's'} separated by commas.`
    );
  }
  return parts.map((p, i) => {
    const w = parseNumber(p);
    if (Number.isNaN(w)) throw new InputError(`Invalid weight for ${label} ${i + 1}: should be a number.`);
    if (!inUnitRange(w)) throw new InputError(`Invalid weight for ${label} ${i + 1}: should be in the range [0, 1].`);
    return w;
  });
}

/**
 * Rank alternatives by score, highest first.
 * Ties are broken the same way as reverse iteration over std::multimap
 * (the later-inserted / higher index comes first).
 * @returns {{index:number, score:number}[]}
 */
export function rankByScore(scores) {
  return scores
    .map((score, index) => ({ index, score }))
    .sort((a, b) => (b.score - a.score) || (b.index - a.index));
}

/** Build an n-dimensional array filled with `value`. */
export function filled(dims, value = 0) {
  const [d, ...rest] = dims;
  return Array.from({ length: d }, () => (rest.length ? filled(rest, value) : value));
}

/**
 * Small helper that records calculation steps as structured tables.
 * Each step: { title?: string, note?: string, table?: { corner, columns, rows:[{label, cells}] } }
 */
export class StepRecorder {
  constructor(enabled = true) {
    this.enabled = enabled;
    this.steps = [];
  }
  title(text) {
    if (this.enabled) this.steps.push({ title: text });
  }
  note(text) {
    if (this.enabled) this.steps.push({ note: text });
  }
  /**
   * @param {object} t
   * @param {string[]} [t.columns] column headers (optional)
   * @param {string[]} [t.rowLabels] row headers (optional)
   * @param {any[][]} t.data cell values (numbers, arrays of numbers, or strings)
   * @param {number} [t.digits]
   * @param {string} [t.corner]
   */
  table({ columns = null, rowLabels = null, data, digits = 3, corner = '' }) {
    if (!this.enabled) return;
    const cell = (v) => (Array.isArray(v) ? v.map((x) => fmt(x, digits)).join(', ') : fmt(v, digits));
    this.steps.push({
      table: {
        corner,
        columns,
        rows: data.map((row, i) => ({ label: rowLabels ? rowLabels[i] : null, cells: row.map(cell) })),
      },
    });
  }
}

/** Normalise the names arrays coming from the UI. */
export function names(list, count, prefix) {
  return Array.from({ length: count }, (_, i) => (list && list[i] && String(list[i]).trim()) || `${prefix} ${i + 1}`);
}
