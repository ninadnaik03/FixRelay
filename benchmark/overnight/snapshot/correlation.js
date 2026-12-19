import { isDegraded, observationIndex } from './observations.js';

export function correlate(item) {
  const findings = [];
  const { distinct } = observationIndex(item.evidence);
  const metrics = distinct.filter((entry) => entry.type === 'metric');
  const deployments = distinct.filter((entry) => entry.type === 'deploy');
  for (const metric of metrics) {
    const { name, value, baseline, unit, window } = metric.payload || {};
    if (!Number.isFinite(value) || !Number.isFinite(baseline) || !name || !unit || !window) { findings.push({ id: `limitation:${metric.id}`, type: 'limitation', evidenceIds: [metric.id], reason: 'Metric lacks supplied baseline, value, name, unit or window' }); continue; }
    if (!isDegraded(metric)) continue;
    const deploy = deployments.filter((entry) => entry.service === metric.service && entry.environment === metric.environment && Date.parse(entry.observedAt) < Date.parse(metric.observedAt) && Date.parse(metric.observedAt) - Date.parse(entry.observedAt) <= 3600000).sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
    findings.push({ id: `metric:${metric.id}`, type: 'degradation', evidenceIds: [metric.id], reason: `${name} moved from baseline ${baseline} to ${value} ${unit} in ${window}` });
    if (deploy) findings.push({ id: `deploy:${deploy.id}:${metric.id}`, type: 'temporal-association', evidenceIds: [deploy.id, metric.id], reason: 'Deploy preceded degradation within one hour; temporal order is not causal proof' });
  }
  for (let i = 0; i < metrics.length; i++) for (let j = i + 1; j < metrics.length; j++) {
    const a = metrics[i], b = metrics[j];
    if (a.service !== b.service || a.environment !== b.environment || a.payload?.name !== b.payload?.name) continue;
    if (Date.parse(a.observedAt) !== Date.parse(b.observedAt)) continue;
    const evidenceIds = [a.id, b.id].sort();
    if (a.payload?.unit !== b.payload?.unit || a.payload?.window !== b.payload?.window || !Number.isFinite(Date.parse(a.observedAt)) || !Number.isFinite(Date.parse(b.observedAt))) findings.push({ id: `incompatible:${evidenceIds.join(':')}`, type: 'incompatible', evidenceIds, reason: 'Metric unit, window or timestamp differs' });
    else if (a.payload?.value !== b.payload?.value) findings.push({ id: `contradiction:${evidenceIds.join(':')}`, type: 'contradiction', evidenceIds, reason: 'Comparable metric observations disagree' });
  }
  return findings.sort((a, b) => a.id.localeCompare(b.id));
}
