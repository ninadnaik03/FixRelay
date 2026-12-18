import { coverage } from './coverage.js';
import { conflicts } from './conflicts.js';

export function handoff(item) {
  const lines = [`# ${item.title}`, `Service: ${item.service}; environment: ${item.environment}`, `Synthetic scenario: ${item.synthetic ? 'yes' : 'no'}`, '## Observed facts'];
  for (const entry of item.evidence) lines.push(`- [${entry.id}] ${entry.type} from ${entry.source} at ${entry.observedAt}; provenance: ${entry.provenance}; payload: ${JSON.stringify(entry.payload)}`);
  lines.push('## Unverified hypotheses');
  for (const hypothesis of item.hypotheses) lines.push(`- ${hypothesis.text}`);
  lines.push('## Conflicts');
  for (const conflict of conflicts(item)) lines.push(`- ${conflict.evidenceIds.join(', ')}: ${conflict.reason}`);
  lines.push('## Missing information');
  for (const missing of coverage(item).missing) lines.push(`- ${missing} evidence`);
  lines.push('Investigate in code; cite evidence IDs and distinguish observations from hypotheses.');
  return lines.join('\n');
}
