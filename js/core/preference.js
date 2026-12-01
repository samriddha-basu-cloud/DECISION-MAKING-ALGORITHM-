// Preference functions used by PROMETHEE (port of pffunctions.cpp).
//   LP(u,v,max)   linear preference
//   CLP(q,max)    V-shape / linear up to q
//   CCP(σ,max)    Gaussian
//   QCP(k,max)    quasi (step at k)
//   LCP(l,m,max)  level
//   UCP(max)      usual
// The last argument is "max" (benefit criterion) or "min" (cost criterion).

import { fuzzyEqual, toDouble as parseNumber, inUnitRange } from './qt.js';

export const PREFERENCE_FUNCTIONS = [
  { label: 'LP(u,v,max)', example: 'LP(0.02,0.1,max)', description: 'Linear preference' },
  { label: 'CLP(q,max)', example: 'CLP(0.1,max)', description: 'V-shape (linear up to q)' },
  { label: 'CCP(σ,max)', example: 'CCP(0.01,min)', description: 'Gaussian' },
  { label: 'QCP(k,max)', example: 'QCP(0.01,max)', description: 'Quasi (step at k)' },
  { label: 'LCP(l,m,max)', example: 'LCP(0.05,0.1,min)', description: 'Level' },
  { label: 'UCP(max)', example: 'UCP(min)', description: 'Usual' },
];

/**
 * Max => positive deviations kept, negative become 0.
 * Min => negative deviations flipped to positive, positive become 0.
 * Returns [value, shouldApply].
 */
function filterMinMax(x, max) {
  if (max) {
    if (x < 0) return [0, false];
    return [x, true];
  }
  if (x > 0) return [0, false];
  return [-x, true];
}

function makeFn(apply, max) {
  return (raw) => {
    const [x, go] = filterMinMax(raw, max);
    return go ? apply(x) : x;
  };
}

const builders = {
  LP: { arity: 2, build: ([u, v], max) => makeFn((x) => (fuzzyEqual(x, u) || x < u ? 0 : x > u + v ? 1 : (x - u) / v), max) },
  CLP: { arity: 1, build: ([q], max) => makeFn((x) => (fuzzyEqual(x, q) || x < q ? x / q : 1), max) },
  CCP: { arity: 1, build: ([s], max) => makeFn((x) => (fuzzyEqual(x, 0) || x < 0 ? 0 : 1 - Math.exp(-(x * x) / (2 * s * s))), max) },
  QCP: { arity: 1, build: ([k], max) => makeFn((x) => (x > k ? 1 : 0), max) },
  LCP: { arity: 2, build: ([l, m], max) => makeFn((x) => (fuzzyEqual(x, l) || x < l ? 0 : x > l + m ? 1 : 0.5), max) },
  UCP: { arity: 0, build: (_p, max) => makeFn((x) => (x > 0 ? 1 : 0), max) },
};

/**
 * Parse a preference function such as "LP(0.02,0.1,max)".
 * Returns a function deviation -> preference, or null when the syntax is invalid.
 */
export function parsePreferenceFunction(text) {
  const parts = String(text ?? '').trim().split('(');
  const name = parts[0].trim();
  const spec = builders[name];
  if (!spec || parts.length < 2) return null;
  const params = parts[parts.length - 1].split(',');
  if (params.length !== spec.arity + 1) return null;
  const nums = [];
  for (let i = 0; i < spec.arity; i++) {
    const v = parseNumber(params[i]);
    if (Number.isNaN(v) || !inUnitRange(v)) return null;
    nums.push(v);
  }
  const dir = params[spec.arity].trim().replace(/\)/g, '').trim();
  if (dir !== 'max' && dir !== 'min') return null;
  return spec.build(nums, dir === 'max');
}
