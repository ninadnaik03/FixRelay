import { writeFileSync } from 'node:fs';
import { rankHypotheses } from '../../server/src/domain/hypotheses.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';

const historical = [
  {
    id: 'cloudflare-2019-07-02',
    url: 'https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/',
    section: 'What happened, through the 14:00 UTC diagnosis',
    service: 'edge',
    observations: [
      ['C1', 'deploy', 'edge', '2019-07-02T13:42:00Z', 'A WAF rule change rolled out.'],
      ['C2', 'note', 'edge', '2019-07-02T13:45:00Z', 'An external WAF check paged on-call staff.'],
      ['C3', 'log', 'edge', '2019-07-02T14:00:00Z', 'Responders reported WAF errors and corroborated the affected component through live CPU data and process tracing.']
    ],
    candidates: [
      ['deploy', 'WAF rule change overloaded edge workers', ['C1', 'C3']],
      ['upstream', 'Upstream origin requests failed', ['C2']],
      ['capacity', 'General edge traffic surge exhausted CPU', ['C2']]
    ],
    expected: { root: 'H1', recovery: 'inconclusive' }
  },
  {
    id: 'github-2018-10-21',
    url: 'https://github.blog/news-insights/company-news/oct21-post-incident-analysis/',
    section: 'Background and the 22:52 to 22:54 UTC timeline',
    service: 'github-app',
    observations: [
      ['G1', 'note', 'network', '2018-10-21T22:52:00Z', 'Optical maintenance interrupted connectivity between a hub and the primary data center.'],
      ['G2', 'note', 'github-app', '2018-10-21T22:52:00Z', 'Database leadership moved. Application writes began routing to a different region.'],
      ['G3', 'note', 'github-app', '2018-10-21T22:54:00Z', 'Multiple monitoring alerts appeared.']
    ],
    candidates: [
      ['config', 'Application configuration change', ['G3']],
      ['upstream', 'Network partition triggered cross-region database failover', ['G1', 'G2']],
      ['store', 'Storage saturation without a topology change', ['G3']]
    ],
    expected: { root: 'H2', recovery: 'inconclusive' }
  }
];

const environment = 'public-postmortem';
const result = historical.map(({ id, url, section, service, observations, candidates, expected }) => {
  const item = {
    title: id, service, environment, synthetic: false,
    evidence: observations.map(([id, type, scope, observedAt, message]) => ({
      id, type, service: scope, environment, observedAt, payload: { message },
      source: 'Responder account in public postmortem', provenance: url
    })),
    hypotheses: candidates.map(([category, text, supportingEvidenceIds], index) => ({
      id: 'H' + (index + 1), category, text, supportingEvidenceIds, service, environment
    })),
    recovery: []
  };
  return { id, url, section, item, expected, ranking: rankHypotheses(item), recovery: aggregateRecovery(item) };
});
writeFileSync(new URL('results.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
for (const entry of result) console.log(entry.id, entry.ranking.abstain ? entry.ranking.reason : entry.ranking.ranked[0]?.text, entry.recovery.classification);
