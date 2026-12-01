// m-polar fuzzy TOPSIS (port of topsismethod.cpp).
// Multiple decision makers, each with their own alternative × criteria table.
// Each cell holds up to `subgroups` comma separated values in [0, 1];
// missing values are padded with the largest value given in that cell.
// Weights: one per decision maker.

import { InputError, parseNumber, inUnitRange, parseWeights, rankByScore, filled, StepRecorder, fuzzyEqual, names } from './util.js';

function parseCell(text, subgroups) {
  const parts = subgroups > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (parts.length > subgroups) throw new Error('Invalid data: number of sub-group values exceeds the sub-group size.');
  const out = parts.map((p) => {
    const v = parseNumber(p);
    if (Number.isNaN(v)) throw new Error('Invalid data: sub-group values should be numbers.');
    if (!inUnitRange(v)) throw new Error('Invalid data: values should be in the range [0, 1].');
    return v;
  });
  const max = Math.max(...out);
  while (out.length < subgroups) out.push(max);
  return out;
}

export function topsis(input) {
  const { alternatives: A, criteria: C, subgroups: S, decisionMakers: D, tables } = input;
  const steps = new StepRecorder(input.steps !== false);
  const alt = names(input.alternativeNames, A, 'Alternative');
  const crit = names(input.criteriaNames, C, 'Criteria');

  if (A < 2 || C < 1) throw new InputError('Add at least 2 alternatives and 1 criterion.');
  const weights = parseWeights(input.weights, D, 'decision maker');

  // Parse decision matrices
  const dm = filled([D, A, C, S], 0);
  for (let d = 0; d < D; d++)
    for (let a = 0; a < A; a++)
      for (let c = 0; c < C; c++) {
        try {
          dm[d][a][c] = parseCell(tables?.[d]?.[a]?.[c], S);
        } catch (e) {
          throw new InputError(`${e.message} (Table ${d + 1}, ${alt[a]}, ${crit[c]})`, { dm: d, alternative: a, criteria: c });
        }
      }

  // Input summary
  steps.title('Input');
  steps.table({ rowLabels: ['Alternatives', 'Criteria', 'Sub-groups', 'Decision makers'], data: [[A], [C], [S], [D]], digits: 0 });
  steps.title('Decision maker weights');
  steps.table({ columns: weights.map((_, i) => `DM ${i + 1}`), data: [weights], digits: 4 });
  for (let d = 0; d < D; d++) {
    steps.title(`Input decision matrix ${d + 1}`);
    steps.table({ columns: crit, rowLabels: alt, data: dm[d] });
  }

  // Step 1: weight multiplied decision matrix
  for (let d = 0; d < D; d++)
    for (let a = 0; a < A; a++)
      for (let c = 0; c < C; c++)
        for (let s = 0; s < S; s++) dm[d][a][c][s] *= weights[d];

  steps.title('Step 1: Weight-multiplied decision matrices');
  for (let d = 0; d < D; d++) {
    steps.title(`Weight-multiplied decision matrix ${d + 1}`);
    steps.table({ columns: crit, rowLabels: alt, data: dm[d] });
  }

  // Step 2/3: positive and negative ideal solutions
  const pis = filled([D, C, S], 0);
  const nis = filled([D, C, S], 0);
  for (let d = 0; d < D; d++)
    for (let c = 0; c < C; c++)
      for (let s = 0; s < S; s++) {
        let mx = -Infinity;
        let mn = Infinity;
        for (let a = 0; a < A; a++) {
          const v = dm[d][a][c][s];
          if (v > mx) mx = v;
          if (v < mn) mn = v;
        }
        pis[d][c][s] = mx;
        nis[d][c][s] = mn;
      }

  const dmLabels = Array.from({ length: D }, (_, i) => `DM ${i + 1}`);
  steps.title('Step 2: Positive ideal solution (mHPIS)');
  steps.table({ columns: crit, rowLabels: dmLabels, data: pis, digits: 4 });
  steps.title('Step 3: Negative ideal solution (mHNIS)');
  steps.table({ columns: crit, rowLabels: dmLabels, data: nis, digits: 4 });

  // Step 4: Euclidean distances
  const dPos = new Array(A).fill(0);
  const dNeg = new Array(A).fill(0);
  for (let a = 0; a < A; a++) {
    let sp = 0;
    let sn = 0;
    for (let d = 0; d < D; d++)
      for (let c = 0; c < C; c++)
        for (let s = 0; s < S; s++) {
          const v = dm[d][a][c][s];
          sp += (v - pis[d][c][s]) ** 2;
          sn += (v - nis[d][c][s]) ** 2;
        }
    dPos[a] = Math.sqrt(sp / (S * C));
    dNeg[a] = Math.sqrt(sn / (S * C));
  }
  steps.title('Step 4: Distances of alternatives from mHPIS and mHNIS');
  steps.table({ columns: ['mHPIS', 'mHNIS'], rowLabels: alt, data: dPos.map((p, i) => [p, dNeg[i]]) });

  // Step 5: closeness coefficient
  const scores = [];
  for (let a = 0; a < A; a++) {
    const div = dNeg[a] + dPos[a];
    if (fuzzyEqual(div, 0)) throw new InputError('All values should not be zero.');
    scores.push(dNeg[a] / div);
  }
  steps.title('Step 5: Closeness coefficient');
  steps.table({ columns: ['Closeness coefficient'], rowLabels: alt, data: scores.map((s) => [s]), digits: 4 });

  const ranking = rankByScore(scores).map((r, i) => ({ ...r, rank: i + 1, name: alt[r.index] }));
  steps.title('Step 6: Ranking');
  steps.table({ corner: 'Rank', columns: ['Alternative', 'Score'], rowLabels: ranking.map((r) => String(r.rank)), data: ranking.map((r) => [r.name, r.score]) });

  return { method: 'topsis', scores, ranking, steps: steps.steps, scoreLabel: 'Closeness coefficient' };
}
