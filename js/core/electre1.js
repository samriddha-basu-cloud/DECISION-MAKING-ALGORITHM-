// m-polar fuzzy ELECTRE-I (port of electre1method.cpp).
// Single decision matrix (alternatives × criteria), each cell holds exactly
// `subgroups` comma separated values. Weights: one per criterion, in [0, 1].

import { InputError, parseNumber, parseWeights, rankByScore, filled, StepRecorder, fuzzyEqual, round4, names } from './util.js';

function parseCell(text, subgroups) {
  const parts = subgroups > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (parts.length !== subgroups)
    throw new Error(`Insufficient data: each cell should have ${subgroups} value${subgroups === 1 ? '' : 's'} separated by commas.`);
  return parts.map((p, i) => {
    const v = parseNumber(p);
    if (Number.isNaN(v)) throw new Error(`Invalid data: sub-group value ${i + 1} should be a number.`);
    return round4(v);
  });
}

const geq = (a, b) => a > b || fuzzyEqual(a, b);

export function electre1(input) {
  const { alternatives: A, criteria: C, subgroups: S, tables } = input;
  const steps = new StepRecorder(input.steps !== false);
  const alt = names(input.alternativeNames, A, 'Alternative');
  const crit = names(input.criteriaNames, C, 'Criteria');

  if (A < 2 || C < 1) throw new InputError('Add at least 2 alternatives and 1 criterion.');
  const weights = parseWeights(input.weights, C, 'criteria');

  const matrix = filled([A, C, S], 0);
  const table = tables?.[0];
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++) {
      try {
        matrix[a][c] = parseCell(table?.[a]?.[c], S);
      } catch (e) {
        throw new InputError(`${e.message} (${alt[a]}, ${crit[c]})`, { dm: 0, alternative: a, criteria: c });
      }
    }

  // Weight multiplied matrix
  const mult = filled([A, C, S], 0);
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++)
      for (let s = 0; s < S; s++) mult[a][c][s] = round4(matrix[a][c][s] * weights[c]);

  // Sub-group sums (concordance / discordance set basis)
  const sums = filled([A, C], 0);
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++)
      for (let s = 0; s < S; s++) sums[a][c] += mult[a][c][s];

  // Concordance / discordance sets
  const conSet = filled([A, A], null).map((r) => r.map(() => []));
  const disSet = filled([A, A], null).map((r) => r.map(() => []));
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      if (i === j) continue;
      for (let c = 0; c < C; c++) {
        if (geq(sums[i][c], sums[j][c])) conSet[i][j].push(c + 1);
        if (sums[i][c] < sums[j][c]) disSet[i][j].push(c + 1);
      }
    }

  // Concordance matrix F
  const F = filled([A, A], 0);
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      if (i === j) continue;
      let f = 0;
      for (let c = 0; c < C; c++) if (geq(sums[i][c], sums[j][c])) f += weights[c];
      F[i][j] = round4(f);
    }

  const level = (m) => {
    const r = m.length;
    if (r <= 1) return -1;
    let total = 0;
    for (const row of m) for (const v of row) total += v;
    return round4((1 / (r * (r - 1))) * total);
  };
  const fbar = level(F);

  // Discordance matrix G
  const G = filled([A, A], 0);
  for (let p = 0; p < A; p++)
    for (let q = 0; q < A; q++) {
      if (p === q) continue;
      const sq = new Array(C).fill(0);
      for (let c = 0; c < C; c++)
        for (let s = 0; s < S; s++) {
          const diff = mult[p][c][s] - mult[q][c][s];
          sq[c] += diff * diff;
        }
      const jmax = Math.max(...sq);
      let gjmax = 0;
      if (disSet[p][q].length > 0) gjmax = Math.max(...disSet[p][q].map((c) => sq[c - 1]));
      const sdj = Math.sqrt(jmax / S);
      const gsdj = Math.sqrt(gjmax / S);
      G[p][q] = round4(gsdj !== 0 && sdj !== 0 ? gsdj / sdj : 0);
    }
  const gbar = level(G);

  // H, L, M matrices
  const H = filled([A, A], 0);
  const L = filled([A, A], 0);
  const M = filled([A, A], 0);
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      if (i === j) continue;
      H[i][j] = geq(F[i][j], fbar) ? 1 : 0;
      L[i][j] = G[i][j] < gbar ? 1 : 0;
      M[i][j] = H[i][j] * L[i][j];
    }

  // Scores
  const scores = [];
  const pairs = [];
  const concord = [[], [], []];
  const discord = [[], [], []];
  for (let a = 0; a < A; a++) {
    let comparable = 0;
    let fRow = 0;
    let gRow = 0;
    for (let b = 0; b < A; b++) {
      if (a !== b) {
        const ok = H[a][b] === 1 && L[a][b] === 1 && M[a][b] === 1;
        if (ok) comparable++;
        pairs.push({ label: `(${a + 1},${b + 1})`, cells: [H[a][b], L[a][b], M[a][b], ok ? `${a + 1} → ${b + 1}` : 'Incomparable'] });
      }
      fRow += F[a][b];
      gRow += G[a][b];
    }
    const incomparable = A - comparable - 1;
    concord[0].push(fRow); concord[1].push(comparable); concord[2].push(comparable * fRow);
    discord[0].push(gRow); discord[1].push(incomparable); discord[2].push(incomparable * gRow);
    scores.push(comparable * fRow - incomparable * gRow);
  }

  // Outranking relations (a outranks b when M[a][b] = 1)
  const edges = [];
  for (let a = 0; a < A; a++) for (let b = 0; b < A; b++) if (a !== b && M[a][b] === 1) edges.push([a, b]);

  if (steps.enabled) {
    steps.title('Input');
    steps.table({ rowLabels: ['Alternatives', 'Criteria', 'Sub-groups'], data: [[A], [C], [S]], digits: 0 });
    steps.title('Weights');
    steps.table({ columns: crit, data: [weights], digits: 4 });
    steps.title('Input decision matrix');
    steps.table({ columns: crit, rowLabels: alt, data: matrix });
    steps.title('Weight-multiplied matrix');
    steps.table({ columns: crit, rowLabels: alt, data: mult });
    steps.title('Sub-group sum');
    steps.table({ columns: crit, rowLabels: alt, data: sums });
    const setCell = (s, i, j) => (i === j ? '–' : s[i][j].length ? s[i][j].join(', ') : '0');
    steps.title('Tabular concordance matrix');
    steps.table({ columns: alt, rowLabels: alt.map((_, i) => `F${i + 1} j`), data: alt.map((_, i) => alt.map((__, j) => setCell(conSet, i, j))) });
    steps.title('Tabular discordance matrix');
    steps.table({ columns: alt, rowLabels: alt.map((_, i) => `G${i + 1} j`), data: alt.map((_, i) => alt.map((__, j) => setCell(disSet, i, j))) });
    const idx = alt.map((_, i) => String(i + 1));
    steps.title('F matrix (concordance)');
    steps.table({ columns: idx, rowLabels: idx, data: F, digits: 4 });
    steps.note(`Concordance level F̄ = ${fbar}`);
    steps.title('G matrix (discordance)');
    steps.table({ columns: idx, rowLabels: idx, data: G, digits: 4 });
    steps.note(`Discordance level Ḡ = ${gbar}`);
    steps.title('H matrix (concordance dominance)');
    steps.table({ columns: idx, rowLabels: idx, data: H, digits: 0 });
    steps.title('L matrix (discordance dominance)');
    steps.table({ columns: idx, rowLabels: idx, data: L, digits: 0 });
    steps.title('M matrix (aggregate dominance)');
    steps.table({ columns: idx, rowLabels: idx, data: M, digits: 0 });
    steps.title('Outranking relationship table');
    steps.table({ corner: 'Pair', columns: ['H', 'L', 'M', 'Ranking'], rowLabels: pairs.map((p) => p.label), data: pairs.map((p) => p.cells), digits: 0 });
    steps.title('Concordance scores');
    steps.table({ columns: alt, rowLabels: ['Sum of concordance score', 'Number of comparable pairs', 'Weighted concordance score'], data: concord });
    steps.title('Discordance scores');
    steps.table({ columns: alt, rowLabels: ['Sum of discordance score', 'Number of incomparable pairs', 'Weighted discordance score'], data: discord });
  }

  const ranking = rankByScore(scores).map((r, i) => ({ ...r, rank: i + 1, name: alt[r.index] }));
  steps.title('Ranking');
  steps.table({ corner: 'Rank', columns: ['Alternative', 'Score'], rowLabels: ranking.map((r) => String(r.rank)), data: ranking.map((r) => [r.name, r.score]) });

  return { method: 'electre1', scores, ranking, edges, steps: steps.steps, scoreLabel: 'Net score', extra: { fbar, gbar } };
}
