import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const frozen = (filename) => readFileSync(new URL('v1/' + filename, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
export const manifest = JSON.parse(frozen('manifest.json'));

export function verifyFreeze() {
  for (const [filename, hash] of Object.entries(manifest.sha256)) {
    if (createHash('sha256').update(frozen(filename)).digest('hex') !== hash) throw new Error('Frozen benchmark file changed: ' + filename);
  }
}

const pick = (record, fields) => Object.fromEntries(fields.filter((key) => Object.hasOwn(record, key)).map((key) => [key, record[key]]));

export function runtimeInput(item) {
  return structuredClone({
    ...pick(item, ['title', 'service', 'environment', 'synthetic']),
    evidence: item.evidence.map((entry) => ({
      ...pick(entry, ['id', 'type', 'source', 'service', 'environment', 'observedAt', 'provenance']),
      payload: pick(entry.payload, ['name', 'message', 'value', 'baseline', 'unit', 'window', 'direction', 'peerService', 'component', 'release', 'revision'])
    })),
    hypotheses: item.hypotheses.map((entry) => pick(entry, ['id', 'text', 'category', 'service', 'environment', 'supportingEvidenceIds', 'contradictingEvidenceIds'])),
    recovery: item.recovery.map((entry) => ({
      ...pick(entry, ['id', 'service', 'environment', 'metric', 'unit', 'threshold', 'direction', 'baselineWindow', 'beforeWindow', 'afterWindow', 'before', 'after', 'evidenceIds']),
      ...(entry.samples ? { samples: pick(entry.samples, ['baseline', 'degraded', 'after']) } : {})
    })),
    deployments: (item.deployments || []).map((entry) => ({
      ...pick(entry, ['id', 'owner', 'repo', 'sha']),
      verification: {
        ...pick(entry.verification || {}, ['status']),
        files: (entry.verification?.files || []).map((file) => pick(file, ['filename', 'status', 'patchAvailable', 'patchTruncated']))
      }
    }))
  });
}

export function loadSplit(split) {
  if (!['dev', 'heldout'].includes(split)) throw new Error('Expected split dev or heldout');
  const read = (kind) => frozen(split + '.' + kind + '.jsonl').trimEnd().split('\n').map((line) => JSON.parse(line));
  const inputs = read('inputs');
  const labels = new Map(read('labels').map((label) => [label.id, label]));
  if (labels.size !== inputs.length || new Set(inputs.map((entry) => entry.id)).size !== inputs.length || inputs.some((entry) => !labels.has(entry.id) || entry.split !== split)) throw new Error('Invalid fixture/label join');
  return inputs.map((entry) => ({ ...entry, item: runtimeInput(entry.item), label: labels.get(entry.id) }));
}
