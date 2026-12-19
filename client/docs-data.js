import { evidenceInput, recoveryInput, createInvestigation, deploymentInput, hypothesisInput, updateInvestigation } from '../server/src/schemas.js';
import { diagnose, nextEvidence } from '../server/src/domain/intelligence.js';
import { conflicts } from '../server/src/domain/conflicts.js';
import { coverage } from '../server/src/domain/coverage.js';
import { observationIndex } from '../server/src/domain/observations.js';
import { aggregateRecovery, classifyRecovery } from '../server/src/domain/recovery.js';
import { reconstruct } from '../server/src/domain/replay.js';
import { buildHandoff } from '../server/src/domain/handoff.js';
import { correlate } from '../server/src/domain/correlation.js';
import { evidenceGraph } from '../server/src/domain/graph.js';
import { counterfactualRanking } from '../server/src/domain/hypotheses.js';
import { parseCommit } from '../server/src/services/github.js';

const scope = { service: 'checkout', environment: 'staging' };
const at = (minute) => new Date(Date.UTC(2026, 0, 20, 11, minute)).toISOString();
const id = '64a001000000000000000001';
const core = { _id: id, title: 'Checkout latency after release r42', status: 'monitoring', synthetic: true,
  summary: 'Synthetic investigation for the documentation', ...scope, createdAt: at(0) };
const recoveryOptions = { sparse: true, adaptive: true };

function entry(id, type, time, payload, source = 'Checkout monitor', extra = {}) {
  return { id, type, ...scope, observedAt: at(time), source, provenance: 'Synthetic documentation fixture', payload, ...extra };
}
const metric = (id, time, value, window, extra) =>
  entry(id, 'metric', time, { name: 'p95_latency', value, unit: 'ms', window, baseline: 185 }, 'Checkout monitor', extra);
const local = (id, type, time, signal, trust, source, extra, conditional = {}) =>
  entry(id, type, time, { mode: 'local', incidentSignal: signal, status: 'error', trust, ...conditional }, source, extra);
const evidence = [
  entry('D1', 'deploy', 8, { release: 'r42' }, 'CI/CD', { addedAt: at(8) }),
  metric('M1', 11, 610, 'degraded', { addedAt: at(11) }),
  local('L1', 'log', 12, 'deployment', 'relay', 'Alert relay', { addedAt: at(12) }),
  local('L2', 'log', 12, 'network', 'relay', 'Network relay', { addedAt: at(12) }),
  local('T1', 'trace', 13, 'deployment', 'primary', 'Independent trace sampler', { eventTime: at(13), ingestedAt: at(18), addedAt: at(19) }, { peerService: 'inventory' }),
];
const normal = local('N1', 'metric', 20, 'deployment', 'primary', 'Independent health probe', { addedAt: at(20) }, { polarity: 'normal' });
const hypotheses = [
  { id: 'H1', ...scope, text: 'Deployment regression', category: 'deploy', addedAt: at(9), verified: false, supportingEvidenceIds: [], contradictingEvidenceIds: [] },
  { id: 'H2', ...scope, text: 'Network regression', category: 'network', addedAt: at(9), verified: false, supportingEvidenceIds: [], contradictingEvidenceIds: [] },
];
const item = { ...core, evidence, hypotheses, deployments: [], recovery: [], updatedAt: at(39) };
const safeSha = 'a'.repeat(40);
const requestBody = (record) => {
  const { id: link, addedAt, verified, ...body } = record;
  void link; void addedAt; void verified;
  return body;
};
const phaseRecord = {
  ...scope, metric: 'p95_latency', unit: 'ms', threshold: 250, direction: 'below',
  baselineWindow: 'baseline', beforeWindow: 'degraded', afterWindow: 'post',
  incidentTime: at(10), fixTime: at(25),
  windowBounds: { baseline: [at(0), at(8)], degraded: [at(11), at(22)], post: [at(26), at(38)] },
};
function recoveryCase(postValues) {
  const baseline = [[0, 180], [3, 185], [6, 190]].map(([time, value], i) => metric('B' + (i + 1), time, value, 'baseline'));
  const degraded = [[11, 610], [15, 600], [20, 620]].map(([time, value], i) => metric('G' + (i + 1), time, value, 'degraded'));
  const post = postValues.map((value, i) => metric('P' + (i + 1), [26, 29, 33, 37][i], value, 'post', i === 1 ? { clockUncertaintyMs: 15000 } : {}));
  const samples = [...baseline, ...degraded, ...post];
  const input = recoveryInput.parse({ ...phaseRecord, evidenceIds: samples.map((record) => record.id) });
  const recovery = { ...input, id: 'R1', addedAt: at(39) };
  const assessmentItem = { ...item, evidence: [...evidence, ...samples], recovery: [recovery] };
  return { input, samples, assessmentItem,
    outcome: aggregateRecovery(assessmentItem, recoveryOptions), saved: classifyRecovery(input, assessmentItem, recoveryOptions) };
}
function rank(variant) {
  const ranking = diagnose(variant);
  return { ranking, actions: nextEvidence(variant, ranking) };
}
function validationExamples() {
  const first = metric('C1', 15, 610, 'degraded');
  const variants = [
    ['Valid metric', [first]],
    ['Missing timestamp', [{ ...first, observedAt: undefined }]],
    ['Invalid metric value', [{ ...first, payload: { ...first.payload, value: 'fast' } }]],
    ['Duplicate observation', [first, { ...first, id: 'C2', source: 'Forwarding collector' }]],
    ['Conflicting values', [first, { ...first, id: 'C2', payload: { ...first.payload, value: 725 } }]],
    ['Different service', [{ ...first, service: 'inventory' }]],
    ['Different environment', [{ ...first, environment: 'production' }]],
    ['Missing provenance', [{ ...first, provenance: undefined }]],
  ];
  return variants.map(([name, entries]) => {
    const parsed = entries.map((record) => evidenceInput.safeParse(requestBody(record)));
    const accepted = entries.filter((_, i) => parsed[i].success);
    return { name, row: requestBody(entries.at(-1)),
      errors: parsed.flatMap((result) => result.success ? [] : result.error.issues.map(({ path, message }) => path.join('.') + ': ' + message)),
      accepted: accepted.length, conflicts: conflicts({ evidence: accepted }), distinct: observationIndex(accepted).distinct.length };
  });
}

export function documentationExamples() {
  const assessment = [[210, 198, 190, 201], [620, 630, 610, 615], [240, 250, 412, 260], [210, 198]].map(recoveryCase);
  const passItem = assessment[0].assessmentItem;
  const begin = { ...item, evidence: evidence.slice(0, -1) };
  const before = rank(begin), after = rank(item);
  const states = [
    before, after, rank({ ...item, evidence: [...evidence, normal] }), rank({ ...item, hypotheses: [hypotheses[1]] }),
  ];
  const replay = [12, 18, 19, 37, 39].map((minute) => {
    const time = at(minute), cutoff = Date.parse(time);
    const snapshot = reconstruct(passItem, cutoff);
    return { time, evidence: snapshot.evidence.map(({ id, type, source }) => ({ id, type, source })),
      future: passItem.evidence.filter(({ id }) => !snapshot.availableEvidence.some((e) => e.id === id)).map(({ id }) => id),
      ranking: snapshot.ranking, recovery: snapshot.recovery, withoutTrace: reconstruct(passItem, cutoff, 'T1').ranking };
  });
  const handoff = buildHandoff(passItem, { ranking: after.ranking, recovery: assessment[0].outcome, acquisition: after.actions });
  const commit = parseCommit({ sha: safeSha, commit: { message: 'Synthetic checkout change' }, files: [{ filename: 'src/checkout/retry.js', status: 'modified', additions: 2, deletions: 1 }] }, safeSha);
  const rejectedCommit = parseCommit({ sha: 'b'.repeat(40) }, safeSha);
  const create = createInvestigation.parse(core);
  const edit = updateInvestigation.parse({ status: 'resolved' });
  const commitRequest = deploymentInput.parse({ owner: 'example', repo: 'checkout-demo', sha: safeSha });
  const evidenceRequest = evidenceInput.parse(requestBody(evidence[2]));
  const hypothesis = hypothesisInput.parse({ ...requestBody(hypotheses[0]), rationale: 'The local trace corroborates the release change.', supportingEvidenceIds: ['L1', 'T1'] });
  const blank = { ...core, ...create, evidence: [], hypotheses: [], deployments: [], recovery: [], updatedAt: at(0) };
  const latest = { ...item, updatedAt: at(19) };
  const deployment = { ...commitRequest, id: 'G1', verification: { ...commit, checkedAt: at(20) }, addedAt: at(20) };
  return {
    states, rankingObservations: evidence.filter((event) => ['L1', 'L2', 'T1'].includes(event.id)).map(({ id, type, source, payload }) => ({ id, type, source, payload })),
    validation: validationExamples(), replay, handoff, commit, rejectedCommit, threshold: phaseRecord.threshold, phaseRecord,
    recovery: assessment.map(({ samples, outcome }) => ({ samples: samples.map(({ id, observedAt, payload, clockUncertaintyMs }) =>
      ({ id, time: observedAt, window: payload.window, value: payload.value, uncertainty: clockUncertaintyMs ?? 0 })), outcome })),
    api: {
      id, requests: { create, edit, evidence: evidenceRequest, hypothesis, deployment: commitRequest, recovery: assessment[0].input },
      responses: {
        health: { status: 'ok' }, list: [latest], create: blank, read: latest, edit: { ...latest, ...edit },
        evidence: evidence[2], hypothesis: { ...hypothesis, id: 'H1', verified: false, addedAt: at(19) }, deployment,
        recovery: { ...assessment[0].saved, ...assessment[0].input, id: 'R1', addedAt: at(39) },
        analysis: { coverage: coverage(item), conflicts: conflicts(item), codeReferences: [], recovery: aggregateRecovery(item, recoveryOptions) },
        intelligence: { findings: correlate(item), hypotheses: after.ranking, acquisition: after.actions },
        counterfactuals: counterfactualRanking(item, 6, diagnose), graph: evidenceGraph(item), replay: reconstruct(item, Date.parse(at(19)), 'T1'),
        handoff: buildHandoff(item, { ranking: after.ranking, recovery: aggregateRecovery(item, recoveryOptions), acquisition: after.actions }),
        export: latest,
      },
    },
  };
}
