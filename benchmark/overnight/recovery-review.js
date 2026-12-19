import { readFileSync, writeFileSync } from 'node:fs';
import { loadSplit } from '../data.js';
import { perturbations as v1 } from '../experiments.js';
import { aggregateRecovery as previous } from './snapshot/recovery.js';
import { casesFor, project, verifyV2 } from './data.js';
import { transform } from './perturbations.js';

const count = (rows, predicate) => rows.filter(predicate).length;
function summarize(rows) {
  const classes = ['pass', 'partial', 'fail', 'inconclusive'];
  const values = classes.map((outcome) => {
    const denominator = count(rows, (row) => row.actual === outcome) + count(rows, (row) => row.expected === outcome);
    return denominator ? 2 * count(rows, (row) => row.actual === outcome && row.expected === outcome) / denominator : null;
  }).filter((value) => value !== null);
  return { cases: rows.length, macroF1: values.reduce((a, b) => a + b, 0) / values.length,
    falsePass: count(rows, (row) => row.actual === 'pass' && row.expected !== 'pass'),
    nonPass: count(rows, (row) => row.expected !== 'pass') };
}
const oldReasons = {};
const legacy = loadSplit('heldout').map((entry) => {
  v1.timestamps(entry.item);
  const result = previous(entry.item);
  for (const { reason } of result.metrics) oldReasons[reason] = (oldReasons[reason] || 0) + 1;
  return { actual: result.classification, expected: entry.label.recovery };
});
const outcome = {};
for (const split of ['final', 'challenge']) {
  verifyV2(split);
  const improved = JSON.parse(readFileSync(new URL('./results/' + split + '/results.json', import.meta.url), 'utf8'));
  const cases = [...casesFor(split)];
  outcome[split] = Object.fromEntries(['missing-25', 'jitter-30s', 'jitter-120s', 'jitter-420s'].map((variant) => {
    const rows = cases.map((entry) => ({ actual: previous(transform(project(entry.item), entry.id, variant)).classification, expected: entry.label.recovery }));
    return [variant, { previous: summarize(rows), revised: {
      macroF1: improved.robustness[variant].f1.value, falsePass: improved.robustness[variant].falseVerification.numerator,
      nonPass: improved.robustness[variant].falseVerification.denominator
    } }];
  }));
}
const result = { historicalV1Jitter: { ...summarize(legacy), perMetricReasonCounts: oldReasons }, exploratoryPostHocComparison: outcome };
writeFileSync(new URL('./results/recovery-review.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
