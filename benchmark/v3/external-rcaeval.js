import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { crc32, inflateRawSync } from 'node:zlib';
import { adaptMetrics } from '../overnight/rcaeval.js';
import { openDiagnosis } from '../../server/src/domain/open-set.js';

// Explicit evaluator labels transcribed from the RCAEval maintainers' case index.
// ZIP member names route the file only. Neither they nor these labels reach diagnosis.
const index = [
  { id: 'E01', member: 'adservice_loss/1', expectedService: 'adservice', injectionTime: 1693322053 },
  { id: 'E02', member: 'adservice_loss/2', expectedService: 'adservice', injectionTime: 1693316537 },
  { id: 'E03', member: 'currencyservice_cpu/1', expectedService: 'currencyservice', injectionTime: 1685514134 },
  { id: 'E04', member: 'currencyservice_cpu/2', expectedService: 'currencyservice', injectionTime: 1685518566 }
];

export function readZipMembers(buffer, wanted) {
  // Read only complete local members of this standard ZIP; no files are extracted to disk.
  if (buffer.length > 34000000) throw new Error('RCAEval input exceeds the download bound');
  const found = new Map();
  let position = 0;
  while (position + 30 <= buffer.length && buffer.readUInt32LE(position) === 0x04034b50) {
    const flags = buffer.readUInt16LE(position + 6);
    const codec = buffer.readUInt16LE(position + 8);
    const checksum = buffer.readUInt32LE(position + 14);
    const size = buffer.readUInt32LE(position + 18);
    const nameLength = buffer.readUInt16LE(position + 26);
    const extraLength = buffer.readUInt16LE(position + 28);
    const name = buffer.subarray(position + 30, position + 30 + nameLength).toString('utf8');
    const start = position + 30 + nameLength + extraLength;
    if ((flags & 9) !== 0 || start + size > buffer.length) break;
    position = start + size;
    if (!wanted.has(name)) continue;
    const compressed = buffer.subarray(start, position);
    if (codec !== 0 && codec !== 8) throw new Error('Unsupported ZIP member codec');
    const bytes = codec === 0 ? compressed : inflateRawSync(compressed, { maxOutputLength: 8000000 });
    if (crc32(bytes) !== checksum) throw new Error('RCAEval member failed CRC verification');
    found.set(name, bytes.toString('utf8'));
  }
  return found;
}

const memberOf = (row, file) => 'RE1-OB/' + row.member + '/' + file;
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
function metricBaseline(item) {
  const byMetric = new Map();
  for (const { service, payload } of item.evidence) {
    const key = JSON.stringify([service, payload.name]);
    if (!byMetric.has(key)) byMetric.set(key, { service, baseline: payload.baseline, values: [] });
    byMetric.get(key).values.push(payload.value);
  }
  const byService = new Map(item.hypotheses.map((h) => [h.service, 0]));
  for (const { service, baseline, values } of byMetric.values()) {
    const center = median(values);
    const delta = Math.abs(center - baseline) / Math.max(1e-8, Math.abs(center) + Math.abs(baseline));
    byService.set(service, Math.max(byService.get(service), delta));
  }
  return [...byService].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).map(([key]) => key);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/v3/external-rcaeval.js')) {
  if (statSync(process.argv[2]).size > 34000000) throw new Error('RCAEval input exceeds the download bound');
  const archive = readFileSync(process.argv[2]);
  const wanted = new Set(index.flatMap((row) => [memberOf(row, 'data.csv'), memberOf(row, 'inject_time.txt')]));
  const members = readZipMembers(archive, wanted);
  const rows = index.map((entry) => {
    const csv = members.get(memberOf(entry, 'data.csv'));
    const timeOfInjection = Number(members.get(memberOf(entry, 'inject_time.txt')));
    if (!csv || !Number.isFinite(timeOfInjection)) throw new Error('Required complete ZIP member missing: ' + entry.id);
    const item = adaptMetrics(csv, { timeOfInjection, affectedService: 'frontend' });
    const diagnosis = openDiagnosis(item);
    const baseline = metricBaseline(item);
    if (timeOfInjection !== entry.injectionTime) throw new Error('RCAEval case index injection time differs');
    return {
      id: entry.id, observations: item.evidence.length, candidates: item.hypotheses.length, rootPresent: baseline.includes(entry.expectedService),
      sourceDigest: createHash('sha256').update(csv).digest('hex'), expectedService: entry.expectedService,
      abstain: diagnosis.abstain, reason: diagnosis.reason,
      predictedService: diagnosis.abstain ? null : item.hypotheses.find((h) => h.id === diagnosis.ranked[0].id)?.service,
      relativeChangeBaselineRank: baseline.indexOf(entry.expectedService) + 1
    };
  });
  const report = {
    source: 'https://zenodo.org/records/14590730/files/RE1-OB.zip', labels: 'https://huggingface.co/datasets/phamquiluan/RCAEval',
    archiveBytesRead: archive.length, completeCaseMembers: rows.length, rows,
    accepted: rows.filter((row) => !row.abstain).length,
    acceptedAccuracy: rows.some((row) => !row.abstain) ? rows.filter((row) => row.predictedService === row.expectedService).length /
      rows.filter((row) => !row.abstain).length : null,
    relativeChangeBaselineTop1: rows.filter((row) => row.relativeChangeBaselineRank === 1).length
  };
  writeFileSync(new URL('./results/rcaeval.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
