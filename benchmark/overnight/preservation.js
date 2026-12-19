import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { hash, root } from './common.js';

// The original raw-byte verifier in common.js is part of the frozen v2 sources.
const textExtensions = new Set(['.js', '.json', '.jsonl', '.csv', '.md', '.svg']);
// Preserve a UTF-8 BOM if the original artifact contains one.
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function matchesDigest(bytes, expected, path) {
  if (!textExtensions.has(extname(path))) return hash(bytes) === expected;
  const canonical = utf8.decode(bytes).replaceAll('\r\n', '\n');
  // The historical list recorded raw bytes. Check both newline encodings of
  // the same canonical text to keep those original digests authoritative.
  return hash(canonical) === expected || hash(canonical.replaceAll('\n', '\r\n')) === expected;
}

export function verifyHistoricalManifest(manifest, readArtifact) {
  const lines = manifest.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  for (const line of lines) {
    const entry = /^([a-f0-9]{64}) {2}(.+)$/.exec(line);
    if (!entry) throw new Error('Invalid historical SHA-256 manifest entry');
    const [, expected, path] = entry;
    if (!matchesDigest(readArtifact(path), expected, path)) throw new Error('Historical artifact changed: ' + path);
  }
  return lines.length;
}

export function verifyHistoricalArtifacts() {
  const manifest = readFileSync(new URL('docs/overnight/v1-preservation.sha256', root), 'utf8');
  return verifyHistoricalManifest(manifest, (path) => readFileSync(new URL(path, root)));
}
