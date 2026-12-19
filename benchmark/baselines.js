const weights = { metric: 2, log: 2, trace: 3, deploy: 2, note: 1 };
const words = (value) => new Set(String(value ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) || []);

export const baselines = {
  temporal(item, candidate, evidence, onset) {
    if (!Number.isFinite(onset)) return 0;
    const times = [...new Set(candidate.supportingEvidenceIds)].map((id) => Date.parse(evidence.get(id)?.observedAt));
    return Math.max(0, ...times.filter((time) => time < onset).map((time) => 1 / (1 + (onset - time) / 60000)));
  },
  keyword(item, candidate) {
    const terms = words(candidate.text);
    return item.evidence.reduce((total, { payload }) => {
      const observed = words([payload.message, payload.name, payload.component].join(' '));
      return total + [...terms].filter((term) => observed.has(term)).length / Math.max(1, terms.size);
    }, 0);
  },
  weighted(item, candidate, evidence) {
    const tally = (ids) => [...new Set(ids)].reduce((sum, id) => sum + (weights[evidence.get(id)?.type] || 0), 0);
    return tally(candidate.supportingEvidenceIds) - tally(candidate.contradictingEvidenceIds);
  }
};

export function baselineRank(item, method) {
  const evidence = new Map(item.evidence.map((entry) => [entry.id, entry]));
  const signals = item.evidence.filter(({ type, payload }) => type === 'metric' && Number.isFinite(payload.baseline) && payload.value > payload.baseline);
  const onset = Math.min(...signals.map((entry) => Date.parse(entry.observedAt)).filter(Number.isFinite));
  const ranked = item.hypotheses.map((candidate) => ({ id: candidate.id, score: baselines[method](item, candidate, evidence, onset) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { ranked, abstain: false };
}
