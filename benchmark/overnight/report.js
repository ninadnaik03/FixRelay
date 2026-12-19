import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = new URL('./results/', import.meta.url);
const load = (file) => JSON.parse(readFileSync(new URL(file, out), 'utf8').replace(/^\uFEFF/, ''));
const results = { final: load('final/results.json'), challenge: load('challenge/results.json') };
const perf = load('performance.json');
const challenge = results.challenge;
const final = results.final;
const value = (m) => m?.value;
const fixed = (number, digits = 2) => number == null ? '—' : number.toFixed(digits);
const pct = (number) => number == null ? '—' : fixed(number * 100) + '%';
const colors = ['#176977', '#A03147', '#6553A4', '#896313'];
const graphic = new URL('figures/', out);
mkdirSync(graphic, { recursive: true });
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = (x, y, text, extra = '') => '<text x="' + x + '" y="' + y + '" ' + extra + '>' + esc(text) + '</text>';
const segment = (x1, y1, x2, y2, color = '#dbe4ec') => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + color + '"/>';
const rect = (x, y, width, height, color) => '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height + '" fill="' + color + '"/>';
const dot = (x, y, color, radius = 4) => '<circle cx="' + x + '" cy="' + y + '" r="' + radius + '" fill="' + color + '"/>';
const write = (filename, content) => writeFileSync(new URL(filename, out), content);
function svg(file, title, description, height, body) {
  const header = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 ' + height + '" role="img"><title>' + esc(title) + '</title><desc>' + esc(description) +
    '</desc><style>text{font:14px system-ui,sans-serif;fill:#24394c}.title{font-size:24px;font-weight:700}.subtitle{fill:#4c6478}.inverse{fill:white;font-weight:700}</style>';
  writeFileSync(new URL(file + '.svg', graphic), header + rect(0, 0, 860, height, '#fff') + label(30, 38, title, 'class="title"') +
    label(30, 64, description, 'class="subtitle"') + body + '</svg>\n');
}
function xy(file, title, description, xName, yName, series, axes = {}) {
  const x0 = 102, x1 = 795, y0 = 405, y1 = 123;
  const xLimit = axes.x || [0, 1];
  const yLimit = axes.y || [0, 1];
  const projection = (v, [low, high], log) => log ? (Math.log10(v) - Math.log10(low)) / (Math.log10(high) - Math.log10(low)) : (v - low) / (high - low);
  const x = (v) => x0 + (x1 - x0) * projection(v, xLimit, axes.logX);
  const y = (v) => y0 - (y0 - y1) * projection(v, yLimit, axes.logY);
  const defaultTicks = [0, 0.25, 0.5, 0.75, 1].map((v) => [v, Math.round(v * 100) + '%']);
  const xTicks = axes.xTicks || defaultTicks, yTicks = axes.yTicks || defaultTicks;
  let contents = xTicks.map(([v, name]) => segment(x(v), y0, x(v), y1) + label(x(v), 428, name, 'text-anchor="middle"')).join('');
  contents += yTicks.map(([v, name]) => segment(x0, y(v), x1, y(v)) + label(92, y(v) + 5, name, 'text-anchor="end"')).join('');
  contents += label(447, 461, xName, 'text-anchor="middle"') + label(28, 266, yName, 'text-anchor="middle" transform="rotate(-90 28 266)"');
  for (const [idx, { name, points, markers = true }] of series.entries()) {
    const color = colors[idx];
    contents += dot(115 + idx * 171, 93, color) + label(125 + idx * 171, 98, name);
    const coordinates = points.map(([xValue, yValue]) => [x(xValue).toFixed(2), y(yValue).toFixed(2)]);
    contents += '<polyline points="' + coordinates.map((point) => point.join(',')).join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2.6"/>';
    if (markers) contents += coordinates.map(([a, b]) => dot(a, b, color)).join('');
  }
  svg(file, title, description, 488, contents);
}
function bars(file, title, description, values, limit, axisTitle, format) {
  const left = 205, width = 560, bottom = 120 + values.length * 37;
  const x = (v) => left + width * (v - limit[0]) / (limit[1] - limit[0]);
  const tick = (v) => segment(x(v), 91, x(v), bottom, v === 0 ? '#72899a' : '#dbe4ec') + label(x(v), bottom + 19, format(v), 'text-anchor="middle"');
  let contents = [0, 0.25, 0.5, 0.75, 1].map((p) => tick(limit[0] + p * (limit[1] - limit[0]))).join('');
  for (const [index, [name, value]] of values.entries()) {
    const y = 100 + index * 37;
    contents += label(left - 12, y + 15, name, 'text-anchor="end"');
    contents += rect(Math.min(x(0), x(value)), y, Math.max(1, Math.abs(x(value) - x(0))), 21, value < 0 ? colors[1] : colors[0]);
    contents += label(x(value) + (value < 0 ? -7 : 8), y + 15, format(value), value < 0 ? 'text-anchor="end"' : '');
  }
  svg(file, title, description, bottom + 57, contents + label(485, bottom + 44, axisTitle, 'text-anchor="middle"'));
}
const groups = ['final', 'challenge'];
const series = (selector) => groups.map((key) => ({ name: key === 'final' ? 'Primary final' : 'Challenge', points: selector(results[key]) }));
xy('risk-coverage', 'Selective prediction risk', 'Synthetic v2 · heuristic score ordering with grouped ties', 'Coverage', 'Error among answered cases',
  series((result) => result.comparisons.revised.risk.points.filter((p) => p.risk !== null).map((p) => [p.coverage, p.risk])).map((entry) => ({ ...entry, markers: false })));
xy('missingness', 'Recovery under missing observations', 'Synthetic v2 · unchanged ground truth under random removal', 'Observations removed', 'Recovery macro-F1',
  series((result) => [[0, value(result.comparisons.revised.f1)], ...[10, 25, 50].map((v) => [v, value(result.robustness['missing-' + v].f1)])]),
  { x: [0, 50], xTicks: [0, 10, 25, 50].map((v) => [v, v + '%']) });
xy('timestamp-jitter', 'Recovery under event timestamp jitter', 'Synthetic v2 · uniform jitter around each recorded event time', 'Jitter bound (seconds)', 'Recovery macro-F1',
  series((result) => [[0, value(result.comparisons.revised.f1)], ...[30, 120, 420].map((v) => [v, value(result.robustness['jitter-' + v + 's'].f1)])]),
  { x: [0, 420], xTicks: [0, 30, 120, 240, 420].map((v) => [v, String(v)]) });
const pretty = { revised: 'Revised FixRelay', previous: 'Previous FixRelay', weighted: 'Evidence weighted', temporal: 'Temporal proximity', keyword: 'Keyword relevance', random: 'Random ranking' };
bars('challenge-baselines', 'Root cause ranking on challenge', 'Synthetic v2 · 900 of 1,000 cases contain the true candidate',
  Object.entries(challenge.comparisons).map(([name, m]) => [pretty[name], value(m.top1)]).sort((a, b) => b[1] - a[1]), [0, 1], 'Top-1 accuracy', pct);
bars('challenge-ablation', 'Ablations on challenge', 'Change in selective accuracy from the revised engine',
  Object.entries(challenge.ablations).map(([name, m]) => [name, value(m.accuracy) - value(challenge.comparisons.revised.accuracy)]), [-0.08, 0.08],
  'Change (percentage points)', (v) => fixed(100 * v, 1));
const stageNames = ['ranking', 'graph', 'recovery', 'handoff'];
const scaleTicks = [10, 100, 1000, 10000].map((v) => [v, v.toLocaleString('en-US')]);
const performanceSeries = (field, multiplier = 1) => stageNames.map((stage) => ({ name: stage,
  points: perf.rows.filter((row) => row.stage === stage).map((row) => [row.count, row[field] * multiplier]) }));
xy('latency-scaling', 'Latency by observation volume', 'Windows · Intel Core i3-1215U · warm in-process stage p95', 'Observations (log scale)', 'Latency (ms, log scale)',
  performanceSeries('p95'), { logX: true, logY: true, x: [10, 10000], y: [0.01, 1000], xTicks: scaleTicks, yTicks: [0.01, 0.1, 1, 10, 100, 1000].map((v) => [v, String(v)]) });
xy('memory-scaling', 'Heap growth by observation volume', 'Allocation proxy from post-call minus pre-call V8 heap use, p95', 'Observations (log scale)', 'Heap delta (MiB, log scale)',
  performanceSeries('heapP95', 1 / 1048576), { logX: true, logY: true, x: [10, 10000], y: [0.01, 100], xTicks: scaleTicks, yTicks: [0.01, 0.1, 1, 10, 100].map((v) => [v, String(v)]) });

const matrix = challenge.comparisons.revised.confusion;
const classes = Object.keys(matrix);
const largest = Math.max(...Object.values(matrix).flatMap(Object.values));
const heat = classes.map((actual, i) => label(177, 167 + i * 58, actual, 'text-anchor="end"') +
  classes.map((prediction, j) => {
    const value = matrix[actual][prediction], x = 195 + j * 135, y = 134 + i * 58;
    return rect(x, y, 130, 53, value ? 'hsl(192 53% ' + (90 - Math.sqrt(value / largest) * 61) + '%)' : '#eef3f7') +
      label(x + 65, y + 32, value, 'text-anchor="middle"' + (value / largest > 0.4 ? ' class="inverse"' : ''));
  }).join('')).join('');
svg('recovery-confusion', 'Recovery confusion matrix', 'Synthetic challenge · rows expected, columns predicted', 388,
  classes.map((key, i) => label(260 + i * 135, 122, key, 'text-anchor="middle"')).join('') + heat);

const m = challenge.comparisons.revised;
const finals = final.comparisons.revised;
const robust = challenge.robustness;
const targets = [
  ['Challenge Top-1', 0.80, m.top1], ['Challenge Top-3', 0.92, m.top3], ['Selective accuracy', 0.95, m.accuracy],
  ['Selective coverage', 0.75, m.coverage], ['Recovery macro-F1 at ±120 s', 0.80, robust['jitter-120s'].f1],
  ['Recovery macro-F1 at 25% missing', 0.80, robust['missing-25'].f1], ['False recovery verification', 0.02, m.falseVerification, true],
  ['Duplicate invariance, 1×', 1, robust['duplicate-1x'].invariance], ['Duplicate invariance, 3×', 1, robust['duplicate-3x'].invariance],
  ['Evidence ordering invariance', 1, robust['evidence-order'].invariance], ['Top-1 gain over strongest baseline', 0.10, { value: challenge.pairedGain }]
];
const md = ['# Measured v2 results', '', '## Challenge targets', '',
  '| Metric | Target | Observed | Numerator / denominator | Met |', '| --- | ---: | ---: | ---: | :---: |',
  ...targets.map(([name, threshold, m, upper]) => {
    const display = name.startsWith('Top-1 gain') ? (number) => fixed(number * 100) + ' pp' : pct;
    return '| ' + [name, (upper ? '≤' : '≥') + ' ' + display(threshold), display(m.value),
    m.denominator ? fixed(m.numerator, Number.isInteger(m.numerator) ? 0 : 3) + ' / ' + m.denominator : '—',
    (upper ? m.value <= threshold : m.value >= threshold) ? 'Yes' : 'No'].join(' | ') + ' |';
  }), '',
  '## Diagnosis comparison', '', '| Method | Final Top-1 | Challenge Top-1 | Challenge Top-3 | Challenge MRR |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...Object.keys(challenge.comparisons).map((name) => '| ' + [pretty[name], pct(value(final.comparisons[name].top1)), pct(value(challenge.comparisons[name].top1)),
    pct(value(challenge.comparisons[name].top3)), fixed(value(challenge.comparisons[name].mrr), 3)].join(' | ') + ' |'),
  '', '## Diagnostic attribution and selective errors', '', '| Metric | Final | Challenge |', '| --- | ---: | ---: |',
  ...['mrr', 'macroTop1', 'abstention', 'censoredAbstention', 'absentAbstention', 'precision', 'recall', 'handoffValidity', 'handoffCompleteness', 'f1'].map((key) =>
    '| ' + [key, pct(value(finals[key])), pct(value(m[key]))].join(' | ') + ' |'),
  '| Risk coverage area | ' + fixed(finals.risk.area, 4) + ' | ' + fixed(m.risk.area, 4) + ' |',
  '', '## Robustness', '', '| Perturbation | Final Top-1 | Final recovery F1 | Challenge Top-1 | Challenge selective accuracy | Challenge recovery F1 |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
  ...Object.keys(robust).map((name) => '| ' + [name, pct(value(final.robustness[name].top1)), fixed(value(final.robustness[name].f1), 3),
    pct(value(robust[name].top1)), pct(value(robust[name].accuracy)), fixed(value(robust[name].f1), 3)].join(' | ') + ' |'),
  '', '## Component ablations', '', '| Removed | Final Top-1 | Challenge Top-1 | Challenge selective accuracy | Challenge coverage |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...Object.entries(challenge.ablations).map(([name, m]) => '| ' + [name, pct(value(final.ablations[name].top1)), pct(value(m.top1)),
    pct(value(m.accuracy)), pct(value(m.coverage))].join(' | ') + ' |'), ''];
write('tables.md', md.join('\n'));
write('target-matrix.csv', 'metric,target,achieved,numerator,denominator,met\n' + targets.map(([name, threshold, m, upper]) =>
  [name.replace(',', ''), threshold, m.value, m.numerator ?? '', m.denominator ?? '', upper ? m.value <= threshold : m.value >= threshold].join(',')).join('\n') + '\n');
