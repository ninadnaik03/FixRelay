import { performance } from 'node:perf_hooks';
import { cpus, totalmem, platform, release } from 'node:os';
import { writeFileSync } from 'node:fs';
import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { openDiagnosis } from '../../server/src/domain/open-set.js';
import { evidenceGraph } from '../../server/src/domain/graph.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { buildHandoff } from '../../server/src/domain/handoff.js';

const scope = { service: 'checkout', environment: 'scale' };
const clock = (s) => new Date(Date.UTC(2026, 1, 1, 10) + s * 1000).toISOString();

function fixture(count) {
  const observed = Array.from({ length: count - 27 }, (_, index) => {
    const service = index % 3 ? 'checkout' : 'ledger';
    const type = index % 7 === 0 ? 'trace' : index % 11 === 0 ? 'log' : 'metric';
    const timestamp = clock(500 + index * 2);
    const payload = type === 'trace' ? { peerService: 'ledger', status: 'error', mode: 'path' } :
      type === 'log' ? { message: 'storage resource exhaustion', incidentSignal: 'infrastructure', mode: 'local', status: 'error', trust: 'primary', independenceKey: 'exporter-' + index % 5 } :
        { name: 'latency', window: 'onset', unit: 'ms', baseline: 100, value: 110 + index % 17 };
    return { ...scope, service, id: 'E' + index, type, observedAt: timestamp, eventTime: timestamp, provenance: 'local scale', source: 'exporter-' + index % 5, payload };
  });
  const metric = ['baseline', 'degraded', 'post'].flatMap((window, phase) => Array.from({ length: 9 }, (_, i) => {
    const timestamp = clock([-3400, 600, 2400][phase] + i * 245 / (phase === 1 ? 2 : 1));
    return { ...scope, id: 'M' + phase + '-' + i, type: 'metric', source: 'recovery monitor', provenance: 'local scale',
      observedAt: timestamp, eventTime: timestamp, payload: { name: 'errors', unit: '%', value: phase === 1 ? 5 : 1.1, window, channel: 'recovery' } };
  }));
  return { ...scope, title: 'Scale test', synthetic: true, evidence: [...observed, ...metric], deployments: [],
    hypotheses: Array.from({ length: 12 }, (_, i) => ({ id: 'H' + i, service: i % 2 ? 'ledger' : 'checkout', text: 'Possibility ' + i,
      category: ['deployment', 'external', 'capacity', 'infrastructure', 'configuration'][i % 5], supportingEvidenceIds: [], contradictingEvidenceIds: [] })),
    recovery: [{ ...scope, id: 'R', metric: 'errors', unit: '%', threshold: 2, direction: 'below', baselineWindow: 'baseline', beforeWindow: 'degraded',
      afterWindow: 'post', incidentTime: clock(0), fixTime: clock(2000),
      windowBounds: { baseline: [clock(-3700), clock(-850)], degraded: [clock(430), clock(1740)], post: [clock(2250), clock(4530)] },
      evidenceIds: metric.map((e) => e.id) }] };
}

const mode = process.argv[2] === 'pr4' ? 'pr4' : 'revised';
const stage = mode === 'pr4' ? {
  ranking: rankHypotheses, graph: evidenceGraph, recovery: aggregateRecovery, handoff: buildHandoff
} : {
  ranking: openDiagnosis, graph: evidenceGraph, recovery: (item) => aggregateRecovery(item, { sparse: true }),
  handoff: (item) => buildHandoff(item, { ranking: openDiagnosis(item), recovery: aggregateRecovery(item, { sparse: true }) })
};
const p = (values, k) => values.toSorted((a, b) => a - b)[Math.ceil(values.length * k) - 1];
const rows = [];
for (const count of [100, 1000, 5000, 10000]) {
  const item = fixture(count);
  for (const [name, run] of Object.entries(stage)) {
    for (let n = 0; n < 4; n++) run(item);
    const times = [], heap = [], repeats = 16;
    for (let n = 0; n < repeats; n++) {
      globalThis.gc?.();
      const before = process.memoryUsage().heapUsed;
      const start = performance.now();
      const result = run(item);
      times.push(performance.now() - start);
      heap.push(Math.max(0, process.memoryUsage().heapUsed - before));
      if (!result) throw new Error('Missing scale result');
    }
    rows.push({ count, stage: name, p50: p(times, 0.5), p95: p(times, 0.95), p99: p(times, 0.99),
      throughput: times.length * 1000 / times.reduce((a, b) => a + b, 0), heapP95: p(heap, 0.95),
      rss: process.memoryUsage().rss, repeats });
  }
}
const hardware = { node: process.version, platform: platform(), release: release(), cpu: cpus()[0]?.model, logical: cpus().length, memory: totalmem() };
const target = new URL('./results/scale-' + mode, import.meta.url);
writeFileSync(new URL(target.href + '.json'), JSON.stringify({ hardware, mode, rows }, null, 2) + '\n');
writeFileSync(new URL(target.href + '.csv'), Object.keys(rows[0]).join(',') + '\n' + rows.map((row) => Object.values(row).join(',')).join('\n') + '\n');
console.table(rows.filter((row) => row.count === 10000));
