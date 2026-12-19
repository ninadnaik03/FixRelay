import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { cpus, platform, release, totalmem } from 'node:os';
import { loadSplit, manifest, verifyFreeze } from './data.js';
import { ablations, compare, methods, perturbations, runCases } from './experiments.js';
import { intervals, quantile, riskCoverage, summarize } from './metrics.js';
import { figures } from './figures.js';

const specifications = {
  top1: ['Root cause Top-1 accuracy', 0.85, 'min'],
  top3: ['Root cause Top-3 recall', 0.95, 'min'],
  mrr: ['Mean reciprocal rank', 0.85, 'min'],
  selectiveAccuracy: ['Selective prediction accuracy', 0.95, 'min'],
  coverage: ['Selective prediction coverage', 0.70, 'min'],
  abstentionRecall: ['Insufficient evidence abstention recall', 0.90, 'min'],
  attributionPrecision: ['Evidence attribution precision', 0.95, 'min'],
  recoveryF1: ['Recovery macro-F1', 0.90, 'min'],
  falseVerification: ['False recovery verification rate', 0.02, 'max'],
  handoffValidity: ['Valid handoff evidence references', 1, 'min'],
  latency: ['Reasoning p95 (ms)', 200, 'max'],
  improvement: ['Top-1 improvement over strongest baseline', 0.10, 'min']
};
const pct = (value) => value === null || value === undefined ? '—' : (value * 100).toFixed(1) + '%';
const format = (key, value) => value == null ? '—' : key === 'latency' || key === 'mrr' || key === 'recoveryF1' ? value.toFixed(3) : key === 'improvement' ? (100 * value).toFixed(1) + ' pp' : pct(value);
const csv = (rows) => rows.map((row) => row.map((cell) => '"' + String(cell ?? '').replaceAll('"', '""') + '"').join(',')).join('\n') + '\n';
const tally = (values) => Object.fromEntries([...new Set(values)].sort().map((value) => [value, values.filter((entry) => entry === value).length]));

function timing(cases) {
  for (let warmup = 0; warmup < 5; warmup++) for (const { item } of cases) methods.fixrelay(item);
  const elapsed = [];
  for (let repeat = 0; repeat < 20; repeat++) for (const { item } of cases) {
    const start = performance.now();
    methods.fixrelay(item);
    elapsed.push(performance.now() - start);
  }
  const sorted = [...elapsed].sort((a, b) => a - b);
  return { p50: quantile(sorted, 0.5), p95: quantile(sorted, 0.95), p99: quantile(sorted, 0.99), max: sorted.at(-1),
    observations: cases.map(({ item }) => item.evidence.length), elapsed };
}

function rootConfusion(rows) {
  const actual = [...new Set(rows.map((row) => row.rootCategory))].sort();
  const predicted = [...new Set(rows.map((row) => row.predictedCategory))].sort();
  return Object.fromEntries(actual.map((truth) => [truth, Object.fromEntries(predicted.map((prediction) => [
    prediction, rows.filter((row) => row.rootCategory === truth && row.predictedCategory === prediction).length
  ]))]));
}

const [split = 'dev', destination = 'benchmark/results/' + split] = process.argv.slice(2);
verifyFreeze();
const cases = loadSplit(split);
const comparisons = compare(cases);
const clean = comparisons.fixrelay;
const results = Object.fromEntries(Object.entries(comparisons).map(([name, rows]) => [name, summarize(rows)]));
const baselineNames = ['temporal', 'keyword', 'weighted'];
const strongest = baselineNames.toSorted((a, b) => results[b].top1.value - results[a].top1.value)[0];
const confidenceIntervals = intervals(clean, baselineNames.map((name) => comparisons[name]));
const latency = timing(cases);
const difference = ({ value }, key) => value === null ? null : value - results.fixrelay[key].value;
function variants(methodsByName, usePerturbation) {
  return Object.fromEntries(Object.entries(methodsByName).map(([name, fn]) => {
    const rows = usePerturbation ? runCases(cases, methods.fixrelay, { perturb: fn }) : runCases(cases, fn);
    const metrics = summarize(rows);
    return [name, {
      metrics, deltas: Object.fromEntries(['top1', 'coverage', 'selectiveAccuracy', 'recoveryF1', 'falseVerification'].map((key) => [key, difference(metrics[key], key)])),
      topChanged: rows.filter((row, index) => row.order[0] !== clean[index].order[0]).length,
      decisionChanged: rows.filter((row, index) => row.abstain !== clean[index].abstain).length,
      recoveryChanged: rows.filter((row, index) => row.recovery !== clean[index].recovery).length,
      rows
    }];
  }));
}

const values = {
  ...results.fixrelay, latency: { value: latency.p95, denominator: latency.elapsed.length },
  improvement: { value: results.fixrelay.top1.value - results[strongest].top1.value, denominator: results.fixrelay.top1.denominator }
};
const matrix = Object.fromEntries(Object.entries(specifications).map(([key, [label, target, bound]]) => {
  const metric = values[key];
  const met = metric.value !== null && (bound === 'min' ? metric.value >= target : metric.value <= target);
  return [key, { label, target, bound, ...metric, interval: confidenceIntervals[key] || null, met }];
}));
const checks = {
  correct: (row) => row.rank === 1 && !row.abstain,
  wrongAccepted: (row) => row.rank !== 1 && !row.abstain,
  labelledAbstention: (row) => row.abstain && row.root !== null,
  wrongRecovery: (row) => row.recovery !== row.expectedRecovery,
  falseRecovery: (row) => row.recovery === 'pass' && row.expectedRecovery !== 'pass'
};
const casesOfInterest = Object.fromEntries(Object.entries(checks).map(([key, predicate]) => {
  const row = clean.find(predicate);
  if (!row) return [key, null];
  const { item, label } = cases.find((entry) => entry.id === row.id);
  return [key, { ...row, expected: label, rankings: methods.fixrelay(item), evidence: item.evidence.filter((entry) => !entry.payload.window || entry.payload.window === 'incident onset') }];
}));
const summary = {
  benchmark: manifest.version, split, cases: cases.length, families: new Set(cases.map((entry) => entry.family)).size,
  counts: tally(cases.map((entry) => entry.group)), matrix, strongest, results, rootConfusion: rootConfusion(clean),
  riskCoverage: riskCoverage(clean), operatingPoint: { coverage: values.coverage.value, risk: values.selectiveAccuracy.value === null ? null : 1 - values.selectiveAccuracy.value },
  latency, hardware: { cpu: cpus()[0]?.model, logicalCpus: cpus().length, memoryBytes: totalmem(), platform: platform(), release: release(), node: process.version },
  ablations: variants(ablations, false), robustness: variants(perturbations, true), casesOfInterest, comparisons
};

const out = resolve(destination);
mkdirSync(out, { recursive: true });
const write = (filename, body) => writeFileSync(join(out, filename), body);
write('results.json', JSON.stringify(summary, null, 2) + '\n');
write('target-matrix.csv', csv([['metric', 'target', 'bound', 'achieved', 'numerator', 'denominator', 'interval_low', 'interval_high', 'met'],
  ...Object.entries(matrix).map(([key, m]) => [key, m.target, m.bound, m.value, m.numerator, m.denominator, m.interval?.low, m.interval?.high, m.met])]));
const columns = ['top1', 'top3', 'mrr', 'selectiveAccuracy', 'coverage', 'abstentionRecall', 'attributionPrecision', 'recoveryF1', 'falseVerification', 'handoffValidity'];
write('comparison.csv', csv([['method', ...columns], ...Object.entries(results).map(([name, m]) => [name, ...columns.map((key) => m[key].value)])]));
write('predictions.csv', csv([['method', 'case', 'family', 'group', 'root', 'order', 'rank', 'abstained', 'expected_recovery', 'predicted_recovery'], ...Object.entries(comparisons).flatMap(([name, rows]) => rows.map((row) => [name, row.id, row.family, row.group, row.root, row.order.join(' '), row.rank, row.abstain, row.expectedRecovery, row.recovery]))]));
for (const [name, variants] of [['ablation', summary.ablations], ['robustness', summary.robustness]]) {
  write(name + '.csv', csv([['experiment', ...columns, 'top_changed', 'decision_changed', 'recovery_changed'],
    ...Object.entries(variants).map(([variant, result]) => [variant, ...columns.map((key) => result.metrics[key].value), result.topChanged, result.decisionChanged, result.recoveryChanged])]));
}
for (const [name, confusion] of [['recovery', results.fixrelay.confusion], ['root', summary.rootConfusion]]) {
  write(name + '-confusion.csv', csv([['expected / predicted', ...Object.keys(Object.values(confusion)[0])],
    ...Object.entries(confusion).map(([key, row]) => [key, ...Object.values(row)])]));
}
write('risk-coverage.csv', csv([['coverage', 'risk', 'accepted', 'confidence_floor'], ...summary.riskCoverage.map((p) => [p.coverage, p.risk, p.accepted, p.threshold])]));
write('latency.csv', csv([['case', 'repetition', 'elapsed_ms'], ...latency.elapsed.map((ms, index) => [cases[index % cases.length].id, Math.floor(index / cases.length) + 1, ms])]));
for (const [filename, svg] of Object.entries(figures(summary))) write(filename + '.svg', svg);

const table = [
  '| Metric | Target | Achieved | Numerator / denominator | 95% interval | Met |',
  '| --- | ---: | ---: | ---: | ---: | :---: |',
  ...Object.entries(matrix).map(([key, m]) => '| ' + [m.label, (m.bound === 'min' ? '≥ ' : '≤ ') + format(key, m.target), format(key, m.value),
    (m.numerator == null ? '—' : Number(m.numerator.toFixed(3))) + ' / ' + m.denominator,
    m.interval ? format(key, m.interval.low) + '–' + format(key, m.interval.high) : '—', m.met ? 'Yes' : 'No'].join(' | ') + ' |')
];
const comparison = [
  '| Method | Top-1 | Top-3 | MRR | Selective accuracy | Coverage |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(results).map(([name, m]) => '| ' + [name, pct(m.top1.value), pct(m.top3.value), format('mrr', m.mrr.value), pct(m.selectiveAccuracy.value), pct(m.coverage.value)].join(' | ') + ' |')
];
write('tables.md', '# Synthetic benchmark v' + manifest.version + ' (' + split + ')\n\n' + table.join('\n') + '\n\n' + comparison.join('\n') + '\n');
console.log(table.join('\n'));
console.log(comparison.join('\n'));
