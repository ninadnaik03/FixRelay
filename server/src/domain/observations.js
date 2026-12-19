function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])]));
  return value;
}

export function observationIndex(evidence = []) {
  const canonical = new Map();
  const distinct = new Map();
  for (const entry of evidence) {
    const time = Date.parse(entry.observedAt);
    const fingerprint = JSON.stringify([entry.type, entry.service, entry.environment,
      Number.isFinite(time) ? time : entry.observedAt, ordered(entry.payload)]);
    if (!distinct.has(fingerprint)) distinct.set(fingerprint, entry);
    canonical.set(entry.id, distinct.get(fingerprint));
  }
  return { canonical, distinct: [...distinct.values()], duplicates: evidence.length - distinct.size };
}

export function isDegraded(entry) {
  const { value, baseline, direction, name, unit, window } = entry.payload || {};
  return entry.type === 'metric' && name && unit && window && Number.isFinite(value) &&
    Number.isFinite(baseline) && (direction === 'above' ? value < baseline : value > baseline);
}

export function comparableMetricPairs(metrics) {
  const buckets = new Map();
  for (const [index, entry] of metrics.entries()) {
    const time = Date.parse(entry.observedAt);
    if (!Number.isFinite(time)) continue;
    const key = JSON.stringify([entry.service, entry.environment, entry.payload?.name, time]);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(index);
  }
  const pairs = [];
  for (const bucket of buckets.values()) for (let i = 0; i < bucket.length; i++) for (let j = i + 1; j < bucket.length; j++) {
    pairs.push([bucket[i], bucket[j]]);
  }
  return pairs.sort(([a, b], [c, d]) => a - c || b - d).map(([a, b]) => [metrics[a], metrics[b]]);
}

export function dependencyEdges(evidence, environment) {
  return evidence.filter((entry) => entry.type === 'trace' && entry.environment === environment &&
    typeof entry.payload?.peerService === 'string' && entry.payload.peerService.trim() &&
    entry.service !== entry.payload.peerService && Number.isFinite(Date.parse(entry.observedAt)))
    .map((entry) => ({ from: entry.service, to: entry.payload.peerService, evidenceId: entry.id, time: Date.parse(entry.observedAt) }));
}

export function dependencyPaths(edges, service) {
  const outgoing = new Map();
  for (const edge of edges) {
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from).push(edge);
  }
  const paths = new Map([[service, []]]);
  const queue = [service];
  for (let index = 0; index < queue.length; index++) {
    const path = paths.get(queue[index]);
    if (path.length === 3) continue;
    for (const edge of outgoing.get(queue[index]) || []) {
      if (paths.has(edge.to)) continue;
      paths.set(edge.to, [...path, edge.evidenceId]);
      queue.push(edge.to);
    }
  }
  return paths;
}
