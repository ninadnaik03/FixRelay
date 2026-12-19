import { readFileSync, writeFileSync } from 'node:fs';
import { cases } from './generate.js';
import { verify } from './integrity.js';
import { panel, revised, scoreCase } from './score.js';
import { count, ratio, unknownDetection } from './metrics.js';

const results = new URL('./results/', import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, results), 'utf8'));
const decision = read('decision.json');
const validation = new Map();
for (const { item, label } of cases('validation')) {
  const length = item.hypotheses.length;
  if (!validation.has(length)) validation.set(length, { n: 0, omitted: 0, positions: Array(length).fill(0) });
  const cell = validation.get(length);
  cell.n++;
  cell.omitted += Number(label.absent);
  for (const [index, h] of item.hypotheses.entries()) cell.positions[index] += Number(label.roots.includes(h.id));
}
const rank = revised(decision.policy);
const audits = {};
for (const split of ['final', 'challenge']) {
  verify();
  const entries = panel(cases(split));
  const considered = entries.filter((entry) => entry.label.roots.length);
  const positions = count(considered, ({ item, label }) => {
    const cell = validation.get(item.hypotheses.length);
    return label.roots.includes(item.hypotheses[cell.positions.indexOf(Math.max(...cell.positions))].id);
  });
  const countOnly = unknownDetection(entries.map(({ item, label }) => ({
    score: validation.get(item.hypotheses.length).omitted / validation.get(item.hypotheses.length).n, absent: label.absent
  })), (row) => row.score);
  const forced = considered.map((entry) => {
    const item = { ...entry.item, hypotheses: entry.item.hypotheses.filter((h) => !entry.label.roots.includes(h.id)) };
    return scoreCase({ ...entry, item, label: { ...entry.label, roots: [], absent: true } }, rank);
  });
  const marker = (item, primaryOnly) => {
    const tally = new Map();
    for (const e of item.evidence) {
      if (e.payload.mode !== 'local' || e.payload.status !== 'error' || !e.payload.incidentSignal ||
        (primaryOnly && e.payload.trust !== 'primary')) continue;
      const key = e.service + '/' + e.payload.incidentSignal;
      if (!tally.has(key)) tally.set(key, new Set());
      tally.get(key).add(e.payload.independenceKey || e.source);
    }
    return { ranked: item.hypotheses.map((h) => ({ id: h.id, score: tally.get(h.service + '/' + h.category)?.size || 0 }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)), abstain: false };
  };
  const matching = (filter) => ratio(count(considered, (entry) => scoreCase(entry, (item) => marker(item, filter)).rank === 1), considered.length);
  audits[split] = { cases: entries.length, countOnlyMissingDetection: countOnly, positionsOnlyTop1: ratio(positions, considered.length),
    uniqueScopeSignalTop1: matching(false), primarySignalTop1: matching(true),
    forcedRemovalAbstention: ratio(count(forced, (row) => !row.accepted), forced.length),
    structuralSimilarity: read(split + '/results.json').similarity };
}
writeFileSync(new URL('integrity-audit.json', results), JSON.stringify({
  methodology: 'Exploratory controls on fixed panels after freezing the engine. The count and position shortcuts are fit on validation. Injected omissions are prepared by the evaluator before invoking diagnosis.',
  audits
}, null, 2) + '\n');
console.log(JSON.stringify(audits, null, 2));
