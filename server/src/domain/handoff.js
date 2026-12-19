import { coverage } from './coverage.js';
import { conflicts } from './conflicts.js';
import { rankHypotheses } from './hypotheses.js';
import { aggregateRecovery } from './recovery.js';

const repair = {
  deploy: ['Compare changed request paths with the last known healthy version. Reproduce on the implicated version before patching.', 'Add a test that fails on the implicated version and passes with the proposed repair.'],
  config: ['Read the effective configuration in the affected environment. Compare with the last known healthy values and validate any proposed change in staging.', 'Test configuration parsing, environment overrides, and safe defaults.'],
  upstream: ['Replay the affected call with provider errors and timeouts. Check caller deadlines, retry limits, and fallback behavior.', 'Test timeout, throttling, and recovery of the dependency without retry amplification.'],
  store: ['Inspect query, queue, or resource telemetry before changing limits. Reproduce with a representative load and check data integrity.', 'Test a saturated dependency and verify bounded wait time and data consistency.']
};

export function buildHandoff(item, options = {}) {
  const evidenceReferences = [];
  const cite = (ids) => {
    evidenceReferences.push(...ids);
    return ids.length ? ` [${ids.join(', ')}]` : '';
  };
  const lines = [`# ${item.title}`, `Service: ${item.service}; environment: ${item.environment}`, `Synthetic scenario: ${item.synthetic ? 'yes' : 'no'}`, '## Observed facts'];
  for (const entry of item.evidence) lines.push(`-${cite([entry.id])} ${entry.type} from ${entry.source} at ${entry.observedAt}; provenance: ${entry.provenance}; payload: ${JSON.stringify(entry.payload)}`);
  lines.push('## Unverified hypotheses');
  for (const hypothesis of item.hypotheses) lines.push(`- ${hypothesis.text}`);
  lines.push('## Evidence-ranked priorities');
  const ranking = options.ranking || rankHypotheses(item);
  lines.push(ranking.abstain ? `- Abstain: ${ranking.reason}` : `- Leading hypothesis: ${ranking.ranked[0].text} (${ranking.ranked[0].score} evidence points)`);
  if (ranking.unknown?.evidenceIds.length) lines.push(`- Unexplained diagnostics${cite(ranking.unknown.evidenceIds)}`);
  for (const recommendation of options.acquisition || []) lines.push(`- Collect next on ${recommendation.service}: ${recommendation.recommendation}. ${recommendation.reason}.`);
  for (const candidate of ranking.ranked) lines.push(`- ${candidate.text}: ${candidate.score} heuristic points. ${candidate.contributions.map((part) => `${part.points > 0 ? '+' : ''}${part.points} ${part.reason}${cite(part.evidenceIds)}`).join(' | ') || 'No assessable links'}`);
  lines.push('## Verified code references');
  for (const deployment of item.deployments || []) {
    lines.push(`- ${deployment.owner}/${deployment.repo}@${deployment.sha}: ${deployment.verification?.status || 'unknown'}`);
    if (deployment.verification?.status === 'verified') for (const file of deployment.verification.files || []) lines.push(`  - ${file.filename} (${file.status}); patch ${file.patchAvailable ? file.patchTruncated ? 'truncated' : 'available' : 'unavailable'}`);
  }
  lines.push('## Conflicts');
  for (const conflict of conflicts(item)) lines.push(`- ${conflict.reason}${cite(conflict.evidenceIds)}`);
  lines.push('## Missing information');
  for (const missing of coverage(item).missing) lines.push(`- ${missing} evidence`);
  const category = item.hypotheses.find((candidate) => candidate.id === ranking.ranked[0]?.id)?.category;
  const plan = !ranking.abstain && repair[category] ? repair[category] : ['Acquire comparable observations that distinguish the top candidates. Reproduce the failing path in an isolated environment.', 'Create a regression test for the smallest reproducible failure once the failing path is known.'];
  lines.push('## Investigation and proposed repair', `1. ${plan[0]}`, '2. Check GitHub verified paths above for relevance, then verify any other paths against the repository before citing them.', '3. Review the smallest repair with the service owner and stage the rollout.', '## Proposed regression tests', `- ${plan[1]}`);
  lines.push('## Recovery acceptance criteria');
  for (const record of item.recovery || []) lines.push(`- ${record.metric}: ${record.classification}; ${record.reason}; threshold ${record.direction} ${record.threshold} ${record.unit}; windows ${record.beforeWindow} -> ${record.afterWindow || 'missing'}`);
  const recovery = options.recovery || aggregateRecovery(item);
  lines.push(`- Current assessment: ${recovery.reason}${cite(recovery.evidenceIds)}`, '- Before accepting recovery, require stable baseline, degraded and post-fix windows on every required metric.', '## Rollback conditions', '- Pause rollout if a required metric breaches its threshold, worsens after mitigation, or loses telemetry. Follow the service owner’s rollback procedure if impact persists. Recheck every required metric after rollback.');
  return { prompt: lines.join('\n'), evidenceReferences };
}

export function handoff(item) { return buildHandoff(item).prompt; }
