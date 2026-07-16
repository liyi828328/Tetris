import { describe, expect, it } from 'vitest';

import { scoreForClear } from './scoring';

describe('scoreForClear', () => {
  it.each([
    [1, 200],
    [2, 600],
    [3, 1_200],
    [4, 2_000],
  ])('scores %i cleared rings at level 2', (rings, score) => {
    expect(scoreForClear(rings, 2, 1)).toBe(score);
  });

  it('extends the clear score beyond four rings', () => {
    expect(scoreForClear(6, 1, 1)).toBe(1_800);
  });

  it.each([
    [0, 100],
    [1, 100],
    [2, 200],
  ])('scores combo %i at its bonus boundary', (combo, score) => {
    expect(scoreForClear(1, 1, combo)).toBe(score);
  });

  it('scales an uncapped combo bonus by level', () => {
    expect(scoreForClear(1, 3, 4)).toBe(900);
  });

  it.each([0, -1])('returns zero when %i rings are cleared', (rings) => {
    expect(scoreForClear(rings, 99, 99)).toBe(0);
  });
});
