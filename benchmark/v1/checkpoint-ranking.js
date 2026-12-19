import { correlate } from './checkpoint-correlation.js';

export function rankHypotheses(item) {
  const evidence = item.evidence || [];
  const known = new Set(evidence.map((entry) => entry.id));
  const fingerprint = (entry) => JSON.stringify([entry.type, entry.service, entry.environment, entry.observedAt, entry.source, entry.payload]);
  const canonical = new Map();
  const seen = new Map();
  for (const observation of evidence) {
    const key = fingerprint(observation);
    if (!seen.has(key)) seen.set(key, observation.id);
    canonical.set(observation.id, seen.get(key));
  }
  const ranked = (item.hypotheses || []).map((entry) => {
    const contributions = [];
    const supportIds = [...new Set((entry.supportingEvidenceIds || []).filter((id) => known.has(id)).map((id) => canonical.get(id)))];
    const contradictIds = [...new Set((entry.contradictingEvidenceIds || []).filter((id) => known.has(id)).map((id) => canonical.get(id)))];
    for (const id of supportIds) contributions.push({ points: 2, evidenceIds: [id], reason: 'Distinct explicit supporting observation' });
    for (const id of contradictIds) contributions.push({ points: -3, evidenceIds: [id], reason: 'Distinct explicit contradicting observation' });
    if (entry.service) contributions.push({ points: entry.service === item.service ? 1 : -2, evidenceIds: [], reason: entry.service === item.service ? 'Service matches investigation' : 'Service differs from investigation' });
    if (entry.environment) contributions.push({ points: entry.environment === item.environment ? 1 : -2, evidenceIds: [], reason: entry.environment === item.environment ? 'Environment matches investigation' : 'Environment differs from investigation' });
    const support = new Set(supportIds);
    const aligned = correlate(item).find((finding) => finding.type === 'temporal-association' && finding.evidenceIds.every((id) => support.has(id)));
    if (aligned) contributions.push({ points: 1, evidenceIds: aligned.evidenceIds, reason: 'Linked deploy precedes linked degradation; timing is not causal proof' });
    const evidenceScore = contributions.filter((part) => part.evidenceIds.length === 1).reduce((sum, part) => sum + part.points, 0);
    return { id: entry.id, text: entry.text, score: contributions.reduce((sum, part) => sum + part.points, 0), evidenceScore, contributions, missing: support.size ? [] : ['No explicit supporting evidence'], supported: support.size > 0 };
  }).sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)));
  const top = ranked[0];
  return { ranked, abstain: !top || !top.supported || top.evidenceScore <= 0 || top.score <= 0 || ranked[1]?.score === top.score, reason: !top ? 'No hypotheses' : !top.supported ? 'No explicit support' : top.evidenceScore <= 0 || top.score <= 0 ? 'Conflict dominates support' : ranked[1]?.score === top.score ? 'Top candidates tied' : null };
}

