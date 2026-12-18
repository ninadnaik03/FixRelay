import { describe, expect, it } from 'vitest';
import { replay } from '../src/evaluation/replay.js';

describe('labelled synthetic replay', () => {
  it('meets all fixture expectations reproducibly', () => {
    const first = replay();
    expect(first).toEqual(replay());
    expect(first.total).toBe(8);
    expect(first.passed).toBe(8);
  });
});
