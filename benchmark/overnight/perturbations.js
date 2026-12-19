import { rng, shuffled } from './common.js';

const seedFor = (id) => [...id].reduce((seed, c) => (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0, 6551);
const addTime = (time, ms) => new Date(Date.parse(time) + ms).toISOString();
const missing = (rate) => (item, random) => { item.evidence = item.evidence.filter(() => random() >= rate); };
const jitter = (seconds) => (item, random) => {
  for (const e of item.evidence) {
    const ms = Math.round((2 * random() - 1) * seconds * 1000);
    e.observedAt = addTime(e.observedAt, ms);
    e.eventTime = addTime(e.eventTime, ms);
  }
};
const duplicate = (intensity) => (item) => {
  const initial = item.evidence.slice();
  for (let i = 0; i < intensity; i++) item.evidence.push(...initial.map((e) => ({ ...e, id: e.id + '-duplicate-' + i })));
};
const expand = (item) => {
  const extra = [
    ['deployment', ['release']], ['external', ['peer']], ['configuration', ['override']], ['capacity', ['queue']], ['infrastructure', ['disk']]
  ];
  item.hypotheses.push(...extra.map(([category, tags], index) => ({ id: 'added-' + index, category, tags, text: item.service + ' plausible ' + category + ' symptom',
    service: item.service, supportingEvidenceIds: [], contradictingEvidenceIds: [] })));
};
const misleading = (item) => {
  const log = item.evidence.find((e) => e.type === 'log');
  if (log && item.hypotheses[0]) item.hypotheses[0].supportingEvidenceIds.push(log.id);
};
export const perturbations = {
  'missing-10': missing(0.10), 'missing-25': missing(0.25), 'missing-50': missing(0.50),
  'duplicate-1x': duplicate(1), 'duplicate-3x': duplicate(3),
  'jitter-30s': jitter(30), 'jitter-120s': jitter(120), 'jitter-420s': jitter(420),
  'evidence-order': (item, random) => { item.evidence = shuffled(item.evidence, random); },
  'ingestion-delay': (item, random) => {
    for (const e of item.evidence) e.ingestedAt = addTime(e.ingestedAt, 60000 + random() * 900000);
  },
  'unrelated-deployment': (item) => {
    const base = item.evidence.find((e) => e.type === 'deploy') || item.evidence[0];
    if (base) item.evidence.push({ ...base, id: 'added-deploy', type: 'deploy', payload: { message: 'release of housekeeping transport' } });
  },
  'misleading-annotations': misleading,
  'candidate-expansion': expand,
  'dependency-corruption': (item, random) => {
    const peers = [...new Set(item.evidence.map((e) => e.service))];
    for (const e of item.evidence) {
      if (e.type === 'trace' && e.payload.peerService && random() < 0.55) e.payload.peerService = peers[Math.floor(random() * peers.length)];
    }
  },
  combined: (item, random) => { missing(0.25)(item, random); jitter(120)(item, random); misleading(item); expand(item); }
};
export function transform(item, id, variant) {
  const copy = structuredClone(item);
  perturbations[variant](copy, rng(seedFor(id)));
  return copy;
}
