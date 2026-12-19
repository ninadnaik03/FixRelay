import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { documentationExamples } from '../../client/docs-data.js';
import { code0Activities } from '../../client/src/docs/code0-activities.js';
import { researchSummary } from '../../client/research-data.js';
import { createInvestigation, updateInvestigation, evidenceInput, hypothesisInput, deploymentInput, recoveryInput } from '../src/schemas.js';

const data = documentationExamples();

describe('on-site engineering documentation fixtures', () => {
  it('uses request examples accepted by the current schemas', () => {
    const { requests } = data.api;
    for (const [name, schema] of Object.entries({ create: createInvestigation, edit: updateInvestigation, evidence: evidenceInput,
      hypothesis: hypothesisInput, deployment: deploymentInput, recovery: recoveryInput })) {
      expect(schema.parse(requests[name])).toEqual(requests[name]);
    }
  });

  it('keeps the walkthroughs grounded in real decisions, phases and references', () => {
    expect(data.states.map(({ ranking }) => ranking.status)).toEqual(['insufficient_evidence', 'supported', 'contradictory_evidence', 'suspected_missing_cause']);
    expect(data.states[1].ranking.ranked[0].score).toBeCloseTo(2.56);
    expect(data.states[0].actions.some(({ mode }) => mode === 'trace')).toBe(true);
    expect(data.recovery.map(({ outcome }) => [outcome.classification, outcome.verified])).toEqual([
      ['pass', true], ['fail', false], ['partial', false], ['inconclusive', false],
    ]);
    expect(data.replay[1].future).toContain('T1');
    expect(data.replay[2].ranking.status).toBe('supported');
    expect(data.replay[2].withoutTrace.status).toBe('insufficient_evidence');
    expect(data.replay.at(-1).recovery.verified).toBe(true);
    expect(data.handoff.evidenceReferences).toContain('T1');
    expect(data.commit.status).toBe('verified');
    expect(data.rejectedCommit.status).toBe('unverified');
  });

  it('preserves the frozen benchmark denominators and shares the recorded Code0 activities with README', () => {
    const research = researchSummary();
    expect(research.splits.map(({ incidents, families }) => [incidents, families])).toEqual([[20000, 1000], [15000, 750], [15000, 750], [30000, 1500], [20000, 1000]]);
    expect(research.matrix.find(({ label }) => label === 'Top-1')).toMatchObject({ num: 13288, den: 17296 });
    const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
    expect(code0Activities).toHaveLength(4);
    for (const { title } of code0Activities) expect(readme).toContain('| ' + title + ' |');
  });
});
