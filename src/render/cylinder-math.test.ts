import { describe, expect, it } from 'vitest';

import { COLUMNS } from '../game/constants';
import {
  CELL_SIZE,
  CYLINDER_RADIUS,
  cellToCylinder,
} from './cylinder-math';

describe('cellToCylinder', () => {
  it('maps the first bottom-row cell to the centered cylinder front', () => {
    expect(cellToCylinder(0, 0)).toEqual({
      x: 0,
      y: -14.5 * CELL_SIZE,
      z: CYLINDER_RADIUS,
      yaw: 0,
    });
  });

  it('wraps positive and negative columns across the seam', () => {
    const atOrigin = cellToCylinder(0, 12);

    expect(cellToCylinder(COLUMNS, 12)).toEqual(atOrigin);
    expect(cellToCylinder(-COLUMNS, 12)).toEqual(atOrigin);
    expect(cellToCylinder(-1, 12)).toEqual(
      cellToCylinder(COLUMNS - 1, 12),
    );
  });

  it('places the halfway column opposite column zero', () => {
    const front = cellToCylinder(0, 15);
    const back = cellToCylinder(COLUMNS / 2, 15);

    expect(back.x).toBeCloseTo(0, 12);
    expect(back.z).toBeCloseTo(-front.z, 12);
    expect(back.yaw).toBeCloseTo(Math.PI, 12);
  });

  it('can write into a reusable transform for high-refresh rendering', () => {
    const reusable = { x: 0, y: 0, z: 0, yaw: 0 };

    const result = cellToCylinder(COLUMNS / 4, 7, reusable);

    expect(result).toBe(reusable);
    expect(result.x).toBeCloseTo(CYLINDER_RADIUS, 12);
    expect(result.yaw).toBeCloseTo(Math.PI / 2, 12);
  });

  it.each([
    [COLUMNS / 4, Math.PI / 2, CYLINDER_RADIUS, 0],
    [COLUMNS / 2, Math.PI, 0, -CYLINDER_RADIUS],
    [(COLUMNS * 3) / 4, (Math.PI * 3) / 2, -CYLINDER_RADIUS, 0],
  ])(
    'keeps position and yaw coherent at column %i',
    (column, yaw, x, z) => {
      const transform = cellToCylinder(column, 15);

      expect(transform.yaw).toBeCloseTo(yaw, 12);
      expect(transform.x).toBeCloseTo(x, 12);
      expect(transform.z).toBeCloseTo(z, 12);
    },
  );

  it.each([
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [0.5, 0],
    [0, Number.NEGATIVE_INFINITY],
    [0, 1.5],
  ])('rejects unusable cell coordinates (%s, %s)', (column, row) => {
    expect(() => cellToCylinder(column, row)).toThrow(
      'Cell coordinates must be safe integers',
    );
  });
});
