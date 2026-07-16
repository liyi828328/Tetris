import { COLUMNS } from './constants';
import type { GridModel } from './grid';
import type { Cell } from './types';

export const GAP_WIDTH = 6;
export const STEP = 2;
export const HALF_TURN_LAYERS = 24;

function wrap(column: number): number {
  return ((column % COLUMNS) + COLUMNS) % COLUMNS;
}

export function scaffoldGapStart(index: number): number {
  const cycle = Math.floor(index / HALF_TURN_LAYERS);
  const step = index % HALF_TURN_LAYERS;
  const direction = cycle % 2 === 0 ? 1 : -1;
  return wrap(direction * step * STEP);
}

export function createScaffoldRow(index: number): Array<Cell | null> {
  const row = Array.from({ length: COLUMNS }, (): Cell | null => ({
    source: 'scaffold',
    material: 'gold',
  }));
  const start = scaffoldGapStart(index);

  for (let offset = 0; offset < GAP_WIDTH; offset += 1) {
    row[wrap(start + offset)] = null;
  }

  return row;
}

export function seedScaffold(grid: GridModel, layers = 8): void {
  for (let row = 0; row < layers; row += 1) {
    const scaffoldRow = createScaffoldRow(row);

    scaffoldRow.forEach((cell, column) => grid.set(column, row, cell));
  }
}

export function injectScaffold(grid: GridModel, index: number): boolean {
  return grid.pushBottom(createScaffoldRow(index));
}
