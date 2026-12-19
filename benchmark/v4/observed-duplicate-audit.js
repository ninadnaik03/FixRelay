import { writeFileSync } from 'node:fs';
import { cases } from './generate.js';
import { splits } from './families.js';
import { sha, verify } from './integrity.js';

verify();
const seen = new Map();
const report = { incidents: 0, withinSplitDuplicates: 0, crossSplitDuplicates: 0, bySplit: {} };
for (const split of Object.keys(splits)) {
  let incidents = 0;
  for (const { item } of cases(split)) {
    const { hypotheses, evidence, ...context } = item;
    const project = (collection, keys) => collection.map((entry) => {
      const record = { ...entry };
      for (const key of keys) delete record[key];
      return JSON.stringify(record);
    }).sort();
    const digest = sha(JSON.stringify({ ...context,
      hypotheses: project(hypotheses, ['id', 'supportingEvidenceIds', 'contradictingEvidenceIds']),
      evidence: project(evidence, ['id', 'observationKey']),
    }));
    const previous = seen.get(digest);
    if (!previous) seen.set(digest, split);
    else if (previous === split) report.withinSplitDuplicates++;
    else report.crossSplitDuplicates++;
    incidents++;
  }
  report.bySplit[split] = incidents;
  report.incidents += incidents;
}
report.uniqueObserved = seen.size;
writeFileSync(new URL('./results/observed-duplicates.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(report);
if (report.incidents !== 100000 || report.uniqueObserved !== report.incidents) process.exitCode = 1;
