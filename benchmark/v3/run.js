import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { cases } from './generate.js';
import { verify } from './integrity.js';
import { rng } from './families.js';
import { calibrationMetrics, predict } from './calibration.js';
import { riskCoverage, summarize, unknownDetection } from './metrics.js';
import { methods, panel, revised, scoreCase } from './score.js';
import { ablationStudy, acquisitionTrial, citations, controls, runPerturbations, similarity } from './experiments.js';

const csv = (rows) => rows.map((row) => row.map((cell) => '"' + String(cell ?? '').replaceAll('"', '""') + '"').join(',')).join('\n') + '\n';
const pct = (n) => n == null ? '—' : (n * 100).toFixed(2) + '%';

function bootstrap(rows, previous, baseline) {
  const categories = new Map();
  for (const [index, row] of rows.entries()) {
    if (!categories.has(row.group)) categories.set(row.group, new Map());
    const families = categories.get(row.group);
    if (!families.has(row.family)) families.set(row.family, { hits: 0, eligible: 0, previous: 0, baseline: 0, n: 0, answered: 0, answeredCorrect: 0, absent: 0, rejected: 0 });
    const f = families.get(row.family);
    f.hits += Number(row.rank === 1);
    f.eligible += Number(row.listed);
    f.previous += Number(previous[index].rank === 1);
    f.baseline += Number(baseline[index].rank === 1);
    f.n++;
    f.answered += Number(row.accepted);
    f.answeredCorrect += Number(row.accepted && row.correct);
    f.absent += Number(row.absent);
    f.rejected += Number(row.absent && !row.accepted);
  }
  const random = rng(69145);
  const measures = {};
  for (let trial = 0; trial < 250; trial++) {
    const totals = {};
    for (const group of categories.values()) {
      const family = [...group.values()];
      for (let i = 0; i < family.length; i++) for (const [key, value] of Object.entries(family[Math.floor(random() * family.length)])) {
        totals[key] = (totals[key] || 0) + value;
      }
    }
    const values = { top1: totals.hits / totals.eligible, gainPr4: (totals.hits - totals.previous) / totals.eligible,
      gainStrongest: (totals.hits - totals.baseline) / totals.eligible, selective: totals.answeredCorrect / totals.answered,
      coverage: totals.answered / totals.n, absentRecall: totals.rejected / totals.absent };
    for (const [key, value] of Object.entries(values)) if (Number.isFinite(value)) (measures[key] ??= []).push(value);
  }
  return Object.fromEntries(Object.entries(measures).map(([key, values]) => {
    values.sort((a, b) => a - b);
    return [key, { low: values[Math.floor(values.length * 0.025)], high: values[Math.ceil(values.length * 0.975) - 1], replicates: values.length }];
  }));
}

const [split = 'development', option, offset, size] = process.argv.slice(2);
const root = new URL('./results/', import.meta.url);
const full = ['final', 'challenge'].includes(split) && option !== 'batch';
const batch = option === 'batch' ? { offset: Number(offset), limit: Number(size) } : {};
if (option === 'batch' && !(Number.isSafeInteger(batch.offset) && batch.offset >= 0 && Number.isSafeInteger(batch.limit) && batch.limit > 0)) {
  throw new Error('Use: split batch OFFSET POSITIVE_LIMIT');
}
const started = performance.now();
const manifest = verify(full ? [split] : []);
const bytes = readFileSync(new URL('decision.json', root));
const config = JSON.parse(bytes);
if (JSON.stringify(config.sourceDigests) !== JSON.stringify(manifest.sources)) throw new Error('Decision configuration belongs to different benchmark sources');
const output = new URL(option === 'batch' ? split + '-batch-' + batch.offset + '-' + batch.limit + '/' : split + '/', root);
mkdirSync(output, { recursive: true });
const write = (name, data) => writeFileSync(new URL(name, output), data);
const rankers = { revised: revised(config.policy), ...methods };
const rows = Object.fromEntries(Object.keys(rankers).map((name) => [name, []]));
for (const entry of cases(split, batch)) for (const [name, rank] of Object.entries(rankers)) {
  rows[name].push(scoreCase(entry, rank, { recovery: name === 'revised' ? 'sparse' : name === 'pr4' ? 'strict' : null }));
}
if (!rows.revised.length) throw new Error('No cases selected');
const comparisons = Object.fromEntries(Object.entries(rows).map(([name, data]) => [name, summarize(data)]));
const strongest = Object.keys(methods).filter((name) => name !== 'pr4').sort((a, b) => comparisons[b].top1.value - comparisons[a].top1.value)[0];
const calibrated = rows.revised.map((row) => ({ ...row, probability: predict(config.models[config.preferred], config.preferred, row) }));
const trace = full ? panel(cases(split)) : [];
const risk = { heuristic: riskCoverage(calibrated, (row) => row.heuristic), calibrated: riskCoverage(calibrated, (row) => row.probability) };
const report = {
  split, batch, version: 3, decisionDigest: createHash('sha256').update(bytes).digest('hex'),
  scenarios: rows.revised.length, families: new Set(rows.revised.map((row) => row.family)).size, panel: full ? trace.length : 0,
  policy: config.policy, strongest, gain: { pr4: comparisons.revised.top1.value - comparisons.pr4.top1.value,
    strongest: comparisons.revised.top1.value - comparisons[strongest].top1.value },
  intervals: bootstrap(rows.revised, rows.pr4, rows[strongest]), comparisons, risk,
  calibration: { preferred: config.preferred, ...Object.fromEntries(Object.entries(config.models).map(([key, model]) => [
    key, calibrationMetrics(calibrated, key, model)
  ])) },
  detection: unknownDetection(calibrated, (row) => row.features.unexplained - row.features.score),
  examples: Object.fromEntries(Object.entries({
    acceptedUnknown: rows.revised.find((r) => r.absent && r.accepted),
    rejectedUnknown: rows.revised.find((r) => r.absent && !r.accepted),
    missedKnown: rows.revised.find((r) => r.eligible && !r.accepted),
    falseRecovery: rows.revised.find((r) => r.verified && r.expectedRecovery !== 'pass')
  }).map(([key, row]) => [key, row ?? null])),
  hardware: { node: process.version, platform: platform(), release: release(), cpu: cpus()[0]?.model, logical: cpus().length, memory: totalmem() }
};
if (full) {
  report.ablations = ablationStudy(trace, config);
  report.robustness = runPerturbations(trace, config);
  report.acquisition = acquisitionTrial(trace, config);
  report.controls = controls(trace, config);
  report.handoffValidity = citations(trace, config);
  report.similarity = similarity()[split];
  report.repeatedEvaluations = rows.revised.length * Object.keys(rankers).length + trace.length *
    (Object.keys(report.ablations).length + Object.keys(report.robustness).length * 2 +
     Object.keys(report.controls).length + Object.keys(report.acquisition).length * 6 + 1);
} else report.repeatedEvaluations = rows.revised.length * Object.keys(rankers).length;
report.elapsedMs = Math.round(performance.now() - started);
write('results.json', JSON.stringify(report, null, 2) + '\n');
write('metrics.csv', csv([['method', 'metric', 'value', 'numerator', 'denominator'], ...Object.entries(comparisons).flatMap(([name, values]) => {
  const measures = { ...values, recoveryF1: values.recovery.f1, recoveryAvailability: values.recovery.availability, falseVerification: values.recovery.falseVerification };
  return Object.entries(measures).filter(([, metric]) => Object.hasOwn(metric, 'num')).map(([metric, { value, num, den }]) => [name, metric, value, num, den]);
})]));
write('risk.csv', csv([['method', 'coverage', 'risk', 'threshold'], ...Object.entries(risk).flatMap(([name, values]) =>
  values.points.map(({ coverage, risk, threshold }) => [name, coverage, risk, threshold]))]));
write('confusion.csv', csv([['actual', 'pass', 'fail', 'partial', 'inconclusive'],
  ...Object.entries(comparisons.revised.recovery.confusion).map(([key, row]) => [key, ...Object.values(row)])]));
console.table(Object.fromEntries(Object.entries(comparisons).map(([name, m]) => [name, {
  top1: pct(m.top1.value), top3: pct(m.top3.value), selective: pct(m.selective.value), coverage: pct(m.coverage.value),
  missingRecall: pct(m.absentRecall.value), recoveryF1: pct(m.recovery.f1.value)
}])));
console.log('Completed', split, report.scenarios, 'in', report.elapsedMs, 'ms');
