export const outcomes = ['pass', 'fail', 'partial', 'inconclusive'];
const rate = (numerator, denominator) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });
const count = (rows, predicate) => rows.filter(predicate).length;
export const quantile = (sorted, p) => sorted.length ? sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] : null;

export function summarize(rows) {
  const labelled = rows.filter((row) => row.root !== null);
  const accepted = rows.filter((row) => !row.abstain);
  const insufficient = rows.filter((row) => row.shouldAbstain);
  const recovery = rows.filter((row) => row.expectedRecovery !== undefined);
  const confusion = Object.fromEntries(outcomes.map((truth) => [truth, Object.fromEntries(outcomes.map((prediction) => [prediction, count(recovery, (row) => row.expectedRecovery === truth && row.recovery === prediction)]))]));
  const f1 = outcomes.map((key) => rate(2 * confusion[key][key], outcomes.reduce((sum, label) => sum + confusion[key][label] + confusion[label][key], 0)).value).filter((value) => value !== null);
  const sum = (entries, key) => entries.reduce((total, row) => total + row[key], 0);
  return {
    top1: rate(count(labelled, (row) => row.rank === 1), labelled.length),
    top3: rate(count(labelled, (row) => row.rank > 0 && row.rank <= 3), labelled.length),
    mrr: rate(labelled.reduce((total, row) => total + (row.rank ? 1 / row.rank : 0), 0), labelled.length),
    selectiveAccuracy: rate(count(accepted, (row) => row.rank === 1), accepted.length),
    coverage: rate(accepted.length, rows.length),
    abstentionRecall: rate(count(insufficient, (row) => row.abstain), insufficient.length),
    attributionPrecision: rate(sum(accepted, 'attributionHits'), sum(accepted, 'attributionTotal')),
    recoveryF1: { ...rate(f1.reduce((total, value) => total + value, 0), f1.length), cases: recovery.length },
    falseVerification: rate(count(recovery, (row) => row.expectedRecovery !== 'pass' && row.recovery === 'pass'), count(recovery, (row) => row.expectedRecovery !== 'pass')),
    handoffValidity: rate(sum(rows, 'validRefs'), sum(rows, 'totalRefs')),
    confusion
  };
}

export function riskCoverage(rows) {
  const sorted = [...rows].sort((a, b) => b.confidence - a.confidence);
  const points = [{ coverage: 0, risk: null, accepted: 0 }];
  let errors = 0;
  for (const [index, row] of sorted.entries()) {
    errors += Number(row.rank !== 1);
    if (row.confidence !== sorted[index + 1]?.confidence) points.push({
      threshold: row.confidence, coverage: (index + 1) / rows.length, risk: errors / (index + 1), accepted: index + 1
    });
  }
  return points;
}

export function intervals(rows, baselineRows) {
  let seed = 70813;
  const random = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  const strata = new Map();
  for (const [index, row] of rows.entries()) {
    if (!strata.has(row.group)) strata.set(row.group, new Map());
    const families = strata.get(row.group);
    if (!families.has(row.family)) families.set(row.family, []);
    families.get(row.family).push(index);
  }
  const samples = {};
  for (let i = 0; i < 1000; i++) {
    const indices = [...strata.values()].flatMap((families) => {
      const groups = [...families.values()];
      return groups.flatMap(() => groups[random(groups.length)]);
    });
    const metrics = summarize(indices.map((index) => rows[index]));
    delete metrics.confusion;
    if (baselineRows.length) {
      metrics.improvement = { value: metrics.top1.value - Math.max(...baselineRows.map((baseline) => {
        const labelled = indices.filter((index) => baseline[index].root !== null);
        return count(labelled, (index) => baseline[index].rank === 1) / labelled.length;
      })) };
    }
    for (const [key, { value }] of Object.entries(metrics)) {
      samples[key] ??= [];
      if (value !== null) samples[key].push(value);
    }
  }
  return Object.fromEntries(Object.entries(samples).map(([key, values]) => {
    values.sort((a, b) => a - b);
    return [key, { low: quantile(values, 0.025), high: quantile(values, 0.975), replicates: values.length }];
  }));
}
