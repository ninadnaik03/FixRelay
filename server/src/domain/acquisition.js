export const acquisitionModes = {
  log: ['Retrieve service logs for the impact interval', 2],
  trace: ['Retrieve caller and dependency traces around onset', 4],
  metric: ['Compare local error rates with the affected service', 3],
  deploy: ['Check releases and rollout cohorts around onset', 1],
  configuration: ['Compare effective configuration with the last healthy configuration', 2],
  baseline: ['Retrieve baseline telemetry for the affected metric', 3]
};

export function operationalActions(item) {
  const diagnosed = (item.evidence || []).filter((e) => e.payload?.mode === 'local' && e.payload?.status === 'error').map((e) => e.service);
  const services = [...new Set([item.service, ...diagnosed, ...(item.hypotheses || []).map((h) => h.service)].filter(Boolean))].slice(0, 8);
  return services.flatMap((service) => Object.entries(acquisitionModes).map(([mode, [, cost]]) => ({ id: service + ':' + mode, service, mode, cost })));
}

export function recommendEvidence(item, diagnosis, actions = operationalActions(item)) {
  const byId = new Map((item.hypotheses || []).map((h) => [h.id, h]));
  const leading = diagnosis.ranked?.slice(0, 3).map((candidate) => byId.get(candidate.id)).filter(Boolean) || [];
  const candidatesByService = new Map();
  for (const candidate of leading) candidatesByService.set(candidate.service, (candidatesByService.get(candidate.service) || 0) + 1);
  const seen = new Map();
  for (const entry of item.evidence || []) {
    if (entry.payload?.channel === 'recovery' && entry.payload.window !== 'baseline') continue;
    if (!seen.has(entry.service)) seen.set(entry.service, new Set());
    seen.get(entry.service).add(entry.payload?.window === 'baseline' ? 'baseline' : entry.type);
  }
  const unknown = new Set(diagnosis.unknown?.evidenceIds || []);
  const unresolved = new Set((item.evidence || []).filter((e) => unknown.has(e.id)).map((e) => e.service));
  return actions.filter((action) => Object.hasOwn(acquisitionModes, action.mode) && action.cost > 0).map((action) => {
    const gap = !seen.get(action.service)?.has(action.mode);
    const alternatives = candidatesByService.get(action.service) || 0;
    const category = leading.find((candidate) => candidate.service === action.service)?.category;
    const matched = (action.mode === 'deploy' && ['deployment', 'deploy'].includes(category)) ||
      (action.mode === 'configuration' && ['configuration', 'config'].includes(category));
    const confirms = ['log', 'trace', 'metric'].includes(action.mode);
    const value = (gap ? 1.5 : 0.4) + Math.min(3, alternatives) * 0.75 + (matched ? 1.8 : 0) +
      (unresolved.has(action.service) && confirms ? 3.2 : 0) + (diagnosis.abstain && confirms ? 1.05 : 0);
    const reason = unresolved.has(action.service) ? 'This service has diagnostic observations the current candidates do not explain' :
      alternatives ? 'This measurement can distinguish or corroborate leading candidates on this service' :
        gap ? 'The current investigation is missing this observation type' : 'An independent measurement may confirm the current observations';
    return { ...action, recommendation: acquisitionModes[action.mode][0], reason, priority: value / Math.sqrt(action.cost) };
  }).sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}
