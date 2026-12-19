import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export const jsonHash = (value) => hash(JSON.stringify(value));
export const root = new URL('../../', import.meta.url);
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function verifyV1() {
  const lines = readFileSync(new URL('docs/overnight/v1-preservation.sha256', root), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  for (const line of lines) {
    const [expected, path] = line.split('  ');
    if (hash(readFileSync(new URL(path, root))) !== expected) throw new Error('Historical artifact changed: ' + path);
  }
  return lines.length;
}
