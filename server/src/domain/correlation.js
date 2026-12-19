import { comparableMetricPairs, isDegraded, observationIndex } from './observations.js';

function deploymentIndex(deployments) {
  const index = new Map();
  for (const entry of deployments) {
    const time = Date.parse(entry.observedAt);
    if (!Number.isFinite(time)) continue;
    const key = JSON.stringify([entry.service, entry.environment]);
    if (!index.has(key)) index.set(key, new Map());
    if (!index.get(key).has(time)) index.get(key).set(time, entry);
  }
  return new Map([...index].map(([key, entries]) => [key, [...entries].sort(([a], [b]) => a - b)]));
}

function priorDeployment(index, metric) {
  const entries = index.get(JSON.stringify([metric.service, metric.environment])) || [];
  const time = Date.parse(metric.observedAt);
  let lo = 0, hi = entries.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (entries[mid][0] < time) lo = mid + 1;
    else hi = mid;
  }
  const nearest = entries[lo - 1];
  return nearest && time - nearest[0] <= 3600000 ? nearest[1] : undefined;
}

export function correlate(item, { distinct = observationIndex(item.evidence).distinct, temporalOnly = false } = {}) {
  const findings = [];
  const metrics = distinct.filter((entry) => entry.type === 'metric');
  const deployments = deploymentIndex(distinct.filter((entry) => entry.type === 'deploy'));
  if (temporalOnly && deployments.size === 0) return findings;
  for (const metric of metrics) {
    const { name, value, baseline, unit, window } = metric.payload || {};
    if (!Number.isFinite(value) || !Number.isFinite(baseline) || !name || !unit || !window) { if (!temporalOnly) findings.push({ id: `limitation:${metric.id}`, type: 'limitation', evidenceIds: [metric.id], reason: 'Metric lacks supplied baseline, value, name, unit or window' }); continue; }
    if (!isDegraded(metric)) continue;
    const deploy = priorDeployment(deployments, metric);
    if (!temporalOnly) findings.push({ id: `metric:${metric.id}`, type: 'degradation', evidenceIds: [metric.id], reason: `${name} moved from baseline ${baseline} to ${value} ${unit} in ${window}` });
    if (deploy) findings.push({ id: `deploy:${deploy.id}:${metric.id}`, type: 'temporal-association', evidenceIds: [deploy.id, metric.id], reason: 'Deploy preceded degradation within one hour; temporal order is not causal proof' });
  }
  for (const [a, b] of temporalOnly ? [] : comparableMetricPairs(metrics)) {
    if (a.service !== b.service || a.environment !== b.environment || a.payload?.name !== b.payload?.name) continue;
    const evidenceIds = [a.id, b.id].sort();
    if (a.payload?.unit !== b.payload?.unit || a.payload?.window !== b.payload?.window || !Number.isFinite(Date.parse(a.observedAt)) || !Number.isFinite(Date.parse(b.observedAt))) findings.push({ id: `incompatible:${evidenceIds.join(':')}`, type: 'incompatible', evidenceIds, reason: 'Metric unit, window or timestamp differs' });
    else if (a.payload?.value !== b.payload?.value) findings.push({ id: `contradiction:${evidenceIds.join(':')}`, type: 'contradiction', evidenceIds, reason: 'Comparable metric observations disagree' });
  }
  return findings.sort((a, b) => a.id.localeCompare(b.id));
}
