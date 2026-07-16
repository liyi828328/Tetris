import type { PieceKind, Point, Rotation } from './types';

const BASE_SHAPES = {
  I: [
    { column: 0, row: 0 },
    { column: 1, row: 0 },
    { column: 2, row: 0 },
    { column: 3, row: 0 },
  ],
  J: [
    { column: 0, row: 1 },
    { column: 0, row: 0 },
    { column: 1, row: 0 },
    { column: 2, row: 0 },
  ],
  L: [
    { column: 2, row: 1 },
    { column: 0, row: 0 },
    { column: 1, row: 0 },
    { column: 2, row: 0 },
  ],
  O: [
    { column: 0, row: 0 },
    { column: 1, row: 0 },
    { column: 0, row: 1 },
    { column: 1, row: 1 },
  ],
  S: [
    { column: 1, row: 1 },
    { column: 2, row: 1 },
    { column: 0, row: 0 },
    { column: 1, row: 0 },
  ],
  T: [
    { column: 1, row: 1 },
    { column: 0, row: 0 },
    { column: 1, row: 0 },
    { column: 2, row: 0 },
  ],
  Z: [
    { column: 0, row: 1 },
    { column: 1, row: 1 },
    { column: 1, row: 0 },
    { column: 2, row: 0 },
  ],
} satisfies Record<PieceKind, readonly Point[]>;

function sortedCopy(points: readonly Point[]): Point[] {
  return points
    .map(({ column, row }) => ({ column, row }))
    .sort((left, right) => left.row - right.row || left.column - right.column);
}

function rotateClockwise(points: readonly Point[]): Point[] {
  const rotated = points.map(({ column, row }) => ({
    column: row,
    row: -column,
  }));
  const minColumn = Math.min(...rotated.map(({ column }) => column));
  const minRow = Math.min(...rotated.map(({ row }) => row));

  return sortedCopy(
    rotated.map(({ column, row }) => ({
      column: column - minColumn,
      row: row - minRow,
    })),
  );
}

export function cellsFor(kind: PieceKind, rotation: Rotation): Point[] {
  let cells = sortedCopy(BASE_SHAPES[kind]);

  if (kind === 'O') {
    return cells;
  }

  for (let turn = 0; turn < rotation; turn += 1) {
    cells = rotateClockwise(cells);
  }

  return cells;
}

export function pieceHeight(kind: PieceKind, rotation: Rotation): number {
  return Math.max(...cellsFor(kind, rotation).map(({ row }) => row)) + 1;
}
