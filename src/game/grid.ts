import { COLUMNS, ROWS } from './constants';
import type { Cell } from './types';

type GridRows = readonly (readonly (Cell | null)[])[];

function copyCell(cell: Cell | null): Cell | null {
  return cell === null ? null : { ...cell };
}

function copyRows(rows: GridRows): (Cell | null)[][] {
  return rows.map((row) => row.map(copyCell));
}

function assertGridDimensions(rows: GridRows): void {
  if (rows.length !== ROWS || rows.some((row) => row.length !== COLUMNS)) {
    throw new Error('Grid must be 48 × 30');
  }
}

export class GridModel {
  private rows: (Cell | null)[][];

  constructor(snapshot?: GridRows) {
    if (snapshot !== undefined) {
      assertGridDimensions(snapshot);
      this.rows = copyRows(snapshot);
      return;
    }

    this.rows = Array.from({ length: ROWS }, () =>
      Array<Cell | null>(COLUMNS).fill(null),
    );
  }

  wrapColumn(column: number): number {
    if (!Number.isSafeInteger(column)) {
      throw new Error('Column must be a safe integer');
    }

    return ((column % COLUMNS) + COLUMNS) % COLUMNS;
  }

  private assertSafeRow(row: number): void {
    if (!Number.isSafeInteger(row)) {
      throw new Error('Row must be a safe integer');
    }
  }

  private assertRow(row: number): void {
    this.assertSafeRow(row);

    if (row < 0 || row >= ROWS) {
      throw new Error('Row out of range');
    }
  }

  get(column: number, row: number): Cell | null {
    this.assertRow(row);
    return copyCell(this.rows[row]![this.wrapColumn(column)]!);
  }

  set(column: number, row: number, value: Cell | null): void {
    this.assertRow(row);
    this.rows[row]![this.wrapColumn(column)] = copyCell(value);
  }

  isOccupied(column: number, row: number): boolean {
    const wrappedColumn = this.wrapColumn(column);
    this.assertSafeRow(row);

    if (row < 0 || row >= ROWS) {
      return true;
    }

    return this.rows[row]![wrappedColumn] !== null;
  }

  maxHeight(): number {
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (this.rows[row]!.some((cell) => cell !== null)) {
        return row + 1;
      }
    }

    return 0;
  }

  pushBottom(bottom: readonly (Cell | null)[]): boolean {
    if (bottom.length !== COLUMNS) {
      throw new Error('Bottom row must contain 48 cells');
    }

    const overflowed = this.rows[ROWS - 1]!.some((cell) => cell !== null);
    this.rows.pop();
    this.rows.unshift(bottom.map(copyCell));
    return overflowed;
  }

  replaceRows(rows: GridRows): void {
    assertGridDimensions(rows);
    this.rows = copyRows(rows);
  }

  snapshot(): readonly (readonly (Cell | null)[])[] {
    return copyRows(this.rows);
  }
}
