// Raw telemetry diagnosis. No fault labels or simulator metadata are accepted.
const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length ? (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : NaN;
};

export function signalFeatures(signal) {
  const before = signal.pre.filter(Number.isFinite);
  const after = signal.post.filter(Number.isFinite);
  if (before.length < 3 || after.length < 3) return null;
  const center = median(before);
  const scale = Math.max(1.4826 * median(before.map(x => Math.abs(x - center))), Math.abs(center) * .025, .000001);
  const changes = signal.post.map(x => Number.isFinite(x) ? Math.abs(x - center) / scale : null);
  const strength = Math.min(30, median(changes.filter(x => x !== null)));
  const onset = changes.findIndex((x, i) => x !== null && x >= 2.5 && changes.slice(i, i + 3).filter(v => v !== null && v >= 2.5).length >= 2);
  return { id: signal.id, kind: signal.kind, strength, onset: onset < 0 ? signal.post.length : onset };
}

export const defaultWeights = [1.22, .51, .65, .20, .38, -.32];
export function dot(weights, values) {
  return weights.reduce((total, weight, i) => total + weight * values[i], 0);
}

export function profiles(input) {
  const rows = input.services.map(service => {
    const signals = service.signals.map(signalFeatures).filter(Boolean).sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
    const active = signals.filter(s => s.strength >= 2.5);
    return { id: service.id, signals, max: signals[0]?.strength ?? 0, onset: active.length ? Math.min(...active.map(s => s.onset)) : 20,
      kinds: new Set(active.map(s => s.kind)).size };
  });
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const row of rows) { row.up = 0; row.down = 0; }
  for (const [caller, callee] of input.edges) {
    const a = byId.get(caller), b = byId.get(callee);
    if (!a || !b || a.max < 2.5 || b.max < 2.5) continue;
    if (b.onset <= a.onset) { b.up += .5 + Math.min(2, a.max / 5); a.down += .5 + Math.min(2, b.max / 5); }
  }
  for (const row of rows) row.features = [Math.log1p(row.max), Math.log1p(row.signals[1]?.strength ?? 0),
    row.max >= 2.5 ? Math.max(0, 1 - row.onset / 12) : 0, Math.log1p(row.kinds), Math.log1p(row.up), Math.log1p(row.down)];
  return rows;
}

export function rankProfiles(rows, candidateIds, weights = defaultWeights, method = 'hybrid') {
  const permitted = new Set(candidateIds);
  const ranked = rows.map(row => ({
    id: row.id, strength: row.max,
    score: method === 'anomaly' ? row.max : method === 'temporal' ? (row.max >= 2.5 ? 20 - row.onset : 0) + row.max / 100 : dot(weights, row.features),
    evidence: row.signals.filter(signal => signal.strength >= 2.5).slice(0, 3).map(signal => signal.id),
    features: row.features
  })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const listed = ranked.filter(row => permitted.has(row.id));
  const first = listed[0];
  const unlisted = ranked.find(row => !permitted.has(row.id));
  const margin = first ? first.score - (listed[1]?.score ?? 0) : 0;
  const unknownScore = unlisted ? unlisted.score - (first?.score ?? 0) : -20;
  const confidence = first ? 1.2 * margin + .40 * first.score + .12 * first.strength - 1.5 * Math.max(0, unknownScore) : -20;
  return { ranked: listed, all: ranked, unknownScore, confidence };
}
export function diagnoseV5(input, weights) {
  return rankProfiles(profiles(input), input.candidates, weights);
}
