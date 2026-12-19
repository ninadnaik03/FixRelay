const W = 850;
const palette = ['#156878', '#993642', '#6951a2'];
const escape = (value) => String(value).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const text = (x, y, value, attrs = '') => '<text x="' + x + '" y="' + y + '" ' + attrs + '>' + escape(value) + '</text>';
const line = (x1, y1, x2, y2, stroke = '#dce4ec') => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + stroke + '"/>';
const point = (x, y, fill) => '<circle cx="' + x + '" cy="' + y + '" r="5" fill="' + fill + '" stroke="#fff" stroke-width="1"/>';
const path = (coordinates, color) => '<polyline points="' + coordinates.map((pair) => pair.join(',')).join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2.5"/>';
const rect = (x, y, w, h, fill) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
const pct = (value) => (value * 100).toFixed(0) + '%';

function canvas(title, note, height, body) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + height +
    '" role="img" aria-label="' + escape(title) + '"><title>' + escape(title) + '</title><desc>' + escape(note) +
    '</desc><style>text{font:15px system-ui,sans-serif;fill:#233849}.title{font-size:25px;font-weight:700}.subtitle{font-size:14px;fill:#455c6f}.white{fill:#fff;font-weight:700}</style>' +
    rect(0, 0, W, height, '#fff') + text(34, 39, title, 'class="title"') + text(34, 66, note, 'class="subtitle"') + body + '</svg>\n';
}

function grid(xTicks, yTicks, xLabel, yLabel) {
  const x = (fraction) => 112 + fraction * 675;
  const y = (fraction) => 402 - fraction * 296;
  const body = [
    ...xTicks.map(([value, label]) => line(x(value), y(0), x(value), y(1)) + text(x(value), 427, label, 'text-anchor="middle"')),
    ...yTicks.map(([value, label]) => line(x(0), y(value), x(1), y(value)) + text(97, y(value) + 5, label, 'text-anchor="end"')),
    line(x(0), y(0), x(1), y(0), '#64798a'), line(x(0), y(0), x(0), y(1), '#64798a'),
    text(449, 460, xLabel, 'text-anchor="middle"'), text(26, 254, yLabel, 'text-anchor="middle" transform="rotate(-90 26 254)"')
  ].join('');
  return { x, y, body };
}

function confusionFigure(title, note, matrix) {
  const rows = Object.entries(matrix);
  const headers = Object.keys(rows[0][1]);
  const width = Math.min(133, 620 / headers.length);
  const left = 190, top = 139;
  const max = Math.max(1, ...rows.flatMap(([, values]) => Object.values(values)));
  const body = text(left + headers.length * width / 2, 100, 'Predicted', 'text-anchor="middle"') +
    headers.map((label, i) => text(left + (i + 0.5) * width, 126, label, 'text-anchor="middle"')).join('') +
    rows.map(([key, values], i) => text(left - 12, top + 34 + i * 55, key, 'text-anchor="end"') +
      Object.values(values).map((count, j) => {
        const fraction = Math.sqrt(count / max);
        const shade = count ? 'hsl(192, 55%, ' + (93 - 62 * fraction) + '%)' : '#f1f5f9';
        const x = left + j * width, y = top + i * 55;
        return rect(x, y, width - 3, 52, shade) + text(x + width / 2, y + 33, count, 'text-anchor="middle"' + (fraction > 0.67 ? ' class="white"' : ''));
      }).join('')).join('');
  return canvas(title, note + ' · Rows show expected class', top + rows.length * 55 + 22, body);
}

function changesFigure(title, note, variants) {
  const keys = ['top1', 'coverage', 'recoveryF1'];
  const names = ['Top-1', 'Coverage', 'Recovery macro-F1'];
  const rows = Object.entries(variants);
  const limit = Math.max(0.05, Math.ceil(Math.max(...rows.flatMap(([, row]) => keys.map((key) => Math.abs(row.deltas[key] ?? 0)))) * 20) / 20);
  const x = (value) => 470 + value / limit * 255;
  const y = (index) => 147 + index * 56;
  const height = y(rows.length) + 54;
  const axis = [ -limit, -limit / 2, 0, limit / 2, limit ].map((value) =>
    line(x(value), 112, x(value), y(rows.length) - 14, value === 0 ? '#64798a' : '#dce4ec') +
    text(x(value), y(rows.length) + 10, (100 * value).toFixed(1), 'text-anchor="middle"')).join('');
  const labels = names.map((name, i) => point(235 + i * 153, 94, palette[i]) + text(246 + i * 153, 99, name)).join('');
  const marks = rows.map(([key, entry], index) => text(201, y(index) + 5, key.replaceAll('-', ' '), 'text-anchor="end"') +
    keys.map((series, j) => entry.deltas[series] === null ? '' : point(x(entry.deltas[series]), y(index) + (j - 1) * 13, palette[j])).join('')).join('');
  return canvas(title, note, height, axis + labels + marks + text(470, height - 15, 'Change from clean run (percentage points)', 'text-anchor="middle"'));
}

export function figures(summary) {
  const note = 'Synthetic ' + summary.split + ' split · ' + summary.cases + ' scenarios';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((value) => [value, pct(value)]);
  const risk = grid(ticks, ticks, 'Coverage', 'Risk among answered cases');
  const curve = summary.riskCoverage.filter((p) => p.risk !== null).map((p) => [risk.x(p.coverage), risk.y(p.risk)]);
  const { coverage, risk: operating } = summary.operatingPoint;
  const sorted = [...summary.latency.elapsed].sort((a, b) => a - b);
  const lowPower = Math.floor(Math.log10(Math.max(sorted[0], 0.000001)));
  const highPower = Math.max(lowPower + 1, Math.ceil(Math.log10(sorted.at(-1))));
  const transform = (ms) => (Math.log10(Math.max(ms, 10 ** lowPower)) - lowPower) / (highPower - lowPower);
  const timingTicks = Array.from({ length: highPower - lowPower + 1 }, (_, i) => [transform(10 ** (lowPower + i)), (10 ** (lowPower + i)).toString()]);
  const latency = grid(timingTicks, ticks, 'Ranking latency (milliseconds, log scale)', 'Cumulative share');
  const latencyCurve = sorted.map((ms, i) => [latency.x(transform(ms)), latency.y((i + 1) / sorted.length)]);
  const p95x = latency.x(transform(summary.latency.p95));
  return {
    'risk-coverage': canvas('Selective prediction risk and coverage', note, 482,
      risk.body + path(curve, palette[0]) + (operating === null ? '' : point(risk.x(coverage), risk.y(operating), palette[1])) +
      point(563, 90, palette[1]) + text(575, 95, 'Operating point')),
    latency: canvas('Ranking latency distribution', note + ' · ' + sorted.length + ' warm calls', 482,
      latency.body + path(latencyCurve, palette[0]) + line(p95x, latency.y(0), p95x, latency.y(1), palette[1]) +
      text(663, 93, 'p95 ' + summary.latency.p95.toFixed(3) + ' ms')),
    ablations: changesFigure('Component ablations', note, summary.ablations),
    robustness: changesFigure('Robustness under evidence perturbations', note, summary.robustness),
    'recovery-confusion': confusionFigure('Recovery classification confusion matrix', note, summary.results.fixrelay.confusion),
    'root-confusion': confusionFigure('Root cause confusion matrix', note, summary.rootConfusion)
  };
}
