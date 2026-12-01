// Regression tests. Expected values come from the original Qt/C++ desktop build (DMA.exe source).
// Run with: npm test   (or: node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topsis } from '../js/core/topsis.js';
import { electre1 } from '../js/core/electre1.js';
import { promethee } from '../js/core/promethee.js';
import { parsePreferenceFunction } from '../js/core/preference.js';
import { EXAMPLES } from '../js/core/examples.js';

const order = (r) => r.ranking.map((x) => x.index + 1);
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('TOPSIS example matches the desktop app', () => {
  const r = topsis(EXAMPLES.topsis);
  const expected = [0.6413098174, 0.302075784, 0.5363671031, 0.5141774915, 0.5034017081];
  r.scores.forEach((s, i) => near(s, expected[i], 1e-9));
  assert.deepEqual(order(r), [1, 3, 4, 5, 2]);
});

test('ELECTRE-I example matches the desktop app', () => {
  const r = electre1(EXAMPLES.electre1);
  assert.deepEqual(order(r), [2, 5, 4, 1, 3]);
  [16.0, 5.608, -9.229, -14.901, -15.803].forEach((s, i) => near(r.ranking[i].score, s, 0.0006));
});

test('PROMETHEE example matches the desktop app', () => {
  const r = promethee(EXAMPLES.promethee);
  assert.deepEqual(order(r), [6, 7, 4, 5, 3, 2, 1]);
  [0.406, 0.197, 0.114, 0.061, -0.023, -0.225, -0.53].forEach((s, i) => near(r.ranking[i].score, s, 0.0006));
});

test('preference functions', () => {
  assert.equal(parsePreferenceFunction('LP(0.02,0.1,max)')(0.07), 0.5);
  assert.equal(parsePreferenceFunction('LP(0.02,0.1,max)')(-0.5), 0);
  assert.equal(parsePreferenceFunction('UCP(min)')(-0.1), 1);
  assert.equal(parsePreferenceFunction('QCP(0.01,max)')(0.005), 0);
  assert.equal(parsePreferenceFunction('LCP(0.05,0.1,min)')(-0.1), 0.5);
  assert.equal(parsePreferenceFunction('XYZ(1,max)'), null);
  assert.equal(parsePreferenceFunction('CLP(2,max)'), null); // parameter out of [0,1]
});

test('invalid input is reported with the offending cell', () => {
  const input = structuredClone(EXAMPLES.electre1);
  input.tables[0][2][1] = '0.4,0.5';
  assert.throws(() => electre1(input), (e) => e.name === 'InputError' && e.cell.alternative === 2 && e.cell.criteria === 1);
  assert.throws(() => electre1({ ...EXAMPLES.electre1, weights: '0.5, 0.5' }), /Insufficient weight data/);
  assert.throws(() => topsis({ ...EXAMPLES.topsis, weights: '0.2, 1.4, 0.3' }), /range \[0, 1\]/);
});
