import { writeFile } from 'node:fs/promises';
import { groups } from './families.js';

const rotate = (list, offset) => [...list.slice(offset), ...list.slice(0, offset)];
const categories = ['deploy', 'config', 'upstream', 'store', 'capacity'];
const descriptions = {
  deploy: 'Recent release regression', config: 'Runtime configuration mismatch',
  upstream: 'Dependency errors on request path', store: 'Storage or queue saturation', capacity: 'Traffic-related resource pressure'
};

function scenario(group, family, variant, split, definition, kind) {
  const [service, mechanism, dependency, signal] = definition;
  const environment = ['production-eu', 'production-us', 'staging', 'production-apac', 'canary'][variant];
  const id = 'S' + String(family * 5 + variant + 1).padStart(3, '0');
  const onset = Date.UTC(2025, 1, family + 1, 8, (family * 7 + variant * 13) % 60);
  const evidence = [];
  const at = (minute) => new Date(onset + minute * 60000).toISOString();
  const add = (type, scope, minute, source, payload, env = environment) => {
    const eid = 'E' + String(evidence.length + 1).padStart(2, '0');
    evidence.push({ id: eid, type, source, observedAt: at(minute), service: scope, environment: env, provenance: 'Controlled synthetic observation', payload });
    return eid;
  };
  const unknown = kind === 'unknown';
  const remote = kind === 'upstream' || kind === 'store';
  const origin = remote ? dependency : service;
  const actualKind = unknown ? 'upstream' : kind;
  const noisy = (family + variant * 3) % 9;
  const wrong = categories[(categories.indexOf(actualKind) + 1 + family % 4) % 5];
  const symptom = add('metric', service, 0, 'telemetry', { name: 'request_error_rate', value: 4 + (family % 7) + variant / 4, baseline: unknown ? null : 0.6, unit: '%', window: 'incident onset' });
  const release = add('deploy', service, group === 'misleading-temporal' ? -1 : -3 - variant * 4, 'release audit', { release: 'r' + (17 + family * 7 + variant), message: variant === 2 ? 'dependency client refresh' : 'routine service rollout' });
  if (variant % 2 === 0) add('deploy', service, -70 - family, 'release audit', { release: 'previous', message: 'prior release' });
  const direct = add(unknown ? 'note' : kind === 'deploy' && variant === 1 ? 'trace' : 'log', origin,
    noisy === 0 ? 7 : -2 - variant, unknown ? 'operator note' : noisy === 3 ? 'operator note' : 'service logger',
    { message: signal, component: origin });
  const corroboration = unknown || noisy === 1 ? null : add('trace', service, -variant, 'distributed trace', {
    ...(remote ? { peerService: dependency } : {}), message: variant === 2 ? 'request path stalls before response' : mechanism + ' visible on affected requests'
  });
  const distraction = add('note', service, -1, 'operator note', { message: descriptions[wrong] + ' suspected in triage' });
  const wrongScope = add('log', noisy === 5 ? service : 'batch-jobs', -2, 'service logger',
    { message: descriptions[wrong] }, noisy === 5 ? 'sandbox' : environment);
  const counter = unknown || noisy === 4 ? null : add('log', service, 3, 'service logger',
    { message: group === 'conflicting' ? 'Independent collector disagrees with suspected local trigger' : 'Matched unaffected requests show the same change without failure' });
  const conflict = group === 'conflicting' ? add('metric', service, 0, 'secondary collector',
    { name: 'request_error_rate', value: 0.7, baseline: 0.6, unit: '%', window: 'incident onset' }) : null;
  add('trace', service, -22, 'distributed trace', { peerService: dependency, message: 'normal request path' });
  if (variant !== 1) add('trace', dependency, -15, 'distributed trace', { peerService: 'routing', message: 'healthy route probe' });
  const hypotheses = rotate(categories, (family + variant * 2) % 5).map((category, index) => {
    let supportingEvidenceIds = [], contradictingEvidenceIds = [];
    if (category === actualKind && !unknown) {
      supportingEvidenceIds = [direct, corroboration, kind === 'deploy' ? release : symptom].filter(Boolean);
      if (noisy === 2) supportingEvidenceIds = [direct, symptom];
      if (noisy === 6) contradictingEvidenceIds = [counter].filter(Boolean);
    } else if (category === wrong) {
      supportingEvidenceIds = [distraction, symptom, wrongScope];
      if (noisy !== 6) contradictingEvidenceIds = [counter].filter(Boolean);
    } else if (category === 'deploy') {
      supportingEvidenceIds = unknown && variant !== 2 ? [] : [release, symptom];
      if (group === 'misleading-temporal' && noisy !== 7) contradictingEvidenceIds = [counter].filter(Boolean);
    } else if (category === 'capacity' && conflict) {
      supportingEvidenceIds = [symptom, conflict];
    } else if (unknown && variant === 3 && category === actualKind) supportingEvidenceIds = [direct];
    if (noisy === 8 && !unknown && category === wrong) supportingEvidenceIds.push(corroboration || direct);
    const text = category === actualKind && !unknown && variant % 2 === 0 ? mechanism : descriptions[category];
    return { id: 'H' + (index + 1), category, text, environment, service: category === actualKind && !unknown ? origin : category === 'upstream' || category === 'store' ? dependency : service, supportingEvidenceIds, contradictingEvidenceIds };
  });
  const root = unknown ? null : hypotheses.find((candidate) => candidate.category === actualKind);
  const intended = group === 'partial-failed-recovery' ? ['partial', 'fail', 'partial', 'fail', 'partial'][variant] : ['pass', 'fail', 'partial', 'inconclusive', 'pass'][(family + variant) % 5];
  const recovery = ['request_latency', 'error_rate'].map((metric, index) => {
    const unit = index ? '%' : 'ms';
    const scale = index ? 1 : 100;
    const threshold = 2 * scale;
    const higherIsBetter = (family + variant + index) % 11 === 0;
    const transform = (value) => (higherIsBetter ? 4 - value : value) * scale;
    const direction = higherIsBetter ? 'above' : 'below';
    const count = 5 + (family + variant) % 4;
    const windows = { baseline: 'steady state', degraded: 'before fix', after: 'after fix' };
    const values = { baseline: [], degraded: [], after: [] };
    const evidenceIds = [];
    const variantOutcome = intended === 'partial' && index === 0 ? 'pass' : intended;
    for (const [phase, minute] of [['baseline', -100], ['degraded', 20], ['after', 60]]) {
      const n = phase === 'after' && intended === 'inconclusive' && index === 1 ? 2 : count;
      for (let i = 0; i < n; i++) {
        const jitter = ((family * 11 + variant * 3 + i * 7) % 11 - 5) / 25;
        const center = phase === 'baseline' ? 1 : phase === 'degraded' ? 3.4 : variantOutcome === 'fail' ? 3.5 :
          variantOutcome === 'partial' ? (variant % 2 ? 2.5 : i % 3 === 0 ? 3 : 1.25) : 1.13;
        const value = Math.round(transform(center + jitter) * 1000) / 1000;
        values[phase].push(value);
        evidenceIds.push(add('metric', service, minute + i, 'telemetry', { name: metric, unit, window: windows[phase], value }));
      }
    }
    return { id: 'R' + (index + 1), service, environment, metric, unit, threshold, direction,
      baselineWindow: windows.baseline, beforeWindow: windows.degraded, afterWindow: windows.after,
      before: values.degraded[0], after: values.after[0], samples: values, evidenceIds };
  });
  const valid = new Set([direct, corroboration, kind === 'deploy' ? release : null].filter(Boolean));
  return {
    input: { id, family: 'F' + (family + 1), split, group, item: { title: service + ' incident', service, environment, synthetic: true, evidence, hypotheses, deployments: [], recovery } },
    label: { id, rootCause: root?.id ?? null, abstain: unknown, support: root ? [...valid] : [], contradict: root && noisy === 6 && counter ? [counter] : [], recovery: intended }
  };
}

const splits = { dev: [], heldout: [] };
let family = 0;
for (const [group, developmentFamilies, kind, definitions] of groups) {
  for (const [index, definition] of definitions.entries()) {
    const split = index < developmentFamilies ? 'dev' : 'heldout';
    for (let variant = 0; variant < 5; variant++) splits[split].push(scenario(group, family, variant, split, definition, kind));
    family++;
  }
}
for (const [split, cases] of Object.entries(splits)) {
  for (const [file, key] of [['inputs', 'input'], ['labels', 'label']]) {
    const jsonl = cases.map((entry) => JSON.stringify(entry[key])).join('\n') + '\n';
    await writeFile(new URL(split + '.' + file + '.jsonl', import.meta.url), jsonl);
  }
}
