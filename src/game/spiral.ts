import { COLUMNS, ROWS } from './constants';
import type { GridModel } from './grid';
import type { Cell } from './types';

const GAP_WIDTH = 6;
const STEP = 2;
const HALF_TURN_LAYERS = 24;

function wrap(column: number): number {
  return ((column % COLUMNS) + COLUMNS) % COLUMNS;
}

function assertScaffoldIndex(index: number): void {
  if (!Number.isSafeInteger(index) || index < 0) {
    throw new Error('Scaffold index must be a non-negative safe integer');
  }
}

function assertScaffoldLayers(layers: number): void {
  if (!Number.isSafeInteger(layers) || layers < 0 || layers > ROWS) {
    throw new Error('Scaffold layers must be a safe integer between 0 and 30');
  }
}

export function scaffoldGapStart(index: number): number {
  assertScaffoldIndex(index);
  const cycle = Math.floor(index / HALF_TURN_LAYERS);
  const step = index % HALF_TURN_LAYERS;
  const direction = cycle % 2 === 0 ? 1 : -1;
  return wrap(direction * step * STEP);
}

export function createScaffoldRow(index: number): Array<Cell | null> {
  const start = scaffoldGapStart(index);
  const row = Array.from({ length: COLUMNS }, (): Cell | null => ({
    source: 'scaffold',
    material: 'gold',
  }));

  for (let offset = 0; offset < GAP_WIDTH; offset += 1) {
    row[wrap(start + offset)] = null;
  }

  return row;
}

export function seedScaffold(grid: GridModel, layers = 8): void {
  assertScaffoldLayers(layers);

  for (let row = 0; row < layers; row += 1) {
    const scaffoldRow = createScaffoldRow(row);

    scaffoldRow.forEach((cell, column) => grid.set(column, row, cell));
  }
}

export function injectScaffold(grid: GridModel, index: number): boolean {
  return grid.pushBottom(createScaffoldRow(index));
}
