import { rng, shuffled } from './common.js';

const hubs = ['karst', 'saffron', 'lagoon', 'cedar', 'meridian', 'opal', 'argosy', 'pinyon', 'tundra', 'anvil',
  'drift', 'kestrel', 'moraine', 'estuary', 'garnet', 'currant', 'zephyr', 'rill', 'cairn', 'hemlock'];
const models = [
  ['infrastructure', 'storage', 'write stalls'], ['external', 'peer', 'deadline burst'],
  ['capacity', 'pressure', 'fanout amplification'], ['deployment', 'release', 'version decode failure'],
  ['configuration', 'setting', 'fallback policy rejects requests']
];

// Independent scenario process: a double diamond funnels into worker
// partitions. Sparse probes and correlated alerts replace primary profiles.
export function* challengeCases() {
  for (let index = 0; index < 1000; index++) {
    const family = Math.floor(index / 20);
    const random = rng(730011 + index * 19997);
    const environment = ['shore', 'plateau', 'basin'][family % 3];
    const services = Array.from({ length: 6 + family % 5 }, (_, i) => hubs[(family * 3 + i) % hubs.length] + '-' + (family + 1));
    const front = services[0];
    const joins = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], ...services.slice(6).map((_, i) => [4 + i % 2, i + 6])];
    if (family % 3 === 0) joins.push([5, 2]);
    const options = services.flatMap((service) => models.map(([category, tag, description]) => ({ service, category, tags: [tag], text: description + ' in ' + service })));
    const count = 5 + index % 16;
    const candidateRng = rng(84136 + index * 7253);
    const shuffledMenu = shuffled(options, candidateRng);
    const candidates = shuffledMenu.slice(0, count).map((candidate, i) => ({ ...candidate, id: 'A' + (i + 1), supportingEvidenceIds: [], contradictingEvidenceIds: [] }));
    const omitted = index % 10 === 3;
    const suspected = omitted ? shuffledMenu[count] : candidates[Math.floor(random() * candidates.length)];
    const biased = candidates.find((candidate) => candidate.id !== suspected.id && candidate.service !== suspected.service) || candidates[0];
    const weak = index % 6 === 0;
    const censored = index % 11 === 0;
    const latentRecovery = ['partial', 'fail', 'pass', 'inconclusive', 'pass'][index % 5];
    const evidence = [], recovery = [], support = [];
    const date = (t) => new Date(Date.UTC(2024, 5, index + 1, 9) + Math.round(t * 1000)).toISOString();
    const offsets = services.map((_, i) => 12 + (family % 7) * 13 - i * 11);
    function add(service, type, seconds, payload, reporter) {
      const id = 'X' + (evidence.length + 1);
      const offset = offsets[services.indexOf(service)];
      evidence.push({ id, service, type, source: reporter, environment, provenance: 'challenge replay synthesis',
        observedAt: date(seconds + offset), eventTime: date(seconds + offset), ingestedAt: date(seconds + 20 + random() ** 3 * 700),
        clockUncertaintyMs: weak ? 18000 : 4000, clockOffsetMs: offset * 1000, observationKey: reporter + ':' + id, payload });
      return id;
    }
    for (const [a, b] of joins) {
      if (random() < 0.18) continue;
      add(services[a], 'trace', -160 + random() * 400, { peerService: services[b], status: services[b] === suspected.service || random() < 0.18 ? 'error' : 'ok',
        message: 'dependency transition' }, 'span-aggregator');
    }
    add(front, 'metric', 0, { name: 'failing_batches', value: 17, baseline: 3, window: 'incident', unit: 'n' }, 'rate monitor');
    add(biased.service, 'deploy', -6, { message: 'release rollout completed' }, 'change registry');
    const rumor = add(biased.service, 'log', -3, { message: biased.tags[0] + ' alarm active', severity: 'error' }, 'summary relay');
    biased.supportingEvidenceIds.push(rumor);
    if (index % 4 === 0) {
      const probe = add(biased.service, 'log', 301, { message: biased.tags[0] + ' healthy in matched traffic', polarity: 'normal' }, 'sample probe');
      candidates[0].contradictingEvidenceIds.push(probe);
    }
    if (!censored) {
      for (let i = 0; i < (weak ? 1 : 3); i++) {
        const token = i === 0 && weak ? 'request delayed' : suspected.tags[0] + ' unhealthy';
        const id = add(suspected.service, i === 1 ? 'trace' : 'log', -170 + i * 129 + random() * 40,
          { severity: weak ? 'warn' : 'error', status: weak ? 'unknown' : 'error', message: token }, i === 1 ? 'packet sampler' : 'service wire');
        support.push(id);
        if (suspected.id && random() < 0.45) suspected.supportingEvidenceIds.push(id);
      }
    }
    if (index % 7 === 0) add(services.at(-1), 'log', -190, { message: 'queue pressure at isolated worker', status: 'error' }, 'worker mirror');
    for (const [metricIndex, metric] of ['drop_rate', 'work_latency'].entries()) {
      const samples = [];
      const phases = [['base', -5600, -2050], ['bad', 440, 1940], ['after', 2550, 8000]];
      const scale = metricIndex ? 90 : 1;
      for (const [phase, start, end] of phases) {
        const count = phase === 'after' && latentRecovery === 'inconclusive' && metricIndex === 0 ? 2 : 7 + family % 5;
        for (let i = 0; i < count; i++) {
          const progress = i / Math.max(count - 1, 1);
          const center = phase === 'base' ? 0.9 : phase === 'bad' ? 3.95 : latentRecovery === 'fail' ? 4.25 :
            latentRecovery === 'partial' && metricIndex === 0 ? progress > 0.65 ? 3.8 : 1.2 : 1.05;
          const noise = (random() > 0.5 ? 1 : -1) * -Math.log(Math.max(0.001, random())) * 0.17;
          const interval = progress ** (family % 2 ? 1.6 : 0.72);
          samples.push(add(front, 'metric', start + (end - start) * interval,
            { name: metric, unit: metricIndex ? 'ms' : '%', value: (center + noise) * scale, window: phase, channel: 'recovery' }, 'interval probe'));
        }
      }
      recovery.push({ id: 'W' + metricIndex, service: front, environment, metric, unit: metricIndex ? 'ms' : '%', threshold: 2.15 * scale,
        direction: 'below', baselineWindow: 'base', beforeWindow: 'bad', afterWindow: 'after', fixTime: date(2200), incidentTime: date(0),
        windowBounds: Object.fromEntries(phases.map(([key, from, to]) => [key, [date(from - 90), date(to + 90)]])), evidenceIds: samples });
    }
    yield { id: 'C' + index, group: 'shift-' + (family % 5), family: 'C' + family, split: 'challenge',
      item: { service: front, environment, title: 'Partitioned service investigation', synthetic: true, hypotheses: candidates, evidence, recovery, deployments: [] },
      label: { root: suspected.id ?? null, cause: { service: suspected.service, category: suspected.category }, support, contradict: [],
        abstain: censored || omitted, absent: omitted, censored, recovery: latentRecovery } };
  }
}
