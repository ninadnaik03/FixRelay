export const recoveryClasses = ['pass', 'fail', 'partial', 'inconclusive'];
export const ratio = (num, den) => ({ num, den, value: den ? num / den : null });
export const count = (rows, predicate) => rows.reduce((sum, row) => sum + Number(predicate(row)), 0);
const sum = (rows, key) => rows.reduce((value, row) => value + (row[key] ?? 0), 0);

export function recoveryMetrics(rows) {
  const assessments = rows.filter((row) => row.recovery !== undefined);
  const confusion = Object.fromEntries(recoveryClasses.map((truth, i) => [truth, Object.fromEntries(recoveryClasses.map((predicted, j) => [
    predicted, count(assessments, (row) => row.expectedRecovery === recoveryClasses[i] && row.recovery === recoveryClasses[j])
  ]))]));
  const classes = Object.fromEntries(recoveryClasses.map((key) => {
    const actual = Object.values(confusion[key]).reduce((a, b) => a + b, 0);
    const predicted = recoveryClasses.reduce((value, label) => value + confusion[label][key], 0);
    const truePositive = confusion[key][key];
    return [key, { precision: ratio(truePositive, predicted), recall: ratio(truePositive, actual), f1: ratio(2 * truePositive, actual + predicted) }];
  }));
  const defined = Object.values(classes).filter((metrics) => metrics.f1.value !== null);
  return { f1: ratio(defined.reduce((total, m) => total + m.f1.value, 0), defined.length), confusion, classes,
    availability: ratio(count(assessments, (r) => r.recovery !== 'inconclusive'), assessments.length),
    falseVerification: ratio(count(assessments, (r) => r.expectedRecovery !== 'pass' && r.verified), count(assessments, (r) => r.expectedRecovery !== 'pass')) };
}

export function summarize(rows) {
  const listed = rows.filter((row) => row.listed);
  const missing = rows.filter((row) => row.absent);
  const eligible = rows.filter((row) => row.eligible);
  const answered = rows.filter((row) => row.accepted);
  return { cases: rows.length, top1: ratio(count(listed, (r) => r.rank === 1), listed.length),
    top3: ratio(count(listed, (r) => r.rank >= 1 && r.rank <= 3), listed.length),
    mrr: ratio(listed.reduce((total, r) => total + (r.rank > 0 ? 1 / r.rank : 0), 0), listed.length),
    selective: ratio(count(answered, (r) => r.correct), answered.length), coverage: ratio(answered.length, rows.length),
    absentRecall: ratio(count(missing, (r) => !r.accepted), missing.length),
    absentFalseAcceptance: ratio(count(missing, (r) => r.accepted), missing.length),
    knownRejection: ratio(count(eligible, (r) => !r.accepted), eligible.length),
    knownAccuracy: ratio(count(eligible, (r) => r.correct && r.accepted), count(eligible, (r) => r.accepted)),
    attributionPrecision: ratio(sum(rows, 'hits'), sum(rows, 'cites')),
    attributionRecall: ratio(sum(rows, 'hits'), sum(rows, 'expectedCites')),
    recovery: recoveryMetrics(rows)
  };
}

export function riskCoverage(rows, value) {
  const sorted = rows.toSorted((a, b) => value(b) - value(a));
  const points = [];
  let errors = 0, previousCoverage = 0, area = 0;
  for (const [i, row] of sorted.entries()) {
    errors += Number(!row.correct);
    if (i + 1 < sorted.length && value(sorted[i + 1]) === value(row)) continue;
    const coverage = (i + 1) / sorted.length;
    const risk = errors / (i + 1);
    points.push({ coverage, risk, threshold: value(row) });
    area += (coverage - previousCoverage) * risk;
    previousCoverage = coverage;
  }
  const maximum = (threshold) => Math.max(0, ...points.filter((p) => 1 - p.risk >= threshold).map((p) => p.coverage));
  return { area, points, byCoverage: Object.fromEntries([0.25, 0.5, 0.75, 0.9].map((c) => {
    const point = points.find(({ coverage }) => coverage >= c);
    return [c, point ? { coverage: point.coverage, accuracy: 1 - point.risk } : null];
  })), byAccuracy: Object.fromEntries([0.85, 0.9, 0.95].map((accuracy) => [accuracy, maximum(accuracy)])) };
}

export function unknownDetection(rows, indicator) {
  const sorted = rows.toSorted((a, b) => indicator(b) - indicator(a));
  const positives = count(rows, (row) => row.absent), negatives = rows.length - positives;
  if (!positives || !negatives) return { auroc: null, auprc: null, positives, negatives };
  let tp = 0, fp = 0, previousX = 0, previousY = 0, auroc = 0, auprc = 0;
  for (const [i, row] of sorted.entries()) {
    if (row.absent) tp++;
    else fp++;
    if (i + 1 < sorted.length && indicator(sorted[i + 1]) === indicator(row)) continue;
    const x = fp / negatives, y = tp / positives;
    auroc += (x - previousX) * (y + previousY) / 2;
    auprc += (y - previousY) * tp / (tp + fp);
    previousX = x;
    previousY = y;
  }
  return { auroc, auprc, positives, negatives };
}
