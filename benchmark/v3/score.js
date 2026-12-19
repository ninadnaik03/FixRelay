import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { openDiagnosis } from '../../server/src/domain/open-set.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { baselineRank } from '../baselines.js';
import { rng, shuffle } from './families.js';

export const stableNumber = (id) => [...id].reduce((state, character) => (Math.imul(state, 33) + character.charCodeAt(0)) >>> 0, 713);
const baselines = ['temporal', 'keyword', 'weighted'];
export const methods = {
  random: (item, caseId) => ({ ranked: shuffle(item.hypotheses, rng(stableNumber(caseId))), abstain: false }),
  ...Object.fromEntries(baselines.map((name) => [name, (item) => baselineRank(item, name)])),
  'pr4': (item) => rankHypotheses(item)
};
export const revised = (options = {}) => (item) => openDiagnosis(item, { ...options, force: true });

export function scoreCase(entry, ranker, { item = entry.item, recovery, acquired } = {}) {
  // Recovery observations and the proposed fix are unavailable at diagnosis time.
  const visible = { ...item, evidence: item.evidence.filter((e) => e.payload?.channel !== 'recovery'), recovery: [] };
  const ranking = ranker(visible, entry.id);
  const assessment = recovery ? aggregateRecovery(item, { sparse: recovery === 'sparse' }) : null;
  const label = entry.label;
  const top = ranking.ranked[0]?.id;
  const match = label.roots.includes(top);
  const citations = new Set(ranking.abstain ? [] : ranking.ranked[0]?.contributions?.filter((part) => part.kind === 'support')
    .flatMap((part) => part.evidenceIds) || []);
  const eligible = !label.absent && (!label.censored || (acquired || []).some((e) => {
    const candidate = item.hypotheses.find((h) => h.service === e.service && h.category === e.payload?.incidentSignal);
    return candidate && label.roots.includes(candidate.id) && e.payload?.status === 'error';
  }));
  return {
    id: entry.id, family: entry.family, group: entry.group, absent: label.absent, censored: label.censored,
    listed: label.roots.length > 0, eligible, correct: match && eligible, accepted: !ranking.abstain,
    rank: ranking.ranked.findIndex((candidate) => label.roots.includes(candidate.id)) + 1, top, status: ranking.status,
    features: ranking.features, heuristic: ranking.heuristic ?? ranking.confidence ?? 0,
    hits: match ? label.support.filter((id) => citations.has(id)).length : 0, cites: citations.size,
    expectedCites: label.roots.length ? label.support.length : 0,
    recovery: assessment?.classification, verified: assessment?.verified, expectedRecovery: label.recovery,
    recoveryReason: assessment?.reason
  };
}

export function panel(splitCases) {
  const selected = [];
  for (const entry of splitCases) if ([7, 31].includes(Number(entry.id.slice(1)) % 50)) selected.push(entry);
  return selected;
}
