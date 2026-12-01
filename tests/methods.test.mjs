// Regression tests against output captured from the original Qt/C++ desktop build.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topsis } from '../js/core/topsis.js';
import { electre1 } from '../js/core/electre1.js';
import { promethee } from '../js/core/promethee.js';
import { parsePreferenceFunction } from '../js/core/preference.js';
import { EXAMPLES } from '../js/core/examples.js';
import { qG, qF } from '../js/core/qt.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}-steps.html`, import.meta.url), 'utf8');
const params = (method, resultOnly = true) => {
  const e = EXAMPLES[method];
  return {
    alternatives: e.alternatives, criteria: e.criteria, subgroups: e.subgroups, decisionMakers: e.decisionMakers,
    weights: e.weights, tables: e.tables, resultOnly, singlePf: !!e.singleFunction, pfText: e.preferenceFunctions ?? '',
    vHeaders: Array.from({ length: e.alternatives }, (_, i) => `Alternative ${i + 1}`),
    hHeaders: Array.from({ length: e.criteria }, (_, i) => `Criteria ${i + 1}`),
  };
};

test('TOPSIS example: same result text and steps as the desktop app', () => {
  assert.equal(topsis(params('topsis')).result,
    'Ranking\n1. Alternative 1 (0.64131)\n2. Alternative 3 (0.536367)\n3. Alternative 4 (0.514177)\n4. Alternative 5 (0.503402)\n5. Alternative 2 (0.302076)\n');
  assert.equal(topsis(params('topsis', false)).steps, fixture('topsis'));
});

test('ELECTRE-1 example: same result text and steps as the desktop app', () => {
  assert.equal(electre1(params('electre1')).result,
    'Ranking\n1. Alternative 2 (16.000)\n2. Alternative 5 (5.608)\n3. Alternative 4 (-9.229)\n4. Alternative 1 (-14.901)\n5. Alternative 3 (-15.803)\n');
  assert.equal(electre1(params('electre1', false)).steps, fixture('electre1'));
});

test('PROMETHEE example: same result text and steps as the desktop app', () => {
  assert.equal(promethee(params('promethee')).result,
    'Ranking\n1. Alternative 6 (0.406)\n2. Alternative 7 (0.197)\n3. Alternative 4 (0.114)\n4. Alternative 5 (0.061)\n5. Alternative 3 (-0.023)\n6. Alternative 2 (-0.225)\n7. Alternative 1 (-0.530)\n');
  assert.equal(promethee(params('promethee', false)).steps, fixture('promethee'));
});

test('Qt number formatting', () => {
  assert.equal(qG(0.6413098174), '0.64131');
  assert.equal(qG(0.5425), '0.5425');
  assert.equal(qG(0.00001234), '1.234e-05');
  assert.equal(qG(1234567), '1.23457e+06');
  assert.equal(qF(-0, 3), '0.000');
  assert.equal(qF(-0.0004, 3), '-0.000');
});

test('preference functions', () => {
  assert.equal(parsePreferenceFunction('LP(0.02,0.1,max)')(0.07), 0.5);
  assert.equal(parsePreferenceFunction('UCP(min)')(-0.1), 1);
  assert.equal(parsePreferenceFunction('XYZ(1,max)'), null);
});

test('error messages match the desktop app', () => {
  const p = params('electre1');
  assert.throws(() => electre1({ ...p, weights: '0.5 , 0.5' }), { message: 'Insufficient Weight Data! ,Weights should have 4 value separated by comma.' });
  const bad = structuredClone(p); bad.tables[0][2][1] = '0.4,0.5';
  assert.throws(() => electre1(bad), (e) => e.message === 'Insufficient Data! ,Each criteria should have 3 value separated by comma.' && e.cell.row === 2 && e.cell.column === 1);
  assert.throws(() => promethee({ ...params('promethee'), pfText: 'LP(0.02,0.1,max)' }), { message: 'Invalid function data!, specify function for every criteria separated by double comma.' });
  assert.equal(topsis({ ...params('topsis'), alternatives: 0 }).result, '');
});
