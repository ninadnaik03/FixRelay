import { fixtures } from './fixtures.js';
import { correlate } from '../domain/correlation.js';
import { rankHypotheses } from '../domain/hypotheses.js';
import { aggregateRecovery } from '../domain/recovery.js';

export function replay(cases = fixtures) {
  const results = cases.map(({ id, expected, item }) => {
    const findings = correlate(item);
    const ranking = rankHypotheses(item);
    const recovery = aggregateRecovery(item);
    const actual = { top: ranking.abstain ? null : ranking.ranked[0]?.id || null, abstain: ranking.abstain, contradiction: findings.some((entry) => entry.type === 'contradiction'), recovery: recovery.classification };
    const passed = Object.entries(expected).every(([key, value]) => actual[key] === value);
    return { id, expected, actual, passed };
  });
  return { total: results.length, passed: results.filter((result) => result.passed).length, results };
}
