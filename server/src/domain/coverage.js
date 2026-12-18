export function coverage(item) {
  const present = new Set(item.evidence.map((entry) => entry.type));
  const required = ['metric', 'log', 'trace', 'deploy'];
  const missing = required.filter((type) => !present.has(type));
  return { present: [...present], missing, complete: missing.length === 0 };
}
