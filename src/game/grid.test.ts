import { describe, expect, it } from 'vitest';

import { COLUMNS, ROWS } from './constants';
import { GridModel } from './grid';

const jadeCell = { source: 'piece', material: 'jade' } as const;

describe('GridModel', () => {
  it('wraps negative and overflowing columns', () => {
    const grid = new GridModel();

    grid.set(-1, 0, jadeCell);
    grid.set(COLUMNS, 1, jadeCell);

    expect(grid.get(COLUMNS - 1, 0)).toEqual(jadeCell);
    expect(grid.get(0, 1)).toEqual(jadeCell);
  });

  it('returns a defensive copy of an occupied cell', () => {
    const grid = new GridModel();
    grid.set(0, 0, jadeCell);

    const returned = grid.get(0, 0);
    expect(returned).not.toBeNull();
    returned!.material = 'gold';

    expect(grid.get(0, 0)?.material).toBe('jade');
  });

  it('throws for rows outside the board', () => {
    const grid = new GridModel();

    expect(() => grid.get(0, -1)).toThrow('Row out of range');
    expect(() => grid.set(0, ROWS, jadeCell)).toThrow('Row out of range');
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
