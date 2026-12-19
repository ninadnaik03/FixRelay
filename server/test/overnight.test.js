import { describe, expect, it } from 'vitest';
import { casesFor, project, verifyV2 } from '../../benchmark/overnight/data.js';
import { verifyHistoricalArtifacts } from '../../benchmark/overnight/preservation.js';
import { scoreCase } from '../../benchmark/overnight/evaluate.js';
import { adaptMetrics } from '../../benchmark/overnight/rcaeval.js';
import { correlate } from '../src/domain/correlation.js';
import { conflicts } from '../src/domain/conflicts.js';
import { correlate as oldCorrelate } from '../../benchmark/overnight/snapshot/correlation.js';
import { conflicts as oldConflicts } from '../../benchmark/overnight/snapshot/conflicts.js';
import { aggregateRecovery } from '../src/domain/recovery.js';
import { reconstruct } from '../src/domain/replay.js';
import { counterfactualRanking, rankHypotheses } from '../src/domain/hypotheses.js';

const input = () => project(casesFor('development').next().value.item);
const sample = (classification) => project([...casesFor('development')].find((entry) => entry.label.recovery === classification).item);
const evidenceFor = (item, record, window) => item.evidence.filter((e) => e.payload.name === record.metric && e.payload.window === window);
const at = (hour, minute = 0) => new Date(Date.UTC(2025, 0, 1, hour, minute)).toISOString();

describe('overnight benchmark and reasoning', () => {
  it('preserves the historical checksums and verifies the frozen development split', () => {
    expect(verifyHistoricalArtifacts()).toBe(31);
    const frozen = verifyV2('development');
    expect(frozen.splits.development.total).toBe(1000);
    expect(frozen.splits.validation.total).toBe(1000);
    expect(frozen.splits.final.total).toBe(3000);
    expect(frozen.splits.challenge.total).toBe(1000);
    const families = Object.values(frozen.splits).flatMap((split) => split.families);
    expect(new Set(families).size).toBe(families.length);
  });

  it('calls rank and recovery before accessing labels and strips injected metadata', () => {
    const fixture = casesFor('development').next().value;
    const injected = structuredClone(fixture.item);
    injected.expected = fixture.label;
    injected.hypotheses[0].groundTruth = fixture.label;
    injected.recovery[0].answer = fixture.label.recovery;
    injected.evidence[0].payload.expected = fixture.label.root;
    expect(project(injected)).toEqual(project(fixture.item));
    let rankCalled = false, recoveryCalled = false;
    const entry = { ...fixture, item: injected, get label() {
      expect(rankCalled && recoveryCalled).toBe(true);
      return fixture.label;
    } };
    scoreCase(entry, (scoringInput) => {
      rankCalled = true;
      expect(scoringInput).toEqual(project(fixture.item));
      return rankHypotheses(scoringInput);
    }, { recovery: (scoringInput) => {
      recoveryCalled = true;
      return aggregateRecovery(scoringInput);
    } });
  });

  it('keeps indexed conflict and correlation findings equivalent', () => {
    const item = input();
    const metric = item.evidence.find((e) => e.type === 'metric');
    item.evidence.push({ ...metric, id: 'conflict', payload: { ...metric.payload, value: 100 } },
      { ...metric, id: 'incomparable', payload: { ...metric.payload, unit: 'wrong' } });
    expect(correlate(item)).toEqual(oldCorrelate(item));
    expect(conflicts(item)).toEqual(oldConflicts(item));
  });

  it('explains a recommendation change without modifying observations', () => {
    const evidence = [{ id: 'one', type: 'log', service: 'checkout', environment: 'test', observedAt: at(9), eventTime: at(9),
      source: 'runtime log', provenance: 'test', payload: { message: 'release decode failed', severity: 'error' } }];
    const item = { service: 'checkout', environment: 'test', evidence, hypotheses: [
      { id: 'H1', category: 'deployment', text: 'Decoder regression', supportingEvidenceIds: ['one'] },
      { id: 'H2', category: 'configuration', text: 'Misconfigured limit', supportingEvidenceIds: [] }
    ] };
    expect(rankHypotheses(item).abstain).toBe(false);
    expect(counterfactualRanking(item)).toMatchObject([{ evidenceId: 'one', changed: true, recommendation: null }]);
    expect(item.evidence).toHaveLength(1);
  });
});

describe('clock-aligned recovery and replay', () => {
  it('uses event time despite delayed ingestion and refuses samples that cross the fix', () => {
    const item = sample('pass');
    expect(aggregateRecovery(item).verified).toBe(true);
    for (const e of item.evidence) e.ingestedAt = new Date(Date.parse(e.ingestedAt) + 1200000).toISOString();
    expect(aggregateRecovery(item).verified).toBe(true);
    const record = item.recovery[0];
    for (const e of evidenceFor(item, record, record.afterWindow)) {
      e.eventTime = new Date(Date.parse(record.fixTime) + e.clockOffsetMs + 100).toISOString();
    }
    expect(aggregateRecovery(item)).toMatchObject({ verified: false, classification: 'inconclusive' });
  });

  it('rejects conflicting sample identities and prevents relapse from verifying', () => {
    const item = sample('pass');
    const record = item.recovery[0];
    const post = evidenceFor(item, record, record.afterWindow);
    expect(aggregateRecovery(item).verified).toBe(true);
    for (const point of post.slice(-3)) point.payload.value = record.direction === 'below' ? record.threshold * 3 : -record.threshold;
    expect(aggregateRecovery(item)).toMatchObject({ verified: false, classification: 'partial' });
    const first = post[0];
    item.evidence.push({ ...first, id: 'collision', payload: { ...first.payload, value: first.payload.value + 1 } });
    record.evidenceIds.push('collision');
    expect(aggregateRecovery(item).classification).toBe('inconclusive');
  });

  it('rejects explicit post-fix bounds that include pre-fix time', () => {
    const item = sample('pass');
    const record = item.recovery[0];
    record.windowBounds[record.afterWindow][0] = new Date(Date.parse(record.fixTime) - 1).toISOString();
    expect(aggregateRecovery(item).metrics[0].reason).toContain('cross an incident or fix boundary');
  });

  it('withholds late observations and linked artifacts and keeps exclusions transient', () => {
    const item = {
      service: 'web', environment: 'test', updatedAt: at(12),
      evidence: [
        { id: 'early', observedAt: at(8), type: 'log', source: 'source', service: 'web', environment: 'test', payload: {} },
        { id: 'late', observedAt: at(9), ingestedAt: at(11), type: 'log', source: 'source', service: 'web', environment: 'test', payload: {} }
      ],
      hypotheses: [{ id: 'h', text: 'Future assertion', addedAt: at(9), supportingEvidenceIds: ['early', 'late'] }],
      deployments: [{ id: 'd', addedAt: at(9), verification: { checkedAt: at(11) } }],
      recovery: [{ id: 'r', addedAt: at(9), evidenceIds: ['late'] }]
    };
    const early = reconstruct(item, Date.parse(at(10)));
    expect(early.evidence.map((e) => e.id)).toEqual(['early']);
    expect(early.ranking.ranked).toEqual([]);
    expect(early.visibleDeployments).toEqual([]);
    expect(early.recovery.reason).toBe('No recovery assessments');
    const later = reconstruct(item, Date.parse(at(11)), 'late');
    expect(later.ranking.ranked[0].text).toBe('Future assertion');
    expect(later.evidence).toHaveLength(1);
    expect(reconstruct(item).evidence).toHaveLength(2);
  });
});

it('adapts the documented RCAEval wide metric schema without input labels', () => {
  const csv = ['time,frontend_latency,cartservice_cpu', ...Array.from({ length: 20 }, (_, i) => (1700000000 + i) + ',2,' + (i + 1))].join('\n');
  const item = adaptMetrics(csv, { timeOfInjection: 1700000010, affectedService: 'frontend' });
  expect(item.hypotheses.map((candidate) => candidate.service)).toEqual(['cartservice', 'frontend']);
  expect(item.evidence).toHaveLength(2);
  expect(item.evidence.every((e) => Number.isFinite(e.payload.baseline))).toBe(true);
  expect(rankHypotheses(item).abstain).toBe(true);
});
