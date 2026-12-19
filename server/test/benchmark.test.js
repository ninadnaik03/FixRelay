import { describe, expect, it } from 'vitest';
import { loadSplit, runtimeInput, verifyFreeze } from '../../benchmark/data.js';
import { methods, perturbations, runCases } from '../../benchmark/experiments.js';
import { summarize } from '../../benchmark/metrics.js';
import { aggregateRecovery } from '../src/domain/recovery.js';

describe('frozen benchmark contract', () => {
  it('has unique cases, complete labels and disjoint mechanism families', () => {
    expect(() => verifyFreeze()).not.toThrow();
    const dev = loadSplit('dev');
    const heldout = loadSplit('heldout');
    expect([dev.length, heldout.length]).toEqual([60, 180]);
    const devFamilies = new Set(dev.map((entry) => entry.family));
    expect(heldout.some((entry) => devFamilies.has(entry.family))).toBe(false);
    const all = [...dev, ...heldout];
    expect(new Set(all.map((entry) => entry.id)).size).toBe(240);
    expect(new Set(all.map((entry) => JSON.stringify(entry.item))).size).toBe(240);
    const counts = {};
    for (const { group, item, label } of all) {
      counts[group] = (counts[group] || 0) + 1;
      expect(new Set(item.hypotheses.map((candidate) => candidate.id)).size).toBe(5);
      if (label.rootCause !== null) expect(item.hypotheses.some((candidate) => candidate.id === label.rootCause)).toBe(true);
    }
    expect(counts).toEqual({ deployment: 40, configuration: 30, 'external-dependency': 30, 'database-infrastructure': 30,
      conflicting: 30, insufficient: 30, 'misleading-temporal': 25, 'partial-failed-recovery': 25 });
  });

  it('projects away labels and evaluator metadata before ranking', () => {
    const [entry] = loadSplit('dev');
    const item = structuredClone(entry.item);
    item.expected = entry.label;
    item.hypotheses[0].label = entry.label;
    item.evidence[0].payload.groundTruth = entry.label;
    item.recovery[0].samples.expected = 'pass';
    expect(runtimeInput(item)).toEqual(entry.item);
    const altered = { ...entry, label: { ...entry.label, rootCause: 'H99', recovery: 'inconclusive' } };
    for (const rank of Object.values(methods)) {
      const [first] = runCases([entry], rank);
      const [second] = runCases([altered], rank);
      expect(second.order).toEqual(first.order);
      expect(second.abstain).toBe(first.abstain);
      expect(second.recovery).toBe(first.recovery);
    }
  });

  it('keeps denominators undefined when no cases qualify', () => {
    const metrics = summarize([]);
    expect(metrics.selectiveAccuracy).toEqual({ value: null, numerator: 0, denominator: 0 });
    expect(metrics.falseVerification.value).toBeNull();
    expect(metrics.recoveryF1.value).toBeNull();
  });

  it('does not let duplicate timestamp records or a conflicting sample verify recovery', () => {
    const item = structuredClone(loadSplit('dev').find((entry) => entry.label.recovery === 'pass').item);
    const original = aggregateRecovery(item);
    expect(original.verified).toBe(true);
    perturbations.duplicate(item);
    expect(aggregateRecovery(item).metrics[0].counts).toEqual(original.metrics[0].counts);
    expect(aggregateRecovery(item).verified).toBe(true);
    const record = item.recovery[0];
    const sample = item.evidence.find((entry) => record.evidenceIds.includes(entry.id) && entry.payload.window === record.afterWindow);
    item.evidence.push({ ...sample, id: 'CONFLICT', payload: { ...sample.payload, value: sample.payload.value + 50 } });
    record.evidenceIds.push('CONFLICT');
    expect(aggregateRecovery(item)).toMatchObject({ classification: 'inconclusive', verified: false });
    expect(aggregateRecovery(item).metrics[0].reason).toMatch(/Conflicting samples/);
  });
});
