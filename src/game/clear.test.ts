import { describe, expect, it } from 'vitest';

import { COLUMNS } from './constants';
import { clearFullRings } from './clear';
import { GridModel } from './grid';
import type { Cell } from './types';

const jadePiece = { source: 'piece', material: 'jade' } as const;

function fillRow(grid: GridModel, row: number, cell: Cell): void {
  for (let column = 0; column < COLUMNS; column += 1) {
    grid.set(column, row, cell);
  }
}

describe('clearFullRings', () => {
  it('clears every full ring and stably compacts survivors downward', () => {
    const grid = new GridModel();
    fillRow(grid, 0, jadePiece);
    grid.set(7, 1, jadePiece);
    fillRow(grid, 2, jadePiece);
    grid.set(9, 3, { source: 'piece', material: 'cinnabar' });

    expect(clearFullRings(grid)).toEqual([0, 2]);
    expect(grid.get(7, 0)).toEqual(jadePiece);
    expect(grid.get(9, 1)).toEqual({
      source: 'piece',
      material: 'cinnabar',
    });
    expect(grid.maxHeight()).toBe(2);
  });

  it('preserves the grid when no ring is full', () => {
    const grid = new GridModel();
    grid.set(7, 1, jadePiece);
    grid.set(9, 3, { source: 'scaffold', material: 'gold' });
    const before = grid.snapshot();

    expect(clearFullRings(grid)).toEqual([]);
    expect(grid.snapshot()).toEqual(before);
  });

  it('clears a complete ring containing mixed sources and materials', () => {
    const grid = new GridModel();

    for (let column = 0; column < COLUMNS; column += 1) {
      grid.set(
        column,
        4,
        column % 2 === 0
          ? { source: 'scaffold', material: 'gold' }
          : { source: 'piece', material: 'cinnabar' },
      );
    }

    expect(clearFullRings(grid)).toEqual([4]);
    expect(grid.maxHeight()).toBe(0);
  });
});
