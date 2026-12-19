import { readFileSync, writeFileSync } from 'node:fs';

const url = new URL('./results/heldout/', import.meta.url);
const result = JSON.parse(readFileSync(new URL('results.json', url), 'utf8'));
if (result.split !== 'heldout') throw new Error('The app summary requires held-out results');
const keys = ['top1', 'selectiveAccuracy', 'coverage', 'recoveryF1', 'falseVerification', 'improvement'];
const metrics = Object.fromEntries(keys.map((key) => {
  const { value, numerator, denominator } = result.matrix[key];
  return [key, { value, numerator, denominator }];
}));
writeFileSync(new URL('app-summary.json', url), JSON.stringify({
  version: result.benchmark, cases: result.cases, families: result.families, metrics,
  strongestBaselineTop1: result.results[result.strongest].top1.value,
  missingTop1: result.robustness.missing.metrics.top1.value,
  jitterRecoveryF1: result.robustness.timestamps.metrics.recoveryF1.value
}, null, 2) + '\n');
