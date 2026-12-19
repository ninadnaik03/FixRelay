import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyHistoricalManifest } from '../../benchmark/overnight/preservation.js';

function verify(path, original, checkout) {
  const digest = createHash('sha256').update(original).digest('hex');
  return verifyHistoricalManifest(digest + '  ' + path + '\r\n', () => checkout);
}

describe('historical benchmark integrity', () => {
  const lf = Buffer.from('\uFEFFconst city = "Montréal";\nexport { city };\n');
  const crlf = Buffer.from('\uFEFFconst city = "Montréal";\r\nexport { city };\r\n');

  it('accepts an LF checkout of a CRLF archive and a CRLF checkout of an LF archive', () => {
    expect(verify('benchmark/checkpoint.js', crlf, lf)).toBe(1);
    expect(verify('benchmark/checkpoint.js', lf, crlf)).toBe(1);
  });

  it('rejects a substantive edit even when checkout line endings also differ', () => {
    const changed = Buffer.from(crlf.toString('utf8').replace('Montréal', 'Toronto'));
    expect(() => verify('benchmark/checkpoint.js', lf, changed)).toThrow('Historical artifact changed: benchmark/checkpoint.js');
  });

  it('retains trailing whitespace and the UTF-8 BOM as part of the checked content', () => {
    const path = 'benchmark/checkpoint.js';
    expect(() => verify(path, lf, lf.subarray(3))).toThrow('Historical artifact changed');
    expect(() => verify(path, lf, Buffer.from(lf.toString('utf8').replace(';\n', '; \n')))).toThrow('Historical artifact changed');
  });

  it('checks non-text artifacts byte for byte', () => {
    const raw = Buffer.from([0xff, 0x00, 0x0d, 0x0a]);
    expect(verify('benchmark/chart.png', raw, raw)).toBe(1);
    expect(() => verify('benchmark/chart.png', raw, Buffer.from([0xff, 0x00, 0x0a]))).toThrow('Historical artifact changed');
  });
});
