import { readFileSync, writeFileSync } from 'node:fs';
import { families, rng } from './families.js';
import { generate } from './generate.js';
import { verifySeal } from './seal.js';
import { metrics, rankOnly, revised, rowFor, seed } from './score.js';

verifySeal();
const directory = new URL('./results/', import.meta.url);
const { policy } = JSON.parse(readFileSync(new URL('decision.json', directory), 'utf8'));
const rank = revised(policy);
const sample = [...families()].filter((family) => family.split === 'challenge' && family.id % 50 < 20)
  .map((family) => generate(family, Math.floor(rng(family.id * 14159 + 661)() * 20)));
const jitter = (limit) => (item, random) => {
  for (const evidence of item.evidence) {
    const timestamp = Date.parse(evidence.eventTime) + (random() * 2 - 1) * limit * 1000;
    evidence.eventTime = evidence.observedAt = new Date(timestamp).toISOString();
  }
};
function perturbDiagnosis(item, kind) {
  const candidate = item.hypotheses.find((hypothesis) => hypothesis.category === 'deployment') ?? item.hypotheses[0];
  const example = item.evidence.find((evidence) => evidence.payload.mode === 'local') ?? item.evidence[0];
  if (!candidate || !example) return;
  const impact = item.evidence.find((evidence) => evidence.payload.mode === 'impact');
  const when = new Date(Date.parse(impact?.eventTime ?? example.eventTime) - 60000).toISOString();
  if (kind === 'annotations') {
    const unrelated = item.evidence.filter((evidence) => evidence.service !== candidate.service).slice(0, 3);
    candidate.supportingEvidenceIds = unrelated.map((evidence) => evidence.id);
    return;
  }
  const correlated = kind === 'mirrors';
  const evidence = { ...example, service: candidate.service, type: correlated ? 'log' : 'deploy',
    source: 'secondary-change-reporter', eventTime: when, observedAt: when, ingestedAt: when,
    clockOffsetMs: 0, clockUncertaintyMs: 0,
    payload: correlated ? { mode: 'local', incidentSignal: candidate.category, status: 'error',
      trust: 'secondary', independenceKey: 'mirrored-single-origin' } : { mode: 'context', version: 'coincident-deploy' } };
  for (let index = 0; index < (correlated ? 5 : 1); index++) {
    item.evidence.push({ ...evidence, id: 'exploratory-' + kind + '-' + index, observationKey: 'perturb-' + kind + '-' + index });
  }
}
const treatments = {
  clean() {},
  'jitter-60': jitter(60), 'jitter-180': jitter(180), 'jitter-420': jitter(420), 'jitter-660': jitter(660),
  'misleading-deployment': (item) => perturbDiagnosis(item, 'deploy'),
  'incorrect-annotations': (item) => perturbDiagnosis(item, 'annotations'),
  'correlated-local-noise': (item) => perturbDiagnosis(item, 'mirrors'),
};
const records = Object.fromEntries(Object.entries(treatments).map(([name, transform]) => {
  const now = [], previous = [];
  for (const entry of sample) {
    const item = structuredClone(entry.item);
    transform(item, rng(seed(entry.id)));
    now.push(rowFor(entry, rank, { item, recovery: 'revised' }));
    previous.push(rowFor(entry, () => rankOnly([]), { item, recovery: 'pr5' }));
  }
  return [name, { ...metrics(now), pr5Recovery: metrics(previous).recovery }];
}));
writeFileSync(new URL('stress-sensitivity.json', directory), JSON.stringify({ count: sample.length, records }, null, 2) + '\n');
console.table(Object.fromEntries(Object.entries(records).map(([name, record]) => [name, {
  top1: record.top1.value, selective: record.selective.value, coverage: record.coverage.value,
  recovery: record.recovery.f1.value, pr5Recovery: record.pr5Recovery.f1.value,
}])));
