import { describe, expect, it } from 'vitest';

import { ROWS } from './constants';
import {
  canPlace,
  hardDropRow,
  movePiece,
  placementCells,
  rotatePiece,
} from './collision';
import { GridModel } from './grid';
import type { ActivePiece } from './types';

const horizontalI: ActivePiece = {
  kind: 'I',
  rotation: 0,
  column: 46,
  row: 5,
  material: 'jade',
};

const goldScaffold = { source: 'scaffold', material: 'gold' } as const;

describe('cylindrical collision', () => {
  it('maps placement cells across the column seam in geometry order', () => {
    expect(placementCells(horizontalI)).toEqual([
      { column: 46, row: 5 },
      { column: 47, row: 5 },
      { column: 0, row: 5 },
      { column: 1, row: 5 },
    ]);
  });

  it('rejects a wrapped placement when its seam cell is occupied', () => {
    const grid = new GridModel();
    grid.set(0, 5, goldScaffold);

    expect(canPlace(grid, horizontalI)).toBe(false);
  });

  it('rejects placement with cells below row zero', () => {
    const grid = new GridModel();

    expect(canPlace(grid, { ...horizontalI, row: -1 })).toBe(false);
  });

  it('rejects placement with cells at or above the row limit', () => {
    const grid = new GridModel();

    expect(canPlace(grid, { ...horizontalI, row: ROWS })).toBe(false);
  });

  it('wraps the anchor column when movement crosses either seam', () => {
    const grid = new GridModel();
    const leftEdge = { ...horizontalI, column: 0 };
    const rightEdge = { ...horizontalI, column: 47 };

    expect(movePiece(grid, leftEdge, -1)?.column).toBe(47);
    expect(movePiece(grid, rightEdge, 1)?.column).toBe(0);
  });

  it('returns null when a horizontal move is blocked', () => {
    const grid = new GridModel();
    grid.set(2, 5, goldScaffold);

    expect(movePiece(grid, horizontalI, 1)).toBeNull();
  });

  it('rotates clockwise and counter-clockwise on an empty grid', () => {
    const grid = new GridModel();

    expect(rotatePiece(grid, horizontalI, 1)?.rotation).toBe(1);
    expect(rotatePiece(grid, horizontalI, -1)?.rotation).toBe(3);
  });

  it.each([
    ['clockwise', 1, 1],
    ['counter-clockwise', -1, 3],
  ] as const)('kicks a taller %s rotation down from the top boundary', (
    _name,
    direction,
    rotation,
  ) => {
    const grid = new GridModel();
    const spawnedI: ActivePiece = {
      ...horizontalI,
      column: 22,
      row: ROWS - 1,
    };

    const rotated = rotatePiece(grid, spawnedI, direction);
    expect(rotated).toMatchObject({
      column: 22,
      rotation,
      row: ROWS - 4,
    });
    expect(placementCells(rotated!)).toHaveLength(4);
    expect(placementCells(rotated!).every(
      ({ row }) => row >= 0 && row < ROWS,
    )).toBe(true);
  });

  it.each([
    ['falls back from kick 0 to kick -1 across the seam', [0], 47],
    ['falls back from kick -1 to kick +1', [0, 47], 1],
    ['falls back from kick +1 to kick -2', [0, 47, 1], 46],
    ['falls back from kick -2 to kick +2', [0, 47, 1, 46], 2],
  ] as const)(
    '%s',
    (_name, blockedColumns, expectedColumn) => {
      const grid = new GridModel();
      const piece: ActivePiece = { ...horizontalI, column: 0 };

      for (const column of blockedColumns) {
        grid.set(column, 8, goldScaffold);
      }

      expect(rotatePiece(grid, piece, 1)?.column).toBe(expectedColumn);
    },
  );

  it('returns null when all five rotation kick columns are blocked', () => {
    const grid = new GridModel();
    const piece: ActivePiece = { ...horizontalI, column: 10 };

    for (const column of [10, 9, 11, 8, 12]) {
      grid.set(column, 8, goldScaffold);
    }

    expect(rotatePiece(grid, piece, 1)).toBeNull();
  });

  it('stops a seam-crossing hard drop above an occupied cell', () => {
    const grid = new GridModel();
    grid.set(47, 0, goldScaffold);

    expect(hardDropRow(grid, { ...horizontalI, row: 10 })).toBe(1);
  });

  it('stops a hard drop at row zero on an empty grid', () => {
    const grid = new GridModel();

    expect(hardDropRow(grid, { ...horizontalI, row: 10 })).toBe(0);
  });

  it('returns fresh placement points without mutating the input piece', () => {
    const piece = { ...horizontalI };
    const originalPiece = { ...piece };

    const first = placementCells(piece);
    const second = placementCells(piece);

    expect(first).not.toBe(second);
    first.forEach((point, index) => {
      expect(point).not.toBe(second[index]);
    });

    first[0]!.column = 12;
    expect(second[0]).toEqual({ column: 46, row: 5 });
    expect(piece).toEqual(originalPiece);
  });

  it('returns a fresh moved piece without mutating its inputs', () => {
    const grid = new GridModel();
    const piece = { ...horizontalI };
    const originalPiece = { ...piece };
    const originalGrid = grid.snapshot();

    const moved = movePiece(grid, piece, -1);

    expect(moved).not.toBeNull();
    expect(moved).not.toBe(piece);
    moved!.material = 'gold';
    expect(piece).toEqual(originalPiece);
    expect(grid.snapshot()).toEqual(originalGrid);
  });

  it('returns a fresh rotated piece without mutating its inputs', () => {
    const grid = new GridModel();
    const piece = { ...horizontalI };
    const originalPiece = { ...piece };
    const originalGrid = grid.snapshot();

    const rotated = rotatePiece(grid, piece, 1);

    expect(rotated).not.toBeNull();
    expect(rotated).not.toBe(piece);
    rotated!.material = 'gold';
    expect(piece).toEqual(originalPiece);
    expect(grid.snapshot()).toEqual(originalGrid);
  });
});
