export function conflicts(item) {
  const metrics = item.evidence.filter((entry) => entry.type === 'metric');
  const found = [];
  for (let i = 0; i < metrics.length; i++) for (let j = i + 1; j < metrics.length; j++) {
    const a = metrics[i], b = metrics[j];
    if (a.service === b.service && a.environment === b.environment && a.payload.name === b.payload.name && a.payload.unit === b.payload.unit && a.payload.window === b.payload.window && Number.isFinite(Date.parse(a.observedAt)) && Date.parse(a.observedAt) === Date.parse(b.observedAt) && Number.isFinite(a.payload.value) && Number.isFinite(b.payload.value) && a.payload.value !== b.payload.value) {
      found.push({ evidenceIds: [a.id, b.id], reason: `Conflicting values for ${a.payload.name} in ${a.payload.window}` });
    }
  }
  return found;
}
