import { writeFileSync } from 'node:fs';
import { casesFor, verifyV2 } from './data.js';

const frozen = verifyV2();
const read = (split) => {
  const seen = new Map();
  const output = [];
  for (const { id, family, item } of casesFor(split)) {
    const index = seen.get(family) || 0;
    seen.set(family, index + 1);
    if (index !== 2 && index !== 11) continue;
    const codes = item.evidence.map(({ type, payload }) => type + (type === 'metric' ? '/' + (payload.channel || 'onset') :
      type === 'trace' && payload.peerService ? '/dependency' : ''));
    const spans = new Set(codes.slice(0, -2).map((_, i) => codes.slice(i, i + 3).join(' ')));
    output.push({ id, spans });
  }
  return output;
};
const baseline = [...read('development'), ...read('validation')];
function jaccard(a, b) {
  const same = [...a].filter((entry) => b.has(entry)).length;
  return same / (a.size + b.size - same);
}
const rows = Object.fromEntries(['final', 'challenge'].map((split) => {
  const samples = read(split);
  const nearest = samples.map(({ id, spans }) => {
    let score = -1, matched;
    for (const reference of baseline) {
      const candidate = jaccard(spans, reference.spans);
      if (candidate > score) { score = candidate; matched = reference.id; }
    }
    return { id, matched, score };
  });
  const baseSignatures = new Set([...frozen.splits.development.signatures, ...frozen.splits.validation.signatures]);
  return [split, {
    sampled: samples.length, prefixOverlap: frozen.splits[split].signatures.filter((signature) => baseSignatures.has(signature)).length,
    uniquePrefixes: frozen.splits[split].signatures.length, highest: nearest.sort((a, b) => b.score - a.score)[0],
    medianNearest: nearest[Math.floor(nearest.length / 2)].score,
    nearAbove90: nearest.filter((row) => row.score >= 0.9).length, nearest
  }];
}));
writeFileSync(new URL('./results/similarity.json', import.meta.url), JSON.stringify({ references: baseline.length,
  method: 'Two fixed indices per family; nearest Jaccard on type, trace-role and metric-channel trigrams. Ignores raw IDs and service strings.', rows }, null, 2) + '\n');
console.table(Object.fromEntries(Object.entries(rows).map(([split, row]) => [split, { sampled: row.sampled, medianNearest: row.medianNearest,
  nearAbove90: row.nearAbove90, prefixOverlap: row.prefixOverlap, uniquePrefixes: row.uniquePrefixes }])));
