// Port of prometheemethod.cpp (m-polar fuzzy PROMETHEE).
import { MethodError, toDouble, inUnitRange, parseWeights, qF, TableWriter, StepsFile, reverseMultimap } from './qt.js';
import { parsePreferenceFunction } from './preference.js';

const fill = (n, f) => Array.from({ length: n }, (_, i) => f(i));

function getSubgroup(text, S) {
  const parts = S > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (parts.length !== S) throw new Error(`Insufficient Data! ,Each criteria should have ${S} value separated by comma.`);
  return parts.map((part, s) => {
    const v = toDouble(part);
    if (Number.isNaN(v)) throw new Error(`Invalid Data! ,Subgroup value ${s + 1} should be floating point value`);
    if (!inUnitRange(v)) throw new Error('Invalid Data! ,Should be in range of [0,1]');
    return v;
  });
}

function verifyFunctions(text, singlePf, C) {
  let list = String(text ?? '').trim().split(',,');
  if (singlePf) {
    if (list.length !== 1) throw new MethodError('Invalid function data! ,need only one function.');
    const fn = parsePreferenceFunction(list[0]);
    if (!fn) throw new MethodError(`Invalid function syntax! '${list[0].trim()}'`);
    return Array(C).fill(fn);
  }
  if (list.length > C) list = list.slice(0, C);
  if (list.length !== C) throw new MethodError('Invalid function data!, specify function for every criteria separated by double comma.');
  return list.map((t, i) => {
    const fn = parsePreferenceFunction(t);
    if (!fn) throw new MethodError(`Invalid function syntax for criteria ${i + 1},'${t.trim()}'`);
    return fn;
  });
}

/**
 * See topsis() for common parameters, plus:
 * @param {boolean} p.singlePf  true when "Multiple P.F." is unchecked
 * @param {string} p.pfText    preference functions text
 * Returns { result, steps, order }.
 */
export function promethee(p) {
  const A = p.alternatives, C = p.criteria, S = p.subgroups, D = p.decisionMakers;
  const steps = new StepsFile(!p.resultOnly);
  const out = { result: '', steps: null, order: [] };
  if (!(A > 0 && C > 0)) return out;

  const weights = parseWeights(p.weights, C);
  const fns = verifyFunctions(p.pfText, p.singlePf, C);
  const dm = fill(D, () => fill(A, () => fill(C, () => [])));
  for (let d = 0; d < D; d++)
    for (let a = 0; a < A; a++)
      for (let c = 0; c < C; c++) {
        try { dm[d][a][c] = getSubgroup(p.tables?.[d]?.[a]?.[c], S); } catch (e) { throw new MethodError(e.message, { dm: d, row: a, column: c }); }
      }
  const elide = p.elide || ((s) => s);
  const altName = (i) => elide(p.vHeaders[i], 'alt');
  const critName = (i) => elide(p.hHeaders[i], 'crit');
  const pairLabels = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < A; j++) if (i !== j) pairLabels.push(`(${i + 1},${j + 1})`);

  const headed = (rows, cols) => {
    const t = new TableWriter(rows + 1, cols + 1, true, true);
    for (let c = 0; c < C; c++) t.insertHheaderAt(c, critName(c));
    for (let a = 0; a < A; a++) t.insertVheaderAt(a, altName(a));
    return t;
  };
  const pairTable = (values) => {
    const t = new TableWriter(A * (A - 1) + 1, C + 1, true, true);
    t.insertTopLeft('Pair');
    for (let c = 0; c < C; c++) t.insertHheaderAt(c, critName(c));
    pairLabels.forEach((l, k) => {
      t.insertVheaderAt(k, l);
      for (let c = 0; c < C; c++) t.insertDataAt(k, c, values[k][c], 3);
    });
    return t.getTable();
  };

  // writeInputData
  if (steps.enabled) {
    const t1 = new TableWriter(4, 2, true, false);
    ['Alternative', 'Criteria', 'Subgroup', 'Decision maker'].forEach((h, i) => t1.insertVheaderAt(i, h));
    [A, C, S, D].forEach((v, i) => t1.insertDataAt(i, 0, v));
    steps.write(t1.getTable());
    steps.para('Weights');
    const t2 = new TableWriter(1, C, false, false);
    for (let c = 0; c < C; c++) t2.insertDataAt(0, c, weights[c], 4);
    steps.write(t2.getTable());
    for (let d = 0; d < D; d++) {
      const t = headed(A, C);
      steps.para(`Input decision matrix ${d + 1}`);
      for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) t.insertDataAt(a, c, dm[d][a][c][s], 3);
      steps.write(t.getTable());
    }
  }

  // Aggregate: average of the decision-maker tables
  // (the desktop build divided by 2; identical for two decision makers)
  const agg = fill(C, (c) => fill(A, (a) => fill(S, (s) => { let x = 0; for (let d = 0; d < D; d++) x += dm[d][a][c][s]; return x / D; })));
  if (steps.enabled) {
    steps.para('Aggregate');
    const t = headed(A, C);
    for (let c = 0; c < C; c++) for (let a = 0; a < A; a++) for (let s = 0; s < S; s++) t.insertDataAt(a, c, agg[c][a][s], 3);
    steps.write(t.getTable());
  }

  // Score
  const score = fill(A, (a) => fill(C, (c) => { let x = 0; for (let s = 0; s < S; s++) x += agg[c][a][s]; return x / S; }));
  if (steps.enabled) {
    steps.para('Score');
    const t = headed(A, C);
    for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) t.insertDataAt(a, c, score[a][c], 3);
    steps.write(t.getTable());
  }

  // Deviation
  const dev = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < A; j++) if (i !== j) dev.push(fill(C, (c) => score[i][c] - score[j][c]));
  if (steps.enabled) { steps.para('Deviation'); steps.write(pairTable(dev)); }

  // Generalized deviation
  const gdev = dev.map((row) => row.map((v, c) => fns[c](v)));
  if (steps.enabled) { steps.para('Generalized Deviation'); steps.write(pairTable(gdev)); }

  // Multi-criteria preference index
  const pi = fill(A, () => Array(A).fill(0));
  let k = 0;
  for (let i = 0; i < A; i++) for (let j = 0; j < A; j++) {
    if (i === j) continue;
    for (let c = 0; c < C; c++) pi[i][j] += gdev[k][c] * weights[c];
    k++;
  }
  if (steps.enabled) {
    steps.para('Multi-criteria preference index');
    const t = headed(A, C);
    // (desktop bug kept: prints alternatives × criteria; columns past the last alternative read as 0)
    for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) t.insertDataAt(a, c, c < A ? pi[a][c] : 0, 3);
    steps.write(t.getTable());
  }

  // Outranking flows and ranking
  const pairs = [];
  const flows = new TableWriter(A + 1, 3, true, true);
  flows.insertHheaderAt(0, 'Positive');
  flows.insertHheaderAt(1, 'Negative');
  for (let a = 0; a < A; a++) flows.insertVheaderAt(a, altName(a));
  for (let i = 0; i < A; i++) {
    let pos = 0, neg = 0;
    for (let j = 0; j < A; j++) { pos += pi[i][j]; neg += pi[j][i]; }
    flows.insertDataAt(i, 0, pos, 3);
    flows.insertDataAt(i, 1, neg, 3);
    pairs.push([pos / (A - 1) - neg / (A - 1), i]);
  }
  const order = reverseMultimap(pairs);
  if (steps.enabled) {
    steps.para('Positive and negative outranking flows');
    steps.write(flows.getTable());
    const t = new TableWriter(A + 1, 3, true, true);
    steps.para('Ranking');
    t.insertTopLeft('Rank');
    t.insertHheaderAt(0, 'Alternative');
    t.insertHheaderAt(1, 'Score');
    order.forEach((r, i) => {
      t.insertVheaderAt(i, i + 1);
      t.insertDataAt(i, 0, altName(r.index));
      t.insertDataAt(i, 1, r.score, 3);
    });
    steps.write(t.getTable());
    out.steps = steps.html;
  }

  let result = 'Ranking\n';
  order.forEach((r, i) => { result += `${i + 1}. ${p.vHeaders[r.index]} (${qF(r.score, 3)})\n`; });
  out.result = result;
  out.order = order.map((r) => r.index);
  out.scores = pairs.map((x) => x[0]);
  return out;
}
