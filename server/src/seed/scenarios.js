import { Investigation } from '../models/Investigation.js';

const at = '2026-12-18T10:00:00.000Z';
function evidence(id, type, value, source = 'synthetic scenario') {
  return { id, type, source, service: 'checkout', environment: 'staging', observedAt: at, provenance: 'FixRelay synthetic scenario', payload: value };
}

export const scenarios = [
  {
    title: 'SYNTHETIC · Checkout latency recovered after rollback', service: 'checkout', environment: 'staging', synthetic: true,
    summary: 'Demonstrates a measured recovery pass after a simulated rollback.',
    evidence: [evidence('S1-M1', 'metric', { name: 'p95_latency', value: 780, unit: 'ms', window: 'before' }), evidence('S1-L1', 'log', { message: 'checkout timeout threshold exceeded' }), evidence('S1-D1', 'deploy', { action: 'rollback', release: 'r42' })],
    recovery: [{ id: 'S1-R1', service: 'checkout', environment: 'staging', metric: 'p95_latency', unit: 'ms', before: 780, after: 210, threshold: 300, direction: 'below', beforeWindow: 'before', afterWindow: 'after', classification: 'pass', reason: 'p95_latency after 210 ms meets below threshold 300 ms' }]
  },
  {
    title: 'SYNTHETIC · Conflicting checkout error metrics', service: 'checkout', environment: 'staging', synthetic: true,
    summary: 'Two sources disagree for the same metric and window; recovery fails.',
    evidence: [evidence('S2-M1', 'metric', { name: 'error_rate', value: 3, unit: '%', window: 'after' }, 'synthetic A'), evidence('S2-M2', 'metric', { name: 'error_rate', value: 8, unit: '%', window: 'after' }, 'synthetic B')],
    recovery: [{ id: 'S2-R1', service: 'checkout', environment: 'staging', metric: 'error_rate', unit: '%', before: 9, after: 8, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after', classification: 'fail', reason: 'error_rate after 8 % misses below threshold 2 %' }]
  },
  {
    title: 'SYNTHETIC · Recovery evidence incomplete', service: 'checkout', environment: 'staging', synthetic: true,
    summary: 'After measurement is absent, so recovery is inconclusive.',
    evidence: [evidence('S3-N1', 'note', { message: 'awaiting post-deploy telemetry' })],
    recovery: [{ id: 'S3-R1', service: 'checkout', environment: 'staging', metric: 'error_rate', unit: '%', before: 5, threshold: 2, direction: 'below', beforeWindow: 'before', classification: 'inconclusive', reason: 'After measurement or window is missing' }]
  }
];

export async function seedScenarios() {
  for (const scenario of scenarios) await Investigation.updateOne({ title: scenario.title, synthetic: true }, { $set: scenario }, { upsert: true });
  return scenarios.length;
}
