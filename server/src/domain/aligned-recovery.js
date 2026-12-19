import { eventTime } from './event-time.js';

const LIMIT = 300000;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

function summary(values) {
  const center = median(values);
  return { center, mad: median(values.map((v) => Math.abs(v - center))) };
}

function windowsOf(record, incident, fix) {
  const names = [record.baselineWindow, record.beforeWindow, record.afterWindow];
  if (new Set(names).size !== 3 || names.some((name) => !name)) return null;
  const windows = names.map((name) => (record.windowBounds?.[name] || []).map((value) => Date.parse(value)));
  if (windows.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b) || a >= b)) return null;
  if (windows[0][1] >= incident || windows[1][0] < incident || windows[1][1] >= fix || windows[2][0] <= fix) return null;
  return names.map((name, index) => ({ name, bounds: windows[index], samples: new Map() }));
}

export function assessAlignedRecovery(record, investigation, { sparse = false, adaptive = false } = {}) {
  const method = sparse ? 'clock-aligned-sparse' : 'clock-aligned';
  const reject = (reason, evidenceIds = []) => ({ classification: 'inconclusive', method, reason, evidenceIds });
  if (record.service !== investigation.service || record.environment !== investigation.environment) return reject('Metric scope differs from the investigation');
  const incident = Date.parse(record.incidentTime), fix = Date.parse(record.fixTime);
  if (!Number.isFinite(incident) || !Number.isFinite(fix) || incident >= fix) return reject('Valid incident and fix times are required');
  const windows = windowsOf(record, incident, fix);
  if (!windows) return reject('Configured windows cross an incident or fix boundary');
  const tolerance = Math.min(LIMIT, Math.max(0, record.toleranceMs ?? (adaptive ? LIMIT : sparse ? 240000 : 120000)));
  const ids = new Set(record.evidenceIds || []);
  const identities = new Map();
  let excluded = 0;
  for (const e of investigation.evidence || []) {
    const payload = e.payload;
    if (!ids.has(e.id) || e.type !== 'metric' || e.service !== record.service || e.environment !== record.environment ||
      payload?.name !== record.metric || payload.unit !== record.unit || !Number.isFinite(payload.value)) continue;
    const phase = windows.findIndex((window) => window.name === payload.window);
    const { time, earliest, latest, ingested } = eventTime(e);
    if (phase < 0 || !Number.isFinite(time)) { excluded++; continue; }
    const { bounds, samples } = windows[phase];
    const phaseSafe = phase === 0 ? latest < incident : phase === 1 ? earliest >= incident && latest < fix : earliest > fix;
    if (!phaseSafe || earliest < bounds[0] - tolerance || latest > bounds[1] + tolerance ||
      (Number.isFinite(ingested) && earliest > ingested + tolerance)) { excluded++; continue; }
    const key = e.observationKey || time;
    const identity = identities.get(key);
    if (sparse && identity && identity.phase !== phase) return reject('One observation identity appears in multiple recovery phases', [identity.id, e.id]);
    identities.set(key, { phase, id: e.id });
    const prior = samples.get(key);
    if (prior && prior.value !== payload.value) return reject('Conflicting readings for one observation identity', [prior.id, e.id]);
    if (!prior) samples.set(key, { id: e.id, value: payload.value, time, earliest, latest });
  }
  const series = windows.map(({ samples }) => [...samples.values()].sort((a, b) => a.time - b.time));
  const references = series.flatMap((samples) => samples.map((sample) => sample.id));
  const evidenceIds = [...new Set(references)];
  const counts = series.map((samples) => new Set(samples.map(({ time }) => time)).size);
  const minima = sparse ? [3, 3, 4] : [5, 5, 5];
  const sparseFallback = adaptive && sparse && counts.every((count) => count >= 2);
  if (!sparseFallback && counts.some((n, index) => n < minima[index])) return reject(sparse ?
    'Insufficient independent observations: need three baseline, three degraded and four post-fix readings' :
    'Fewer than five time-distinct observations in a window', evidenceIds);
  for (const samples of series) {
    const atTime = new Map();
    for (const sample of samples) {
      const prior = atTime.get(sample.time);
      if (prior && prior.value !== sample.value) return reject('Conflicting readings at the same corrected time', [prior.id, sample.id]);
      atTime.set(sample.time, sample);
    }
  }
  const sign = record.direction === 'above' ? -1 : 1;
  const values = series.map((samples) => [...new Map(samples.map(({ time, value }) => [time, value])).values()].map((value) => sign * value));
  const [baseline, degraded, post] = values.map(summary);
  const threshold = sign * record.threshold;
  const healthy = (value) => value <= threshold;
  const separation = degraded.center - baseline.center;
  const context = { method, evidenceIds, excluded, counts: { baseline: values[0].length, degraded: values[1].length, after: values[2].length },
    medians: { baseline: sign * baseline.center, degraded: sign * degraded.center, after: sign * post.center },
    mad: { baseline: baseline.mad, degraded: degraded.mad, after: post.mad } };
  const result = (classification, reason) => ({ classification, reason, ...context });
  if (!healthy(baseline.center) || healthy(degraded.center) || separation <= 2 * Math.max(baseline.mad, degraded.mad)) {
    return result('inconclusive', 'Healthy baseline and degraded window are insufficiently separated');
  }
  const [from, to] = windows[2].bounds;
  const samples = series[2];
  const span = samples.at(-1).earliest - samples[0].latest;
  const midpoint = from + (to - from) * (sparse ? 0.46 : 0.55);
  const tail = samples.filter(({ earliest }) => earliest >= midpoint);
  const tailCount = sparse ? new Set(tail.map(({ time }) => time)).size : tail.length;
  const separated = Math.max(...values[0]) <= threshold && Math.min(...values[1]) > threshold;
  const observedFailure = () => {
    if (!sparseFallback || !separated || tailCount < 2) return null;
    const lateFailures = new Set(tail.filter(({ value }) => !healthy(sign * value)).map(({ time }) => time));
    if (lateFailures.size < 2) return null;
    const earlyHealthy = samples.some(({ value, latest }) => latest < midpoint && healthy(sign * value));
    if (earlyHealthy) return result('partial', 'Two late measurements confirm relapse after an observed improvement');
    if (values[2].every((value) => !healthy(value)) && median(tail.map(({ value }) => sign * value)) >= degraded.center - 2 * degraded.mad)
      return result('fail', 'Repeated late observations remain degraded despite sparse coverage');
    return null;
  };
  if (counts.some((n, index) => n < minima[index]) || span < (to - from) * 0.4 || tailCount < 2) {
    return observedFailure() || result('inconclusive', 'Post-fix evidence does not cover a sustained interval');
  }
  if (sparse) {
    const duration = to - from;
    const early = samples.some(({ latest }) => latest <= from + duration * 0.44);
    const late = samples.some(({ earliest }) => earliest >= from + duration * 0.72);
    const gap = samples.some((point, index) => index > 0 && point.latest - samples[index - 1].earliest > duration * 0.65);
    if (!early || !late || gap) return observedFailure() || result('inconclusive', 'Sparse post-fix samples leave an important interval unobserved');
    if ((counts[0] < 5 || counts[1] < 5) && !separated) {
      return result('inconclusive', 'Sparse baseline and degradation readings do not consistently straddle the threshold');
    }
  }
  const bound = post.center + 2 * post.mad;
  const near = (value) => value <= baseline.center + Math.max(3 * baseline.mad, separation * 0.32);
  const passing = values[2].filter(healthy).length;
  if (passing === values[2].length && healthy(bound) && near(bound) && tail.every(({ value }) => healthy(sign * value)) &&
    near(median(tail.map(({ value }) => sign * value)))) {
    return result('pass', 'Aligned post-fix measurements meet the threshold through the sustained interval');
  }
  if (passing || degraded.center - post.center > Math.max(degraded.mad, post.mad)) {
    return result('partial', 'Post-fix evidence shows improvement without sustained recovery');
  }
  return result('fail', 'Aligned post-fix evidence remains degraded');
}
