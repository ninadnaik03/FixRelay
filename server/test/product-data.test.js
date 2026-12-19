import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { researchSummary } from '../../client/research-data.js';

describe('product evaluation presentation', () => {
  const source = (file) => JSON.parse(readFileSync(new URL('../../benchmark/v4/results/' + file, import.meta.url), 'utf8'));
  it('retains every v4 challenge target and exact denominators from the sealed outputs', () => {
    const view = researchSummary(), raw = source('challenge/results.json');
    const metrics = raw.comparisons.revised;
    expect(view.totals).toEqual({ incidents: 100000, families: 5000 });
    expect(view.matrix).toHaveLength(15);
    expect(view.matrix.filter((row) => row.met)).toHaveLength(5);
    expect(view.matrix.find(({ label }) => label === 'Top-1')).toMatchObject(metrics.top1);
    expect(view.matrix.find(({ label }) => label === 'Omitted-cause rejection')).toMatchObject(metrics.absentRecall);
    expect(view.matrix.find(({ label }) => label === 'Recovery F1 at 25% missing')).toMatchObject(raw.robustness['missing-25'].recovery.f1);
    expect(view.extra.find(({ label }) => label === 'Handoff citation validity')).toMatchObject({ value: null, unmeasured: true });
  });
});
