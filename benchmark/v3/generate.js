import { choose, families, mechanisms, primaryGraph, rng, shuffle } from './families.js';
import { challengeGraph, challengePropagation, shiftedNoise } from './challenge.js';

const primaryServices = ['checkout', 'account', 'quote', 'journal', 'billing', 'store', 'notify', 'routing', 'stream', 'registry', 'cache', 'audit'];
const challengeServices = ['gantry', 'moraine', 'basin', 'myrtle', 'cairn', 'arnica', 'forge', 'drift', 'opal', 'tundra', 'sedge', 'rill'];
const categories = [...new Set(mechanisms.map(([category]) => category))];
const modes = ['log', 'trace', 'metric', 'deploy', 'configuration', 'baseline'];
const timeMs = 1000;

function primaryPropagation(edges, roots, severity, mode) {
  const output = new Map(roots.map((root, i) => [root, { delay: i * 55, intensity: severity * (1 - i * 0.2) }]));
  for (let step = 0; step < 5; step++) for (const [caller, callee, kind, delay] of edges) {
    const failure = output.get(callee);
    if (!failure || roots.includes(caller)) continue;
    const loss = { sync: 0.83, quorum: 0.45, async: 0.61, retry: 1.03, queue: 0.76, batch: 0.54, hedge: 0.5, fallback: 0.26 }[kind];
    const intensity = Math.min(1.5, failure.intensity * (loss + 0.014 * mode));
    if (intensity < 0.2) continue;
    const next = { delay: failure.delay + delay, intensity };
    if (!output.has(caller) || next.delay < output.get(caller).delay) output.set(caller, next);
  }
  return output;
}

export function structure(f) {
  const challenge = f.split === 'challenge';
  return { intervention: f.group, mechanism: f.recipe[1], response: f.response, ports: f.faultPort, width: f.width,
    edges: (challenge ? challengeGraph : primaryGraph)(f) };
}

function buildCatalog(f, names, index, random) {
  const availability = names.flatMap((service, site) => categories.map((category) => ({ service, site, category })));
  const wanted = 5 + ((index * 7 + f.combination * 11) % 16);
  const catalog = shuffle(availability, random).slice(0, wanted);
  return { availability, hypotheses: catalog.map(({ category, service, site }, offset) => ({
    id: 'H' + (offset + 1), site, category, text: category + ' problem on ' + service, service,
    supportingEvidenceIds: [], contradictingEvidenceIds: []
  })) };
}

function intervention(f, catalog, random) {
  const { availability, hypotheses } = catalog;
  const absent = f.group === 'missing-cause' || random() < 0.08;
  const absentPool = availability.filter((site) => !hypotheses.some((h) => h.service === site.service && h.category === site.category));
  const available = absent ? absentPool : hypotheses;
  const eligible = available.filter((site) => site.category === f.recipe[0] && (f.group !== 'cascade' || site.site > 1));
  const options = eligible.length ? eligible : available;
  const first = options[(Math.floor(random() * options.length) + f.faultPort) % options.length];
  const second = f.group === 'simultaneous' ? choose(random, available.filter((site) => site.service !== first.service)) : null;
  return { roots: [first, second].filter(Boolean), absent };
}

function recorders(f, names, random, at, environment) {
  const clocks = names.map(() => Math.round((random() * 2 - 1) * (f.split === 'challenge' ? 90000 : 40000)));
  let number = 0;
  return (type, site, seconds, payload, source, extra = {}) => {
    const clockOffsetMs = clocks[site];
    const eventTime = at(seconds + clockOffsetMs / timeMs);
    const id = 'E' + (++number);
    return { id, type, service: names[site], environment, source, eventTime, observedAt: eventTime,
      ingestedAt: at(seconds + 2 + random() * (f.response === 3 ? 170 : 35)), clockOffsetMs,
      clockUncertaintyMs: 1600 + f.response * 2600, observationKey: source + ':' + id, provenance: 'Synthetic instrument', payload, ...extra };
  };
}

function drawRecovery(f, record, at, item, outcome, random) {
  const after = [2330, 5220], windows = [[-3660, -670], [520, 1820], after];
  const names = ['baseline', 'degraded', 'post'];
  const metricNames = ['error rate', 'tail latency'];
  for (let k = 0; k < metricNames.length; k++) {
    const name = metricNames[k], unit = k ? 'ms' : '%', scale = k ? 75 : 1;
    const refs = [];
    const trajectory = outcome === 'pass' && f.response === 3 ? 'gradual' : outcome;
    for (let phase = 0; phase < windows.length; phase++) {
      const [start, end] = windows[phase];
      const n = phase === 2 && outcome === 'inconclusive' && k === 1 ? 1 : 7 + f.response + (k % 2);
      for (let i = 0; i < n; i++) {
        const fraction = i / Math.max(1, n - 1);
        const samplePosition = f.split === 'challenge' ? fraction ** (f.topology % 2 ? 1.6 : 0.75) : fraction;
        const level = phase === 0 ? 0.93 : phase === 1 ? 3.6 :
          outcome === 'fail' ? 3.88 : outcome === 'partial' && k === 1 ? fraction > 0.56 ? 3.55 : 1.23 :
            trajectory === 'gradual' ? 1.17 + (1 - fraction) ** 2 * 0.84 : 1.06;
        const noise = (random() + random() + random() - 1.5) * (0.23 + f.response * 0.025);
        const value = f.split === 'challenge' && !(outcome === 'partial' && k === 0) ?
          shiftedNoise(random, phase, fraction, trajectory) : level + noise;
        const sample = record('metric', 0, start + (end - start) * samplePosition + random() * 30,
          { name, unit, window: names[phase], value: value * scale, channel: 'recovery' }, 'monitor-' + k);
        refs.push(sample.id);
        item.evidence.push(sample);
      }
    }
    item.recovery.push({ id: 'R' + k, service: item.service, environment: item.environment, metric: name, unit,
      direction: 'below', threshold: 2.16 * scale, baselineWindow: names[0], beforeWindow: names[1], afterWindow: names[2],
      incidentTime: at(0), fixTime: at(2050), evidenceIds: refs,
      windowBounds: Object.fromEntries(names.map((key, p) => [key, [at(windows[p][0] - 120), at(windows[p][1] + 120)]])) });
  }
}

function safeObservation(e) {
  return { id: e.id, type: e.type, service: e.service, environment: e.environment, source: e.source, eventTime: e.eventTime,
    observedAt: e.observedAt, ingestedAt: e.ingestedAt, clockOffsetMs: e.clockOffsetMs, clockUncertaintyMs: e.clockUncertaintyMs,
    observationKey: e.observationKey, provenance: e.provenance,
    payload: Object.fromEntries(['message', 'incidentSignal', 'mode', 'trust', 'independenceKey', 'status', 'severity', 'polarity',
      'peerService', 'name', 'unit', 'window', 'value', 'baseline', 'channel'].filter((key) => Object.hasOwn(e.payload, key)).map((key) => [key, e.payload[key]])) };
}

export function publicInput(item) {
  return {
    title: item.title, service: item.service, environment: item.environment, synthetic: item.synthetic,
    hypotheses: item.hypotheses.map((h) => ({ id: h.id, text: h.text, category: h.category, service: h.service,
      supportingEvidenceIds: [...h.supportingEvidenceIds], contradictingEvidenceIds: [...h.contradictingEvidenceIds] })),
    evidence: item.evidence.map(safeObservation), recovery: item.recovery.map((rec) => ({
      id: rec.id, service: rec.service, environment: rec.environment, metric: rec.metric, unit: rec.unit, direction: rec.direction, threshold: rec.threshold,
      baselineWindow: rec.baselineWindow, beforeWindow: rec.beforeWindow, afterWindow: rec.afterWindow, incidentTime: rec.incidentTime, fixTime: rec.fixTime,
      evidenceIds: [...rec.evidenceIds], windowBounds: Object.fromEntries([rec.baselineWindow, rec.beforeWindow, rec.afterWindow].map((key) => [key, [...rec.windowBounds[key]]]))
    })), deployments: []
  };
}

export function generate(f, variant) {
  const random = rng(320042 + f.id * 4919 + variant * 1000003);
  const challenge = f.split === 'challenge';
  const names = shuffle((challenge ? challengeServices : primaryServices).slice(0, f.width), rng(55124 + f.id * 2191));
  const environment = challenge ? ['batch', 'spillover'][f.response % 2] : ['eu', 'us', 'canary'][f.topology % 3];
  const epoch = Date.UTC(2026, 0, 1) + (f.id * 50 + variant) * 7200000;
  const at = (seconds) => new Date(epoch + Math.round(seconds * 1000)).toISOString();
  const record = recorders(f, names, random, at, environment);
  const catalog = buildCatalog(f, names, variant, rng(83020 + f.id * 4261 + variant * 1717));
  const { roots, absent } = intervention(f, catalog, random);
  const edges = (challenge ? challengeGraph : primaryGraph)(f);
  const propagation = (challenge ? challengePropagation : primaryPropagation)(edges, roots.map((site) => site.site), 0.65 + random() * 0.7, f.response);
  const group = f.group;
  const censored = group === 'insufficient' || random() < (challenge ? 0.08 : 0.04);
  const evidence = [];
  const hidden = {}, actions = [], cited = [];
  const caution = challenge ? 0.29 : 0.19;
  const rootServices = new Set(roots.map((site) => site.service));
  const distractor = choose(random, catalog.hypotheses.filter((site) => !rootServices.has(site.service)));
  const main = roots[0];
  const symptom = propagation.get(0);
  evidence.push(record('metric', 0, symptom?.delay ?? 170, { name: 'request failure', value: 6 + random() * 3, baseline: 0.8,
    window: 'impact', unit: '%', mode: 'impact' }, 'request monitor'));
  for (const [a, b, kind, delay] of edges) {
    if (random() < caution) continue;
    const failed = propagation.get(b);
    evidence.push(record('trace', a, failed?.delay ?? -55, { peerService: names[b], message: kind + ' request path',
      status: failed ? 'error' : 'ok', mode: 'path', trust: random() < 0.84 ? 'primary' : 'relay' }, 'trace collector'));
    if (failed && random() < 0.42) evidence.push(record('metric', a, failed.delay + delay, { name: 'queue wait', value: 200 + random() * 100,
      baseline: 50, window: 'impact', unit: 'ms', mode: 'impact' }, 'dependency monitor'));
  }
  for (let i = 0; i < 2 + f.topology % 4; i++) {
    const site = Math.floor(random() * names.length);
    evidence.push(record(i % 2 ? 'note' : 'deploy', site, -550 + random() * 420, { message: i % 2 ? 'scheduled batch was late' :
      'release rollout completed', status: 'ok', mode: 'context' }, i % 2 ? 'operator' : 'change feed'));
  }
  if (distractor && (random() < (challenge ? 0.8 : 0.65) || ['contradictory', 'misleading'].includes(group))) {
    const bits = choose(random, mechanisms.filter(([kind]) => kind === distractor.category));
    const id = record('log', distractor.site, -120 + random() * 70, {
      incidentSignal: distractor.category, message: bits[2] + ' alert: ' + bits[3], status: 'error', mode: 'local',
      independenceKey: 'alert-pipeline', trust: challenge && random() < 0.37 ? 'primary' : 'relay'
    }, 'alert relay');
    evidence.push(id);
    if (group === 'contradictory' || random() < 0.45) evidence.push(record('metric', distractor.site, 115, {
      incidentSignal: distractor.category, message: 'independent probe steady', polarity: 'normal', status: 'ok', mode: 'local',
      trust: 'primary', independenceKey: 'counter probe'
    }, 'matched probe'));
    if (random() < 0.38) evidence.push({ ...id, id: id.id + '-forwarded', source: 'incident aggregator' });
  }
  for (const root of roots) {
    const [category, , word, symptomText, corroboration] = root.category === f.recipe[0] ? f.recipe : choose(random, mechanisms.filter(([category]) => category === root.category));
    const n = censored ? 0 : variant % (challenge ? 3 : 5) === 0 ? 1 : 2 + f.response % 3;
    for (let i = 0; i < 3; i++) {
      const channel = ['log', 'trace', 'metric'][i];
      const trust = random() > caution ? 'primary' : 'relay';
      const e = record(channel, root.site, -110 + i * 20 + random() * 90, {
        ...(random() < caution ? {} : { incidentSignal: category }), message: i === 0 ? word + ' ' + symptomText : corroboration,
        severity: 'error', status: 'error', mode: 'local', trust, independenceKey: 'instrument-' + i
      }, ['service runtime', 'span sampling', 'direct metric series'][i]);
      if (i < n) { evidence.push(e); cited.push(e.id); }
    }
  }
  for (const site of shuffle(names.map((_, i) => i), random).slice(0, 4)) {
    for (const [modeIndex, mode] of modes.entries()) {
      const id = 'M' + site + '-' + modeIndex;
      const type = mode === 'configuration' ? 'log' : mode === 'baseline' ? 'metric' : mode;
      const cost = [2, 4, 3, 1, 2, 3][modeIndex] + (site % 3 === 0 ? 0 : 1);
      actions.push({ id, service: names[site], mode, cost });
      const fault = roots.find((root) => root.site === site);
      const compatible = modeIndex < 3 || (mode === 'deploy' && fault?.category === 'deployment') ||
        (mode === 'configuration' && fault?.category === 'configuration');
      if (fault && compatible && random() > caution) {
        const bits = choose(random, mechanisms.filter(([category]) => category === fault.category));
        hidden[id] = [record(type, site, 25 + random() * 155, {
          incidentSignal: fault.category, message: bits[2] + ' confirmed by ' + mode, status: 'error', severity: 'error',
          mode: 'local', trust: 'primary', independenceKey: mode + '-check'
        }, mode + ' inspection')];
      } else {
        hidden[id] = [record(type, site, 60 + random() * 155, {
          ...(modeIndex === 3 ? { incidentSignal: 'deployment' } : modeIndex === 4 ? { incidentSignal: 'configuration' } : {}),
          message: 'sample within normal range', status: 'ok', polarity: 'normal', mode: 'local', trust: 'primary', independenceKey: mode + '-check'
        }, mode + ' inspection')];
      }
    }
  }
  const hypotheses = catalog.hypotheses.map((h) => ({
    ...h, supportingEvidenceIds: evidence.filter((e) => e.service === h.service && e.payload.incidentSignal === h.category &&
      e.payload.status === 'error' && random() > (challenge ? 0.43 : 0.31)).map((e) => e.id),
    contradictingEvidenceIds: evidence.filter((e) => e.service === h.service && e.payload.incidentSignal === h.category &&
      e.payload.polarity === 'normal' && random() > 0.44).map((e) => e.id)
  }));
  if (variant % 9 === 0 && hypotheses[0] && evidence[2]) hypotheses[0].supportingEvidenceIds.push(evidence[2].id);
  const outcome = choose(random, group === 'unstable-recovery' ? ['partial', 'partial', 'fail', 'inconclusive'] :
    ['pass', 'pass', 'pass', 'fail', 'partial', 'inconclusive']);
  const item = { title: 'Service disruption', service: names[0], environment, synthetic: true, evidence, hypotheses, recovery: [], deployments: [] };
  drawRecovery(f, record, at, item, outcome, random);
  const rootIds = hypotheses.filter((h) => roots.some((root) => root.service === h.service && root.category === h.category)).map((h) => h.id);
  return { id: 'I' + (f.id * 50 + variant), family: f.id, group, split: f.split, actions, hidden, item: publicInput(item),
    label: { roots: rootIds, absent, censored, support: cited, rootService: main.service, recovery: outcome } };
}

export function* cases(split, { offset = 0, limit = Infinity } = {}) {
  let index = 0, emitted = 0;
  for (const family of families()) if (family.split === split) for (let variation = 0; variation < 50; variation++) {
    if (index++ < offset) continue;
    if (emitted++ >= limit) return;
    yield generate(family, variation);
  }
}
