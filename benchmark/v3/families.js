export const distribution = [
  ['deployment', 120], ['configuration', 100], ['infrastructure', 100], ['external', 100],
  ['cascade', 120], ['contradictory', 80], ['insufficient', 80], ['misleading', 80],
  ['unstable-recovery', 80], ['missing-cause', 100], ['simultaneous', 40]
];
export const splitSizes = { development: 200, validation: 150, calibration: 150, final: 300, challenge: 200 };
const splitPattern = [
  'development', 'challenge', 'validation', 'final', 'calibration', 'final', 'challenge', 'development',
  'final', 'validation', 'calibration', 'final', 'challenge', 'development', 'final', 'validation',
  'calibration', 'development', 'challenge', 'final'
];
export const mechanisms = [
  ['deployment', 'decode', 'release', 'schema rejects request', 'versioned response errors'],
  ['deployment', 'fanout', 'rollout', 'new handler retries twice', 'release cohort diverges'],
  ['deployment', 'leak', 'version', 'new worker retains buffer', 'allocation slope changes'],
  ['configuration', 'timeout', 'setting', 'effective deadline too short', 'deadline override loaded'],
  ['configuration', 'route', 'endpoint', 'target cluster differs from policy', 'runtime routing mismatch'],
  ['configuration', 'quota', 'policy', 'admission cap reached', 'quota reset drift'],
  ['infrastructure', 'disk', 'storage', 'block writes stall', 'write queue latency spikes'],
  ['infrastructure', 'locks', 'pool', 'old transactions hold locks', 'waiters grow despite steady load'],
  ['infrastructure', 'node', 'resource', 'worker evicted under pressure', 'resident set rises'],
  ['external', 'limit', 'upstream', 'provider throttles some requests', 'vendor 429s rise'],
  ['external', 'region', 'peer', 'peer endpoint stops responding', 'regional timeouts rise'],
  ['external', 'integrity', 'provider', 'remote feed checksum differs', 'remote payload truncates'],
  ['capacity', 'burst', 'pressure', 'arrival burst exceeds worker rate', 'queue age increases'],
  ['capacity', 'starvation', 'queue', 'high priority stream starves background work', 'oldest job stalls'],
  ['capacity', 'feedback', 'saturation', 'retries amplify concurrent demand', 'retry pressure exceeds budget']
];
export function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let z = Math.imul(t ^ t >>> 15, t | 1);
    z ^= z + Math.imul(z ^ z >>> 7, z | 61);
    return ((z ^ z >>> 14) >>> 0) / 4294967296;
  };
}
export const choose = (r, values) => values[Math.floor(r() * values.length)];
export function shuffle(values, r) {
  const order = [...values];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
export function* families() {
  let id = 0;
  for (const [group, size] of distribution) for (let combination = 0; combination < size; combination++, id++) {
    const matching = mechanisms.filter(([category]) => category === group);
    const recipes = matching.length ? matching : mechanisms;
    const split = splitPattern[(combination + 3 * distribution.findIndex(([name]) => name === group)) % 20];
    yield { id, group, split, combination, recipe: recipes[combination % recipes.length], response: Math.floor(combination / 6) % 5,
      topology: Math.floor(combination / 3) % 10, width: 6 + combination % 7, faultPort: Math.floor(combination / 10) % 4 };
  }
}

// Edge endpoints are ordered roles. Delay and activation model are part of the family.
export function primaryGraph(f) {
  const n = f.width;
  const edges = [];
  const add = (a, b, kind = 'sync') => edges.push([a, b, kind, [12, 40, 95, 160, 240][(b + f.response) % 5]]);
  for (let i = 1; i < n; i++) {
    switch (f.topology) {
      case 0: add(i - 1, i); break;
      case 1: add(Math.floor((i - 1) / 2), i); break;
      case 2: add(0, i, i % 2 ? 'sync' : 'async'); break;
      case 3: add(i <= 2 ? 0 : 1 + i % 2, i); if (i > 2) add(2 - i % 2, i, 'fallback'); break;
      case 4: add(i < n - 2 ? 0 : i - 1, i, 'async'); if (i > 1 && i % 2 === 0) add(i, 1, 'retry'); break;
      case 5: add(i < 3 ? 0 : 1 + i % 2, i, 'quorum'); if (i > 3) add(0, i, 'fallback'); break;
      case 6: add(i % 3 ? i - 1 : 0, i, 'batch'); break;
      case 7: add(i < 3 ? 0 : i - 2, i); if (i > 2) add(i - 1, i, 'retry'); break;
      case 8: add(i % 2 ? 0 : i - 1, i, 'hedge'); if (i > 3) add(2, i, 'async'); break;
      default: add(i > 3 ? 3 : 0, i, i > 3 ? 'queue' : 'sync'); if (i > 3) add(1 + i % 2, i, 'fallback');
    }
  }
  return edges;
}
