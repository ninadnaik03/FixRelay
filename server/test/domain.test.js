import { describe, expect, it } from 'vitest';
import { coverage } from '../src/domain/coverage.js';
import { conflicts } from '../src/domain/conflicts.js';
import { classifyRecovery, aggregateRecovery, analyzeRecoveryWindows } from '../src/domain/recovery.js';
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

  it('aggregates only cited comparable before and after measurements', () => {
    const make = (id, window, value, observedAt) => ({ id, type: 'metric', service: 'checkout', environment: 'staging', observedAt, payload: { name: 'errors', unit: '%', window, value } });
    const evidence = [make('E1', 'before', 8, '2026-01-01T10:00:00Z'), make('E2', 'after', 1, '2026-01-01T11:00:00Z')];
    const record = { ...base, metric: 'errors', unit: '%', before: 8, after: 1, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after', evidenceIds: ['E1', 'E2'] };
    expect(aggregateRecovery({ ...base, evidence, recovery: [record] }).classification).toBe('pass');
    expect(aggregateRecovery({ ...base, evidence, recovery: [{ ...record, threshold: 0 }] }).classification).toBe('fail');
    expect(aggregateRecovery({ ...base, evidence, recovery: [{ ...record, evidenceIds: [] }] }).classification).toBe('inconclusive');
    expect(aggregateRecovery({ ...base, evidence: [...evidence, make('E3', 'after', 5, '2026-01-01T11:00:00Z')], recovery: [{ ...record, evidenceIds: ['E1', 'E2', 'E3'] }] }).classification).toBe('inconclusive');
  });

  it('requires stable post-fix samples across three windows', () => {
    const input = { baseline: [1, 1, 2], degraded: [8, 9, 7], after: [1, 2, 1], threshold: 2 };
    expect(analyzeRecoveryWindows(input).classification).toBe('pass');
    expect(analyzeRecoveryWindows({ ...input, after: [1, 2, 5] }).classification).toBe('partial');
    expect(analyzeRecoveryWindows({ ...input, after: [8, 9, 8] }).classification).toBe('fail');
    expect(analyzeRecoveryWindows({ ...input, after: [1, 2] }).classification).toBe('inconclusive');
  });
});
