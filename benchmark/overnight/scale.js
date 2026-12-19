import { performance } from 'node:perf_hooks';
import { cpus, platform, totalmem, release } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { evidenceGraph } from '../../server/src/domain/graph.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { buildHandoff } from '../../server/src/domain/handoff.js';
import { buildHandoff as preIndexHandoff } from './snapshot/perf-handoff.js';
import { evidenceGraph as preIndexGraph } from './snapshot/graph.js';

const legacyFindings = process.argv.includes('--before');
const stages = { ranking: rankHypotheses, graph: legacyFindings ? preIndexGraph : evidenceGraph,
  recovery: aggregateRecovery, handoff: legacyFindings ? preIndexHandoff : buildHandoff };
const base = Date.UTC(2026, 0, 1);
function input(n) {
  const evidence = Array.from({ length: n }, (_, i) => {
    const type = i % 10 === 0 ? 'trace' : i % 15 === 0 ? 'log' : 'metric';
    const observedAt = new Date(base + i * 2000).toISOString();
    return { id: 'S' + i, service: 'checkout', environment: 'scale', eventTime: observedAt, observedAt, type, source: 'exporter',
      provenance: 'bounded performance run', payload: type === 'metric' ? { name: 'errors', unit: '%', value: i % 31 === 0 ? 4 : 1, window: 'steady', baseline: 1 } :
        type === 'trace' ? { peerService: 'gateway', message: 'peer trace' } : { message: 'release regression' } };
  });
  const cases = Array.from({ length: 12 }, (_, index) => ({ id: 'H' + index, text: 'Possible release regression', service: 'checkout',
    category: index % 2 ? 'deployment' : 'external', supportingEvidenceIds: evidence.filter((e) => e.type === 'log').slice(0, 30).map((e) => e.id) }));
  return { title: 'Scaling case', service: 'checkout', environment: 'scale', evidence, hypotheses: cases,
    recovery: [{ id: 'R', metric: 'errors', unit: '%', threshold: 2, direction: 'below', service: 'checkout', environment: 'scale',
      baselineWindow: 'prior', beforeWindow: 'steady', afterWindow: 'later', evidenceIds: evidence.filter((e) => e.type === 'metric').map((e) => e.id) }] };
}
const percentile = (values, p) => values.toSorted((a, b) => a - b)[Math.ceil(p * values.length) - 1];
const rows = [];
for (const count of [10, 100, 500, 1000, 5000, 10000]) {
  const item = input(count);
  for (const [stage, run] of Object.entries(stages)) {
    const repeats = count >= 5000 ? 9 : 25;
    for (let i = 0; i < 3; i++) run(item);
    const times = [], heaps = [];
    for (let i = 0; i < repeats; i++) {
      globalThis.gc?.();
      const before = process.memoryUsage().heapUsed;
      const start = performance.now();
      const result = run(item);
      times.push(performance.now() - start);
      heaps.push(Math.max(0, process.memoryUsage().heapUsed - before));
      if (!result) throw new Error('Empty stage result');
    }
    rows.push({ count, stage, repeats, p50: percentile(times, 0.50), p95: percentile(times, 0.95), p99: percentile(times, 0.99),
      throughput: 1000 * repeats / times.reduce((a, b) => a + b, 0), heapP95: percentile(heaps, 0.95), rss: process.memoryUsage().rss });
  }
  console.log('Measured', count, 'observations');
}
const file = process.argv[2] || 'benchmark/overnight/results/performance.json';
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify({ hardware: { cpu: cpus()[0]?.model, logical: cpus().length, memory: totalmem(), platform: platform(), release: release(), node: process.version }, rows }, null, 2) + '\n');
writeFileSync(file.replace(/\.json$/, '.csv'), Object.keys(rows[0]).join(',') + '\n' + rows.map((row) => Object.values(row).join(',')).join('\n') + '\n');
