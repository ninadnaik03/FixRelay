import { eventTime } from './event-time.js';
import { dependencyEdges, dependencyPaths, observationIndex, isDegraded } from './observations.js';

export const diagnosticTags = {
  deployment: ['release', 'rollout', 'version', 'decoder'], deploy: ['release', 'rollout', 'version'],
  configuration: ['setting', 'override', 'config', 'policy'], config: ['setting', 'override', 'config'],
  infrastructure: ['resource', 'storage', 'disk', 'pool', 'replica'], store: ['storage', 'disk', 'pool', 'replica'],
  external: ['upstream', 'peer', 'provider', 'deadline'], upstream: ['upstream', 'peer', 'provider'],
  capacity: ['pressure', 'queue', 'saturation', 'throttle']
};
const scale = { log: 2.4, trace: 2, deploy: 0.4, metric: 0.25, note: 0.2 };
const round = (x) => Math.round(x * 10000) / 10000;
const tokens = (s) => new Set(String(s || '').toLowerCase().match(/[a-z0-9]+/g) || []);

function prepare(item, knobs) {
  const evidence = item.evidence || [];
  const exact = knobs.deduplication ? observationIndex(evidence) : { canonical: new Map(evidence.map((e) => [e.id, e])), distinct: evidence, duplicates: 0 };
  const seen = new Map(), distinct = [];
  for (const e of exact.distinct.toSorted((a, b) => a.id.localeCompare(b.id))) {
    const key = knobs.deduplication && e.observationKey ? e.observationKey + ':' + JSON.stringify(e.payload) : e.id;
    if (!seen.has(key)) {
      seen.set(key, e);
      distinct.push(e);
    }
  }
  const active = distinct.filter((e) => e.environment === item.environment);
  const symptom = active.filter((e) => e.service === item.service && isDegraded(e))
    .toSorted((a, b) => eventTime(a).time - eventTime(b).time || a.id.localeCompare(b.id))[0];
  const onset = symptom ? eventTime(symptom) : null;
  const edges = knobs.graph ? dependencyEdges(active, item.environment) : [];
  const paths = dependencyPaths(edges, item.service);
  const failingPeers = new Map();
  if (knobs.graph) for (const e of active) {
    const peer = e.payload?.peerService;
    if (e.type === 'trace' && peer && e.payload.status === 'error' && paths.has(e.service) && !failingPeers.has(peer)) failingPeers.set(peer, e.id);
  }
  const profiles = new Map();
  for (const e of active) {
    if (!profiles.has(e.service)) profiles.set(e.service, []);
    profiles.get(e.service).push({ e, words: tokens(e.payload?.message), time: eventTime(e) });
  }
  return { canonical: exact.canonical, onset, symptom, paths, profiles, failingPeers, duplicates: evidence.length - distinct.length };
}

function assess(candidate, item, context, knobs) {
  const origin = candidate.service || item.service;
  const categoryTags = Object.hasOwn(diagnosticTags, candidate.category) ? diagnosticTags[candidate.category] : [];
  const tags = new Set([...categoryTags, ...(candidate.tags || [])].map((tag) => tag.toLowerCase()));
  const mapped = (field) => new Set((candidate[field] || []).flatMap((id) => {
    const resolved = context.canonical.get(id);
    return resolved ? [resolved.id] : [];
  }));
  const support = mapped('supportingEvidenceIds');
  const opposed = mapped('contradictingEvidenceIds');
  const supports = [], contradictions = [];
  const contributions = [];
  const emit = (kind, points, evidenceIds, reason) => contributions.push({ kind, points: round(points), evidenceIds, reason });
  for (const { e, words, time } of context.profiles.get(origin) || []) {
    const match = [...tags].some((tag) => words.has(tag));
    const diagnostic = e.type === 'log' || e.type === 'trace';
    if (!diagnostic || !Number.isFinite(time.time)) continue;
    const bad = e.payload?.severity === 'error' || e.payload?.status === 'error';
    const explicit = support.has(e.id);
    const negative = knobs.contradiction && (opposed.has(e.id) || (match && e.payload?.polarity === 'normal'));
    const reliability = !knobs.reliability || (e.provenance && e.source) ? 1 : 0.72;
    if (negative) {
      contradictions.push({ e, time, points: scale[e.type] * reliability * (match ? 0.85 : 0.45) });
      continue;
    }
    if (!explicit && !match) continue;
    if (!bad && !explicit) continue;
    const points = scale[e.type] * reliability * (match ? (bad ? 1 : 0.52) : 0.46);
    supports.push({ e, time, points, match, strong: match && bad });
  }
  function independent(entries) {
    const sources = new Set();
    return entries.toSorted((a, b) => b.points - a.points || a.e.id.localeCompare(b.e.id)).filter(({ e }) => {
      const source = e.source || e.type;
      if (sources.has(source) && knobs.deduplication) return false;
      sources.add(source);
      return true;
    }).slice(0, 4);
  }
  const direct = independent(supports);
  const checked = independent(contradictions);
  for (const entry of direct) emit('support', entry.points, [entry.e.id], entry.match ? 'Diagnostic message matches candidate mechanism and scope' : 'Analyst link without a mechanism-specific diagnostic');
  for (const entry of checked) emit('contradict', -entry.points, [entry.e.id], 'Contradictory observation from the candidate service');
  const strongest = direct.find((entry) => entry.strong);
  const path = context.paths.get(origin);
  const callerFailure = context.failingPeers.get(origin);
  if (strongest && callerFailure) {
    emit('graph', 0.34, [callerFailure, strongest.e.id], 'A reachable caller observed failure on the candidate dependency');
  }
  if (knobs.propagation && strongest && path?.length) {
    emit('dependency', 0.68 / path.length, [...path, strongest.e.id], 'Directed caller path connects the candidate service to the affected service');
  }
  const prior = context.onset && direct.find(({ time, strong }) => strong && time.latest < context.onset.earliest && context.onset.time - time.time <= 3600000);
  if (knobs.temporal && prior) emit('temporal', 0.52, [prior.e.id, context.symptom.id], 'Diagnostic event precedes onset outside reported clock uncertainty');
  if (candidate.environment && candidate.environment !== item.environment) return { ...candidate, score: -3, evidenceScore: 0, contributions: [], supported: false, missing: ['Environment mismatch'] };
  const diagnostic = direct.filter((entry) => entry.strong).length;
  const directScore = direct.reduce((sum, entry) => sum + entry.points, 0) - checked.reduce((sum, entry) => sum + entry.points, 0);
  return { id: candidate.id, text: candidate.text, score: round(contributions.reduce((sum, entry) => sum + entry.points, 0)),
    evidenceScore: round(directScore), contributions, supported: diagnostic > 0, diagnostic,
    missing: diagnostic ? [] : ['No mechanism-specific diagnostic from the candidate service'] };
}

export function rankDiagnostic(item, options = {}) {
  const knobs = { graph: true, temporal: true, contradiction: true, reliability: true, deduplication: true, abstention: true, propagation: true, ...options };
  const context = prepare(item, knobs);
  const ranked = (item.hypotheses || []).map((candidate) => assess(candidate, item, context, knobs))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const top = ranked[0];
  const margin = top ? round(top.score - (ranked[1]?.score ?? 0)) : 0;
  const points = options.minimumDiagnosticPoints ?? 2;
  const lead = options.minimumMargin ?? 1.45;
  const sufficient = top?.supported && top.evidenceScore >= points && margin >= lead;
  const reason = !top ? 'No hypotheses' : !top.supported || top.evidenceScore < points ?
    'No candidate has sufficient mechanism-specific support' : margin < lead ? 'Competing hypotheses are too close' : null;
  return { ranked, margin, confidence: top ? round(Math.min(top.evidenceScore - points, margin - lead, top.supported ? Infinity : -1)) : -100,
    abstain: !top || (knobs.abstention && !sufficient), reason: knobs.abstention ? reason : null,
    duplicateObservations: context.duplicates, scoreKind: 'heuristic evidence points' };
}
