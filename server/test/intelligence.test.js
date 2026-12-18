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
    expect(rankHypotheses(contextualConflict).ranked[0].score).toBe(1);
    expect(rankHypotheses(contextualConflict).reason).toBe('Conflict dominates support');
  });

  it('derives stable typed graph links', () => {
    const item = { ...base, hypotheses: [{ id: 'H1', text: 'A', supportingEvidenceIds: ['M1'] }] };
    expect(evidenceGraph(item)).toEqual(evidenceGraph(item));
    expect(evidenceGraph(item).edges.find((edge) => edge.type === 'supports').evidenceIds).toEqual(['M1']);
  });
});
