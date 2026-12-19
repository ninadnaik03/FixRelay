import { rankHypotheses } from '../server/src/domain/hypotheses.js';
import { aggregateRecovery } from '../server/src/domain/recovery.js';
import { buildHandoff } from '../server/src/domain/handoff.js';
import { rankHypotheses as checkpointRank } from './v1/checkpoint-ranking.js';
import { aggregateRecovery as checkpointRecovery } from './v1/checkpoint-recovery.js';
import { baselineRank, baselines } from './baselines.js';

export const methods = {
  fixrelay: rankHypotheses,
  checkpoint: checkpointRank,
  ...Object.fromEntries(Object.keys(baselines).map((key) => [key, (item) => baselineRank(item, key)]))
};
export const ablations = Object.fromEntries(['temporal', 'contradiction', 'graph', 'abstention'].map((key) => [
  'without-' + key, (item) => rankHypotheses(item, { [key]: false })
]));

export const perturbations = {
  missing(item) { item.evidence = item.evidence.filter((_, index) => index % 4 !== 3); },
  duplicate(item) {
    item.evidence.push(...item.evidence.map((entry) => ({ ...entry, id: entry.id + '-copy' })));
    for (const candidate of item.hypotheses) {
      for (const field of ['supportingEvidenceIds', 'contradictingEvidenceIds']) candidate[field].push(...candidate[field].map((id) => id + '-copy'));
    }
    for (const assessment of item.recovery) assessment.evidenceIds.push(...assessment.evidenceIds.map((id) => id + '-copy'));
  },
  timestamps(item) {
    for (const [index, observation] of item.evidence.entries()) {
      const time = Date.parse(observation.observedAt) + ((index * 11) % 15 - 7) * 60000;
      observation.observedAt = new Date(time).toISOString();
    }
  },
  'misleading-timing'(item) {
    const metric = item.evidence.find((entry) => entry.payload.window === 'incident onset');
    item.evidence.push({ id: 'INJECTED', type: 'deploy', service: item.service, environment: item.environment,
      source: 'release audit', provenance: 'Synthetic perturbation', observedAt: new Date(Date.parse(metric.observedAt) - 30000).toISOString(),
      payload: { release: 'unrelated', message: 'format documentation' } });
    const deployment = item.hypotheses.find((candidate) => candidate.category === 'deploy');
    deployment.supportingEvidenceIds.push('INJECTED');
  },
  'irrelevant-code'(item) {
    item.deployments.push({ id: 'UNRELATED', owner: 'synthetic', repo: 'unrelated', sha: 'fixture',
      verification: { status: 'unverified', files: [{ filename: 'docs/unrelated.md' }] } });
  }
};

export function runCases(cases, rank, { recovery = aggregateRecovery, perturb, includeHandoff = true } = {}) {
  return cases.map(({ item: original, id, family, group, label }) => {
    const item = structuredClone(original);
    perturb?.(item);
    const result = rank(item);
    const top = result.ranked[0];
    const known = new Set(item.evidence.map((entry) => entry.id));
    const refs = includeHandoff ? buildHandoff(item).evidenceReferences : [];
    const attribution = new Set((top?.contributions || []).filter((part) => part.evidenceIds.length === 1 &&
      (part.kind === 'support' || part.kind === 'contradict' || part.reason.startsWith('Distinct explicit')))
      .map((part) => (part.points > 0 ? 'support:' : 'contradict:') + part.evidenceIds[0]));
    const attributed = new Set([...label.support.map((key) => 'support:' + key), ...label.contradict.map((key) => 'contradict:' + key)]);
    return {
      id, family, group, root: label.rootCause, shouldAbstain: label.abstain,
      rootCategory: item.hypotheses.find((candidate) => candidate.id === label.rootCause)?.category || 'insufficient',
      predictedCategory: result.abstain ? 'abstain' : item.hypotheses.find((candidate) => candidate.id === top?.id)?.category,
      rank: label.rootCause === null ? 0 : result.ranked.findIndex((entry) => entry.id === label.rootCause) + 1,
      order: result.ranked.map((entry) => entry.id), abstain: result.abstain, reason: result.reason,
      confidence: result.confidence ?? ((top?.score ?? 0) - (result.ranked[1]?.score ?? 0)),
      attributionHits: top?.id === label.rootCause ? [...attribution].filter((key) => attributed.has(key)).length : 0,
      attributionTotal: attribution.size, validRefs: refs.filter((id) => known.has(id)).length, totalRefs: refs.length,
      recovery: recovery?.(item).classification, expectedRecovery: recovery ? label.recovery : undefined
    };
  });
}

export function compare(cases, variant = 'all') {
  return Object.fromEntries(Object.entries(methods).filter(([name]) => variant === 'all' || name !== 'fixrelay').map(([name, rank]) => [
    name, runCases(cases, rank, {
      recovery: name === 'checkpoint' ? checkpointRecovery : name === 'fixrelay' ? aggregateRecovery : null,
      includeHandoff: name === 'fixrelay'
    })
  ]));
}
