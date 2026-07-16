import { COLUMNS, ROWS } from './constants';
import type { GridModel } from './grid';
import type { Cell } from './types';

export function clearFullRings(grid: GridModel): number[] {
  const rows = grid.snapshot();
  const cleared = rows.flatMap((row, index) =>
    row.every(Boolean) ? [index] : [],
  );

  if (cleared.length === 0) {
    return [];
  }

  const survivors = rows
    .filter((_, index) => !cleared.includes(index))
    .map((row) =>
      row.map((cell) => (cell === null ? null : { ...cell })),
    );

  while (survivors.length < ROWS) {
    survivors.push(Array<Cell | null>(COLUMNS).fill(null));
  }

  grid.replaceRows(survivors);
  return cleared;
}
