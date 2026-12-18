import { describe, expect, it } from 'vitest';
import { coverage } from '../src/domain/coverage.js';
import { conflicts } from '../src/domain/conflicts.js';
import { classifyRecovery } from '../src/domain/recovery.js';
import { handoff } from '../src/domain/handoff.js';

const base = { service: 'checkout', environment: 'staging' };

describe('deterministic analysis', () => {
  it('detects comparable metric conflicts and missing coverage', () => {
    const item = { ...base, title: 'Incident', synthetic: true, hypotheses: [{ text: 'A deploy caused it' }], evidence: [
      { id: 'E1', type: 'metric', source: 'synthetic', service: 'checkout', environment: 'staging', observedAt: '2026-01-01', provenance: 'scenario', payload: { name: 'errors', unit: '%', window: '10m', value: 5 } },
      { id: 'E2', type: 'metric', source: 'synthetic', service: 'checkout', environment: 'staging', observedAt: '2026-01-01', provenance: 'scenario', payload: { name: 'errors', unit: '%', window: '10m', value: 7 } }
    ] };
    expect(coverage(item).missing).toContain('log');
    expect(conflicts(item)[0].evidenceIds).toEqual(['E1', 'E2']);
    expect(handoff(item)).toContain('[E1]');
    expect(handoff(item)).toContain('Unverified hypotheses');
  });

  it('classifies pass, fail, and incomparable recovery', () => {
    const record = { ...base, metric: 'error rate', unit: '%', before: 8, after: 1, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after' };
    expect(classifyRecovery(record, base).classification).toBe('pass');
    expect(classifyRecovery({ ...record, after: 4 }, base).classification).toBe('fail');
    expect(classifyRecovery({ ...record, after: undefined }, base).classification).toBe('inconclusive');
    expect(classifyRecovery({ ...record, service: 'search' }, base).classification).toBe('inconclusive');
    expect(classifyRecovery({ ...record, afterWindow: 'before' }, base).classification).toBe('inconclusive');
  });
});
