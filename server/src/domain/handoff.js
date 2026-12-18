import { coverage } from './coverage.js';
import { conflicts } from './conflicts.js';
import { rankHypotheses } from './hypotheses.js';

export function handoff(item) {
  const lines = [`# ${item.title}`, `Service: ${item.service}; environment: ${item.environment}`, `Synthetic scenario: ${item.synthetic ? 'yes' : 'no'}`, '## Observed facts'];
  for (const entry of item.evidence) lines.push(`- [${entry.id}] ${entry.type} from ${entry.source} at ${entry.observedAt}; provenance: ${entry.provenance}; payload: ${JSON.stringify(entry.payload)}`);
  lines.push('## Unverified hypotheses');
  for (const hypothesis of item.hypotheses) lines.push(`- ${hypothesis.text}`);
  lines.push('## Evidence-ranked priorities');
  const ranking = rankHypotheses(item);
  lines.push(ranking.abstain ? `- Abstain: ${ranking.reason}` : `- Leading hypothesis: ${ranking.ranked[0].text} (${ranking.ranked[0].score} evidence points)`);
  for (const candidate of ranking.ranked) lines.push(`- ${candidate.text}: ${candidate.score} points; ${candidate.contributions.map((part) => `${part.reason} [${part.evidenceIds.join(', ')}]`).join('; ') || 'no assessable links'}`);
  lines.push('## Verified code references');
  for (const deployment of item.deployments || []) {
    lines.push(`- ${deployment.owner}/${deployment.repo}@${deployment.sha}: ${deployment.verification?.status || 'unknown'}`);
    if (deployment.verification?.status === 'verified') for (const file of deployment.verification.files || []) lines.push(`  - ${file.filename} (${file.status}); patch ${file.patchAvailable ? file.patchTruncated ? 'truncated' : 'available' : 'unavailable'}`);
  }
  lines.push('## Conflicts');
  for (const conflict of conflicts(item)) lines.push(`- ${conflict.evidenceIds.join(', ')}: ${conflict.reason}`);
  lines.push('## Missing information');
  for (const missing of coverage(item).missing) lines.push(`- ${missing} evidence`);
  lines.push('## Recovery acceptance criteria');
  for (const record of item.recovery || []) lines.push(`- ${record.metric}: ${record.classification}; ${record.reason}; threshold ${record.direction} ${record.threshold} ${record.unit}; windows ${record.beforeWindow} -> ${record.afterWindow || 'missing'}`);
  lines.push('Investigate in code; cite evidence IDs and distinguish observations from hypotheses.');
  return lines.join('\n');
}
