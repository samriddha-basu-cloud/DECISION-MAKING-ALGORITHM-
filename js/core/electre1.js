// Port of electre1method.cpp (m-polar fuzzy ELECTRE-I).
import { MethodError, toDouble, parseWeights, qF, qG, TableWriter, StepsFile, reverseMultimap, fuzzyEqual } from './qt.js';

const fill = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const round4 = (v) => Number(qF(v, 4));
const geq = (a, b) => a > b || fuzzyEqual(a, b);

function getSubgroup(text, S) {
  const parts = S > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (parts.length !== S) throw new Error(`Insufficient Data! ,Each criteria should have ${S} value separated by comma.`);
  return parts.map((part, s) => {
    const v = toDouble(part);
    if (Number.isNaN(v)) throw new Error(`Invalid Data! ,Subgroup value ${s + 1} should be floating point value`);
    return round4(v);
  });
}

/** See topsis() for parameters. Returns { result, steps, order } where order = ranked alternative indices. */
export function electre1(p) {
  const A = p.alternatives, C = p.criteria, S = p.subgroups;
  const steps = new StepsFile(!p.resultOnly);
  const out = { result: '', steps: null, order: [] };
  if (!(A > 0 && C > 0)) return out;

  const weights = parseWeights(p.weights, C);
  const dmx = fill(A, () => fill(C, () => []));
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++) {
      try { dmx[a][c] = getSubgroup(p.tables?.[0]?.[a]?.[c], S); } catch (e) { throw new MethodError(e.message, { dm: 0, row: a, column: c }); }
    }
  const elide = p.elide || ((s) => s);
  const altName = (i) => elide(p.vHeaders[i], 'alt');
  const critName = (i) => elide(p.hHeaders[i], 'crit');

  // computeElectre
  const mult = fill(A, (a) => fill(C, (c) => fill(S, (s) => round4(dmx[a][c][s] * weights[c]))));
  const sums = fill(A, (a) => fill(C, (c) => { let x = 0; for (let s = 0; s < S; s++) x += mult[a][c][s]; return x; }));
  const tabC = fill(A, (i) => fill(A, (j) => { const r = []; if (i !== j) for (let t = 0; t < C; t++) if (geq(sums[i][t], sums[j][t])) r.push(t + 1); return r; }));
  const F = fill(A, (i) => fill(A, (j) => {
    if (i === j) return 0;
    let f = 0;
    for (let t = 0; t < C; t++) if (geq(sums[i][t], sums[j][t])) f += weights[t];
    return round4(f);
  }));
  const level = (m) => {
    if (m.length <= 1) return -1;
    let total = 0;
    for (const row of m) for (const v of row) total += v;
    return round4((1 / (m.length * (m.length - 1))) * total);
  };
  const fbar = level(F);
  const tabD = fill(A, (i) => fill(A, (j) => { const r = []; if (i !== j) for (let t = 0; t < C; t++) if (sums[i][t] < sums[j][t]) r.push(t + 1); return r; }));
  const G = fill(A, (pp) => fill(A, (q) => {
    if (pp === q) return 0;
    const sq = fill(C, (i) => { let x = 0; for (let j = 0; j < S; j++) { const d = Math.abs(mult[pp][i][j] - mult[q][i][j]); x += d * d; } return x; });
    let jmax = sq[0];
    for (let m = 1; m < C; m++) if (sq[m] > jmax) jmax = sq[m];
    let gjmax = 0;
    for (const t of tabD[pp][q]) if (sq[t - 1] > gjmax) gjmax = sq[t - 1];
    const sdj = Math.sqrt(jmax / S);
    const gsdj = Math.sqrt(gjmax / S);
    return round4(gsdj !== 0 && sdj !== 0 ? gsdj / sdj : 0);
  }));
  const gbar = level(G);
  const H = fill(A, (i) => fill(A, (j) => (i !== j && geq(F[i][j], fbar) ? 1 : 0)));
  const L = fill(A, (i) => fill(A, (j) => (i !== j && G[i][j] < gbar ? 1 : 0)));
  const M = fill(A, (i) => fill(A, (j) => (i !== j && H[i][j] && L[i][j] ? 1 : 0)));

  if (steps.enabled) {
    // writeInputData
    const t1 = new TableWriter(3, 2, true, false);
    ['Alternative', 'Criteria', 'Subgroup'].forEach((h, i) => t1.insertVheaderAt(i, h));
    [A, C, S].forEach((v, i) => t1.insertDataAt(i, 0, v));
    steps.write(t1.getTable());
    steps.para('Weights');
    const t2 = new TableWriter(1, C, false, false);
    for (let c = 0; c < C; c++) t2.insertDataAt(0, c, weights[c], 4);
    steps.write(t2.getTable());
    const t = new TableWriter(A + 1, C + 1, true, true);
    steps.para('Input decision matrix ');
    for (let c = 0; c < C; c++) t.insertHheaderAt(c, critName(c));
    for (let a = 0; a < A; a++) t.insertVheaderAt(a, altName(a));
    for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) t.insertDataAt(a, c, dmx[a][c][s], 3);
    steps.write(t.getTable());

    const w = new TableWriter(A + 1, C + 1, true, true);
    steps.para('Weight multiplied matrix');
    for (let c = 0; c < C; c++) w.insertHheaderAt(c, critName(c));
    for (let a = 0; a < A; a++) w.insertVheaderAt(a, altName(a));
    for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) w.insertDataAt(a, c, mult[a][c][s], 3);
    steps.write(w.getTable());
    w.clearData();
    steps.para('Subgroup sum');
    for (let a = 0; a < A; a++) for (let c = 0; c < C; c++) w.insertDataAt(a, c, sums[a][c], 3);
    steps.write(w.getTable());

    w.resize(A + 1, A + 1, true, true);
    steps.para('Tabular Concordance Matrix');
    for (let a = 0; a < A; a++) w.insertHheaderAt(a, altName(a));
    for (let a = 0; a < A; a++) {
      w.insertVheaderAt(a, `F${a + 1} j`);
      for (let b = 0; b < A; b++) for (let x = 0; x < C; x++) w.insertDataAt(a, b, tabC[a][b].length > x ? tabC[a][b][x] : '0');
    }
    steps.write(w.getTable());
    w.clearAll();
    steps.para('Tabular Discordance Matrix');
    for (let a = 0; a < A; a++) w.insertHheaderAt(a, altName(a));
    for (let a = 0; a < A; a++) {
      w.insertVheaderAt(a, `G${a + 1} j`);
      for (let b = 0; b < A; b++) for (let x = 0; x < C; x++) w.insertDataAt(a, b, tabD[a][b].length > x ? tabD[a][b][x] : '0');
    }
    steps.write(w.getTable());

    const matrixStep = (title, m) => {
      steps.para(title);
      for (let a = 0; a < A; a++) for (let b = 0; b < A; b++) w.insertDataAt(a, b, Math.trunc(m[a][b]));
      steps.write(w.getTable());
    };
    w.resize(A, A, false, false);
    matrixStep('F Matrix', F);
    steps.para(`Concordance level is ${qG(fbar)}`);
    steps.para('');
    w.clearAll();
    matrixStep('G Matrix', G);
    steps.para(`Discordance level is ${qG(gbar)}`);
    steps.para('');
    w.clearAll();
    matrixStep('H Matrix', H);
    steps.para('');
    w.clearAll();
    matrixStep('L Matrix', L);
    steps.para('');
    w.clearAll();
    matrixStep('M Matrix', M);
  }

  // calculateRank
  const pairs = [];
  const rel = steps.enabled ? new TableWriter(A * (A - 1) + 1, 5, true, true) : null;
  const con = steps.enabled ? new TableWriter(3, A + 1, true, false) : null;
  const dis = steps.enabled ? new TableWriter(3, A + 1, true, false) : null;
  if (steps.enabled) {
    steps.para('Outranking relationship table');
    rel.insertTopLeft('Pair');
    ['H', 'L', 'M', 'Ranking'].forEach((h, i) => rel.insertHheaderAt(i, h));
    ['Sum of concordance score', 'Weights of comparable pairs', 'Weighted concordance score'].forEach((h, i) => con.insertVheaderAt(i, h));
    ['Sum of discordance score', 'Weights of incomparable pairs', 'Weighted discordance score'].forEach((h, i) => dis.insertVheaderAt(i, h));
  }
  let idx = 0;
  for (let a = 0; a < A; a++) {
    let comparable = 0, fRow = 0, gRow = 0;
    for (let b = 0; b < A; b++) {
      if (a !== b) {
        const ok = H[a][b] === 1 && L[a][b] === 1 && M[a][b] === 1;
        if (ok) comparable++;
        if (rel) {
          rel.insertVheaderAt(idx, `(${a + 1},${b + 1})`);
          rel.insertDataAt(idx, 0, H[a][b]);
          rel.insertDataAt(idx, 1, L[a][b]);
          rel.insertDataAt(idx, 2, M[a][b]);
          rel.insertDataAt(idx, 3, ok ? `${a + 1}--${b + 1}` : 'Incomparable');
        }
        idx++;
      }
      fRow += F[a][b];
      gRow += G[a][b];
    }
    if (con) {
      con.insertDataAt(0, a, fRow, 3);
      con.insertDataAt(1, a, comparable);
      con.insertDataAt(2, a, comparable * fRow, 3);
      dis.insertDataAt(0, a, gRow, 3);
      dis.insertDataAt(1, a, A - comparable - 1);
      dis.insertDataAt(2, a, (A - comparable - 1) * gRow, 3);
    }
    pairs.push([comparable * fRow - (A - comparable - 1) * gRow, a]);
  }
  const order = reverseMultimap(pairs);
  if (steps.enabled) {
    steps.write(rel.getTable());
    steps.para('');
    steps.write(con.getTable());
    steps.para('');
    steps.write(dis.getTable());
    rel.resize(A + 1, 3, true, true);
    steps.para('Ranking');
    rel.insertTopLeft('Rank');
    rel.insertHheaderAt(0, 'Alternative');
    rel.insertHheaderAt(1, 'Score');
    order.forEach((r, i) => {
      rel.insertVheaderAt(i, i + 1);
      rel.insertDataAt(i, 0, altName(r.index));
      rel.insertDataAt(i, 1, r.score, 3);
    });
    steps.write(rel.getTable());
    out.steps = steps.html;
  }

  // getRank
  let result = 'Ranking\n';
  order.forEach((r, i) => { result += `${i + 1}. ${p.vHeaders[r.index]} (${qF(r.score, 3)})\n`; });
  out.result = result;
  out.order = order.map((r) => r.index);
  out.scores = pairs.map((x) => x[0]);
  return out;
}
