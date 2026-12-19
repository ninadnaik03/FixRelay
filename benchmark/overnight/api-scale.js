import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import request from 'supertest';
import { app } from '../../server/src/app.js';
import { connectDatabase, disconnectDatabase } from '../../server/src/db.js';
import { Investigation } from '../../server/src/models/Investigation.js';

const uri = process.env.MONGODB_TEST_URI && new URL(process.env.MONGODB_TEST_URI);
if (!uri || !uri.pathname.endsWith('/fixrelay_test')) throw new Error('MONGODB_TEST_URI must target the isolated fixrelay_test database');
const identifier = randomUUID().replaceAll('-', '');
uri.pathname += '_perf_' + identifier;
const scope = { service: 'checkout', environment: 'scale' };
const title = 'Isolated performance ' + identifier;
const results = [];
try {
  await connectDatabase(uri.toString());
  for (const count of [100, 1000]) {
    const item = await Investigation.create({ title, ...scope,
      evidence: Array.from({ length: count }, (_, i) => ({ id: 'E' + i, ...scope, type: 'metric', source: 'test monitor', provenance: 'isolated test',
        observedAt: new Date(Date.UTC(2026, 0, 1, 9) + i * 15000).toISOString(), payload: { name: 'errors', unit: '%', window: 'primary', value: 2, baseline: 1 } })) });
    for (const [stage, run] of [
      ['mongo-lean-read', () => Investigation.findById(item.id).lean().exec()],
      ['http-intelligence', async () => {
        const response = await request(app).get('/api/investigations/' + item.id + '/intelligence');
        if (response.status !== 200) throw new Error('HTTP intelligence returned ' + response.status);
        return response.body;
      }]
    ]) {
      for (let i = 0; i < 3; i++) await run();
      const times = [];
      for (let i = 0; i < 20; i++) {
        const start = performance.now();
        await run();
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      results.push({ count, stage, repeats: times.length, p50: times[9], p95: times[18], p99: times[19],
        throughput: 1000 * times.length / times.reduce((sum, time) => sum + time, 0) });
    }
    await Investigation.deleteOne({ _id: item.id, title });
  }
} finally {
  await disconnectDatabase();
}
const root = new URL('./results/', import.meta.url);
writeFileSync(new URL('api-performance.json', root), JSON.stringify(results, null, 2) + '\n');
writeFileSync(new URL('api-performance.csv', root), Object.keys(results[0]).join(',') + '\n' + results.map((row) => Object.values(row).join(',')).join('\n') + '\n');
console.table(results);
