import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../src/db.js';
import { Investigation } from '../src/models/Investigation.js';
import { seedScenarios, scenarios } from '../src/seed/scenarios.js';
import { conflicts } from '../src/domain/conflicts.js';
import { uniqueTestDatabaseUri } from './test-database.js';

describe('synthetic scenario seed in isolated MongoDB', () => {
  let connected = false;
  beforeAll(async () => { await connectDatabase(uniqueTestDatabaseUri(process.env.MONGODB_TEST_URI, 'seed')); connected = true; });
  afterAll(async () => {
    if (connected) await Investigation.deleteMany({ title: /^SYNTHETIC · / });
    await disconnectDatabase();
  });
  it('is idempotent and covers pass, conflict/fail, inconclusive', async () => {
    await seedScenarios(); await seedScenarios();
    const stored = await Investigation.find({ title: { $in: scenarios.map((item) => item.title) } });
    expect(stored).toHaveLength(3);
    expect(stored.every((item) => item.synthetic)).toBe(true);
    expect(stored.flatMap((item) => item.recovery.map((r) => r.classification)).sort()).toEqual(['fail', 'inconclusive', 'pass']);
    expect(conflicts(stored.find((item) => item.title.includes('Conflicting')))).toHaveLength(1);
  });
});
