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

  it('moves left and right with wrapped anchor columns on an empty grid', () => {
    const grid = new GridModel();

    expect(movePiece(grid, horizontalI, -1)?.column).toBe(45);
    expect(movePiece(grid, horizontalI, 1)?.column).toBe(47);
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
});
