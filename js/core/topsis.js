// Port of topsismethod.cpp (m-polar fuzzy TOPSIS).
import { MethodError, toDouble, inUnitRange, parseWeights, qF, qG, TableWriter, StepsFile, reverseMultimap, fuzzyEqual } from './qt.js';

const fill = (n, f) => Array.from({ length: n }, (_, i) => f(i));

function getSubgroup(text, S) {
  const parts = S > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (S - parts.length < 0) throw new Error('Invalid Data! ,Subgroup value should not exceed specified size');
  const out = [];
  for (let s = 0; s < S; s++) {
    if (parts.length > s) {
      const v = toDouble(parts[s]);
      if (Number.isNaN(v)) throw new Error('Invalid Data! ,Subgroup value should be floating point value');
      if (!inUnitRange(v)) throw new Error('Invalid Data! ,Should be in range of [0,1]');
      out.push(v);
    } else break;
  }
  const max = Math.max(...out);
  while (out.length < S) out.push(max);
  return out;
}

/**
 * @param {object} p
 * @param {number} p.alternatives @param {number} p.criteria @param {number} p.subgroups @param {number} p.decisionMakers
 * @param {string} p.weights  @param {string[][][]} p.tables [dm][row][col]
 * @param {string[]} p.vHeaders alternative names @param {string[]} p.hHeaders criteria names
 * @param {boolean} p.resultOnly
 * @param {(s:string, kind:'alt'|'crit')=>string} [p.elide]
 */
export function topsis(p) {
  const A = p.alternatives, C = p.criteria, S = p.subgroups, D = p.decisionMakers;
  const steps = new StepsFile(!p.resultOnly);
  const out = { result: '', steps: null, scores: [], ranks: [] };
  if (!(A > 0 && C > 0)) return out;

  const weights = parseWeights(p.weights, D);
  const dm = fill(D, () => fill(A, () => fill(C, () => [])));
  for (let d = 0; d < D; d++)
    for (let a = 0; a < A; a++)
      for (let c = 0; c < C; c++) {
        try { dm[d][a][c] = getSubgroup(p.tables?.[d]?.[a]?.[c], S); } catch (e) { throw new MethodError(e.message, { dm: d, row: a, column: c }); }
      }

  const elide = p.elide || ((s) => s);
  const altName = (i) => elide(p.vHeaders[i], 'alt');
  const critName = (i) => elide(p.hHeaders[i], 'crit');

  // writeInputData
  if (steps.enabled) {
    const t = new TableWriter(4, 2, true, false);
    ['Alternative', 'Criteria', 'Subgroup', 'Decision maker'].forEach((h, i) => t.insertVheaderAt(i, h));
    [A, C, S, D].forEach((v, i) => t.insertDataAt(i, 0, v));
    steps.write(t.getTable());
    steps.para('Weights');
    t.resize(1, S, false, false);
    for (let s = 0; s < S; s++) if (s < weights.length) t.insertDataAt(0, s, weights[s], 4);
    steps.write(t.getTable());
    for (let d = 0; d < D; d++) {
      t.resize(A + 1, C + 1, true, true);
      steps.para(`Input decision matrix ${d + 1}`);
      for (let c = 0; c < C; c++) t.insertHheaderAt(c, critName(c));
      for (let a = 0; a < A; a++) t.insertVheaderAt(a, altName(a));
      for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) t.insertDataAt(a, c, dm[d][a][c][s], 3);
      steps.write(t.getTable());
    }
  }

  // Step 1: weight multiplied decision matrix
  for (let d = 0; d < D; d++) for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) dm[d][a][c][s] *= weights[d];
  if (steps.enabled) {
    steps.para('Step 1 : Weight multiplied decision matrix');
    for (let d = 0; d < D; d++) {
      const t = new TableWriter(A + 1, C + 1, true, true);
      steps.para(`Weight multiplied decision matrix ${d + 1}`);
      for (let c = 0; c < C; c++) t.insertHheaderAt(c, critName(c));
      for (let a = 0; a < A; a++) t.insertVheaderAt(a, altName(a));
      for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) t.insertDataAt(a, c, dm[d][a][c][s], 3);
      steps.write(t.getTable());
    }
  }

  // Step 2/3: positive & negative ideal solutions
  const pis = fill(D, () => fill(C, () => Array(S).fill(0)));
  const nis = fill(D, () => fill(C, () => Array(S).fill(0)));
  for (let d = 0; d < D; d++)
    for (let c = 0; c < C; c++)
      for (let s = 0; s < S; s++) {
        const v = fill(A, (a) => dm[d][a][c][s]);
        pis[d][c][s] = Math.max(...v);
        nis[d][c][s] = Math.min(...v);
      }
  if (steps.enabled) {
    const pT = new TableWriter(S, C, false, false);
    const nT = new TableWriter(S, C, false, false);
    for (let v = 0; v < D; v++) for (let t = 0; t < C; t++) for (let x = 0; x < S; x++) {
      pT.insertDataAt(v, t, pis[v][t][x], 4);
      nT.insertDataAt(v, t, nis[v][t][x], 4);
    }
    steps.para('Step 2 : Positive ideal solution mHPIS');
    steps.write(pT.getTable());
    steps.para('Step 3 : Negative ideal solution mHNIS\n');
    steps.write(nT.getTable());
  }

  // Step 4: distances
  const dPos = Array(A).fill(0);
  const dNeg = Array(A).fill(0);
  for (let a = 0; a < A; a++) {
    let sp = 0, sn = 0;
    for (let v = 0; v < D; v++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) {
      const x = dm[v][a][c][s];
      sp += (x - pis[v][c][s]) ** 2;
      sn += (x - nis[v][c][s]) ** 2;
    }
    dPos[a] = Math.sqrt(sp / (S * C));
    dNeg[a] = Math.sqrt(sn / (S * C));
  }
  if (steps.enabled) {
    steps.para('Step 4 : Distances of alternatives from mHPIS and mHNIS');
    const t = new TableWriter(A + 1, 3, true, true);
    t.insertHheaderAt(0, 'mHPIS');
    t.insertHheaderAt(1, 'mHNIS');
    for (let a = 0; a < A; a++) {
      t.insertVheaderAt(a, altName(a));
      t.insertDataAt(a, 0, dPos[a], 3);
      t.insertDataAt(a, 1, dNeg[a], 3);
    }
    steps.write(t.getTable());
  }

  // Rank and result
  const pairs = [];
  for (let a = 0; a < A; a++) {
    const div = dNeg[a] + dPos[a];
    if (fuzzyEqual(div, 0)) throw new MethodError('All values should not be zero.');
    const e = dNeg[a] / div;
    pairs.push([e, a]);
    out.scores.push(e);
  }
  const order = reverseMultimap(pairs);
  out.ranks = Array(A).fill(0);
  let result = 'Ranking\n';
  order.forEach((r, i) => {
    result += `${i + 1}. ${p.vHeaders[r.index]} (${qG(r.score)})\n`;
    out.ranks[r.index] = i + 1;
  });
  if (steps.enabled) {
    const t = new TableWriter(A + 1, 3, true, true);
    steps.para('Step 6 : Ranking');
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
  out.result = result;
  return out;
}

export { qF };
