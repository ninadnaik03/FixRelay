import { rng, shuffled } from './common.js';

export const groups = [
  ['deployment', 700, ['runtime', 'serializer', 'pool-client', 'routing', 'cache-key', 'indexer', 'worker']],
  ['configuration', 600, ['limit', 'timeout', 'endpoint', 'feature-policy', 'queue-policy', 'resource-cap']],
  ['infrastructure', 600, ['disk', 'replica', 'pool', 'memory', 'compute-node', 'storage-lock']],
  ['external', 600, ['supplier', 'identity', 'carrier', 'payment', 'lookup', 'delivery']],
  ['cascade', 600, ['queue-backpressure', 'retry-amplification', 'fanout', 'cross-region', 'dependency-loop', 'shard-stall']],
  ['contradictory', 500, ['split-collector', 'region-split', 'stale-dashboard', 'sampling-gap', 'source-disagreement']],
  ['insufficient', 500, ['censored-logs', 'missing-traces', 'short-window', 'unknown-scope', 'offline-collector']],
  ['misleading-time', 400, ['canary', 'docs-release', 'maintenance', 'inactive-flag']],
  ['unstable-recovery', 500, ['relapse', 'lagging-metric', 'intermittent', 'slow-drain', 'plateau']]
];

const modalities = ['deployment', 'configuration', 'infrastructure', 'external', 'capacity'];
const terms = {
  deployment: ['release', 'rollout'],
  configuration: ['setting', 'override'],
  infrastructure: ['resource', 'storage'],
  external: ['upstream', 'peer'],
  capacity: ['pressure', 'queue']
};

export function catalog(services, count, random) {
  const menu = services.flatMap((service) => modalities.map((category) => ({ service, category, tags: terms[category],
    text: service + ' ' + category + ' fault' })));
  return shuffled(menu, random).slice(0, count).map((candidate, index) => ({ ...candidate, id: 'H' + (index + 1) }));
}

const wordsMatch = (record, candidate) => candidate.tags.some((tag) => record.payload.message?.includes(tag));

export function annotate(candidates, evidence, random, errorRate) {
  return candidates.map((candidate) => {
    const direct = evidence.filter((entry) => entry.service === candidate.service &&
      ['trace', 'log', 'deploy'].includes(entry.type) && wordsMatch(entry, candidate));
    const support = direct.filter((entry) => entry.payload.polarity !== 'normal' && random() > 0.22);
    const contradict = direct.filter((entry) => entry.payload.polarity === 'normal' && random() > 0.35);
    if (random() < errorRate) {
      const vague = evidence.filter((entry) => entry.type === 'note' || entry.type === 'log');
      if (vague.length) support.push(vague[Math.floor(random() * vague.length)]);
    }
    return { ...candidate, supportingEvidenceIds: support.map((entry) => entry.id), contradictingEvidenceIds: contradict.map((entry) => entry.id) };
  });
}

function network(family, mechanism) {
  const names = ['front', 'query', 'writer', 'bridge', 'relay', 'collector', 'cache', 'events', 'search', 'billing',
    'media', 'token', 'queue', 'warehouse', 'sync', 'proxy', 'archive', 'gateway'];
  const n = 5 + family % 8;
  const services = Array.from({ length: n }, (_, i) => names[(i + family * 7) % names.length] + '-' + mechanism);
  const edges = services.slice(1).map((service, i) => [services[family % 3 === 0 ? i : family % 3 === 1 ? Math.floor(i / 2) : 0], service]);
  if (family % 2 === 0) edges.push([services[1], services.at(-1)]);
  if (family % 4 === 0) edges.push([services.at(-1), services[1]]);
  return { services, edges };
}

function telemetry(event, assessments, service, environment, outcome, random, family) {
  const start = 0, fix = 1800;
  const windows = {
    baseline: [-2000, -650], degraded: [200, 1550], post: [1980, 3420]
  };
  const count = 6 + family % 8;
  for (const [index, metric] of ['error_rate', 'latency', 'throughput'].slice(0, 2 + family % 2).entries()) {
    const direction = index === 2 ? 'above' : 'below';
    const threshold = index ? 120 : 2.25;
    const scale = threshold / 2.25;
    const factor = direction === 'above' ? -1 : 1;
    const citations = [];
    for (const [phase, [from, to]] of Object.entries(windows)) {
      const n = phase === 'post' && outcome === 'inconclusive' && index === 1 ? 3 : count;
      for (let i = 0; i < n; i++) {
        const m = i / Math.max(n - 1, 1);
        let level = phase === 'baseline' ? 1 : phase === 'degraded' ? 3.7 :
          outcome === 'fail' ? 3.8 : outcome === 'partial' && index > 0 ? m > 0.63 ? 3.35 : 1.25 : 1.12;
        if (family % 7 === 0 && i === 2 && phase !== 'post') level += 1.7;
        const noise = ((random() + random() + random()) / 3 - 0.5) * (family % 3 + 1) * 0.38;
        const value = (direction === 'above' ? 4.5 : 0) * scale + factor * (level + noise) * scale;
        citations.push(event('metric', service, from + m * (to - from) + 13 * random(), {
          name: metric, unit: index === 0 ? '%' : index === 1 ? 'ms' : 'requests/s',
          window: phase, value, channel: 'recovery'
        }));
      }
    }
    assessments.push({ id: 'R' + index, metric, service, environment, unit: index === 0 ? '%' : index === 1 ? 'ms' : 'requests/s',
      threshold, direction, baselineWindow: 'baseline', beforeWindow: 'degraded', afterWindow: 'post',
      evidenceIds: citations, incidentTime: event.at(start), fixTime: event.at(fix), windowBounds: Object.fromEntries(
        Object.entries(windows).map(([key, bounds]) => [key, [event.at(bounds[0] - 40), event.at(bounds[1] + 40)]]))
    });
  }
}

export function primaryCase(family, number, group, mechanism, split) {
  const random = rng(310777 + family * 1009 + number * 37);
  const candidateRandom = rng(401200 + family * 5119 + number * 1723);
  const { services, edges } = network(family, mechanism);
  const environment = ['eu', 'us', 'edge', 'batch'][family % 4];
  const size = 5 + (family * 13 + number * 7) % 16;
  const candidates = catalog(services, size, candidateRandom);
  const kind = modalities.includes(group) ? group : modalities[(number + family) % modalities.length];
  // Mechanism chooses the failed site independently of the order in the candidate menu.
  const preferAbsent = random() < 0.12;
  const eligible = candidates.filter((candidate) => candidate.category === kind && (group !== 'cascade' || services.indexOf(candidate.service) >= 2));
  const sites = preferAbsent ? services.filter((service) => !candidates.some((candidate) => candidate.service === service && candidate.category === kind)) : [];
  const cause = sites.length ? { service: sites[Math.floor(random() * sites.length)], category: kind } :
    eligible[Math.floor(random() * eligible.length)] || candidates[Math.floor(random() * candidates.length)];
  const site = services.indexOf(cause.service);
  const primary = candidates.find((entry) => entry.service === cause.service && entry.category === cause.category);
  const absent = !primary;
  const censored = group === 'insufficient' || random() < 0.055;
  const competing = group === 'contradictory' || group === 'cascade' || random() < 0.15;
  const recoveryOutcome = group === 'unstable-recovery' ? ['partial', 'fail', 'inconclusive'][number % 3] :
    ['pass', 'pass', 'pass', 'fail', 'partial', 'inconclusive'][(number + family) % 6];
  const origin = Date.UTC(2025, 0, 1) + (family * 50 + number) * 86400000;
  const evidence = [];
  const offsets = new Map(services.map((service) => [service, Math.round((random() - 0.5) * 90000)]));
  const at = (s) => new Date(origin + Math.round(s * 1000)).toISOString();
  function event(type, service, t, payload, source = type + '-collector') {
    const id = 'E' + (evidence.length + 1);
    const offset = offsets.get(service);
    const timestamp = at(t + offset / 1000);
    evidence.push({ id, type, service, source, environment, observedAt: timestamp, eventTime: timestamp,
      ingestedAt: at(t + Math.round(random() * (number % 8 === 0 ? 320 : 25))), clockOffsetMs: offset,
      clockUncertaintyMs: 1500 + family % 6 * 1500, observationKey: source + '/' + id,
      provenance: 'primary simulation v2', payload });
    return id;
  }
  event.at = at;
  for (const [caller, callee] of edges) {
    if (random() < 0.14) continue;
    event('trace', caller, -460 + random() * 400, { peerService: callee, message: 'connection observed', durationMs: 35 + random() * 80 }, 'distributed-a');
    if (random() < 0.75) event('trace', caller, 20 + random() * 500, { peerService: callee, message: 'peer path sampled',
      status: caller === cause.service || callee === cause.service ? 'error' : 'ok', durationMs: 80 + random() * 350 }, 'distributed-b');
  }
  event('metric', services[0], 0, { name: 'request_failure', unit: '%', window: 'onset', baseline: 0.6, value: 4 + random() * 5 });
  for (const service of shuffled(services, random).slice(0, 3 + family % 3)) {
    event('deploy', service, -30 - random() * 500, { message: 'release rollout during scheduled delivery', release: 'build-' + number });
    event('log', service, 10 + random() * 350, { message: 'queue pressure reported by sample', severity: 'warn' }, 'observer');
  }
  const attributable = [];
  if (!censored) {
    const tokens = terms[cause.category];
    const n = number % 8 === 0 ? 1 : 2 + family % 3;
    for (let i = 0; i < n; i++) attributable.push(event(i % 2 ? 'trace' : 'log', cause.service, -180 + i * (38 + family % 18) + random() * 145,
      { message: (random() < 0.17 ? 'degraded operation' : tokens[i % 2]) + ' breach at ' + mechanism, severity: 'error', status: 'error' }, i % 2 ? 'span sampler' : 'service runtime'));
  }
  if (competing) {
    const service = services[(site + 1 + family % 3) % services.length];
    const distract = terms[modalities[(modalities.indexOf(kind) + 1) % modalities.length]][0];
    event('log', service, -40 + random() * 190, { message: distract + ' failed on request', severity: 'error' }, 'proxy reporter');
    event('log', service, 170, { message: distract + ' unaffected in independent comparison', polarity: 'normal' }, 'direct probe');
  }
  if (number % 7 === 0) {
    const before = evidence[2];
    evidence.push({ ...before, id: 'ED', ingestedAt: at(900) });
  }
  const hypotheses = annotate(candidates, evidence, random, 0.22 + (family % 5) * 0.07);
  const recovery = [];
  telemetry(event, recovery, services[0], environment, recoveryOutcome, random, family);
  return {
    id: 'P' + family + '-' + number, family: 'P' + family, split, group,
    item: { title: 'Observed service degradation', service: services[0], environment, evidence, hypotheses, recovery, deployments: [], synthetic: true },
    label: { root: primary?.id ?? null, cause, abstain: absent || censored, absent, censored, support: attributable, contradict: [], recovery: recoveryOutcome }
  };
}

export function* primaryCases(requested) {
  let family = 0;
  for (const [group, limit, mechanisms] of groups) {
    for (let f = 0; f < limit / 50; f++, family++) {
      // Rotating five-family blocks assign 20/20/60 families globally.
      const split = family % 5 === 0 ? 'development' : family % 5 === 1 ? 'validation' : 'final';
      if (requested !== split) continue;
      for (let n = 0; n < 50; n++) yield primaryCase(family, n, group, mechanisms[f % mechanisms.length] + '-' + Math.floor(f / mechanisms.length), split);
    }
  }
}
