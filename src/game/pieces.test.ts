import { describe, expect, it } from 'vitest';

import { cellsFor, pieceHeight } from './pieces';
import type { PieceKind, Rotation } from './types';

const kinds: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
const rotations: readonly Rotation[] = [0, 1, 2, 3];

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

  it('reports the horizontal and vertical I-piece heights', () => {
    expect(pieceHeight('I', 0)).toBe(1);
    expect(pieceHeight('I', 1)).toBe(4);
  });

  it('keeps the O-piece unchanged across rotations', () => {
    expect(cellsFor('O', 3)).toEqual(cellsFor('O', 0));
  });
});
