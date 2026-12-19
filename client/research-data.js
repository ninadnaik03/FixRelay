import { readFileSync } from 'node:fs';

const base = new URL('../benchmark/v4/', import.meta.url);
const read = (file) => readFileSync(new URL(file, base), 'utf8');
const json = (file) => JSON.parse(read(file));
const ratio = (value, den) => ({ value, den });
const labels = { random: 'Random', temporal: 'Temporal proximity', keyword: 'Keyword relevance', weighted: 'Evidence weighting',
  scoped: 'Scoped signal count', learned: 'Learned ranker', pr5: 'PR #5 FixRelay', revised: 'FixRelay v4' };

export function researchSummary() {
  const manifest = json('manifest.json'), app = json('results/app-summary.json');
  const challenge = json('results/challenge/results.json'), final = json('results/final/results.json');
  const out = challenge.comparisons.revised, prior = challenge.comparisons.pr5;
  const calibration = challenge.calibration[challenge.calibration.preferred];
  const scale = json('results/scale-revised.json'), oldScale = json('results/scale-pr5.json');
  const api = json('results/api-revised.json').rows.filter((r) => r.stage === 'http-intelligence');
  const scaleAt = (stage) => scale.rows.find((r) => r.n === scale.rows.at(-1).n && stage === r.stage);
  const stress = json('results/stress-sensitivity.json');
  const external = json('results/external.json');
  const r = (name) => challenge.robustness[name];
  const metrics = {
    'Top-1': out.top1, 'Top-3': out.top3, MRR: out.mrr, 'Selective accuracy': out.selective, Coverage: out.coverage,
    'Omitted-cause rejection': out.absentRecall, 'Attribution precision': out.attributionPrecision, 'Attribution recall': out.attributionRecall,
    'Recovery F1 at 25% missing': r('missing-25').recovery.f1, 'Recovery F1 at 50% missing': r('missing-50').recovery.f1,
    'Recovery F1 at ±420 s': r('jitter-420').recovery.f1, 'False recovery verification': out.recovery.falseVerification,
    'ECE (selected logistic)': ratio(calibration.ece, challenge.scenarios), 'Duplicate invariance': r('duplicate').invariance,
    'Order invariance': r('order').invariance,
  };
  const [, ...targets] = read('results/targets.csv').trim().split(/\r?\n/);
  const matrix = targets.map((line) => {
    const [label, threshold, comparison, numerator, denominator, measured, met] = line.slice(1, -1).split('","');
    const result = metrics[label];
    if (!result || result.value !== Number(measured) || result.den !== Number(denominator) ||
      (numerator !== '' && result.num !== Number(numerator)) || (comparison === '≤' ? result.value <= Number(threshold) : result.value >= Number(threshold)) !== (met === 'true')) {
      throw new Error('Benchmark display and frozen target matrix disagree on ' + label);
    }
    return { label, threshold: Number(threshold), comparison, ...result, met: met === 'true' };
  });
  const splits = Object.entries(manifest.splits).map(([name, value]) => ({ name, incidents: value.total, families: value.families.length }));
  const totals = splits.reduce((sum, s) => ({ incidents: sum.incidents + s.incidents, families: sum.families + s.families }), { incidents: 0, families: 0 });
  if (app.total !== totals.incidents || app.families !== totals.families || app.finalCount !== final.scenarios || app.challengeCount !== challenge.scenarios ||
    app.top1.value !== out.top1.value || app.selective.value !== out.selective.value || app.coverage.value !== out.coverage.value ||
    app.omitted.value !== out.absentRecall.value || app.robustRecovery.value !== r('missing-25').recovery.f1.value) throw new Error('Stale benchmark summary');
  const extra = [
    { label: 'Known-cause rejection', ...out.knownRejection },
    { label: 'Known-cause rejection including censored cases', ...out.allListedRejection },
    { label: 'Brier score', ...ratio(calibration.brier, challenge.scenarios) },
    { label: 'Recovery macro-F1', ...out.recovery.f1 },
    { label: 'Handoff citation validity', value: null, unmeasured: true },
    { label: 'Ranking p95', value: scaleAt('ranking').p95, unit: 'ms', workload: scaleAt('ranking').n },
    { label: 'Graph construction p95', value: scaleAt('graph').p95, unit: 'ms', workload: scaleAt('graph').n },
    { label: 'HTTP intelligence p95', value: api.at(-1).p95, unit: 'ms', workload: api.at(-1).n },
    { label: 'Graph heap growth p95', value: scaleAt('graph').heapP95 / 1048576, unit: 'MiB', workload: scaleAt('graph').n },
    { label: 'Top-1 difference versus PR #5', value: (out.top1.value - prior.top1.value) * 100, unit: 'pp', interval: challenge.intervals.gainPr5 },
    { label: 'Top-1 difference versus learned baseline', value: (out.top1.value - challenge.comparisons.learned.top1.value) * 100, unit: 'pp', interval: challenge.intervals.gainStrongest },
  ];
  const model = (key, row) => ({ key, label: labels[key], top1: row.top1, top3: row.top3, omitted: row.absentRecall });
  return { totals, splits, final: final.scenarios, challenge: challenge.scenarios, panel: challenge.panel, matrix, extra,
    methods: Object.entries(challenge.comparisons).map(([key, row]) => model(key, row)),
    heldOut: [{ label: 'Final', top1: final.comparisons.revised.top1, selective: final.comparisons.revised.selective },
      { label: 'Challenge', top1: out.top1, selective: out.selective }],
    risk: Object.entries(challenge.risk.calibrated.byCoverage).map(([requested, row]) => ({ requested: Number(requested), coverage: row.coverage, accuracy: 1 - row.risk, accepted: row.accepted })),
    recovery: [10, 25, 50].map((percent) => ({ percent, current: r('missing-' + percent).recovery.f1.value, prior: r('missing-' + percent).pr5Recovery.f1.value })),
    jitter: [60, 180, 420, 660].map((seconds) => ({ seconds, current: stress.records['jitter-' + seconds].recovery.f1.value, prior: stress.records['jitter-' + seconds].pr5Recovery.f1.value })),
    jitterPanel: stress.count, latency: [oldScale, scale].map(({ mode, rows }) => ({ mode, rows: rows.filter((row) => ['ranking', 'graph'].includes(row.stage)).map(({ n, stage, p95 }) => ({ n, stage, p95 })) })),
    external: { eligible: external.eligible, accepted: external.revisedCoverage.num }, intervals: challenge.intervals };
}
