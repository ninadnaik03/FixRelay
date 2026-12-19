const at = (minute) => new Date(Date.UTC(2026, 0, 20, 11, 25 + minute)).toISOString();
const make = ({ title, services, metric, unit, points, rollbackIndex, category, rival, file, action, threshold, after, description }) => {
  const [service, dependency] = services;
  const rows = [
    ['D1', 'deploy', service, 'CI/CD', 'Release r42 recorded', { mode: 'context' }, 3],
    ['M1', 'metric', service, 'Monitoring', metric + ' above baseline', { name: metric, value: Math.max(...points), unit }, 17],
    ['L1', 'log', service, 'Service logs', description, { mode: 'local', incidentSignal: category, status: 'error', trust: 'primary' }, 18],
    ['T1', 'trace', service, 'Trace sampler', service + ' to ' + dependency + ' trace captured', { mode: 'local', incidentSignal: category, status: 'error', trust: 'primary' }, 19],
    ['M2', 'metric', dependency, 'Dependency monitor', rival + ' check within threshold', { mode: 'local', incidentSignal: rival, status: 'ok', polarity: 'normal', trust: 'primary' }, 20],
    ['D2', 'deploy', service, 'CI/CD', action + ' applied', { mode: 'context', action: action.toLowerCase() }, 25],
  ];
  const environment = 'staging';
  const evidence = rows.map(([id, type, name, source, message, payload, minute]) => ({
    id, type, service: name, environment, source, observedAt: at(minute), eventTime: at(minute),
    payload: { ...payload, message, independenceKey: source }, provenance: 'Deterministic site demonstration',
  }));
  const name = category === 'deployment' ? 'Deployment regression' : 'External dependency failure';
  const hypotheses = [{ id: 'H1', text: name, category, service, environment }, { id: 'H2', text: 'Downstream ' + rival, category: rival, service: dependency, environment }];
  return { title, services, metric, unit, points, rollbackIndex, file, action, description, threshold, after, evidence, item: { service, environment, evidence, hypotheses } };
};
const checkout = [670, 610, 680, 720, 880, 810, 750, 820, 890, 1030, 920, 1130, 1260, 1170, 1470, 1320, 1280, 1530, 1440, 1580, 1850, 1690, 1560, 1810, 2070, 1870, 2120, 2400, 2170, 1920, 2210, 1840, 1320, 820, 720, 745, 715, 737, 720, 700, 718, 750, 724, 711, 730, 716, 720, 720];
export const demoFixtures = [
  make({ title: 'Checkout latency', services: ['Checkout', 'Inventory', 'Payments'], metric: 'p95 latency', unit: 'ms', points: checkout, rollbackIndex: 32,
    category: 'deployment', rival: 'capacity', file: 'server/checkout/retry-policy.js', action: 'Rollback', threshold: 900, after: 720,
    description: 'Retry budget exhausted after release r42' }),
  make({ title: 'Search error rate', services: ['Search', 'Gateway', 'Catalog', 'Search CDN'], metric: 'Error rate', unit: '%',
    points: checkout.map((n, index) => Number(((n - 580) * (.004 + index % 4 * .00011)).toFixed(2))), rollbackIndex: 32,
    category: 'external', rival: 'network', file: 'server/search/fallback.js', action: 'Failover', threshold: 1, after: 0.59,
    description: 'Provider returned repeated timeout responses' }),
];
