import { mkdirSync, writeFileSync } from 'node:fs';
import { cases } from './generate.js';
import { verify } from './integrity.js';
import { calibrationMetrics, fitIsotonic, fitLogistic } from './calibration.js';
import { revised, scoreCase } from './score.js';

const results = new URL('./results/', import.meta.url);
mkdirSync(results, { recursive: true });

function read(split) {
  const rows = [];
  const rank = revised();
  for (const entry of cases(split)) rows.push(scoreCase(entry, rank));
  return rows;
}

function policyMetrics(rows, policy) {
  let accepted = 0, correct = 0, absent = 0, rejected = 0;
  for (const row of rows) {
    const { score, margin, sources, unexplained } = row.features;
    const allow = sources >= policy.minSources && score >= policy.minScore && margin >= policy.minMargin &&
      !(unexplained >= 1.55 && unexplained > score * policy.unknownRatio);
    accepted += Number(allow);
    correct += Number(allow && row.correct);
    absent += Number(row.absent);
    rejected += Number(!allow && row.absent);
  }
  const accuracy = accepted ? correct / accepted : 0;
  const missingRecall = absent ? rejected / absent : 0;
  return { accepted, correct, absent, rejected, accuracy, missingRecall, coverage: accepted / rows.length,
    choice: Math.min(accuracy / 0.90, missingRecall / 0.90, 1) };
}

const frozen = verify();
const validation = read('validation');
const grid = [];
for (const minSources of [1, 2, 3]) for (const minScore of [1.55, 2.25, 2.9]) for (const minMargin of [0.3, 0.7, 1.2]) for (const unknownRatio of [0.70, 0.86, 1.05]) {
  const policy = { minSources, minScore, minMargin, unknownRatio };
  grid.push({ policy, ...policyMetrics(validation, policy) });
}
grid.sort((a, b) => b.choice - a.choice || b.correct - a.correct || b.accuracy - a.accuracy);
const selected = grid[0];
const fitFamilies = validation.filter((row) => row.family % 2 === 0);
const selectFamilies = validation.filter((row) => row.family % 2 === 1);
const validationFits = { logistic: fitLogistic(fitFamilies), isotonic: fitIsotonic(fitFamilies) };
const selection = Object.fromEntries(Object.entries(validationFits).map(([name, model]) => [name, calibrationMetrics(selectFamilies, name, model)]));
const preferred = Object.keys(selection).sort((a, b) => selection[a].brier - selection[b].brier)[0];
const calibration = read('calibration');
const models = { logistic: fitLogistic(calibration), isotonic: fitIsotonic(calibration) };
const config = { policy: selected.policy, preferred, models, sourceDigests: frozen.sources, counts: {
  validation: validation.length, validationFit: fitFamilies.length, validationSelect: selectFamilies.length, calibration: calibration.length },
  selected, selection
};
writeFileSync(new URL('decision.json', results), JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
writeFileSync(new URL('validation-grid.json', results), JSON.stringify(grid, null, 2) + '\n');
console.log(JSON.stringify({ selected, preferred, counts: config.counts, selection: Object.fromEntries(Object.entries(selection)
  .map(([name, result]) => [name, { brier: result.brier, ece: result.ece }])) }, null, 2));
