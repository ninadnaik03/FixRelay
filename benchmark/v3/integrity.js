import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { cases, structure } from './generate.js';
import { families, splitSizes } from './families.js';

const directory = new URL('./', import.meta.url);
const files = ['families.js', 'challenge.js', 'generate.js', 'integrity.js', 'protocol.md'];
export const splitNames = Object.keys(splitSizes);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const canon = (file) => readFileSync(new URL(file, directory), 'utf8').replaceAll('\r\n', '\n');
const digests = () => Object.fromEntries(files.map((file) => [file, hash(canon(file))]));

export function describeSplit(split) {
  const inputs = createHash('sha256'), outcomes = createHash('sha256'), hidden = createHash('sha256');
  const ids = new Set(), familiesSeen = new Set(), unique = new Set();
  const categories = {};
  for (const { id, family, group, item, actions, hidden: measurements, label } of cases(split)) {
    if (ids.has(id)) throw new Error('Repeated case ID ' + id);
    ids.add(id);
    familiesSeen.add(family);
    const publicBytes = JSON.stringify(item);
    unique.add(hash(publicBytes));
    inputs.update(JSON.stringify([id, family, group, actions]) + '\n' + publicBytes + '\n');
    outcomes.update(JSON.stringify([id, label]) + '\n');
    hidden.update(JSON.stringify([id, measurements]) + '\n');
    categories[group] = (categories[group] || 0) + 1;
  }
  return { total: ids.size, families: [...familiesSeen], unique: unique.size, categories,
    inputDigest: inputs.digest('hex'), labelDigest: outcomes.digest('hex'), hiddenDigest: hidden.digest('hex') };
}

export function freeze() {
  const structuralFamilies = [...families()].map((family) => hash(JSON.stringify(structure(family))));
  const splits = {};
  for (const split of splitNames) {
    splits[split] = describeSplit(split);
    const { total, families, unique } = splits[split];
    if (families.length !== splitSizes[split] || total !== families.length * 50 || unique !== total) throw new Error('Invalid split ' + split);
    console.log(split, families.length, total);
  }
  return { version: 3, sources: digests(), structuralSignatures: new Set(structuralFamilies).size, splits };
}

export function verify(splitsToCheck = []) {
  const frozen = JSON.parse(canon('manifest.json'));
  if (JSON.stringify(frozen.sources) !== JSON.stringify(digests())) throw new Error('Frozen source digests differ');
  for (const split of splitsToCheck) if (JSON.stringify(describeSplit(split)) !== JSON.stringify(frozen.splits[split])) {
    throw new Error('Frozen split differs: ' + split);
  }
  return frozen;
}
if (process.argv[1]?.replaceAll('\\', '/').endsWith('/v3/integrity.js')) {
  if (process.argv[2] === 'freeze') {
    writeFileSync(new URL('manifest.json', directory), JSON.stringify(freeze(), null, 2) + '\n', { flag: 'wx' });
  } else {
    const checked = verify(splitNames);
    console.log('Verified all split digests. Structural signatures:', checked.structuralSignatures);
  }
}
