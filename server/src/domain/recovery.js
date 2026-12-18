export function classifyRecovery(record, investigation) {
  if (record.service !== investigation.service || record.environment !== investigation.environment) return { classification: 'inconclusive', reason: 'Service or environment differs from investigation' };
  if (record.after === undefined || !record.afterWindow) return { classification: 'inconclusive', reason: 'After measurement or window is missing' };
  if (record.beforeWindow === record.afterWindow) return { classification: 'inconclusive', reason: 'Before and after windows must differ' };
  if (!record.unit || !record.metric) return { classification: 'inconclusive', reason: 'Metric or unit is missing' };
  const passes = record.direction === 'below' ? record.after <= record.threshold : record.after >= record.threshold;
  return { classification: passes ? 'pass' : 'fail', reason: `${record.metric} after ${record.after} ${record.unit} ${passes ? 'meets' : 'misses'} ${record.direction} threshold ${record.threshold} ${record.unit}` };
}

export function aggregateRecovery(investigation) {
  const records = investigation.recovery || [];
  if (!records.length) return { classification: 'inconclusive', reason: 'No recovery assessments', evidenceIds: [], metrics: [] };
  const evidence = investigation.evidence || [];
  const metrics = records.map((record) => {
    const linked = evidence.filter((entry) => (record.evidenceIds || []).includes(entry.id));
    const match = (entry, window, value) => entry.type === 'metric' && entry.service === record.service && entry.environment === record.environment && entry.payload?.name === record.metric && entry.payload?.unit === record.unit && entry.payload?.window === window && entry.payload?.value === value && Number.isFinite(Date.parse(entry.observedAt));
    const before = linked.filter((entry) => match(entry, record.beforeWindow, record.before));
    const after = linked.filter((entry) => match(entry, record.afterWindow, record.after));
    const sameWindow = record.beforeWindow === record.afterWindow;
    const conflicting = linked.some((entry) => entry.type === 'metric' && entry.payload?.name === record.metric && entry.payload?.unit === record.unit && entry.payload?.window === record.afterWindow && entry.payload?.value !== record.after);
    const complete = record.service === investigation.service && record.environment === investigation.environment && !sameWindow && before.length > 0 && after.length > 0 && !conflicting && Date.parse(before[0].observedAt) < Date.parse(after[0].observedAt);
    return { metric: record.metric, classification: complete ? classifyRecovery(record, investigation).classification : 'inconclusive', evidenceIds: linked.map((entry) => entry.id).sort(), reason: complete ? classifyRecovery(record, investigation).reason : conflicting ? 'Contradictory post-fix evidence' : 'Missing or incomparable before/after evidence and windows' };
  });
  const classification = metrics.some((entry) => entry.classification === 'inconclusive') ? 'inconclusive' : metrics.some((entry) => entry.classification === 'fail') ? 'fail' : 'pass';
  return { classification, reason: classification === 'pass' ? 'All required comparable metrics pass' : classification === 'fail' ? 'At least one required comparable metric fails' : 'Recovery evidence is incomplete or contradictory', evidenceIds: [...new Set(metrics.flatMap((entry) => entry.evidenceIds))].sort(), metrics };
}
