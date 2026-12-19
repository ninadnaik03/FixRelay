import { describe, expect, it } from 'vitest';
import { correlate } from '../src/domain/correlation.js';
import { evidenceGraph } from '../src/domain/graph.js';
import { rankHypotheses } from '../src/domain/hypotheses.js';

const metric = (id, value, unit = '%') => ({ id, type: 'metric', service: 'checkout', environment: 'staging', observedAt: '2026-01-01T10:10:00Z', payload: { name: 'errors', value, baseline: 1, unit, window: '10m' } });
const base = { title: 'Test', service: 'checkout', environment: 'staging', evidence: [metric('M1', 8), metric('M2', 6), metric('M3', 8, 'count')], hypotheses: [] };

describe('incident intelligence rules', () => {
  it('separates contradictions from incompatible measurements deterministically', () => {
    const findings = correlate(base);
    expect(findings.find((entry) => entry.type === 'contradiction').evidenceIds).toEqual(['M1', 'M2']);
    expect(findings.filter((entry) => entry.type === 'incompatible')).toHaveLength(2);
    expect(findings.map((entry) => entry.id)).toEqual([...findings.map((entry) => entry.id)].sort());
  });

  it('abstains on unsupported, conflicting or tied hypotheses', () => {
    const unsupported = { ...base, hypotheses: [{ id: 'H1', text: 'Guess', service: 'checkout' }] };
    expect(rankHypotheses(unsupported).abstain).toBe(true);
    const tied = { ...base, hypotheses: [{ id: 'H2', text: 'B', supportingEvidenceIds: ['M1'] }, { id: 'H1', text: 'A', supportingEvidenceIds: ['M2'] }] };
    expect(rankHypotheses(tied).ranked.map((entry) => entry.id)).toEqual(['H1', 'H2']);
    expect(rankHypotheses(tied).reason).toBe('Top candidates tied');
    const conflict = { ...base, hypotheses: [{ id: 'H1', text: 'A', supportingEvidenceIds: ['M1'], contradictingEvidenceIds: ['M2'] }] };
    expect(rankHypotheses(conflict).reason).toBe('Conflict dominates support');
    const contextualConflict = { ...base, hypotheses: [{ id: 'H1', text: 'A', service: 'checkout', environment: 'staging', supportingEvidenceIds: ['M1'], contradictingEvidenceIds: ['M2'] }] };
    expect(rankHypotheses(contextualConflict).ranked[0].evidenceScore).toBeLessThan(0);
    expect(rankHypotheses(contextualConflict).reason).toBe('Conflict dominates support');
  });

  it('derives stable typed graph links', () => {
    const item = { ...base, hypotheses: [{ id: 'H1', text: 'A', supportingEvidenceIds: ['M1'] }] };
    expect(evidenceGraph(item)).toEqual(evidenceGraph(item));
    expect(evidenceGraph(item).edges.find((edge) => edge.type === 'supports').evidenceIds).toEqual(['M1']);
  });

  it('counts identical observations once even when linked repeatedly', () => {
    const duplicate = { ...metric('M1', 8), id: 'M4' };
    const item = { ...base, evidence: [metric('M1', 8), duplicate], hypotheses: [{ id: 'H1', text: 'A', supportingEvidenceIds: ['M1', 'M1', 'M4'] }] };
    const result = rankHypotheses(item);
    expect(result.duplicateObservations).toBe(1);
    expect(result.ranked).toEqual(rankHypotheses({ ...item, evidence: [item.evidence[0]] }).ranked);
    expect(result.ranked[0].contributions).toHaveLength(1);
  });

  it('uses a directed trace path and can withhold a close call', () => {
    const time = '2026-01-01T10:09:00Z';
    const trace = { ...metric('T', 0), observedAt: time, type: 'trace', payload: { peerService: 'ledger' } };
    const log = { ...trace, id: 'L', type: 'log', service: 'ledger', payload: { message: 'commit blocked' } };
    const item = { ...base, evidence: [trace, log, base.evidence[0]], hypotheses: [{ id: 'H1', text: 'Writer contention', service: 'ledger', supportingEvidenceIds: ['T', 'L'] }] };
    expect(rankHypotheses(item).ranked[0].contributions.find((part) => part.kind === 'dependency').evidenceIds).toEqual(['T', 'L']);
    expect(rankHypotheses(item, { graph: false }).ranked[0].score).toBeLessThan(rankHypotheses(item).ranked[0].score);
    const tied = { ...item, hypotheses: [...item.hypotheses, { ...item.hypotheses[0], id: 'H2' }] };
    expect(rankHypotheses(tied).abstain).toBe(true);
  });
});
