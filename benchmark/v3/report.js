import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generate } from './generate.js';
import { families } from './families.js';
import { verify } from './integrity.js';

const folder = new URL('./results/', import.meta.url);
const figures = new URL('figures/', folder);
mkdirSync(figures, { recursive: true });
const read = (name) => JSON.parse(readFileSync(new URL(name + '.json', folder), 'utf8'));
const write = (path, body) => writeFileSync(new URL(path, folder), body);
const final = read('final/results'), challenge = read('challenge/results');
const perf = read('scale-revised');
const before = read('scale-pr4');
const freeze = verify();
const value = (m) => m.value;
const pct = (x) => (x * 100).toFixed(1) + '%';
const dec = (x) => x.toFixed(3);
const esc = (v) => String(v).replace(/[&<>"]/g, (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[s]);
const colors = ['#086378', '#a83c4f', '#6752a4', '#825e17'];
const label = (x, y, s, extra = '') => '<text x="' + x + '" y="' + y + '" ' + extra + '>' + esc(s) + '</text>';
const line = (x1, y1, x2, y2, color = '#dce5ee') => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + color + '"/>';
const rectangle = (x, y, w, h, color) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + color + '"/>';
const dot = (x, y, color) => '<circle cx="' + x + '" cy="' + y + '" r="4.5" fill="' + color + '"/>';
function svg(file, title, description, height, body) {
  const content = '<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 860 ' + height + '"><title>' + esc(title) + '</title><desc>' +
    esc(description) + '</desc><style>text{font:15px system-ui,sans-serif;fill:#203548}.title{font-size:24px;font-weight:700}.sub{fill:#4d6579;font-size:14px}.inverse{fill:white;font-weight:700}</style>' +
    rectangle(0, 0, 860, height, '#fff') + label(32, 37, title, 'class="title"') + label(32, 65, description, 'class="sub"') + body + '</svg>\n';
  writeFileSync(new URL(file + '.svg', figures), content);
}
const pctTicks = [0, 0.25, 0.5, 0.75, 1].map((v) => [v, Math.round(v * 100) + '%']);
function plot(file, title, desc, xLabel, yLabel, series, options = {}) {
  const [ymin, ymax] = options.yBounds || [0, 1];
  const [xmin, xmax] = options.xBounds || [0, 1];
  const project = (v, low, high, log) => (log ? Math.log10(v / low) / Math.log10(high / low) : (v - low) / (high - low));
  const x = (value) => 105 + project(value, xmin, xmax, options.logX) * 681;
  const y = (value) => 421 - project(value, ymin, ymax, options.logY) * 283;
  const xTicks = options.xTicks || pctTicks, yTicks = options.yTicks || pctTicks;
  let body = xTicks.map(([v, name]) => line(x(v), 138, x(v), 421) + label(x(v), 443, name, 'text-anchor="middle"')).join('');
  body += yTicks.map(([v, name]) => line(105, y(v), 786, y(v)) + label(93, y(v) + 5, name, 'text-anchor="end"')).join('');
  body += label(445, 478, xLabel, 'text-anchor="middle"') + label(30, 272, yLabel, 'text-anchor="middle" transform="rotate(-90 30 272)"');
  series.forEach(({ name, points, marks = true }, i) => {
    const color = colors[i % colors.length];
    const lx = 110 + (i % 2) * 300, ly = 89 + Math.floor(i / 2) * 24;
    body += dot(lx, ly, color) + label(lx + 13, ly + 5, name);
    const units = points.map(([a, b]) => [x(a).toFixed(2), y(b).toFixed(2)]);
    body += '<polyline fill="none" stroke="' + color + '" stroke-width="2.5" points="' + units.map((point) => point.join(',')).join(' ') + '"/>';
    if (marks) body += units.map(([a, b]) => dot(a, b, color)).join('');
  });
  svg(file, title, desc, 496, body);
}
function bars(file, title, desc, values, max, display) {
  const left = 207, height = 133 + values.length * 35;
  const x = (v) => v / max * 532;
  let body = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
    line(left + x(max * ratio), 89, left + x(max * ratio), height - 33) +
    label(left + x(max * ratio), height - 13, display(max * ratio), 'text-anchor="middle"')).join('');
  for (const [index, [name, score]] of values.entries()) {
    const y = 94 + index * 35;
    body += label(left - 15, y + 15, name, 'text-anchor="end"') + rectangle(left, y, x(score), 22, index ? colors[0] : colors[1]) +
      label(left + x(score) + 7, y + 16, display(score));
  }
  svg(file, title, desc, height, body);
}

const c = challenge.comparisons.revised;
const f = final.comparisons.revised;
const robust = challenge.robustness;
const challengeMetrics = [
  ['Top-1', 0.85, c.top1], ['Top-3', 0.95, c.top3], ['MRR', 0.90, c.mrr],
  ['Selective accuracy', 0.95, c.selective], ['Coverage', 0.75, c.coverage],
  ['Missing cause abstention recall', 0.90, c.absentRecall], ['Attribution precision', 0.95, c.attributionPrecision],
  ['Attribution recall', 0.85, c.attributionRecall], ['Recovery F1 at 25% missing', 0.85, robust['missing-25'].recovery.f1],
  ['Recovery F1 at 50% missing', 0.65, robust['missing-50'].recovery.f1], ['Recovery F1 at ±420 s', 0.85, robust['jitter-420'].recovery.f1],
  ['False recovery verification', 0.01, c.recovery.falseVerification, true],
  ['Expected calibration error', 0.05, { value: challenge.calibration[challenge.calibration.preferred].ece, den: challenge.scenarios }, true],
  ['Duplicate invariance', 1, robust.duplicate.invariance], ['Order invariance', 1, robust['evidence-order'].invariance],
  ['Handoff citation validity', 1, challenge.handoffValidity]
];
const isMet = (metric, limit, lower) => lower ? metric.value <= limit : metric.value >= limit;
const entries = challengeMetrics.map(([label, limit, metric, lower]) => [label, lower ? '<=' : '>=', limit, metric.value,
  metric.num ?? '', metric.den ?? '', isMet(metric, limit, lower)]);
write('target-matrix.csv', ['metric,bound,target,achieved,numerator,denominator,met', ...entries.map((row) => row.join(','))].join('\n') + '\n');
write('targets.md', ['# Synthetic challenge target matrix', '', '| Metric | Target | Achieved | Numerator / denominator | Met |',
  '| --- | ---: | ---: | ---: | :---: |',
  ...challengeMetrics.map(([name, threshold, metric, lower]) => '| ' + [name, (lower ? '≤' : '≥') + dec(threshold),
    dec(metric.value), metric.num == null ? '— / ' + metric.den : Number(metric.num.toFixed(3)) + ' / ' + metric.den,
    isMet(metric, threshold, lower) ? 'Yes' : 'No'].join(' | ') + ' |'), ''].join('\n'));
write('app-summary.json', JSON.stringify({
  total: Object.values(freeze.splits).reduce((sum, split) => sum + split.total, 0), families: 1000, finalCases: final.scenarios, challengeCases: challenge.scenarios,
  top1: c.top1, selective: c.selective, coverage: c.coverage, absentRecall: c.absentRecall,
  priorAbsentRecall: challenge.comparisons.pr4.absentRecall, missingRecovery: robust['missing-25'].recovery.f1, calibrationEce: challenge.calibration[challenge.calibration.preferred].ece
}, null, 2) + '\n');

const titles = { revised: 'Open-set FixRelay', pr4: 'PR #4 FixRelay', random: 'Random', temporal: 'Temporal', keyword: 'Keyword', weighted: 'Evidence weighted' };
bars('baselines', 'Challenge root-cause ranking', 'Synthetic benchmark v3 · 8,259 incidents include a true candidate',
  Object.entries(challenge.comparisons).map(([method, m]) => [titles[method], value(m.top1)]), 1, pct);
bars('open-set', 'Rejecting omitted causes', 'Share correctly withheld · paired runs on each split',
  [['Final v3', value(f.absentRecall)], ['Final PR #4', value(final.comparisons.pr4.absentRecall)],
    ['Challenge v3', value(c.absentRecall)], ['Challenge PR #4', value(challenge.comparisons.pr4.absentRecall)]], 1, pct);
bars('distribution', 'Synthetic incident distribution', 'Primary categories across 50,000 variations · exactly 50 cases per family',
  Object.keys(freeze.splits.final.categories).map((name) => [name, Object.values(freeze.splits).reduce((sum, m) => sum + (m.categories[name] || 0), 0)]),
  7000, (v) => v.toLocaleString('en-US'));
plot('risk-coverage', 'Challenge risk and coverage', 'Grouped ties · error among selected predictions', 'Coverage', 'Risk', [
  { name: 'Raw heuristic', points: challenge.risk.heuristic.points.map((p) => [p.coverage, p.risk]), marks: false },
  { name: 'Selected isotonic mapping', points: challenge.risk.calibrated.points.map((p) => [p.coverage, p.risk]), marks: false }
]);
plot('reliability', 'Confidence reliability under shift', 'Equal-width probability bins · empty bins omitted', 'Mean predicted correctness', 'Observed correctness', [
  { name: 'Ideal calibration', points: [[0, 0], [1, 1]], marks: false },
  { name: 'Primary final isotonic', points: final.calibration.isotonic.bins.filter((b) => b.n).map((b) => [b.predicted, b.actual]) },
  { name: 'Challenge isotonic', points: challenge.calibration.isotonic.bins.filter((b) => b.n).map((b) => [b.predicted, b.actual]) },
  { name: 'Challenge logistic', points: challenge.calibration.logistic.bins.filter((b) => b.n).map((b) => [b.predicted, b.actual]) }
]);
plot('missingness', 'Recovery under missing telemetry', 'Challenge robustness panel · 400 incidents · same observation masks', 'IID observations removed', 'Recovery macro-F1', [
  { name: 'Sparse verification', points: [10, 25, 50].map((p) => [p, robust['missing-' + p].recovery.f1.value]) },
  { name: 'Strict PR #4 verification', points: [10, 25, 50].map((p) => [p, robust['missing-' + p].previousRecovery.f1.value]) }
], { xBounds: [0, 50], xTicks: [0, 10, 25, 50].map((p) => [p, p + '%']) });
plot('jitter', 'Recovery under event-time jitter', 'Challenge robustness panel · 400 incidents', 'Uniform jitter bound (seconds)', 'Recovery macro-F1', [
  { name: 'Sparse verification', points: [120, 420, 720].map((p) => [p, robust['jitter-' + p].recovery.f1.value]) },
  { name: 'Strict PR #4 verification', points: [120, 420, 720].map((p) => [p, robust['jitter-' + p].previousRecovery.f1.value]) }
], { xBounds: [0, 720], xTicks: [0, 120, 420, 720].map((p) => [p, String(p)]) });
plot('acquisition', 'Acquisition budget versus correct diagnoses', 'Challenge panel · counts include only accepted correct diagnoses', 'Additional measurements', 'Correct fractions', Object.entries(challenge.acquisition)
  .map(([name, entries]) => ({ name, points: Object.entries(entries).map(([budget, result]) => [Number(budget), result.correct / result.cases]) })),
{ xBounds: [0, 5], xTicks: [0, 1, 2, 3, 5].map((b) => [b, String(b)]) });
bars('ablation', 'Selective accuracy after component removal', 'Challenge panel · statistics reflect each policy’s own coverage',
  [['Complete policy', value(robust['evidence-order'].selective)], ...Object.entries(challenge.ablations).map(([k, m]) => ['Without ' + k, value(m.selective)])], 1, pct);

const matrix = c.recovery.confusion;
const classes = Object.keys(matrix);
const max = Math.max(...Object.values(matrix).flatMap((row) => Object.values(row)));
svg('recovery-confusion', 'Challenge recovery confusion matrix', '10,000 synthetic cases · rows expected, columns observed', 389,
  classes.map((name, j) => label(250 + j * 138, 116, name, 'text-anchor="middle"')).join('') +
  classes.map((actual, i) => label(173, 165 + i * 60, actual, 'text-anchor="end"') + classes.map((prediction, j) => {
    const count = matrix[actual][prediction];
    const shade = 'hsl(192 52% ' + (94 - Math.sqrt(count / max) * 62) + '%)';
    return rectangle(183 + j * 138, 130 + 60 * i, 134, 56, shade) +
      label(250 + j * 138, 166 + i * 60, count, 'text-anchor="middle"' + (count / max > 0.4 ? ' class="inverse"' : ''));
  }).join('')).join(''));

const scales = [100, 1000, 5000, 10000];
const logTicks = [0.01, 0.1, 1, 10, 100, 1000].map((x) => [x, String(x)]);
plot('latency', 'Warm ranking and handoff latency by size', 'Isolated before and after process sweeps on the same hardware', 'Evidence observations (log scale)', 'p95 milliseconds (log scale)',
  [before, perf].flatMap((source) => ['ranking', 'handoff'].map((stage) => ({
    name: source.mode + ' ' + stage, points: source.rows.filter((row) => row.stage === stage).map((row) => [row.count, row.p95])
  }))), { logX: true, logY: true, xBounds: [100, 10000], yBounds: [0.01, 1000],
    xTicks: scales.map((n) => [n, n.toLocaleString('en-US')]), yTicks: logTicks });

const registry = new Map([...families()].map((f) => [f.id, f]));
const examples = Object.fromEntries(Object.entries(challenge.examples).map(([key, identity]) => {
  if (!identity) return [key, null];
  const index = Number(identity.id.slice(1));
  const example = generate(registry.get(Math.floor(index / 50)), index % 50);
  return [key, { observed: example.item.evidence.filter((e) => e.payload.mode === 'local').map(({ id, type, source, service, payload }) =>
    ({ id, type, source, service, payload })), labels: example.label, result: identity }];
}));
write('examples.json', JSON.stringify(examples, null, 2) + '\n');

const flattened = [
  ...Object.entries(challenge.robustness).map(([name, r]) => ['robustness', name, '', r.cases, value(r.top1), value(r.selective), value(r.coverage), value(r.recovery.f1), value(r.recovery.availability)]),
  ...Object.entries(challenge.ablations).map(([name, r]) => ['ablation', name, '', r.cases, value(r.top1), value(r.selective), value(r.coverage), '', '']),
  ...Object.entries(challenge.acquisition).flatMap(([name, budgets]) => Object.entries(budgets).map(([budget, r]) =>
    ['acquisition', name, budget, r.cases, value(r.top1), value(r.selective), value(r.coverage), '', '', r.correct, r.costPerCorrect.value]))
];
write('experiments.csv', ['type,method,budget,cases,top1,selective_accuracy,coverage,recovery_f1,recovery_availability,correct,cost_per_correct',
  ...flattened.map((row) => row.join(','))].join('\n') + '\n');
console.log('Wrote v3 target matrix, app summary, figures and representative cases.');
