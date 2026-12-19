import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { challengeCases } from './challenge.js';
import { primaryCases } from './primary.js';
import { hash } from './common.js';

const base = new URL('./', import.meta.url);
export const splits = ['development', 'validation', 'final', 'challenge'];
export const casesFor = (split) => {
  if (!splits.includes(split)) throw new Error('Unknown split ' + split);
  return split === 'challenge' ? challengeCases() : primaryCases(split);
};
const fields = (data, keys) => Object.fromEntries(keys.filter((key) => Object.hasOwn(data, key)).map((key) => [key, data[key]]));
export function project(item) {
  return structuredClone({
    ...fields(item, ['title', 'service', 'environment', 'synthetic']),
    evidence: item.evidence.map((e) => ({
      ...fields(e, ['id', 'service', 'environment', 'observedAt', 'eventTime', 'ingestedAt', 'clockOffsetMs', 'clockUncertaintyMs', 'observationKey', 'type', 'source', 'provenance']),
      payload: fields(e.payload, ['name', 'window', 'value', 'unit', 'channel', 'baseline', 'direction', 'message', 'severity', 'status', 'peerService', 'durationMs', 'release', 'polarity'])
    })),
    hypotheses: item.hypotheses.map((h) => fields(h, ['id', 'text', 'service', 'category', 'tags', 'supportingEvidenceIds', 'contradictingEvidenceIds'])),
    recovery: item.recovery.map((r) => ({
      ...fields(r, ['id', 'service', 'environment', 'metric', 'unit', 'threshold', 'direction', 'baselineWindow', 'beforeWindow', 'afterWindow', 'evidenceIds', 'incidentTime', 'fixTime']),
      windowBounds: fields(r.windowBounds, [r.baselineWindow, r.beforeWindow, r.afterWindow])
    })),
    deployments: []
  });
}
export function describe(split) {
  const inputs = createHash('sha256'), labels = createHash('sha256');
  const counts = {}, families = new Set(), ids = new Set(), exact = new Set(), structures = new Set();
  let total = 0, absent = 0, censored = 0;
  for (const { id, family, group, item, label } of casesFor(split)) {
    const projection = project(item);
    if (ids.has(id)) throw new Error('Duplicate case id ' + id);
    ids.add(id);
    inputs.update(JSON.stringify({ id, family, group, item: projection }) + '\n');
    labels.update(JSON.stringify({ id, label }) + '\n');
    families.add(family);
    exact.add(hash(JSON.stringify(projection)));
    structures.add(item.evidence.slice(0, 22).map((e) => e.type).join('/'));
    counts[group] = (counts[group] || 0) + 1;
    total++;
    absent += Number(label.absent);
    censored += Number(label.censored);
  }
  return { total, counts, families: [...families], exactUnique: exact.size, signatures: [...structures].sort(), absent, censored,
    inputs: inputs.digest('hex'), labels: labels.digest('hex') };
}
export function manifest() {
  const sources = ['primary.js', 'challenge.js', 'common.js', 'data.js', 'protocol.md'];
  return {
    version: '2.0.0',
    sources: Object.fromEntries(sources.map((file) => [file, hash(readFileSync(new URL(file, base), 'utf8').replaceAll('\r\n', '\n'))])),
    splits: Object.fromEntries(splits.map((split) => [split, describe(split)]))
  };
}
export function verifyV2(only) {
  const expected = JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8'));
  for (const [path, digest] of Object.entries(expected.sources)) {
    if (hash(readFileSync(new URL(path, base), 'utf8').replaceAll('\r\n', '\n')) !== digest) throw new Error('Frozen v2 source changed: ' + path);
  }
  for (const split of only ? [only] : splits) {
    if (JSON.stringify(describe(split)) !== JSON.stringify(expected.splits[split])) throw new Error('Frozen v2 split changed: ' + split);
  }
  return expected;
}
if (process.argv[1] && process.argv[1].replaceAll('\\', '/').endsWith('/overnight/data.js')) {
  if (process.argv[2] === 'freeze') {
    writeFileSync(new URL('manifest.json', base), JSON.stringify(manifest(), null, 2) + '\n', { flag: 'wx' });
  } else {
    const frozen = verifyV2();
    console.table(Object.fromEntries(Object.entries(frozen.splits).map(([split, m]) => [split, { cases: m.total, families: m.families.length, unique: m.exactUnique, absent: m.absent, censored: m.censored }])));
  }
}
