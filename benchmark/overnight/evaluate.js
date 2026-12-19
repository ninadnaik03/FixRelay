import { performance } from 'node:perf_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { casesFor, project, verifyV2 } from './data.js';
import { rng, shuffled } from './common.js';
import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { buildHandoff } from '../../server/src/domain/handoff.js';
import { rankHypotheses as previous } from './snapshot/hypotheses.js';
import { aggregateRecovery as previousRecovery } from './snapshot/recovery.js';
import { baselineRank } from '../baselines.js';
import { perturbations, transform } from './perturbations.js';

const classes = ['pass', 'partial', 'fail', 'inconclusive'];
const oneOf = (winner) => winner != null;
export const fraction = (numerator, denominator) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });
const percent = (m) => m.value === null ? 'undefined' : (100 * m.value).toFixed(2) + '%';
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);
const count = (rows, predicate) => rows.reduce((total, row) => total + Number(predicate(row)), 0);
const cleanLabel = (row) => row.rank === 1 && row.eligible;

function measureCore(rows) {
  const labelled = rows.filter((r) => r.labelled);
  const chosen = rows.filter((r) => r.accepted);
  const recovery = rows.filter((r) => r.recovered);
  const confusion = Object.fromEntries(classes.map((actual) => [actual, Object.fromEntries(classes.map((prediction) => [
    prediction, count(recovery, (r) => r.expectedRecovery === actual && r.recovered === prediction)
  ]))]));
  const perClass = Object.fromEntries(classes.map((key) => {
    const correct = confusion[key][key];
    const actual = Object.values(confusion[key]).reduce((total, value) => total + value, 0);
    const predicted = classes.reduce((total, label) => total + confusion[label][key], 0);
    return [key, { precision: fraction(correct, predicted), recall: fraction(correct, actual), f1: fraction(2 * correct, actual + predicted) }];
  }));
  const f1 = Object.values(perClass).map((m) => m.f1.value).filter(oneOf);
  const uncertain = rows.filter((r) => !r.eligible);
  const absent = rows.filter((r) => r.absent), censored = rows.filter((r) => r.censored);
  return {
    top1: fraction(count(labelled, (r) => r.rank === 1), labelled.length),
    top3: fraction(count(labelled, (r) => r.rank >= 1 && r.rank <= 3), labelled.length),
    mrr: fraction(labelled.reduce((total, r) => total + (r.rank > 0 ? 1 / r.rank : 0), 0), labelled.length),
    accuracy: fraction(count(chosen, cleanLabel), chosen.length), coverage: fraction(chosen.length, rows.length),
    abstention: fraction(count(uncertain, (r) => !r.accepted), uncertain.length),
    censoredAbstention: fraction(count(censored, (r) => !r.accepted), censored.length),
    absentAbstention: fraction(count(absent, (r) => !r.accepted), absent.length),
    precision: fraction(sum(rows, 'citationHits'), sum(rows, 'citations')), recall: fraction(sum(rows, 'citationHits'), sum(rows, 'expectedCitations')),
    handoffValidity: fraction(sum(rows, 'handoffValid'), sum(rows, 'handoffCites')),
    handoffCompleteness: fraction(sum(rows, 'handoffHits'), rows.some((r) => r.handoffCites !== undefined) ? sum(rows, 'expectedCitations') : 0),
    f1: fraction(f1.reduce((total, value) => total + value, 0), f1.length),
    falseVerification: fraction(count(recovery, (r) => r.verified && r.expectedRecovery !== 'pass'), count(recovery, (r) => r.expectedRecovery !== 'pass')),
    confusion, perClass
  };
}

function curve(rows) {
  const ordered = rows.toSorted((a, b) => b.confidence - a.confidence);
  let errors = 0, area = 0, previous = 0;
  const points = [{ coverage: 0, risk: null }];
  for (const [index, row] of ordered.entries()) {
    errors += Number(!cleanLabel(row));
    if (row.confidence === ordered[index + 1]?.confidence) continue;
    const total = index + 1;
    const coverage = total / rows.length;
    const risk = errors / total;
    points.push({ coverage, risk, accepted: total, threshold: row.confidence });
    area += (coverage - previous) * risk;
    previous = coverage;
  }
  return { points, area };
}

function summarize(rows) {
  const metrics = measureCore(rows);
  const categories = [...new Set(rows.map((row) => row.group))];
  const groups = Object.fromEntries(categories.map((key) => [key, measureCore(rows.filter((row) => row.group === key)).top1]));
  const defined = Object.values(groups).filter((m) => m.value !== null);
  return { ...metrics, macroTop1: fraction(defined.reduce((total, m) => total + m.value, 0), defined.length), groups, risk: curve(rows) };
}

export function scoreCase(entry, rank, { variant, recovery, handoff } = {}) {
  const original = project(entry.item);
  const item = variant ? transform(original, entry.id, variant) : original;
  const ranking = rank(item);
  const assessment = recovery?.(item);
  const top = ranking.ranked[0];
  // Join truth after invoking the scorer and recovery implementation.
  const expected = entry.label;
  const allowed = new Set(item.evidence.map((e) => e.id));
  const cited = new Set(!ranking.abstain ? (top?.contributions || []).filter((part) => part.kind === 'support' && part.points > 0).flatMap((part) => part.evidenceIds) : []);
  const references = handoff?.(item).evidenceReferences;
  return {
    id: entry.id, family: entry.family, group: entry.group, labelled: expected.root !== null, eligible: !expected.abstain, absent: expected.absent, censored: expected.censored,
    rank: expected.root === null ? 0 : ranking.ranked.findIndex((h) => h.id === expected.root) + 1, top: top?.id, accepted: !ranking.abstain,
    confidence: ranking.confidence ?? (top?.score || 0) - (ranking.ranked[1]?.score || 0),
    recovered: assessment?.classification, expectedRecovery: expected.recovery, verified: assessment?.verified,
    citations: cited.size, expectedCitations: expected.root === null ? 0 : expected.support.length,
    citationHits: top?.id === expected.root ? expected.support.filter((id) => cited.has(id)).length : 0,
    handoffCites: references?.length, handoffValid: references?.filter((id) => allowed.has(id)).length,
    handoffHits: references && expected.root !== null ? expected.support.filter((id) => references.includes(id)).length : 0
  };
}

function bootstrap(clean, baselines) {
  const random = rng(4212203);
  const byGroup = new Map();
  for (const [index, row] of clean.entries()) {
    if (!byGroup.has(row.group)) byGroup.set(row.group, new Map());
    const families = byGroup.get(row.group);
    if (!families.has(row.family)) families.set(row.family, []);
    families.get(row.family).push(index);
  }
  const values = { top1: [], gain: [], accuracy: [], f1: [], falseVerification: [] };
  for (let run = 0; run < 500; run++) {
    const selected = [...byGroup.values()].flatMap((groups) => {
      const families = [...groups.values()];
      return families.flatMap(() => families[Math.floor(random() * families.length)]);
    });
    const rows = selected.map((index) => clean[index]);
    const computed = measureCore(rows);
    const labelled = rows.filter((r) => r.labelled).length;
    const best = Math.max(...baselines.map((data) => selected.reduce((total, index) => total + Number(data[index].rank === 1), 0) / labelled));
    if (labelled) values.gain.push(computed.top1.value - best);
    for (const key of ['top1', 'accuracy', 'f1', 'falseVerification']) {
      if (computed[key].value !== null) values[key].push(computed[key].value);
    }
  }
  return Object.fromEntries(Object.entries(values).map(([key, list]) => {
    const sorted = list.toSorted((a, b) => a - b);
    return [key, { low: sorted[Math.floor(sorted.length * 0.025)] ?? null, high: sorted[Math.ceil(sorted.length * 0.975) - 1] ?? null, repeats: sorted.length }];
  }));
}

const writeCsv = (rows) => rows.map((row) => row.map((cell) => '"' + String(cell ?? '').replaceAll('"', '""') + '"').join(',')).join('\n') + '\n';
const flat = (m) => Object.entries(m).filter(([, value]) => typeof value === 'object' && Object.hasOwn(value, 'numerator'));
const switches = ['graph', 'temporal', 'contradiction', 'reliability', 'deduplication', 'abstention', 'propagation'];
export function evaluate(split, destination, full) {
  const started = performance.now();
  verifyV2(split);
  const dataset = [...casesFor(split)];
  const random = rng(103337);
  const baselineMethods = {
    random: (item) => ({ ranked: shuffled(item.hypotheses, random), abstain: false }),
    ...Object.fromEntries(['temporal', 'keyword', 'weighted'].map((name) => [name, (item) => baselineRank(item, name)]))
  };
  const rows = (rank, opts) => dataset.map((entry) => scoreCase(entry, rank, opts));
  const observed = rows(rankHypotheses, { recovery: aggregateRecovery, handoff: buildHandoff });
  const predictions = Object.fromEntries(Object.entries(baselineMethods).map(([name, rank]) => [name, rows(rank)]));
  const strongest = Object.keys(predictions).sort((a, b) => count(predictions[b], (row) => row.rank === 1) - count(predictions[a], (row) => row.rank === 1))[0];
  const comparisons = { revised: summarize(observed), previous: summarize(rows(previous, { recovery: previousRecovery })),
    ...Object.fromEntries(Object.entries(predictions).map(([name, data]) => [name, summarize(data)])) };
  const variants = (entries, score) => Object.fromEntries(entries.map((name) => {
    const predictions = score(name);
    const identical = count(predictions, (row) => {
      const reference = clean.get(row.id);
      return row.top === reference.top && row.accepted === reference.accepted && row.recovered === reference.recovered;
    });
    const summary = summarize(predictions);
    return [name, { ...summary, risk: { area: summary.risk.area }, invariance: fraction(identical, predictions.length) }];
  }));
  const clean = new Map(observed.map((row) => [row.id, row]));
  const ablations = full ? variants(switches, (name) => rows((item) => rankHypotheses(item, { [name]: false }), { recovery: aggregateRecovery })) : {};
  const robustness = full ? variants(Object.keys(perturbations), (variant) => rows(rankHypotheses, { variant, recovery: aggregateRecovery })) : {};
  const examples = Object.fromEntries(Object.entries({
    success: observed.find((r) => r.rank === 1 && r.accepted && r.eligible),
    falseAccept: observed.find((r) => r.accepted && !cleanLabel(r)),
    missedCause: observed.find((r) => r.eligible && r.rank > 1),
    falseRecovery: observed.find((r) => r.verified && r.expectedRecovery !== 'pass'),
    missedRecovery: observed.find((r) => r.recovered !== r.expectedRecovery)
  }).map(([key, row]) => [key, row ?? null]));
  const result = { split, cases: dataset.length, families: new Set(dataset.map((e) => e.family)).size,
    evaluations: dataset.length * (Object.keys(comparisons).length + Object.keys(ablations).length + Object.keys(robustness).length),
    strongest, pairedGain: comparisons.revised.top1.value - comparisons[strongest].top1.value,
    intervals: full ? bootstrap(observed, Object.values(predictions)) : null, comparisons, ablations, robustness, examples,
    elapsedMs: Math.round(performance.now() - started) };
  mkdirSync(destination, { recursive: true });
  writeFileSync(join(destination, 'results.json'), JSON.stringify(result, null, 2) + '\n');
  writeFileSync(join(destination, 'metrics.csv'), writeCsv([['experiment', 'method', 'metric', 'numerator', 'denominator', 'value'],
    ...Object.entries({ comparisons, ablations, robustness }).flatMap(([experiment, values]) => Object.entries(values).flatMap(([method, m]) =>
      flat(m).map(([key, v]) => [experiment, method, key, v.numerator, v.denominator, v.value])))]));
  writeFileSync(join(destination, 'risk-coverage.csv'), writeCsv([['coverage', 'risk', 'accepted', 'threshold'], ...comparisons.revised.risk.points.map((p) => [p.coverage, p.risk, p.accepted, p.threshold])]));
  writeFileSync(join(destination, 'recovery-confusion.csv'), writeCsv([['actual/predicted', ...classes], ...classes.map((key) => [key, ...classes.map((c) => comparisons.revised.confusion[key][c])])]));
  console.table(Object.fromEntries(Object.entries(comparisons).map(([key, m]) => [key, { top1: percent(m.top1), top3: percent(m.top3), selective: percent(m.accuracy), coverage: percent(m.coverage), recoveryF1: percent(m.f1) }])));
  return result;
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/overnight/evaluate.js')) {
  const [split = 'development', destination = 'benchmark/overnight/results/' + split] = process.argv.slice(2);
  evaluate(split, resolve(destination), ['final', 'challenge'].includes(split));
}
