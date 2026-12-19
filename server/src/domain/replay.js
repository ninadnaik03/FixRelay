import { openDiagnosis } from './open-set.js';
import { recommendEvidence } from './acquisition.js';
import { aggregateRecovery } from './recovery.js';
import { eventTime } from './event-time.js';

function latest(...values) {
  const times = values.map((value) => typeof value === 'number' ? value : Date.parse(value)).filter(Number.isFinite);
  return times.length ? Math.max(...times) : Infinity;
}

export function reconstruct(item, cutoff = Infinity, excludedId) {
  const observedAt = (entry) => latest(entry.addedAt, entry.ingestedAt, eventTime(entry).latest);
  const times = new Set();
  const knownAt = new Map();
  const timeById = new Map();
  for (const e of item.evidence) {
    const time = observedAt(e);
    timeById.set(e.id, time);
    times.add(time);
    if (time <= cutoff) knownAt.set(e.id, e);
  }
  const legacyEnd = latest(item.updatedAt, ...times,
    ...item.hypotheses.map((entry) => entry.addedAt), ...item.recovery.map((entry) => entry.addedAt),
    ...item.deployments.map((entry) => latest(entry.addedAt, entry.verification?.checkedAt)));
  function visible(record, references = [], checkedAt) {
    const time = latest(record.addedAt || legacyEnd, checkedAt, ...references.map((id) => timeById.get(id)));
    times.add(time);
    return time <= cutoff && references.every((id) => knownAt.has(id));
  }
  const hypotheses = item.hypotheses.filter((entry) => visible(entry,
    [...(entry.supportingEvidenceIds || []), ...(entry.contradictingEvidenceIds || [])])).map((entry) => ({
    ...entry, supportingEvidenceIds: (entry.supportingEvidenceIds || []).filter((id) => id !== excludedId),
    contradictingEvidenceIds: (entry.contradictingEvidenceIds || []).filter((id) => id !== excludedId)
  }));
  const recovery = item.recovery.filter((entry) => visible(entry, entry.evidenceIds || [], entry.fixTime)).map((entry) => ({
    ...entry, evidenceIds: (entry.evidenceIds || []).filter((id) => id !== excludedId)
  }));
  const deployments = item.deployments.filter((entry) => visible(entry, [], entry.verification?.checkedAt));
  const evidence = [...knownAt.values()].filter((e) => e.id !== excludedId);
  const scope = { service: item.service, environment: item.environment, evidence, hypotheses, recovery };
  const ranking = openDiagnosis(scope);
  return {
    checkpoints: [...times].filter(Number.isFinite).sort((a, b) => a - b).map((time) => new Date(time).toISOString()),
    evidence: evidence.map(({ id, type, source, observedAt, payload }) => ({ id, type, source, observedAt, payload })),
    availableEvidence: [...knownAt.values()].map(({ id, type, source }) => ({ id, type, source })),
    ranking, recovery: aggregateRecovery(scope, { sparse: true }),
    acquisition: ranking.abstain ? recommendEvidence(scope, ranking).slice(0, 3) : [],
    visibleDeployments: deployments.map(({ id, owner, repo, sha, verification }) => ({ id, owner, repo, sha, verification })),
    excluded: knownAt.has(excludedId) ? excludedId : null
  };
}
