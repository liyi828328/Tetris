import { describe, expect, it } from 'vitest';

import { COLUMNS, ROWS } from './constants';
import { GridModel } from './grid';
import {
  createScaffoldRow,
  injectScaffold,
  scaffoldGapStart,
  seedScaffold,
} from './spiral';

const scaffoldCell = { source: 'scaffold', material: 'gold' } as const;
const invalidIndexMessage =
  'Scaffold index must be a non-negative safe integer';
const invalidIndices = [
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['fractional', 1.5],
  ['negative', -1],
  ['unsafe', Number.MAX_SAFE_INTEGER + 1],
] as const;
const invalidLayersMessage =
  'Scaffold layers must be a safe integer between 0 and 30';
const invalidLayers = [
  ['negative', -1],
  ['fractional', 1.5],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['over-capacity', ROWS + 1],
] as const;

function nullColumns(row: readonly unknown[]): number[] {
  return row.flatMap((cell, column) => (cell === null ? [column] : []));
}

describe('createScaffoldRow', () => {
  it('creates 42 gold scaffold cells with an initial six-column gap', () => {
    const row = createScaffoldRow(0);

    expect(row).toHaveLength(COLUMNS);
    expect(row.filter(Boolean)).toHaveLength(42);
    expect(nullColumns(row)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(row.filter(Boolean)).toEqual(
      Array.from({ length: 42 }, () => scaffoldCell),
    );
  });

  it('advances the gap by two columns on the next layer', () => {
    expect(nullColumns(createScaffoldRow(1))).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('reverses direction after each half turn', () => {
    expect(nullColumns(createScaffoldRow(24))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(nullColumns(createScaffoldRow(25))).toEqual([0, 1, 2, 3, 46, 47]);
  });

  it('wraps a seam-crossing gap without changing its width', () => {
    const row = createScaffoldRow(25);

    expect(nullColumns(row)).toEqual([0, 1, 2, 3, 46, 47]);
    expect(row.filter(Boolean)).toHaveLength(COLUMNS - 6);
  });

  it('returns fresh rows and fresh occupied cells', () => {
    const first = createScaffoldRow(0);
    const second = createScaffoldRow(0);
    const occupied = first.filter((cell) => cell !== null);

    expect(first).not.toBe(second);
    expect(new Set(occupied).size).toBe(occupied.length);
    expect(first[6]).not.toBe(second[6]);

    first[6]!.material = 'cinnabar';

    expect(first[7]).toEqual(scaffoldCell);
    expect(second[6]).toEqual(scaffoldCell);
  });

  it.each(invalidIndices)('rejects a %s scaffold index', (_, index) => {
    expect(() => scaffoldGapStart(index)).toThrowError(
      new Error(invalidIndexMessage),
    );
    expect(() => createScaffoldRow(index)).toThrowError(
      new Error(invalidIndexMessage),
    );
  });
});

describe('scaffold grid setup', () => {
  it('seeds eight independent layers and reports scaffold injection overflow', () => {
    const grid = new GridModel();

    seedScaffold(grid);

    expect(grid.maxHeight()).toBe(8);
    const rows = grid.snapshot();
    expect(rows[0]![30]).toEqual(scaffoldCell);
    expect(rows[1]![30]).toEqual(scaffoldCell);
    expect(rows[0]![30]).not.toBe(rows[1]![30]);

    rows[0]![30]!.material = 'cinnabar';
    expect(rows[1]![30]).toEqual(scaffoldCell);
    expect(grid.get(30, 0)).toEqual(scaffoldCell);

    expect(injectScaffold(grid, 8)).toBe(false);
    grid.set(0, ROWS - 1, { source: 'piece', material: 'jade' });
    expect(injectScaffold(grid, 9)).toBe(true);
  });

  it('injects the generated row below the prior bottom row', () => {
    const grid = new GridModel();
    grid.set(12, 0, { source: 'piece', material: 'jade' });
    const priorBottom = grid.snapshot()[0];
    const expectedBottom = createScaffoldRow(8);

    expect(injectScaffold(grid, 8)).toBe(false);

    const rows = grid.snapshot();
    expect(rows[0]).toEqual(expectedBottom);
    expect(rows[1]).toEqual(priorBottom);
  });

  it.each(invalidIndices)(
    'rejects a %s injection index without changing the grid',
    (_, index) => {
      const grid = new GridModel();
      grid.set(12, 0, { source: 'piece', material: 'jade' });
      const before = grid.snapshot();

      expect(() => injectScaffold(grid, index)).toThrowError(
        new Error(invalidIndexMessage),
      );
      expect(grid.snapshot()).toEqual(before);
    },
  );

  it.each(invalidLayers)(
    'rejects a %s layer count without changing the grid',
    (_, layers) => {
      const grid = new GridModel();
      grid.set(12, 0, { source: 'piece', material: 'jade' });
      const before = grid.snapshot();

      expect(() => seedScaffold(grid, layers)).toThrowError(
        new Error(invalidLayersMessage),
      );
      expect(grid.snapshot()).toEqual(before);
    },
  );
});
