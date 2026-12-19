import { writeFileSync } from 'node:fs';
import { loadSplit, runtimeInput, verifyFreeze } from '../data.js';
import { rankHypotheses } from './snapshot/hypotheses.js';
import { baselineRank } from '../baselines.js';
import { rng, shuffled, root } from './common.js';
import { verifyHistoricalArtifacts } from './preservation.js';

const random = rng(4011);
verifyFreeze();
const integrity = verifyHistoricalArtifacts();
const cases = loadSplit('heldout');
const unlinked = (item) => ({ ...item, hypotheses: item.hypotheses.map((h) => ({ ...h, supportingEvidenceIds: [], contradictingEvidenceIds: [] })) });
const byScore = (item, score) => ({
  ranked: item.hypotheses.map((h) => ({ id: h.id, score: score(h) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)),
  abstain: false
});
const control = (name, method) => {
  let correct = 0, hit3 = 0, accepted = 0, acceptedRight = 0, labelled = 0, changed = 0;
  for (const entry of cases) {
    const { result, truth = entry.label.rootCause, topBefore } = method(structuredClone(entry.item), entry);
    const rank = truth === null ? -1 : result.ranked.findIndex((row) => row.id === truth);
    labelled += Number(truth !== null);
    correct += Number(rank === 0);
    hit3 += Number(rank >= 0 && rank < 3);
    accepted += Number(!result.abstain);
    acceptedRight += Number(!result.abstain && rank === 0);
    changed += Number(topBefore !== undefined && topBefore !== result.ranked[0]?.id);
  }
  return { name, correct, hit3, labelled, accepted, acceptedRight, changed, cases: cases.length };
};
const run = (method) => (item) => ({ result: method(item) });
const variant = (transform) => (item) => {
  const topBefore = rankHypotheses(item).ranked[0]?.id;
  return { result: rankHypotheses(transform(item)), topBefore };
};
const labels = shuffled(cases.map((entry) => entry.label.rootCause), random);
const occupied = cases.map(({ item, label }) => ({ root: label.rootCause, order: item.hypotheses.map((h) => h.id) }));
const rows = [
  control('original snapshot', run(rankHypotheses)),
  control('candidate order shuffled', variant((item) => ({ ...item, hypotheses: shuffled(item.hypotheses, random) }))),
  control('candidate IDs randomized', (item, entry) => {
    const ids = shuffled(item.hypotheses.map((h) => h.id), random);
    const originals = new Map(item.hypotheses.map((h, i) => [ids[i], h.id]));
    const topBefore = rankHypotheses(item).ranked[0]?.id;
    const result = rankHypotheses({ ...item, hypotheses: item.hypotheses.map((h, i) => ({ ...h, id: ids[i] })) });
    for (const h of result.ranked) h.id = originals.get(h.id);
    return { result, topBefore, truth: entry.label.rootCause };
  }),
  control('evidence order shuffled', variant((item) => ({ ...item, evidence: shuffled(item.evidence, random) }))),
  control('nonessential metadata removed', variant((item) => ({ ...item, title: '', synthetic: false, hypotheses: item.hypotheses.map((h) => ({ ...h, text: '', category: '' })) }))),
  control('annotation-free FixRelay', variant(unlinked)),
  control('annotation-free keyword', run((item) => baselineRank(unlinked(item), 'keyword'))),
  control('structural support count minus contradiction count', run((item) => byScore(item, (h) => h.supportingEvidenceIds.length - h.contradictingEvidenceIds.length))),
  control('structural log and trace links', run((item) => byScore(item, (h) => h.supportingEvidenceIds.filter((id) => item.evidence.some((e) => e.id === id && ['log', 'trace'].includes(e.type) && e.environment === item.environment)).length))),
  control('random ranking', run((item) => ({ ranked: shuffled(item.hypotheses, random), abstain: false }))),
  control('permuted labels', (item, entry) => ({ result: rankHypotheses(runtimeInput(item)), truth: labels[cases.indexOf(entry)] }))
];
const result = {
  integrity, rows, candidateFrequency: Object.fromEntries(occupied[0].order.toSorted().map((id) => [id, occupied.filter((row) => row.root === id).length])),
  uniqueFamilies: new Set(cases.map(({ family }) => family)).size,
  evidenceTemplates: new Set(cases.map(({ item }) => item.evidence.map(({ type }) => type).join(','))).size
};
writeFileSync(new URL('docs/overnight/v1-audit.json', root), JSON.stringify(result, null, 2) + '\n');
console.table(rows);
