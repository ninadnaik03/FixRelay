import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const here = new URL('./', import.meta.url);
const publicFile = new URL('../../client/src/v5-results.json', here);
const digest = path => createHash('sha256').update(readFileSync(new URL(path, here))).digest('hex');
const readJson = url => JSON.parse(readFileSync(url, 'utf8'));
const splitCounts = { development: 125000, validation: 50000, calibration: 50000, final: 100000, challenge: 125000, adversarial: 50000 };
const evaluationSplits = ['final', 'challenge', 'adversarial'];
const sources = ['simulator.js', 'metrics.js', 'shard.js', 'run.js', '../../server/src/domain/diagnosis-v5.js'];

function rankingMetrics(m) {
  const { top1, top3, mrr } = m;
  return { top1, top3, mrr };
}

function project(full, integrity) {
  return {
    totalGenerated: full.totalGenerated,
    splitCounts: full.splitCounts,
    distinctFamilies: integrity.distinctFamilyConfigurations,
    exactInputDuplicates: integrity.exactObservedDuplicates,
    sourceDigests: Object.fromEntries(sources.map(path => [path, full.config.code[path]])),
    config: { weights: full.config.weights, probabilities: full.config.probabilities, threshold: full.config.threshold },
    evaluation: Object.fromEntries(evaluationSplits.map(name => {
      const split = full.evaluation[name];
      const row = split.methods.v5;
      const { incidents, listed, accepted, correctAccepted, selectiveAccuracy, coverage, correctYield, aurc, ece } = row;
      return [name, {
        count: split.count,
        incidents, listed, accepted, correctAccepted, ...rankingMetrics(row),
        selectiveAccuracy, coverage, correctYield, aurc, ece,
        riskCoverage: row.points.map(({ coverage, risk }) => ({ coverage, risk })),
        baselines: Object.fromEntries(['anomaly', 'temporal', 'fixed'].map(k => [k, rankingMetrics(split.methods[k])])),
      }];
    })),
  };
}

function verify(record) {
  assert.deepEqual(record.splitCounts, splitCounts);
  assert.equal(record.totalGenerated, Object.values(splitCounts).reduce((sum, n) => sum + n, 0));
  assert.equal(record.distinctFamilies, 25000);
  assert.equal(record.exactInputDuplicates, 0);
  assert.deepEqual(record.sourceDigests, Object.fromEntries(sources.map(path => [path, digest(path)])));
  for (const name of evaluationSplits) {
    const split = record.evaluation[name];
    assert.equal(split.count, splitCounts[name]);
    assert.equal(split.incidents, split.count);
    assert.ok(0 <= split.correctAccepted && split.correctAccepted <= split.accepted && split.accepted <= split.count);
    assert.equal(split.coverage, split.accepted / split.count);
    assert.equal(split.selectiveAccuracy, split.correctAccepted / split.accepted);
    assert.equal(split.correctYield, split.correctAccepted / split.count);
    assert.ok(split.listed > 0 && split.listed <= split.count && split.top1 <= split.top3 && split.top3 <= 1);
  }
}

const [mode, source] = process.argv.slice(2);
if (mode === '--from-run' || mode === '--write') {
  const results = new URL('results/', here);
  const load = name => readJson(source ? join(source, name) : new URL(name, results));
  const full = load('full-summary.json');
  const integrity = load('integrity.json');
  assert.equal(full.pilot, false);
  assert.equal(integrity.observedInputs, 500000);
  assert.equal(integrity.caseIds, 500000);
  for (const name of evaluationSplits) {
    let end = 0;
    for (const shard of full.evaluation[name].shards) {
      assert.equal(shard.start, end);
      assert.match(shard.digest, /^[0-9a-f]{64}$/);
      assert.ok(shard.end > shard.start);
      end = shard.end;
    }
    assert.equal(end * 20, splitCounts[name]);
  }
  const projected = project(full, integrity);
  verify(projected);
  if (mode === '--write') writeFileSync(publicFile, JSON.stringify(projected, null, 2) + '\n');
  else assert.deepEqual(projected, readJson(publicFile));
} else {
  assert.equal(mode, undefined, 'Use --from-run to verify a reproduced benchmark');
  verify(readJson(publicFile));
}
console.log('Verified the 500,000-case synthetic benchmark and public aggregate.');
