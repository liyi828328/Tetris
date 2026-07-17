import { COLUMNS, ROWS } from './constants';
import { cellsFor, pieceHeight } from './pieces';
import type { GridModel } from './grid';
import type { ActivePiece, Point, Rotation } from './types';

const KICKS = [0, -1, 1, -2, 2] as const;

function wrap(column: number): number {
  return ((column % COLUMNS) + COLUMNS) % COLUMNS;
}

export function placementCells(piece: ActivePiece): Point[] {
  return cellsFor(piece.kind, piece.rotation).map((cell) => ({
    column: wrap(piece.column + cell.column),
    row: piece.row + cell.row,
  }));
}

export function canPlace(grid: GridModel, piece: ActivePiece): boolean {
  return placementCells(piece).every(
    ({ column, row }) =>
      row >= 0 && row < ROWS && !grid.isOccupied(column, row),
  );
}

export function movePiece(
  grid: GridModel,
  piece: ActivePiece,
  delta: -1 | 1,
): ActivePiece | null {
  const candidate = { ...piece, column: wrap(piece.column + delta) };
  return canPlace(grid, candidate) ? candidate : null;
}

export function rotatePiece(
  grid: GridModel,
  piece: ActivePiece,
  direction: -1 | 1,
): ActivePiece | null {
  const rotation = ((piece.rotation + direction + 4) % 4) as Rotation;
  const row = Math.min(piece.row, ROWS - pieceHeight(piece.kind, rotation));

  for (const kick of KICKS) {
    const candidate = {
      ...piece,
      rotation,
      column: wrap(piece.column + kick),
      row,
    };

    if (canPlace(grid, candidate)) {
      return candidate;
    }
  }

  return null;
}

export function hardDropRow(grid: GridModel, piece: ActivePiece): number {
  let row = piece.row;

  while (canPlace(grid, { ...piece, row: row - 1 })) {
    row -= 1;
  }

  return row;
}
