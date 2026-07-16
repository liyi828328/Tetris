import { describe, expect, it } from 'vitest';

import { SevenBag } from './bag';
import type { PieceKind } from './types';

const kinds: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

function drawBag(bag: SevenBag): PieceKind[] {
  return Array.from({ length: kinds.length }, () => bag.next());
}

describe('SevenBag', () => {
  it('uses the scripted random sequence across consecutive refills', () => {
    const values = [
      0.1, 0.7, 0.3, 0.9, 0.2, 0.8, 0.6, 0.4, 0.95, 0.05, 0.55, 0.25,
    ];
    let index = 0;
    const bag = new SevenBag(() => {
      const value = values[index];
      if (value === undefined) {
        throw new Error('Scripted random sequence exhausted');
      }
      index += 1;
      return value;
    });

    expect(drawBag(bag)).toEqual(['L', 'T', 'Z', 'O', 'J', 'S', 'I']);
    expect(drawBag(bag)).toEqual(['T', 'O', 'J', 'I', 'Z', 'L', 'S']);
    expect(index).toBe(12);
  });

  it.each([
    { value: 0, expected: ['J', 'L', 'O', 'S', 'T', 'Z', 'I'] },
    {
      value: 1 - Number.EPSILON,
      expected: ['I', 'J', 'L', 'O', 'S', 'T', 'Z'],
    },
  ])('accepts the in-contract boundary value $value', ({ value, expected }) => {
    const bag = new SevenBag(() => value);

    expect(drawBag(bag)).toEqual(expected);
  });
});
