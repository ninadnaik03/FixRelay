export const featureNames = ['score', 'margin', 'sources', 'unexplained', 'opposition', 'explained'];
const sigmoid = (logit) => 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, logit))));
const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;

export function fitLogistic(rows) {
  const centers = featureNames.map((key) => average(rows.map((row) => row.features[key])));
  const scales = featureNames.map((key, i) => Math.sqrt(average(rows.map((row) => (row.features[key] - centers[i]) ** 2))) || 1);
  const x = rows.map((row) => [1, ...featureNames.map((name, i) => (row.features[name] - centers[i]) / scales[i])]);
  const weights = Array(1 + featureNames.length).fill(0);
  for (let step = 0; step < 220; step++) {
    const gradient = Array(weights.length).fill(0);
    for (let i = 0; i < rows.length; i++) {
      const error = sigmoid(weights.reduce((sum, b, j) => sum + b * x[i][j], 0)) - Number(rows[i].correct);
      for (let j = 0; j < weights.length; j++) gradient[j] += error * x[i][j];
    }
    for (let j = 0; j < weights.length; j++) weights[j] -= 0.13 * (gradient[j] / rows.length + (j ? weights[j] * 0.006 : 0));
  }
  return { centers, scales, weights };
}

export function fitIsotonic(rows) {
  const bins = [];
  for (const row of rows.toSorted((a, b) => a.heuristic - b.heuristic)) {
    const last = bins.at(-1);
    if (last && last.high === row.heuristic) {
      last.hits += Number(row.correct);
      last.n++;
    } else bins.push({ high: row.heuristic, hits: Number(row.correct), n: 1 });
  }
  const blocks = [];
  for (const next of bins) {
    blocks.push(next);
    while (blocks.length >= 2) {
      const end = blocks.at(-1), prior = blocks.at(-2);
      if (prior.hits / prior.n <= end.hits / end.n) break;
      blocks.splice(-2, 2, { high: end.high, hits: end.hits + prior.hits, n: end.n + prior.n });
    }
  }
  return blocks;
}

export function predict(model, method, row) {
  if (method === 'logistic') return sigmoid(model.weights[0] + featureNames.reduce((sum, name, i) =>
    sum + model.weights[i + 1] * (row.features[name] - model.centers[i]) / model.scales[i], 0));
  let low = 0, high = model.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (model[mid].high < row.heuristic) low = mid + 1;
    else high = mid;
  }
  return model[low].hits / model[low].n;
}

export function calibrationMetrics(rows, method, model) {
  const bins = Array.from({ length: 10 }, (_, i) => ({ from: i / 10, to: (i + 1) / 10, n: 0, sum: 0, positives: 0 }));
  let loss = 0;
  for (const row of rows) {
    const probability = predict(model, method, row);
    const bin = bins[Math.min(9, Math.floor(probability * 10))];
    bin.n++;
    bin.sum += probability;
    bin.positives += Number(row.correct);
    loss += (probability - Number(row.correct)) ** 2;
  }
  const ece = bins.reduce((sum, bin) => sum + Math.abs(bin.sum - bin.positives), 0) / rows.length;
  return { count: rows.length, brier: loss / rows.length, ece, bins: bins.map((bin) => ({
    ...bin, predicted: bin.n ? bin.sum / bin.n : null, actual: bin.n ? bin.positives / bin.n : null
  })) };
}
