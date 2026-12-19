import { rankHypotheses } from './hypotheses.js';
import { dependencyEdges, dependencyPaths, isDegraded, observationIndex } from './observations.js';
import { eventTime } from './event-time.js';

const aliases = new Map([['deploy', 'deployment'], ['config', 'configuration'], ['store', 'infrastructure'], ['upstream', 'external']]);
const kinds = new Set(['deployment', 'configuration', 'infrastructure', 'external', 'capacity']);
const titles = {
  supported: 'Scoped diagnostic evidence supports the leading candidate',
  multiple_plausible: 'Independent diagnostic evidence supports competing explanations',
  insufficient_evidence: 'The leading candidate lacks independent diagnostic corroboration',
  contradictory_evidence: 'Comparable observations contradict the leading explanation',
  suspected_missing_cause: 'Independent diagnostic observations are unexplained by the candidate set',
  unresolved: 'Observed evidence cannot distinguish an available cause'
};
const normalized = (category) => aliases.get(category) || category;
const candidateKey = (service, category) => JSON.stringify([service, normalized(category)]);

function groupEvidence(item, options) {
  const sourceGroups = new Map();
  const original = (item.evidence || []).filter((e) => e.environment === item.environment && e.payload?.channel !== 'recovery');
  const ordered = original.toSorted((a, b) => a.id.localeCompare(b.id));
  const { distinct } = observationIndex(ordered);
  const seen = new Set();
  const profiles = new Map();
  let symptom;
  for (const entry of distinct) {
    const identity = entry.observationKey ?? entry.id;
    if (seen.has(identity)) continue;
    seen.add(identity);
    const payload = entry.payload || {};
    const time = eventTime(entry);
    if (entry.service === item.service && isDegraded(entry) && Number.isFinite(time.time) &&
        (!symptom || time.time < symptom.time.time)) symptom = { id: entry.id, time };
    const kind = normalized(payload.incidentSignal);
    if (payload.mode !== 'local' || !kinds.has(kind) || !Number.isFinite(time.time)) continue;
    if (!payload.status && !payload.severity && !payload.polarity) continue;
    const positive = payload.status === 'error' || payload.severity === 'error';
    const negative = payload.polarity === 'normal';
    if (!positive && !negative) continue;
    const source = payload.independenceKey || entry.source || entry.type;
    const weight = options.independence === false || payload.trust === 'primary' ? 1.6 : payload.trust === 'relay' ? 0.65 : 1.05;
    const key = candidateKey(entry.service, kind);
    const group = sourceGroups.get(key) || new Map();
    const clean = { entry, time, source, weight, negative };
    const pair = group.get(source) || {};
    const side = negative ? 'negative' : 'positive';
    if (!pair[side] || pair[side].weight < weight) pair[side] = clean;
    if (options.independence === false) group.set(entry.id, { [side]: clean });
    else group.set(source, pair);
    sourceGroups.set(key, group);
  }
  for (const [key, entries] of sourceGroups) {
    const pairs = [...entries.values()];
    const positive = pairs.flatMap((pair) => pair.positive ? [pair.positive] : []);
    const negative = pairs.flatMap((pair) => pair.negative ? [pair.negative] : []);
    const support = positive.reduce((sum, point) => sum + point.weight, 0);
    const against = options.contradiction === false ? 0 : negative.reduce((sum, point) => sum + point.weight, 0);
    profiles.set(key, { positive, negative, support, against, sources: positive.length, evidenceScore: support - against * 1.1 });
  }
  const paths = options.graph === false ? new Map() : dependencyPaths(dependencyEdges(distinct, item.environment), item.service);
  return { profiles, paths, symptom, duplicates: original.length - seen.size };
}

const empty = { positive: [], negative: [], support: 0, against: 0, sources: 0, evidenceScore: 0 };

function assess(candidate, item, context, options) {
  const service = candidate.service || item.service;
  const key = candidateKey(service, candidate.category);
  const eligible = !candidate.environment || candidate.environment === item.environment;
  const signal = eligible ? context.profiles.get(key) || empty : empty;
  const contributions = signal.positive.map(({ entry, weight }) => ({
    kind: 'support', points: weight, evidenceIds: [entry.id], reason: 'Independent source reports a matching local diagnostic signal'
  }));
  if (options.contradiction !== false) for (const { entry, weight } of signal.negative) {
    contributions.push({ kind: 'contradict', points: -weight * 1.1, evidenceIds: [entry.id], reason: 'Matching observation reports normal local measurements' });
  }
  const strongest = signal.positive[0];
  const path = context.paths.get(service);
  if (strongest && path?.length) contributions.push({
    kind: 'dependency', points: 0.35 / path.length, evidenceIds: [...path, strongest.entry.id], reason: 'Observed caller path connects the candidate to impact'
  });
  const prior = options.temporal !== false && strongest && context.symptom && signal.positive.find(({ time }) =>
    time.latest < context.symptom.time.earliest && context.symptom.time.time - time.time <= 1800000);
  if (prior) contributions.push({
    kind: 'temporal', points: 0.38, evidenceIds: [prior.entry.id, context.symptom.id], reason: 'Local failure precedes impact across the reported time uncertainty'
  });
  return { id: candidate.id, text: candidate.text, key: eligible ? key : null, evidenceScore: signal.evidenceScore,
    score: contributions.reduce((sum, part) => sum + part.points, 0), contributions, sources: signal.sources,
    opposition: signal.against, supported: signal.sources > 0, missing: signal.sources ? [] : ['No matching local diagnostic observations'] };
}

export function openDiagnosis(item, options = {}) {
  if (!options.force && !(item.evidence || []).some((e) => e.payload?.mode === 'local' && e.payload?.incidentSignal)) {
    const previous = rankHypotheses(item, options);
    return { ...previous, status: previous.abstain ? 'unresolved' : 'supported', heuristic: previous.confidence ?? -1,
      method: 'legacy observations' };
  }
  const context = groupEvidence(item, options);
  const ranked = (item.hypotheses || []).map((candidate) => assess(candidate, item, context, options))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const top = ranked[0];
  const known = new Set(ranked.map((candidate) => candidate.key));
  const unknown = [...context.profiles.entries()].filter(([key]) => !known.has(key))
    .map(([, profile]) => profile).sort((a, b) => b.evidenceScore - a.evidenceScore || b.sources - a.sources)[0] || empty;
  const margin = top ? top.score - (ranked[1]?.score ?? 0) : 0;
  const covered = [...context.profiles.values()].reduce((sum, profile) => sum + Math.max(0, profile.evidenceScore), 0);
  const features = {
    score: top?.evidenceScore ?? 0, margin, sources: top?.sources ?? 0,
    unexplained: Math.max(0, unknown.evidenceScore), opposition: top?.opposition ?? 0,
    explained: covered && top ? Math.max(0, top.evidenceScore) / covered : 0
  };
  const minScore = options.minScore ?? 1.55;
  const minMargin = options.minMargin ?? 0.3;
  const minSources = options.minSources ?? 1;
  const unexplained = unknown.sources > 0 && unknown.evidenceScore >= 1.55 &&
    unknown.evidenceScore > (top?.evidenceScore ?? 0) * (options.unknownRatio ?? 0.70);
  let status = 'supported';
  if (options.rejection !== false && unexplained) status = 'suspected_missing_cause';
  else if (!top) status = 'unresolved';
  else if (top.opposition >= 1.05 && top.evidenceScore < minScore) status = 'contradictory_evidence';
  else if (top.sources < minSources || top.evidenceScore < minScore) status = 'insufficient_evidence';
  else if (margin < minMargin) status = 'multiple_plausible';
  const abstain = !top || (options.abstention !== false && status !== 'supported');
  return {
    status, abstain, reason: titles[status], ranked, margin, heuristic: features.score + features.margin * 0.6 +
      features.sources * 0.45 - features.unexplained * 1.1 - features.opposition * 0.6,
    features, method: 'open-set diagnostics', unknown: {
      strongestUnrepresentedScore: features.unexplained, evidenceIds: unknown.positive.map(({ entry }) => entry.id)
    }, duplicateObservations: context.duplicates, scoreKind: 'heuristic evidence points'
  };
}
