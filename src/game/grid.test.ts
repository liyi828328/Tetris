import { describe, expect, it } from 'vitest';

import { COLUMNS, ROWS } from './constants';
import { GridModel } from './grid';
import type { Cell } from './types';

const jadeCell = { source: 'piece', material: 'jade' } as const;

describe('GridModel', () => {
  it('wraps negative and overflowing columns', () => {
    const grid = new GridModel();

    grid.set(-1, 0, jadeCell);
    grid.set(COLUMNS, 1, jadeCell);

    expect(grid.get(COLUMNS - 1, 0)).toEqual(jadeCell);
    expect(grid.get(0, 1)).toEqual(jadeCell);
  });

  it('rejects columns that are not safe integers', () => {
    const grid = new GridModel();

    expect(() => grid.wrapColumn(1.5)).toThrow(
      'Column must be a safe integer',
    );
    expect(() => grid.wrapColumn(Number.NaN)).toThrow(
      'Column must be a safe integer',
    );
  });

  it('returns a defensive copy of an occupied cell', () => {
    const grid = new GridModel();
    grid.set(0, 0, jadeCell);

    const returned = grid.get(0, 0);
    expect(returned).not.toBeNull();
    returned!.material = 'gold';

    expect(grid.get(0, 0)?.material).toBe('jade');
  });

  it('copies a cell before storing it', () => {
    const grid = new GridModel();
    const input: Cell = { source: 'piece', material: 'jade' };

    grid.set(0, 0, input);
    input.material = 'gold';

    expect(grid.get(0, 0)?.material).toBe('jade');
  });

  it('returns a deep copy from snapshot', () => {
    const grid = new GridModel();
    grid.set(0, 0, jadeCell);

    const returned = grid.snapshot()[0]![0];
    expect(returned).not.toBeNull();
    returned!.material = 'gold';

    expect(grid.get(0, 0)?.material).toBe('jade');
  });

  it('throws for rows outside the board', () => {
    const grid = new GridModel();

    expect(() => grid.get(0, -1)).toThrow('Row out of range');
    expect(() => grid.set(0, ROWS, jadeCell)).toThrow('Row out of range');
  });

  it('rejects rows that are not safe integers', () => {
    const grid = new GridModel();

    expect(() => grid.get(0, 1.5)).toThrow('Row must be a safe integer');
    expect(() => grid.set(0, Number.POSITIVE_INFINITY, jadeCell)).toThrow(
      'Row must be a safe integer',
    );
  });

  it('validates coordinates before checking occupancy', () => {
    const grid = new GridModel();

    expect(grid.isOccupied(0, -1)).toBe(true);
    expect(grid.isOccupied(0, ROWS)).toBe(true);
    expect(() => grid.isOccupied(0, 1.5)).toThrow(
      'Row must be a safe integer',
    );
    expect(() => grid.isOccupied(Number.NaN, -1)).toThrow(
      'Column must be a safe integer',
    );
    expect(() => grid.isOccupied(0, Number.POSITIVE_INFINITY)).toThrow(
      'Row must be a safe integer',
    );
  });

  it('reports the height of the highest occupied row', () => {
    const grid = new GridModel();

    expect(grid.maxHeight()).toBe(0);

    grid.set(0, 12, jadeCell);

    expect(grid.maxHeight()).toBe(13);
  });

  it('pushes a full row from the bottom and reports top overflow', () => {
    const grid = new GridModel();
    const bottom = Array.from({ length: COLUMNS }, () => jadeCell);

    expect(grid.pushBottom(bottom)).toBe(false);
    expect(grid.snapshot()[0]).toEqual(bottom);

    grid.set(0, ROWS - 1, jadeCell);

    expect(grid.pushBottom(bottom)).toBe(true);
  });
});
