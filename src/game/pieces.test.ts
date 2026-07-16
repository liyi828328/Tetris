import { describe, expect, it } from 'vitest';

import { cellsFor, pieceHeight } from './pieces';
import type { PieceKind, Point, Rotation } from './types';

const kinds: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
const rotations: readonly Rotation[] = [0, 1, 2, 3];

type Coordinate = readonly [column: number, row: number];

function points(...coordinates: Coordinate[]): Point[] {
  return coordinates.map(([column, row]) => ({ column, row }));
}

const expectedCells: Record<
  PieceKind,
  Record<Rotation, readonly Point[]>
> = {
  I: {
    0: points([0, 0], [1, 0], [2, 0], [3, 0]),
    1: points([0, 0], [0, 1], [0, 2], [0, 3]),
    2: points([0, 0], [1, 0], [2, 0], [3, 0]),
    3: points([0, 0], [0, 1], [0, 2], [0, 3]),
  },
  J: {
    0: points([0, 0], [1, 0], [2, 0], [0, 1]),
    1: points([0, 0], [0, 1], [0, 2], [1, 2]),
    2: points([2, 0], [0, 1], [1, 1], [2, 1]),
    3: points([0, 0], [1, 0], [1, 1], [1, 2]),
  },
  L: {
    0: points([0, 0], [1, 0], [2, 0], [2, 1]),
    1: points([0, 0], [1, 0], [0, 1], [0, 2]),
    2: points([0, 0], [0, 1], [1, 1], [2, 1]),
    3: points([1, 0], [1, 1], [0, 2], [1, 2]),
  },
  O: {
    0: points([0, 0], [1, 0], [0, 1], [1, 1]),
    1: points([0, 0], [1, 0], [0, 1], [1, 1]),
    2: points([0, 0], [1, 0], [0, 1], [1, 1]),
    3: points([0, 0], [1, 0], [0, 1], [1, 1]),
  },
  S: {
    0: points([0, 0], [1, 0], [1, 1], [2, 1]),
    1: points([1, 0], [0, 1], [1, 1], [0, 2]),
    2: points([0, 0], [1, 0], [1, 1], [2, 1]),
    3: points([1, 0], [0, 1], [1, 1], [0, 2]),
  },
  T: {
    0: points([0, 0], [1, 0], [2, 0], [1, 1]),
    1: points([0, 0], [0, 1], [1, 1], [0, 2]),
    2: points([1, 0], [0, 1], [1, 1], [2, 1]),
    3: points([1, 0], [0, 1], [1, 1], [1, 2]),
  },
  Z: {
    0: points([1, 0], [2, 0], [0, 1], [1, 1]),
    1: points([0, 0], [0, 1], [1, 1], [1, 2]),
    2: points([1, 0], [2, 0], [0, 1], [1, 1]),
    3: points([0, 0], [0, 1], [1, 1], [1, 2]),
  },
};

describe('tetromino geometry', () => {
  it.each(kinds)('%s has four unique cells in every rotation', (kind) => {
    for (const rotation of rotations) {
      const cells = cellsFor(kind, rotation);
      const uniqueCells = new Set(
        cells.map(({ column, row }) => `${column},${row}`),
      );

      expect(cells).toHaveLength(4);
      expect(uniqueCells.size).toBe(4);
    }
  });

  it.each(kinds)('%s has the expected clockwise rotations', (kind) => {
    for (const rotation of rotations) {
      expect(cellsFor(kind, rotation)).toEqual(expectedCells[kind][rotation]);
    }
  });

  it.each(kinds)('%s returns to its initial cells after four turns', (kind) => {
    expect(cellsFor(kind, 4 as Rotation)).toEqual(cellsFor(kind, 0));
  });

  it('reports the horizontal and vertical I-piece heights', () => {
    expect(pieceHeight('I', 0)).toBe(1);
    expect(pieceHeight('I', 1)).toBe(4);
  });

  it('keeps the O-piece unchanged across rotations', () => {
    expect(cellsFor('O', 3)).toEqual(cellsFor('O', 0));
  });

  it('returns a fresh array of fresh points for every call', () => {
    const first = cellsFor('T', 0);
    const second = cellsFor('T', 0);

    expect(second).not.toBe(first);
    second.forEach((point, index) => {
      expect(point).not.toBe(first[index]);
    });

    first[0]!.column = 99;
    expect(second).toEqual(expectedCells.T[0]);
    expect(cellsFor('T', 0)).toEqual(expectedCells.T[0]);
  });
});
