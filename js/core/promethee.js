// m-polar fuzzy PROMETHEE (port of prometheemethod.cpp).
// Multiple decision makers; each cell holds exactly `subgroups` values in [0, 1].
// Weights: one per criterion. Preference function: one for all criteria, or
// one per criterion separated by a double comma (",,").

import { InputError, parseNumber, inUnitRange, parseWeights, rankByScore, filled, StepRecorder, names } from './util.js';
import { parsePreferenceFunction } from './preference.js';

function parseCell(text, subgroups) {
  const parts = subgroups > 1 ? String(text ?? '').trim().split(',') : [String(text ?? '')];
  if (parts.length !== subgroups)
    throw new Error(`Insufficient data: each cell should have ${subgroups} value${subgroups === 1 ? '' : 's'} separated by commas.`);
  return parts.map((p, i) => {
    const v = parseNumber(p);
    if (Number.isNaN(v)) throw new Error(`Invalid data: sub-group value ${i + 1} should be a number.`);
    if (!inUnitRange(v)) throw new Error('Invalid data: values should be in the range [0, 1].');
    return v;
  });
}

function parseFunctions(text, single, C) {
  let list = String(text ?? '').trim().split(',,');
  if (single) {
    if (list.length !== 1) throw new InputError('Invalid preference function: only one function is needed when "Same function for all criteria" is selected.');
    const fn = parsePreferenceFunction(list[0]);
    if (!fn) throw new InputError(`Invalid preference function syntax: '${list[0].trim()}'`);
    return Array(C).fill(fn);
  }
  if (list.length > C) list = list.slice(0, C);
  if (list.length !== C) throw new InputError(`Specify a preference function for each of the ${C} criteria, separated by a double comma (,,).`);
  return list.map((t, i) => {
    const fn = parsePreferenceFunction(t);
    if (!fn) throw new InputError(`Invalid preference function syntax for criteria ${i + 1}: '${t.trim()}'`);
    return fn;
  });
}

export function promethee(input) {
  const { alternatives: A, criteria: C, subgroups: S, decisionMakers: D, tables } = input;
  const steps = new StepRecorder(input.steps !== false);
  const alt = names(input.alternativeNames, A, 'Alternative');
  const crit = names(input.criteriaNames, C, 'Criteria');

  if (A < 2 || C < 1) throw new InputError('Add at least 2 alternatives and 1 criterion.');
  const weights = parseWeights(input.weights, C, 'criteria');
  const fns = parseFunctions(input.preferenceFunctions, !!input.singleFunction, C);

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

  steps.title('Input');
  steps.table({ rowLabels: ['Alternatives', 'Criteria', 'Sub-groups', 'Decision makers'], data: [[A], [C], [S], [D]], digits: 0 });
  steps.title('Weights');
  steps.table({ columns: crit, data: [weights], digits: 4 });
  for (let d = 0; d < D; d++) {
    steps.title(`Input decision matrix ${d + 1}`);
    steps.table({ columns: crit, rowLabels: alt, data: dm[d] });
  }

  // Aggregate decision makers (average of all decision-maker tables)
  const agg = filled([A, C, S], 0);
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++)
      for (let s = 0; s < S; s++) {
        let sum = 0;
        for (let d = 0; d < D; d++) sum += dm[d][a][c][s];
        agg[a][c][s] = sum / D;
      }
  steps.title('Aggregate');
  steps.table({ columns: crit, rowLabels: alt, data: agg });

  // Score: mean over sub-groups
  const score = filled([A, C], 0);
  for (let a = 0; a < A; a++)
    for (let c = 0; c < C; c++) {
      let sum = 0;
      for (let s = 0; s < S; s++) sum += agg[a][c][s];
      score[a][c] = sum / S;
    }
  steps.title('Score');
  steps.table({ columns: crit, rowLabels: alt, data: score });

  // Pairwise deviations
  const pairLabels = [];
  const deviation = [];
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      if (i === j) continue;
      pairLabels.push(`(${i + 1},${j + 1})`);
      deviation.push(crit.map((_, c) => score[i][c] - score[j][c]));
    }
  steps.title('Deviation');
  steps.table({ corner: 'Pair', columns: crit, rowLabels: pairLabels, data: deviation });

  // Apply preference functions
  const pref = deviation.map((row) => row.map((v, c) => fns[c](v)));
  steps.title('Generalized deviation (preference function applied)');
  steps.table({ corner: 'Pair', columns: crit, rowLabels: pairLabels, data: pref });

  // Multi-criteria preference index
  const pi = filled([A, A], 0);
  let k = 0;
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      if (i === j) continue;
      for (let c = 0; c < C; c++) pi[i][j] += pref[k][c] * weights[c];
      k++;
    }
  steps.title('Multi-criteria preference index');
  steps.table({ columns: alt, rowLabels: alt, data: pi });

  // Outranking flows
  const pos = new Array(A).fill(0);
  const neg = new Array(A).fill(0);
  for (let i = 0; i < A; i++)
    for (let j = 0; j < A; j++) {
      pos[i] += pi[i][j];
      neg[i] += pi[j][i];
    }
  const scores = pos.map((p, i) => p / (A - 1) - neg[i] / (A - 1));
  if (scores.some((s) => !Number.isFinite(s)))
    throw new InputError('Calculation produced an invalid number — check that preference function parameters are not zero where they are used as a divisor.');

  steps.title('Positive and negative outranking flows');
  steps.table({ columns: ['Positive (Σ)', 'Negative (Σ)', 'Net flow'], rowLabels: alt, data: pos.map((p, i) => [p, neg[i], scores[i]]) });

  const ranking = rankByScore(scores).map((r, i) => ({ ...r, rank: i + 1, name: alt[r.index] }));
  steps.title('Ranking');
  steps.table({ corner: 'Rank', columns: ['Alternative', 'Net flow'], rowLabels: ranking.map((r) => String(r.rank)), data: ranking.map((r) => [r.name, r.score]) });

  // PROMETHEE II gives a complete order: better-ranked alternative outranks the worse one.
  const edges = [];
  for (let i = 0; i < A; i++) for (let j = 0; j < A; j++) if (i !== j && pi[i][j] > pi[j][i]) edges.push([i, j]);

  return { method: 'promethee', scores, ranking, edges, steps: steps.steps, scoreLabel: 'Net flow' };
}
