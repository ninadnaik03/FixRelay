import { readFileSync } from 'node:fs';
import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { hash } from './common.js';

const numeric = (value) => value.trim() ? Number(value) : NaN;
const parseLine = (line) => {
  const quoted = line.match(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g) || [];
  return quoted.map((value, index) => {
    const field = index === 0 ? value : value.slice(1);
    return field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field;
  });
};

export function adaptMetrics(csv, { timeOfInjection, affectedService, limit = 12 }) {
  if (!Number.isFinite(timeOfInjection)) throw new Error('Supply a Unix-second injection timestamp from metadata');
  if (typeof affectedService !== 'string' || !affectedService) throw new Error('Supply the affected entry service from the monitoring context');
  const environment = 'rcaeval-lab';
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = parseLine(header.replace(/^\uFEFF/, ''));
  const timeColumn = columns.indexOf('time');
  if (timeColumn < 0) throw new Error('Expected RCAEval time column');
  const data = lines.map((line) => parseLine(line))
    .filter((row) => row.length === columns.length && Number.isFinite(numeric(row[timeColumn])));
  const pre = data.filter((row) => numeric(row[timeColumn]) < timeOfInjection).slice(-120);
  const post = data.filter((row) => numeric(row[timeColumn]) >= timeOfInjection).slice(0, 120);
  if (!pre.length || !post.length) throw new Error('No observations on both sides of the supplied timestamp');
  const evidence = [], candidates = new Set();
  const metrics = new Map();
  for (const [index, column] of columns.entries()) {
    if (index === timeColumn || !column.includes('_')) continue;
    const boundary = column.indexOf('_');
    const service = column.slice(0, boundary);
    const name = column.slice(boundary + 1);
    candidates.add(service);
    if (!metrics.has(service)) metrics.set(service, []);
    metrics.get(service).push({ index, name });
  }
  for (const [service, columns] of metrics) for (const { index, name } of columns.slice(0, limit)) {
    const before = pre.map((row) => numeric(row[index])).filter(Number.isFinite).sort((a, b) => a - b);
    if (before.length < 5) continue;
    const baseline = before[Math.floor(before.length / 2)];
    for (const row of post.filter((_, index) => index % 15 === 0)) {
      const value = numeric(row[index]);
      if (!Number.isFinite(value)) continue;
      evidence.push({ id: 'M' + (evidence.length + 1), service, environment, type: 'metric',
        observedAt: new Date(numeric(row[timeColumn]) * 1000).toISOString(), source: 'RCAEval time series',
        provenance: 'Published RCAEval tabular sample', payload: { name, value, baseline, unit: 'source unit', window: 'after onset' } });
    }
  }
  return { title: 'RCAEval metric replay', service: affectedService, environment, synthetic: false, evidence, recovery: [], deployments: [],
    hypotheses: [...candidates].sort().map((service, index) => ({ id: 'H' + (index + 1), text: 'Anomaly in ' + service, service,
      supportingEvidenceIds: [], contradictingEvidenceIds: [] })) };
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/overnight/rcaeval.js')) {
  const [file, injection, affectedService] = process.argv.slice(2);
  const csv = readFileSync(file, 'utf8');
  const item = adaptMetrics(csv, { timeOfInjection: Number(injection), affectedService });
  const result = rankHypotheses(item);
  console.log(JSON.stringify({ inputDigest: hash(csv), candidates: item.hypotheses.length, observations: item.evidence.length,
    abstain: result.abstain, reason: result.reason }, null, 2));
}
