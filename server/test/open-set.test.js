import { describe, expect, it } from 'vitest';
import { openDiagnosis } from '../src/domain/open-set.js';
import { operationalActions, recommendEvidence } from '../src/domain/acquisition.js';
import { aggregateRecovery } from '../src/domain/recovery.js';
import { cases, publicInput } from '../../benchmark/v3/generate.js';
import { splitNames, verify } from '../../benchmark/v3/integrity.js';
import { distribution, families } from '../../benchmark/v3/families.js';
import { acquisitionTrial } from '../../benchmark/v3/experiments.js';
import { scoreCase } from '../../benchmark/v3/score.js';
import { calibrationMetrics, fitIsotonic, fitLogistic, predict } from '../../benchmark/v3/calibration.js';
import { readZipMembers } from '../../benchmark/v3/external-rcaeval.js';
import { crc32 } from 'node:zlib';

const scope = { service: 'web', environment: 'test' };
const at = (minute) => new Date(Date.UTC(2025, 0, 1, 10, minute)).toISOString();
const hypothesis = (id, service, category) => ({ id, service, category, text: category + ' on ' + service, supportingEvidenceIds: [], contradictingEvidenceIds: [] });
const diagnostic = (id, service, incidentSignal, source, trust = 'primary', status = 'error') => ({
  ...scope, id, service, type: 'log', source, observationKey: id, observedAt: at(1), eventTime: at(1),
  provenance: 'test', payload: { incidentSignal, mode: 'local', trust, status, ...(status === 'ok' && { polarity: 'normal' }) }
});

describe('open-set diagnosis', () => {
  it('withholds a plausible listed distractor if independent evidence points outside the menu', () => {
    const a = hypothesis('H1', 'web', 'deployment');
    const b = hypothesis('H2', 'web', 'configuration');
    const item = { ...scope, hypotheses: [a, b], evidence: [
      diagnostic('dash', 'web', 'deployment', 'release monitor'),
      diagnostic('runtime', 'worker', 'capacity', 'runtime'),
      { ...diagnostic('probe', 'worker', 'capacity', 'queue probe'), observedAt: at(2), eventTime: at(2) }
    ] };
    const result = openDiagnosis(item);
    expect(result).toMatchObject({ status: 'suspected_missing_cause', abstain: true, unknown: { evidenceIds: ['probe', 'runtime'] } });
    const complete = openDiagnosis({ ...item, hypotheses: [...item.hypotheses, hypothesis('H3', 'worker', 'capacity')] });
    expect(complete).toMatchObject({ status: 'supported', abstain: false });
    expect(complete.ranked[0].id).toBe('H3');
    expect(recommendEvidence(item, result, [{ id: 'worker-log', service: 'worker', mode: 'log', cost: 2 }])[0].reason).toMatch(/do not explain/);
  });

  it('treats forwarded copies as one observation and rejects competing and contradictory candidates', () => {
    const roots = [hypothesis('A', 'web', 'configuration'), hypothesis('B', 'web', 'deployment')];
    const a = diagnostic('source', 'web', 'configuration', 'config probe');
    const b = diagnostic('rival', 'web', 'deployment', 'release monitor');
    const duplicate = { ...a, id: 'copy', source: 'relay' };
    const item = { ...scope, hypotheses: roots, evidence: [a, b, duplicate] };
    const diagnosis = openDiagnosis(item);
    expect(diagnosis.status).toBe('multiple_plausible');
    expect(diagnosis.ranked[0].sources).toBe(1);
    expect(openDiagnosis({ ...item, evidence: item.evidence.toReversed() })).toEqual(diagnosis);
    expect(openDiagnosis({ ...item, hypotheses: [roots[0]], evidence: [a, diagnostic('counter', 'web', 'configuration', 'probe', 'primary', 'ok')] }).status)
      .toBe('contradictory_evidence');
  });

  it('does not treat recovery telemetry or analyst links as independent diagnostics', () => {
    const candidate = hypothesis('A', 'web', 'configuration');
    const e = diagnostic('future', 'web', 'configuration', 'probe');
    e.payload.channel = 'recovery';
    candidate.supportingEvidenceIds.push(e.id);
    const result = openDiagnosis({ ...scope, hypotheses: [candidate], evidence: [e] }, { force: true });
    expect(result.abstain).toBe(true);
    expect(result.ranked[0].contributions).toHaveLength(0);
  });
});

function recoveryFixture() {
  const evidence = [];
  const names = ['old', 'impact', 'post'];
  const counts = [[1, 7, 12], [17, 22, 26], [31, 35, 41, 48]];
  for (const [phase, minutes] of counts.entries()) for (const minute of minutes) {
    evidence.push({ ...scope, id: 'M' + minute, type: 'metric', observedAt: at(minute),
      payload: { name: 'errors', unit: '%', window: names[phase], value: phase === 1 ? 4.5 : 1.1 } });
  }
  const recovery = [{ ...scope, id: 'R', metric: 'errors', unit: '%', threshold: 2, direction: 'below',
    baselineWindow: 'old', beforeWindow: 'impact', afterWindow: 'post', incidentTime: at(15), fixTime: at(29),
    windowBounds: { old: [at(0), at(13)], impact: [at(16), at(28)], post: [at(30), at(50)] }, evidenceIds: evidence.map((e) => e.id) }];
  return { ...scope, evidence, recovery };
}

describe('sparse verification', () => {
  it('requires actual early and late post-fix observations and keeps the strict legacy entry point', () => {
    const item = recoveryFixture();
    expect(aggregateRecovery(item).classification).toBe('inconclusive');
    expect(aggregateRecovery(item, { sparse: true })).toMatchObject({ classification: 'pass', verified: true });
    const outage = { ...item, evidence: item.evidence.filter((e) => e.id !== 'M48') };
    expect(aggregateRecovery(outage, { sparse: true })).toMatchObject({ classification: 'inconclusive', verified: false });
  });

  it('cannot verify a relapse or a reading whose uncertainty spans the fix', () => {
    const item = recoveryFixture();
    const late = item.evidence.at(-1);
    late.payload.value = 6;
    expect(aggregateRecovery(item, { sparse: true })).toMatchObject({ classification: 'partial', verified: false });
    const cross = recoveryFixture();
    const post = cross.evidence.find((e) => e.id === 'M31');
    post.clockUncertaintyMs = 180000;
    expect(aggregateRecovery(cross, { sparse: true })).toMatchObject({ classification: 'inconclusive', verified: false });
  });
});

describe('v3 experiment controls', () => {
  it('has frozen, disjoint family counts and reproducible smoke input', () => {
    const manifest = verify();
    const ids = splitNames.flatMap((name) => manifest.splits[name].families);
    const records = [...families()];
    expect(new Set(ids).size).toBe(1000);
    expect(records).toHaveLength(1000);
    expect(splitNames.map((name) => manifest.splits[name].total)).toEqual([10000, 7500, 7500, 15000, 10000]);
    for (const [name, expected] of distribution) expect(records.filter((record) => record.group === name)).toHaveLength(expected);
    expect(cases('development').next().value).toEqual(cases('development').next().value);
  });

  it('isolates label access and excludes post-fix observations from the diagnosis call', () => {
    const original = cases('development').next().value;
    const input = structuredClone(original.item);
    input.label = original.label;
    input.hypotheses[0].expected = original.label;
    input.evidence[0].payload.truth = original.label;
    expect(publicInput(input)).toEqual(original.item);
    let ranked = false;
    scoreCase({ ...original, get label() { expect(ranked).toBe(true); return original.label; } }, (visible) => {
      expect(visible.recovery).toEqual([]);
      expect(visible.evidence.every((e) => e.payload.channel !== 'recovery')).toBe(true);
      ranked = true;
      return openDiagnosis(visible, { force: true });
    });
  });

  it('provides only a public menu to the acquisition policy before the hidden action read', () => {
    const original = cases('development').next().value;
    let selected = 0;
    const entry = { ...original, hidden: new Proxy(original.hidden, {
      get(target, key) { expect(selected).toBeGreaterThan(0); return target[key]; }
    }) };
    const result = acquisitionTrial([entry], { policy: {} }, { spy(item, diagnosis, menu) {
      selected++;
      expect(Object.keys(menu[0]).sort()).toEqual(['cost', 'id', 'mode', 'service']);
      expect(item).not.toHaveProperty('label');
      expect(diagnosis).not.toHaveProperty('hidden');
      return menu[0];
    } });
    expect(selected).toBe(5);
    expect(result.spy[5].cases).toBe(1);
    expect(operationalActions(original.item).every((option) => option.cost > 0)).toBe(true);
  });

  it('fits monotonic calibration and produces bounded probabilities on held-out feature rows', () => {
    const rows = Array.from({ length: 40 }, (_, index) => ({ heuristic: index,
      features: { score: index, margin: index / 2, sources: 1, unexplained: 40 - index, opposition: 0, explained: 0.6 },
      correct: index >= 20 }));
    const isotonic = fitIsotonic(rows.slice(0, 38));
    const logistic = fitLogistic(rows.slice(0, 38));
    expect(predict(isotonic, 'isotonic', rows[1])).toBeLessThan(predict(isotonic, 'isotonic', rows[39]));
    expect(predict(logistic, 'logistic', rows[39])).toBeGreaterThan(0.5);
    expect(calibrationMetrics(rows.slice(38), 'logistic', logistic).ece).toBeLessThan(0.5);
  });

  it('verifies complete labelled telemetry members without parsing the missing ZIP suffix', () => {
    const filename = Buffer.from('sample/data.csv');
    const bytes = Buffer.from('time,frontend_latency\n10,12\n');
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt32LE(crc32(bytes), 14);
    header.writeUInt32LE(bytes.length, 18);
    header.writeUInt16LE(filename.length, 26);
    const prefix = Buffer.concat([header, filename, bytes, Buffer.alloc(5)]);
    expect(readZipMembers(prefix, new Set(['sample/data.csv'])).get('sample/data.csv')).toBe(bytes.toString());
    prefix[30 + filename.length] ^= 1;
    expect(() => readZipMembers(prefix, new Set(['sample/data.csv']))).toThrow('failed CRC verification');
  });
});
