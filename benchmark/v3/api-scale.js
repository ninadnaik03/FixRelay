import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import request from 'supertest';
import { app } from '../../server/src/app.js';
import { connectDatabase, disconnectDatabase } from '../../server/src/db.js';
import { Investigation } from '../../server/src/models/Investigation.js';

const uri = process.env.MONGODB_TEST_URI && new URL(process.env.MONGODB_TEST_URI);
if (!uri || !uri.pathname.endsWith('/fixrelay_test')) throw new Error('MONGODB_TEST_URI must target the isolated fixrelay_test database');
const suffix = randomUUID().replaceAll('-', '');
uri.pathname += '_v3_' + suffix;
const scope = { service: 'checkout', environment: 'scale' };
const title = 'Open-set API scale ' + suffix;
const rows = [];
try {
  await connectDatabase(uri.toString());
  for (const n of [100, 1000, 5000, 10000]) {
    const item = await Investigation.create({ ...scope, title,
      hypotheses: [{ id: 'H1', text: 'Runtime config', category: 'configuration', ...scope }],
      evidence: Array.from({ length: n }, (_, index) => ({
        ...scope, id: 'E' + index, type: index % 12 ? 'metric' : 'log', source: 'Telemetry', provenance: 'scale fixture',
        observedAt: new Date(Date.UTC(2025, 0, 1) + index * 5000).toISOString(),
        payload: index % 12 ? { name: 'errors', window: 'impact', unit: '%', value: 4, baseline: 1 } :
          { incidentSignal: 'configuration', mode: 'local', status: 'error', trust: 'primary', independenceKey: 'cfg' }
      }))
    });
    try {
      for (const [stage, invoke] of [
        ['mongo-read', () => Investigation.findById(item.id).lean().exec()],
        ['http-intelligence', async () => {
          const result = await request(app).get('/api/investigations/' + item.id + '/intelligence');
          if (result.status !== 200) throw new Error('Unexpected HTTP status ' + result.status);
        }]
      ]) {
        const times = [];
        for (let i = 0; i < 3; i++) await invoke();
        for (let i = 0; i < 12; i++) {
          const start = performance.now();
          await invoke();
          times.push(performance.now() - start);
        }
        const sorted = times.toSorted((a, b) => a - b);
        const percentile = (p) => sorted[Math.ceil(p * sorted.length) - 1];
        rows.push({ n, stage, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99),
          throughput: 1000 * times.length / times.reduce((a, b) => a + b, 0), repeats: times.length });
      }
    } finally {
      await Investigation.deleteOne({ _id: item.id, title });
    }
  }
} finally {
  await disconnectDatabase();
}
writeFileSync(new URL('./results/api-scale.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
writeFileSync(new URL('./results/api-scale.csv', import.meta.url),
  Object.keys(rows[0]).join(',') + '\n' + rows.map((row) => Object.values(row).join(',')).join('\n') + '\n');
console.table(rows);
