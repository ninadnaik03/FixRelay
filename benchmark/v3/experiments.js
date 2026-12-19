import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { openDiagnosis } from '../../server/src/domain/open-set.js';
import { recommendEvidence } from '../../server/src/domain/acquisition.js';
import { buildHandoff } from '../../server/src/domain/handoff.js';
import { cases, structure } from './generate.js';
import { families, rng, shuffle, choose } from './families.js';
import { count, ratio, summarize } from './metrics.js';
import { panel, revised, scoreCase, stableNumber } from './score.js';

const missing = (rate) => (item, random) => { item.evidence = item.evidence.filter(() => random() >= rate); };
const jitter = (seconds) => (item, random) => {
  for (const e of item.evidence) {
    const offset = (random() * 2 - 1) * seconds * 1000;
    e.eventTime = e.observedAt = new Date(Date.parse(e.eventTime) + offset).toISOString();
  }
};
const relayed = (item) => {
  item.evidence.push(...item.evidence.map((entry) => ({ ...entry, id: entry.id + '-copy' })));
};
const incorrect = (item) => {
  for (const candidate of item.hypotheses.slice(0, 3)) if (item.evidence[1]) candidate.supportingEvidenceIds.push(item.evidence[1].id);
};
const expanded = (item) => {
  const existing = new Set(item.hypotheses.map((h) => h.service + ':' + h.category));
  for (const category of ['capacity', 'deployment', 'infrastructure', 'configuration', 'external']) {
    if (!existing.has(item.service + ':' + category)) item.hypotheses.push({ id: 'expanded-' + category, category, service: item.service,
      text: category + ' disturbance', supportingEvidenceIds: [], contradictingEvidenceIds: [] });
  }
};
export const perturbations = {
  'missing-10': missing(0.10), 'missing-25': missing(0.25), 'missing-50': missing(0.50),
  outage(item) {
    const cutoff = Date.parse(item.recovery[0].windowBounds.post[0]);
    item.evidence = item.evidence.filter((e) => {
      const time = Date.parse(e.eventTime) - e.clockOffsetMs;
      return time < cutoff + 750000 || time > cutoff + 1990000;
    });
  },
  'missing-channel'(item) {
    const channel = item.recovery[1].metric;
    item.evidence = item.evidence.filter((e) => e.payload.name !== channel);
  },
  delayed(item, random) {
    const deadline = Date.parse(item.recovery[0].windowBounds.post[1]) + 90000;
    item.evidence = item.evidence.filter((e) => Date.parse(e.ingestedAt) + (random() < 0.31 ? 950000 : 0) < deadline);
  },
  'severity-dependent'(item, random) {
    item.evidence = item.evidence.filter((e) => random() > (e.payload.status === 'error' ||
      (e.payload.window === 'degraded' && e.payload.channel === 'recovery') ? 0.52 : 0.18));
  },
  duplicate: relayed,
  'evidence-order'(item, random) { item.evidence = shuffle(item.evidence, random); },
  'candidate-expansion': expanded,
  'misleading-deployment'(item) {
    const anchor = item.evidence[0];
    if (anchor) item.evidence.push({ ...anchor, id: 'near-deploy', observationKey: 'near-deploy', type: 'deploy',
      payload: { message: 'release rollout before impact', mode: 'context', status: 'ok' } });
  },
  'jitter-120': jitter(120), 'jitter-420': jitter(420), 'jitter-720': jitter(720),
  'correlated-noise'(item) {
    const anchor = item.evidence.find((e) => e.payload.mode === 'local');
    if (anchor) for (let i = 0; i < 5; i++) item.evidence.push({ ...anchor, id: 'relay-' + i, source: 'relay-' + i,
      observationKey: 'relay-copy-' + i, payload: { ...anchor.payload, independenceKey: anchor.payload.independenceKey || anchor.source } });
  },
  'wrong-annotation': incorrect,
  combined(item, random) { missing(0.25)(item, random); jitter(420)(item, random); incorrect(item); expanded(item); }
};

export function runPerturbations(entries, config) {
  const rank = revised(config.policy);
  const clean = new Map(entries.map((entry) => [entry.id, scoreCase(entry, rank, { recovery: 'sparse' })]));
  return Object.fromEntries(Object.entries(perturbations).map(([key, perturb]) => {
    const previous = [], revisedRows = [];
    for (const entry of entries) {
      const item = structuredClone(entry.item);
      perturb(item, rng(stableNumber(entry.id)));
      const next = scoreCase(entry, rank, { item, recovery: 'sparse' });
      revisedRows.push(next);
      const before = aggregateRecovery(item);
      previous.push({ ...next, recovery: before.classification, verified: before.verified });
    }
    const check = (row) => {
      const ref = clean.get(row.id);
      return ref.top === row.top && ref.recovery === row.recovery && ref.accepted === row.accepted;
    };
    return [key, { ...summarize(revisedRows), previousRecovery: summarize(previous).recovery,
      invariance: ratio(count(revisedRows, check), revisedRows.length) }];
  }));
}

const prioritized = ['log', 'trace', 'metric', 'configuration', 'deploy', 'baseline'];
const acquisitionPolicies = {
  random: (_item, _diagnosis, menu, random) => choose(random, menu),
  cheapest: (_item, _diagnosis, menu) => menu.toSorted((a, b) => a.cost - b.cost || a.id.localeCompare(b.id))[0],
  fixed: (_item, _diagnosis, menu) => menu.toSorted((a, b) => prioritized.indexOf(a.mode) - prioritized.indexOf(b.mode) || a.id.localeCompare(b.id))[0],
  proposed: (item, diagnosis, menu) => recommendEvidence(item, diagnosis, menu)[0]
};

export function acquisitionTrial(entries, config, strategies = acquisitionPolicies) {
  const budgets = [0, 1, 2, 3, 5];
  return Object.fromEntries(Object.entries(strategies).map(([method, select]) => {
    const snapshots = Object.fromEntries(budgets.map((budget) => [budget, []]));
    const rank = revised(config.policy);
    for (const entry of entries) {
      const random = rng(stableNumber(entry.id) + 120);
      let item = { ...entry.item, recovery: [], evidence: entry.item.evidence.filter((e) => e.payload.channel !== 'recovery') };
      let totalCost = 0;
      const received = [];
      const menu = entry.actions.map(({ id, service, mode, cost }) => ({ id, service, mode, cost }));
      for (let step = 0; step <= 5; step++) {
        const diagnosis = rank(item);
        if (budgets.includes(step)) snapshots[step].push({
          ...scoreCase(entry, () => diagnosis, { item, acquired: received }), totalCost
        });
        if (step === 5) break;
        // The policy receives a public observation snapshot and permitted menu only.
        const proposed = select(item, diagnosis, menu.map((action) => ({ ...action })), random);
        const index = menu.findIndex((option) => option.id === proposed?.id);
        if (index < 0) throw new Error('Acquisition selected unavailable measurement');
        const action = menu.splice(index, 1)[0];
        const acquired = entry.hidden[action.id];
        totalCost += action.cost;
        received.push(...acquired);
        item = { ...item, evidence: [...item.evidence, ...acquired] };
      }
    }
    const initialUnresolved = count(snapshots[0], (r) => !r.accepted);
    return [method, Object.fromEntries(budgets.map((budget) => {
      const rows = snapshots[budget];
      const correct = count(rows, (r) => r.accepted && r.correct);
      const unresolved = count(rows, (r) => !r.accepted);
      return [budget, { ...summarize(rows), correct, unresolved, unresolvedReduction: initialUnresolved - unresolved,
        costPerCorrect: ratio(rows.reduce((total, r) => total + r.totalCost, 0), correct) }];
    }))];
  }));
}

export function ablationStudy(entries, config) {
  const modes = ['graph', 'temporal', 'contradiction', 'independence', 'rejection'];
  return Object.fromEntries(modes.map((mode) => [mode, summarize(entries.map((entry) =>
    scoreCase(entry, revised({ ...config.policy, [mode]: false })) ))]));
}

export function citations(entries, config) {
  let num = 0, den = 0;
  for (const entry of entries) {
    const ranking = openDiagnosis(entry.item, { ...config.policy, force: true });
    const { evidenceReferences } = buildHandoff(entry.item, { ranking });
    const allowed = new Set(entry.item.evidence.map((e) => e.id));
    num += evidenceReferences.filter((id) => allowed.has(id)).length;
    den += evidenceReferences.length;
  }
  return ratio(num, den);
}

export function controls(entries, config) {
  const rank = revised(config.policy);
  const order = (item, score) => ({ ranked: item.hypotheses.map((h) => ({ id: h.id, score: score(h) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)), abstain: false });
  const random = rng(117777);
  const labels = shuffle(entries.map(({ label }) => label), random);
  const clean = entries.map((entry) => scoreCase(entry, rank));
  const base = new Map(clean.map((row) => [row.id, row]));
  const groups = {
    'candidate-order': [],
    'candidate-id': [],
    'evidence-order': [],
    'annotation-free': [],
    'metadata-only': [],
    'structural-links': [],
    'permuted-labels': []
  };
  for (const [index, entry] of entries.entries()) {
    const item = entry.item;
    const candidateOrder = { ...item, hypotheses: shuffle(item.hypotheses, random) };
    groups['candidate-order'].push(scoreCase(entry, rank, { item: candidateOrder }));
    const ids = shuffle(item.hypotheses.map(({ id }) => id), random);
    const reversed = new Map(ids.map((id, i) => [id, item.hypotheses[i].id]));
    const renamed = { ...item, hypotheses: item.hypotheses.map((h, i) => ({ ...h, id: ids[i] })) };
    const align = (candidateItem) => {
      const result = rank(candidateItem);
      return { ...result, ranked: result.ranked.map((row) => ({ ...row, id: reversed.get(row.id) })) };
    };
    groups['candidate-id'].push(scoreCase(entry, align, { item: renamed }));
    groups['evidence-order'].push(scoreCase(entry, rank, { item: { ...item, evidence: shuffle(item.evidence, random) } }));
    groups['annotation-free'].push(scoreCase(entry, rank, { item: { ...item, hypotheses: item.hypotheses.map((h) =>
      ({ ...h, supportingEvidenceIds: [], contradictingEvidenceIds: [] })) } }));
    groups['metadata-only'].push(scoreCase(entry, (data) => order(data, (candidate) => Number(candidate.service === data.service))));
    groups['structural-links'].push(scoreCase(entry, (data) => order(data, (candidate) => candidate.supportingEvidenceIds.length - candidate.contradictingEvidenceIds.length)));
    groups['permuted-labels'].push(scoreCase({ ...entry, label: labels[index] }, rank));
  }
  return Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, { ...summarize(rows),
    decisionInvariance: ratio(count(rows, (row) => row.top === base.get(row.id).top && row.accepted === base.get(row.id).accepted), rows.length) }]));
}

function featureSet(family) {
  const profile = structure(family);
  const degree = new Map();
  const set = new Set(['intervention:' + profile.intervention, 'mechanism:' + profile.mechanism, 'response:' + profile.response, 'faultPort:' + profile.ports]);
  for (const [a, b, kind, latency] of profile.edges) {
    degree.set(a, (degree.get(a) || 0) + 1);
    set.add('edge:' + a + '/' + b + '/' + kind);
    set.add('delay:' + kind + '/' + Math.floor(latency / 30));
  }
  for (const [role, count] of degree) set.add('out:' + role + '/' + count);
  return set;
}
function jaccard(a, b) {
  let overlap = 0;
  for (const key of a) if (b.has(key)) overlap++;
  return overlap / (a.size + b.size - overlap);
}
export function similarity() {
  const all = [...families()].map((f) => ({ f, features: featureSet(f) }));
  const development = all.filter(({ f }) => ['development', 'validation', 'calibration'].includes(f.split));
  return Object.fromEntries(['final', 'challenge'].map((split) => {
    const distances = all.filter(({ f }) => f.split === split).map(({ features }) =>
      Math.max(...development.map((reference) => jaccard(features, reference.features)))).sort((a, b) => a - b);
    const patterns = new Set(), overlap = new Set();
    for (const [refSplit, target] of [['development', patterns], [split, overlap]]) {
      for (const entry of panel(cases(refSplit))) target.add(entry.item.evidence.filter((e) => e.payload.channel !== 'recovery')
        .map((e) => e.type + '/' + e.payload.mode).join(' '));
    }
    return [split, { families: distances.length, medianNearest: distances[Math.floor(distances.length / 2)],
      p90Nearest: distances[Math.floor(distances.length * 0.9)], exactRepresentationMatches: distances.filter((d) => d === 1).length,
      nearAbove90: distances.filter((d) => d >= 0.90).length, grammarPatterns: overlap.size,
      identicalGrammar: [...overlap].filter((pattern) => patterns.has(pattern)).length }];
  }));
}
