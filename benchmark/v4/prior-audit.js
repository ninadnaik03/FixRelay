import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { openDiagnosis } from './pr5/open-set.js';
import { cases } from '../v3/generate.js';
import { scoreCase } from '../v3/score.js';
import { summarize } from '../v3/metrics.js';
import { verify } from '../v3/integrity.js';
import { verifyV2 } from '../overnight/data.js';
import { verifyHistoricalArtifacts } from '../overnight/preservation.js';
import { verifyFreeze } from '../data.js';

const base = '8d578bc';
const canon = (s) => s.replaceAll('\r\n', '\n');
const hash = (s) => createHash('sha256').update(canon(s)).digest('hex');
const source = new URL('./pr5/', import.meta.url);
const snapshot = Object.fromEntries(readdirSync(source).map((file) => {
  const digest = hash(readFileSync(new URL(file, source), 'utf8'));
  if (digest !== hash(execFileSync('git', ['show', base + ':server/src/domain/' + file], { encoding: 'utf8' }))) {
    throw new Error('Snapshot does not match ' + base + ': ' + file);
  }
  return [file, digest];
}));
const historicalFiles = verifyHistoricalArtifacts();
verifyFreeze();
verifyV2();
verify();
const config = JSON.parse(readFileSync(new URL('../v3/results/decision.json', import.meta.url)));
const historic = JSON.parse(readFileSync(new URL('../v3/results/challenge/results.json', import.meta.url))).comparisons.revised;
const rows = [];
for (const entry of cases('challenge')) rows.push(scoreCase(entry, (item) => openDiagnosis(item, { ...config.policy, force: true }), { recovery: 'sparse' }));
const replay = summarize(rows);
for (const key of ['top1', 'top3', 'mrr', 'selective', 'coverage', 'absentRecall', 'knownRejection', 'attributionPrecision', 'attributionRecall']) {
  if (JSON.stringify(replay[key]) !== JSON.stringify(historic[key])) throw new Error('V3 replay differs for ' + key);
}
if (JSON.stringify(replay.recovery) !== JSON.stringify(historic.recovery)) throw new Error('V3 recovery replay differs');
const buckets = Object.fromEntries([
  ['absent', (r) => r.absent], ['listedEligible', (r) => r.listed && r.eligible], ['listedCensored', (r) => r.listed && !r.eligible],
  ['allListed', (r) => r.listed], ['all', () => true]
].map(([key, condition]) => {
  const subset = rows.filter(condition);
  const abstentions = subset.filter((r) => !r.accepted).length;
  return [key, { count: subset.length, abstentions, accepted: subset.length - abstentions, rejection: abstentions / subset.length }];
}));
const out = new URL('./results/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('prior-audit.json', out), JSON.stringify({ base, snapshot, historicalFiles, replay, buckets }, null, 2) + '\n');
console.table(buckets);
