import { dependencyEdges, dependencyPaths, isDegraded, observationIndex } from './observations.js';
import { rankDiagnostic } from './diagnosis.js';

const reliability = { trace: 2.3, log: 2, deploy: 1.3, metric: 1, note: 0.35 };
const HOUR = 3600000;
const rounded = (number) => Math.round(number * 1000) / 1000;

function weight(observation) {
  const documented = observation.source?.trim() && observation.provenance?.trim();
  return (reliability[observation.type] ?? 0.25) * (documented ? 1 : 0.75);
}

function metricConflicts(evidence) {
  const groups = new Map();
  for (const entry of evidence.filter(isDegradedOrComparable)) {
    const key = JSON.stringify([entry.service, entry.environment, entry.payload.name, entry.payload.unit, entry.payload.window, Date.parse(entry.observedAt)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const conflicts = new Map();
  for (const entries of groups.values()) {
    if (new Set(entries.map((entry) => entry.payload.value)).size < 2) continue;
    for (const entry of entries) conflicts.set(entry.id, entries.find((peer) => peer.payload.value !== entry.payload.value).id);
  }
  return conflicts;
}

function isDegradedOrComparable(entry) {
  return entry.type === 'metric' && entry.payload?.name && entry.payload?.unit && entry.payload?.window &&
    Number.isFinite(entry.payload.value) && Number.isFinite(Date.parse(entry.observedAt));
}

function assessCandidate(candidate, item, context) {
  const { canonical, paths, onset, symptom, options, clashes } = context;
  const origin = candidate.service || item.service;
  const candidatePath = paths.get(origin);
  const inScope = !candidate.environment || candidate.environment === item.environment;
  const resolve = (ids) => [...new Set((ids || []).map((id) => canonical.get(id)).filter(Boolean))];
  const support = resolve(candidate.supportingEvidenceIds);
  const opposition = new Set(options.contradiction ? resolve(candidate.contradictingEvidenceIds) : []);
  const contributions = [];
  const add = (kind, points, ids, reason, factors) => contributions.push({ kind, points: rounded(points), evidenceIds: [...new Set(ids)], reason, ...(factors && { factors }) });
  const grouped = new Map();
  function relevance(entry) {
    if (!inScope || entry.environment !== item.environment) return 0;
    if (entry.service === origin) return 1;
    return entry.service === item.service && candidatePath?.length ? 0.75 : 0;
  }
  const diagnostic = (entry) => (entry.type === 'trace' || entry.type === 'log') && !!relevance(entry) &&
    Number.isFinite(Date.parse(entry.observedAt)) && !opposition.has(entry);
  const hasDiagnostic = support.some(diagnostic);
  for (const entry of support) {
    const relevant = relevance(entry);
    if (!relevant || opposition.has(entry)) continue;
    const base = weight(entry);
    let kind = 'context';
    if (diagnostic(entry) || (entry.type === 'deploy' && hasDiagnostic && entry.service === origin)) kind = 'support';
    const points = kind === 'support' ? base * relevant : base * 0.2 * relevant * (clashes.has(entry.id) ? 0.1 : 1);
    const role = entry.type === 'trace' ? 'trace' : entry.type;
    const previous = grouped.get(role);
    if (!previous || points > previous.points) grouped.set(role, { kind, points, entry, base, relevant });
    if (clashes.has(entry.id)) add('conflict', -0.35 * relevant, [entry.id, clashes.get(entry.id)], 'Same metric and time report different values');
  }
  for (const { kind, points, entry, base, relevant } of grouped.values()) add(kind, points, [entry.id],
    kind === 'support' ? 'Linked diagnostic observation' : 'Linked context with limited diagnostic value', { reliability: rounded(base), relevance: relevant });
  const opposing = new Map();
  for (const entry of opposition) {
    const relevant = relevance(entry);
    const points = weight(entry) * relevant * 1.35;
    if (points > (opposing.get(entry.type)?.points ?? 0)) opposing.set(entry.type, { points, entry, relevant });
  }
  for (const { points, entry, relevant } of opposing.values()) add('contradict', -points, [entry.id], 'Linked contradictory observation', { reliability: rounded(weight(entry)), relevance: relevant });

  if (options.graph && hasDiagnostic && candidatePath?.length) {
    const ids = support.filter((entry) => entry.service === origin && diagnostic(entry)).map((entry) => entry.id);
    if (ids.length) add('dependency', 1.05 / candidatePath.length, [...candidatePath, ids[0]], 'Directed trace path connects impact to candidate service');
  }
  if (options.temporal && inScope && symptom && hasDiagnostic) {
    const prior = support.filter((entry) => relevance(entry) && !opposition.has(entry) &&
      (entry.type === 'deploy' || diagnostic(entry)) && Date.parse(entry.observedAt) < onset &&
      onset - Date.parse(entry.observedAt) <= HOUR)
      .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
    if (prior) add('temporal', 0.65 * (1 - (onset - Date.parse(prior.observedAt)) / HOUR), [prior.id, symptom.id],
      'Linked signal precedes impact within one hour');
  }

  const direct = contributions.filter((part) => part.kind === 'support' || part.kind === 'contradict');
  const evidenceScore = rounded(direct.reduce((sum, part) => sum + part.points, 0));
  return { id: candidate.id, text: candidate.text, score: rounded(contributions.reduce((sum, part) => sum + part.points, 0)),
    evidenceScore, contributions, supported: hasDiagnostic, missing: hasDiagnostic ? [] : ['Missing scoped log or trace corroboration'] };
}

export function rankHypotheses(item, switches = {}) {
  if ((item.evidence || []).some((entry) => entry.eventTime || entry.observationKey) ||
      (item.hypotheses || []).some((candidate) => candidate.tags?.length)) return rankDiagnostic(item, switches);
  const options = { temporal: true, contradiction: true, graph: true, abstention: true, ...switches };
  const { canonical, distinct, duplicates } = observationIndex(item.evidence);
  const symptoms = distinct.filter((entry) => entry.service === item.service && entry.environment === item.environment &&
    isDegraded(entry) && Number.isFinite(Date.parse(entry.observedAt)))
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  const symptom = symptoms[0];
  const onset = Date.parse(symptom?.observedAt);
  const edges = options.graph ? dependencyEdges(distinct, item.environment)
    .filter((edge) => !Number.isFinite(onset) || Math.abs(edge.time - onset) <= HOUR) : [];
  const paths = dependencyPaths(edges, item.service);
  const context = { canonical, paths, symptom, onset, options, clashes: options.contradiction ? metricConflicts(distinct) : new Map() };
  const ranked = (item.hypotheses || []).map((candidate) => assessCandidate(candidate, item, context))
    .sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)));
  const top = ranked[0];
  const margin = top ? rounded(top.score - (ranked[1]?.score ?? 0)) : 0;
  let reason = null;
  if (!top) reason = 'No hypotheses';
  else if (ranked[1] && margin === 0) reason = 'Top candidates tied';
  else if (top.evidenceScore < 0) reason = 'Conflict dominates support';
  else if (!top.supported || top.evidenceScore < 1.5) reason = 'Insufficient independent diagnostic support';
  else if (margin < 0.85) reason = 'Competing hypotheses are too close';
  const confidence = top ? rounded(Math.min(top.evidenceScore - 1.5, margin - 0.85)) : -100;
  return { ranked, abstain: !top || (options.abstention && reason !== null), reason: options.abstention ? reason : null,
    margin, confidence, duplicateObservations: duplicates, scoreKind: 'heuristic evidence points' };
}

export function counterfactualRanking(item, limit = 6, rank = rankHypotheses) {
  const initial = rank(item);
  const signature = (ranking) => ranking.abstain ? null : ranking.ranked[0]?.id ?? null;
  const selected = new Set(initial.ranked.slice(0, 2).flatMap((candidate) => candidate.contributions.flatMap((entry) => entry.evidenceIds)));
  return [...selected].slice(0, limit).map((evidenceId) => {
    const ranking = rank({ ...item, evidence: item.evidence.filter((entry) => entry.id !== evidenceId) });
    return { evidenceId, recommendation: signature(ranking), margin: ranking.margin, reason: ranking.reason, changed: signature(initial) !== signature(ranking) };
  });
}
