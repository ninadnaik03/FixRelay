const metric = (id, name, value, baseline, observedAt, window = '10m') => ({ id, type: 'metric', service: 'checkout', environment: 'staging', observedAt, provenance: 'synthetic fixture', payload: { name, value, baseline, unit: '%', window } });
const deploy = { id: 'D1', type: 'deploy', service: 'checkout', environment: 'staging', observedAt: '2026-01-01T10:00:00Z', provenance: 'synthetic fixture', payload: { release: 'r1' } };
const m1 = metric('M1', 'errors', 8, 1, '2026-01-01T10:10:00Z');
const base = { service: 'checkout', environment: 'staging', synthetic: true, recovery: [] };
const hypothesis = (id, text, support = [], contradict = []) => ({ id, text, service: 'checkout', environment: 'staging', supportingEvidenceIds: support, contradictingEvidenceIds: contradict });

export const fixtures = [
  { id: 'deployment-degradation', expected: { top: 'H1' }, item: { ...base, title: 'Deploy then errors', evidence: [deploy, m1], hypotheses: [hypothesis('H1', 'Deploy regression', ['D1', 'M1'])] } },
  { id: 'database-bottleneck', expected: { top: 'H1' }, item: { ...base, title: 'Database bottleneck', evidence: [metric('M1', 'db_wait', 9, 2, '2026-01-01T10:10:00Z')], hypotheses: [hypothesis('H1', 'Database saturation', ['M1'])] } },
  { id: 'misleading-temporal', expected: { abstain: true }, item: { ...base, title: 'Coincidental deployment', evidence: [deploy, m1], hypotheses: [hypothesis('H1', 'Deploy regression')] } },
  { id: 'conflicting-telemetry', expected: { contradiction: true, abstain: true }, item: { ...base, title: 'Conflicting metrics', evidence: [m1, metric('M2', 'errors', 4, 1, '2026-01-01T10:10:00Z')], hypotheses: [hypothesis('H1', 'Metric signal', ['M1'], ['M2'])] } },
  { id: 'multiple-plausible', expected: { abstain: true }, item: { ...base, title: 'Two plausible causes', evidence: [m1], hypotheses: [hypothesis('H1', 'Cause A', ['M1']), hypothesis('H2', 'Cause B', ['M1'])] } },
  { id: 'insufficient-evidence', expected: { abstain: true }, item: { ...base, title: 'Missing baseline', evidence: [metric('M1', 'errors', 8, undefined, '2026-01-01T10:10:00Z')], hypotheses: [hypothesis('H1', 'Unknown')] } },
  { id: 'failed-recovery', expected: { recovery: 'fail' }, item: { ...base, title: 'Recovery failed', evidence: [metric('B1', 'errors', 8, 1, '2026-01-01T10:00:00Z', 'before'), metric('A1', 'errors', 5, 1, '2026-01-01T11:00:00Z', 'after')], hypotheses: [], recovery: [{ id: 'R1', service: 'checkout', environment: 'staging', metric: 'errors', unit: '%', before: 8, after: 5, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after', evidenceIds: ['B1', 'A1'] }] } },
  { id: 'incomplete-recovery', expected: { recovery: 'inconclusive' }, item: { ...base, title: 'Recovery incomplete', evidence: [metric('B1', 'errors', 8, 1, '2026-01-01T10:00:00Z', 'before')], hypotheses: [], recovery: [{ id: 'R1', service: 'checkout', environment: 'staging', metric: 'errors', unit: '%', before: 8, after: 1, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after', evidenceIds: ['B1'] }] } }
];
