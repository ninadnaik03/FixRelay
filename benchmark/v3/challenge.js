// Shifted topology uses ring relays with an intermediate broker tier. Response
// uses delayed, attenuated waves and partial cancellation across parallel paths.
export function challengeGraph(f) {
  const edges = [];
  for (let i = 1; i < f.width; i++) {
    const lane = i <= 3 ? 0 : 1 + i % 3;
    edges.push([lane, i, f.topology % 2 ? 'buffer' : 'hedge', 25 + i * (6 + f.response)]);
    if (i > 3) edges.push([i, 1 + (i + f.topology) % 3, 'feedback', 80 + f.topology * 11]);
    if (i > 4 && (i + f.combination) % 3 === 0) edges.push([i - 1, i, 'mesh', 45 + i]);
  }
  return edges;
}

export function challengePropagation(edges, roots, severity, mode) {
  const output = new Map(roots.map((root, index) => [root, { delay: index * 40, intensity: severity * (1 - index * 0.23) }]));
  for (let step = 0; step < 4; step++) {
    const wave = new Map(output);
    for (const [caller, callee, kind, delay] of edges) {
      const signal = output.get(callee);
      if (!signal || roots.includes(caller)) continue;
      const attenuation = kind === 'feedback' ? 0.43 : 0.53 + 0.067 * mode;
      const next = { delay: signal.delay + delay + step * 11, intensity: signal.intensity * attenuation };
      const previous = wave.get(caller);
      if (!previous || next.intensity > previous.intensity * 1.12) wave.set(caller, next);
    }
    for (const [site, wavePoint] of wave) if (wavePoint.intensity > 0.16) output.set(site, wavePoint);
  }
  return output;
}

export function shiftedNoise(random, phase, fraction, trajectory) {
  const heavyTail = (random() < 0.5 ? -1 : 1) * -Math.log(Math.max(0.002, random())) * 0.19;
  const periodic = Math.cos(fraction * 9) * 0.16;
  const level = phase === 0 ? 0.91 : phase === 1 ? 3.8 :
    trajectory === 'fail' ? 4.02 : trajectory === 'partial' ? fraction > 0.62 ? 3.7 : 1.35 :
      trajectory === 'gradual' ? 1.12 + (1 - fraction) ** 3 * 1.1 : 1.04;
  return level + heavyTail + periodic;
}
