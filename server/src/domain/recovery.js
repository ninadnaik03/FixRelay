import { assessAlignedRecovery } from './aligned-recovery.js';

export function classifyRecovery(record, investigation, options = {}) {
  if (record.service !== investigation.service || record.environment !== investigation.environment) return { classification: 'inconclusive', reason: 'Service or environment differs from investigation' };
  if (record.windowBounds || record.fixTime || record.incidentTime) return assessAlignedRecovery(record, investigation, options);
  if (record.baselineWindow || record.samples) return assessWindows(record, investigation);
  if (record.after === undefined || !record.afterWindow) return { classification: 'inconclusive', reason: 'After measurement or window is missing' };
  if (record.beforeWindow === record.afterWindow) return { classification: 'inconclusive', reason: 'Before and after windows must differ' };
  if (!record.unit || !record.metric) return { classification: 'inconclusive', reason: 'Metric or unit is missing' };
  const passes = record.direction === 'below' ? record.after <= record.threshold : record.after >= record.threshold;
  return { classification: passes ? 'pass' : 'fail', reason: `${record.metric} after ${record.after} ${record.unit} ${passes ? 'meets' : 'misses'} ${record.direction} threshold ${record.threshold} ${record.unit}` };
}

function median(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function analyzeRecoveryWindows({ baseline = [], degraded = [], after = [], direction = 'below', threshold, minimum = 3 }) {
  const valid = (samples) => Array.isArray(samples) && samples.length >= minimum && samples.every(Number.isFinite);
  if (![baseline, degraded, after].every(valid) || !Number.isFinite(threshold)) return { classification: 'inconclusive', reason: `At least ${minimum} finite samples per window are required` };
  const b = median(baseline), d = median(degraded), p = median(after);
  const sign = direction === 'below' ? 1 : -1;
  const healthy = (value) => sign * (value - threshold) <= 0;
  const mad = (values, center) => median(values.map((value) => Math.abs(value - center)));
  const spread = { baseline: mad(baseline, b), degraded: mad(degraded, d), after: mad(after, p) };
  const counts = { baseline: baseline.length, degraded: degraded.length, after: after.length };
  const statistics = { medians: { baseline: b, degraded: d, after: p }, mad: spread, counts };
  if (!healthy(b) || healthy(d) || Math.abs(d - b) <= 2 * Math.max(spread.baseline, spread.degraded)) return { classification: 'inconclusive', reason: 'Baseline and degraded windows do not establish a clear regression', ...statistics };
  const passing = after.filter(healthy).length;
  const baselineTolerance = Math.max(2 * spread.baseline, Math.abs(d - b) / 4);
  const afterBound = p + sign * 2 * spread.after;
  const tail = median(after.slice(-Math.ceil(after.length / 2)));
  const nearBaseline = (value) => sign * (value - b) <= baselineTolerance;
  if (passing === after.length && healthy(afterBound) && nearBaseline(afterBound) && nearBaseline(tail)) return { classification: 'pass', reason: 'Stable post-fix observations meet the threshold and approach baseline', ...statistics };
  const improved = sign * (d - p) > Math.max(spread.degraded, spread.after);
  if (passing || improved) return { classification: 'partial', reason: 'Improvement or mixed post-fix samples without stable recovery', ...statistics };
  return { classification: 'fail', reason: 'Post-fix window remains degraded', ...statistics };
}

function assessWindows(record, investigation) {
  const windows = [record.baselineWindow, record.beforeWindow, record.afterWindow];
  const inconclusive = (reason, evidenceIds = []) => ({ classification: 'inconclusive', reason, evidenceIds, method: 'three-window' });
  if (windows.some((window) => !window) || new Set(windows).size !== 3) return inconclusive('Three distinct window labels are required');
  if (record.service !== investigation.service || record.environment !== investigation.environment) return inconclusive('Service or environment differs from investigation');
  const ids = new Set(record.evidenceIds || []);
  const series = windows.map(() => new Map());
  for (const entry of investigation.evidence || []) {
    const window = windows.indexOf(entry.payload?.window);
    const time = Date.parse(entry.observedAt);
    if (!ids.has(entry.id) || window < 0 || entry.type !== 'metric' || entry.service !== record.service || entry.environment !== record.environment ||
        entry.payload.name !== record.metric || entry.payload.unit !== record.unit || !Number.isFinite(time) || !Number.isFinite(entry.payload.value)) continue;
    const slot = series[window];
    const previous = slot.get(time);
    if (previous && previous.value !== entry.payload.value) return inconclusive('Conflicting samples at the same time', [previous.id, entry.id]);
    if (!previous) slot.set(time, { value: entry.payload.value, id: entry.id });
  }
  const ordered = series.map((entries) => [...entries].sort(([a], [b]) => a - b));
  const evidenceIds = ordered.flatMap((entries) => entries.map(([, sample]) => sample.id));
  if (ordered.some((entries) => !entries.length) || ordered[0].at(-1)[0] >= ordered[1][0][0] || ordered[1].at(-1)[0] >= ordered[2][0][0]) {
    return inconclusive('Missing, overlapping or out-of-order observation windows', evidenceIds);
  }
  const [baseline, degraded, after] = ordered.map((entries) => entries.map(([, sample]) => sample.value));
  return { ...analyzeRecoveryWindows({ baseline, degraded, after, threshold: record.threshold, direction: record.direction, minimum: 5 }), evidenceIds, method: 'three-window' };
}

export function aggregateRecovery(investigation, options = {}) {
  const records = investigation.recovery || [];
  if (!records.length) return { classification: 'inconclusive', reason: 'No recovery assessments', evidenceIds: [], metrics: [], verified: false };
  const evidence = investigation.evidence || [];
  const metrics = records.map((record) => {
    if (record.windowBounds || record.fixTime || record.incidentTime) return { metric: record.metric, ...assessAlignedRecovery(record, investigation, options) };
    if (record.baselineWindow || record.samples) return { metric: record.metric, ...assessWindows(record, investigation) };
    const linked = evidence.filter((entry) => (record.evidenceIds || []).includes(entry.id));
    const match = (entry, window, value) => entry.type === 'metric' && entry.service === record.service && entry.environment === record.environment && entry.payload?.name === record.metric && entry.payload?.unit === record.unit && entry.payload?.window === window && entry.payload?.value === value && Number.isFinite(Date.parse(entry.observedAt));
    const before = linked.filter((entry) => match(entry, record.beforeWindow, record.before));
    const after = linked.filter((entry) => match(entry, record.afterWindow, record.after));
    const sameWindow = record.beforeWindow === record.afterWindow;
    const conflicting = linked.some((entry) => entry.type === 'metric' && entry.payload?.name === record.metric && entry.payload?.unit === record.unit && entry.payload?.window === record.afterWindow && entry.payload?.value !== record.after);
    const complete = record.service === investigation.service && record.environment === investigation.environment && !sameWindow && before.length > 0 && after.length > 0 && !conflicting && Date.parse(before[0].observedAt) < Date.parse(after[0].observedAt);
    const assessment = complete ? classifyRecovery(record, investigation) : null;
    return { metric: record.metric, method: 'legacy-threshold', classification: assessment?.classification || 'inconclusive', evidenceIds: linked.map((entry) => entry.id).sort(), reason: assessment?.reason || (conflicting ? 'Contradictory post-fix evidence' : 'Missing or incomparable before/after evidence and windows') };
  });
  const classes = new Set(metrics.map((entry) => entry.classification));
  let classification = 'pass';
  if (classes.has('inconclusive')) classification = 'inconclusive';
  else if (classes.has('partial') || (classes.has('pass') && classes.has('fail'))) classification = 'partial';
  else if (classes.has('fail')) classification = 'fail';
  const verified = classification === 'pass' && metrics.every((entry) => ['three-window', 'clock-aligned', 'clock-aligned-sparse'].includes(entry.method));
  const reasons = { pass: verified ? 'All required metrics show stable recovery' : 'Legacy threshold pass without statistical verification', fail: 'Required metrics remain degraded', partial: 'Required metrics show mixed or unstable recovery', inconclusive: 'Recovery evidence is incomplete or contradictory' };
  return { classification, verified, reason: reasons[classification], evidenceIds: [...new Set(metrics.flatMap((entry) => entry.evidenceIds))].sort(), metrics };
}
