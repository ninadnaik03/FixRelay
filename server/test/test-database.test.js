import { describe, expect, it } from 'vitest';
import { uniqueTestDatabaseUri } from './test-database.js';

describe('test database isolation', () => {
  it('creates distinct scratch names while retaining the configured MongoDB host', () => {
    const base = 'mongodb://127.0.0.1:27017/q_fixrelay_test';
    const first = new URL(uniqueTestDatabaseUri(base, 'seed'));
    const second = new URL(uniqueTestDatabaseUri(base, 'seed'));
    expect(first.host).toBe('127.0.0.1:27017');
    expect(first.pathname).toMatch(/^\/q_fixrelay_test_seed_[a-f0-9]{32}$/);
    expect(second.pathname).not.toBe(first.pathname);
  });

  it.each([
    undefined,
    'mongodb://127.0.0.1:27017/fixrelay',
    'mongodb://127.0.0.1:27017/production_test',
    'mongodb://127.0.0.1:27017/very_long_name_that_would_exceed_the_mongodb_database_limit_fixrelay_test',
  ])('rejects an unsafe or unusable test URI', (value) => {
    expect(() => uniqueTestDatabaseUri(value, 'api')).toThrow();
  });
});
