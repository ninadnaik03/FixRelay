export function classifyRecovery(record, investigation) {
  if (record.service !== investigation.service || record.environment !== investigation.environment) return { classification: 'inconclusive', reason: 'Service or environment differs from investigation' };
  if (record.after === undefined || !record.afterWindow) return { classification: 'inconclusive', reason: 'After measurement or window is missing' };
  if (record.beforeWindow === record.afterWindow) return { classification: 'inconclusive', reason: 'Before and after windows must differ' };
  if (!record.unit || !record.metric) return { classification: 'inconclusive', reason: 'Metric or unit is missing' };
  const passes = record.direction === 'below' ? record.after <= record.threshold : record.after >= record.threshold;
  return { classification: passes ? 'pass' : 'fail', reason: `${record.metric} after ${record.after} ${record.unit} ${passes ? 'meets' : 'misses'} ${record.direction} threshold ${record.threshold} ${record.unit}` };
}
