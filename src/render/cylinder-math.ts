import { COLUMNS, ROWS } from '../game/constants';

export const CELL_SIZE = 1;
export const CELL_GAP = 0.12;
export const CYLINDER_RADIUS = (COLUMNS * CELL_SIZE) / (2 * Math.PI);

export interface CylinderTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export function cellToCylinder(
  column: number,
  row: number,
  target: CylinderTransform = { x: 0, y: 0, z: 0, yaw: 0 },
): CylinderTransform {
  if (!Number.isSafeInteger(column) || !Number.isSafeInteger(row)) {
    throw new RangeError('Cell coordinates must be safe integers');
  }

  const wrapped = ((column % COLUMNS) + COLUMNS) % COLUMNS;
  const yaw = (wrapped / COLUMNS) * Math.PI * 2;

  target.x = Math.sin(yaw) * CYLINDER_RADIUS;
  target.y = (row - (ROWS - 1) / 2) * CELL_SIZE;
  target.z = Math.cos(yaw) * CYLINDER_RADIUS;
  target.yaw = yaw;
  return target;
}
