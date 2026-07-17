import { describe, expect, it } from 'vitest';

import { COLUMNS, FIXED_STEP_MS, ROWS, SPAWN_COLUMN } from './constants';
import { GameEngine } from './engine';
import type { ActivePiece, Cell } from './types';

const scaffoldCell: Cell = { source: 'scaffold', material: 'gold' };
const horizontalI: ActivePiece = {
  kind: 'I',
  rotation: 0,
  column: 0,
  row: 10,
  material: 'jade',
};

function emptyRows(): Array<Array<Cell | null>> {
  return Array.from({ length: ROWS }, () =>
    Array<Cell | null>(COLUMNS).fill(null),
  );
}

function nearlyFullBottom(): Array<Array<Cell | null>> {
  const rows = emptyRows();

  for (let column = 4; column < COLUMNS; column += 1) {
    rows[0]![column] = scaffoldCell;
  }

  return rows;
}

describe('GameEngine', () => {
  it('hard-drops into a completed ring, clears it, scores, and emits events in order', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: nearlyFullBottom(),
      initialPiece: horizontalI,
      nextKind: 'T',
      random: () => 0.5,
    });

    engine.dispatch('hardDrop');

    const snapshot = engine.snapshot();
    expect(snapshot.score).toBe(100);
    expect(snapshot.totalCleared).toBe(1);
    expect(snapshot.combo).toBe(1);
    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'ringsCleared', rows: [0] },
    ]);
  });

  it('maps left and right to wrapped angular movement', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    engine.dispatch('moveLeft');
    expect(engine.snapshot().active?.column).toBe(47);

    engine.dispatch('moveRight');
    expect(engine.snapshot().active?.column).toBe(0);
  });

  it('maps clockwise and counter-clockwise to opposite rotations', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    engine.dispatch('rotateClockwise');
    expect(engine.snapshot().active?.rotation).toBe(1);

    engine.dispatch('rotateCounterClockwise');
    expect(engine.snapshot().active?.rotation).toBe(0);
  });

  it('advances level-one gravity exactly after 900ms', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    for (let step = 0; step < 8; step += 1) {
      engine.update(100);
    }
    engine.update(99);
    expect(engine.snapshot().active?.row).toBe(10);

    engine.update(1);
    expect(engine.snapshot().active?.row).toBe(9);
  });

  it('advances gravity on the 54th nominal 60Hz tick', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    for (let tick = 0; tick < 53; tick += 1) {
      engine.update(FIXED_STEP_MS);
    }
    expect(engine.snapshot().active?.row).toBe(10);

    engine.update(FIXED_STEP_MS);
    expect(engine.snapshot().active?.row).toBe(9);
  });

  it('pauses movement and gravity, then resumes on the next toggle', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    engine.dispatch('togglePause');
    engine.dispatch('moveRight');
    engine.dispatch('hardDrop');
    for (let step = 0; step < 9; step += 1) {
      engine.update(100);
    }

    expect(engine.snapshot().phase).toBe('paused');
    expect(engine.snapshot().active).toMatchObject({ column: 0, row: 10 });

    engine.dispatch('togglePause');
    engine.update(100);
    expect(engine.snapshot().phase).toBe('playing');
    expect(engine.snapshot().active?.row).toBe(10);

    for (let step = 0; step < 8; step += 1) {
      engine.update(100);
    }
    expect(engine.snapshot().active?.row).toBe(9);
  });

  it('locks a grounded piece at 450ms but not at 449ms', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 0 },
      nextKind: 'T',
    });

    for (let step = 0; step < 4; step += 1) {
      engine.update(100);
    }
    engine.update(49);
    expect(engine.drainEvents()).toEqual([]);

    engine.update(1);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('locks a grounded piece on the 27th nominal 60Hz tick', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 0 },
      nextKind: 'T',
    });

    for (let tick = 0; tick < 26; tick += 1) {
      engine.update(FIXED_STEP_MS);
    }
    expect(engine.drainEvents()).toEqual([]);

    engine.update(FIXED_STEP_MS);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('starts lock timing after a gravity step first touches down', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 1 },
      nextKind: 'T',
    });

    for (let step = 0; step < 9; step += 1) {
      engine.update(100);
    }
    expect(engine.snapshot().active?.row).toBe(0);

    for (let step = 0; step < 4; step += 1) {
      engine.update(100);
    }
    engine.update(49);
    expect(engine.drainEvents()).toEqual([]);

    engine.update(1);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('credits only post-touchdown time when gravity crosses mid-update', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 1 },
      nextKind: 'T',
    });

    for (let step = 0; step < 8; step += 1) {
      engine.update(100);
    }
    engine.update(50);
    engine.update(100);
    expect(engine.snapshot().active?.row).toBe(0);

    for (let step = 0; step < 3; step += 1) {
      engine.update(100);
    }
    engine.update(99);
    expect(engine.drainEvents()).toEqual([]);

    engine.update(1);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('caps successful grounded lock-delay resets at eight moves', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 0 },
      nextKind: 'T',
    });

    for (let reset = 0; reset < 8; reset += 1) {
      for (let step = 0; step < 4; step += 1) {
        engine.update(100);
      }
      expect(engine.drainEvents()).toEqual([]);
      engine.dispatch(reset % 2 === 0 ? 'moveRight' : 'moveLeft');
    }

    for (let step = 0; step < 4; step += 1) {
      engine.update(100);
    }
    engine.dispatch('moveRight');
    engine.update(49);
    expect(engine.drainEvents()).toEqual([]);

    engine.update(1);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('ends immediately when the spawn area is occupied and emits game over once', () => {
    const rows = emptyRows();
    rows[ROWS - 1]!.fill(scaffoldCell);

    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      random: () => 0,
    });

    expect(engine.snapshot().phase).toBe('gameOver');
    expect(engine.snapshot().active).toBeNull();
    expect(engine.drainEvents()).toEqual([{ type: 'gameOver' }]);
    expect(engine.drainEvents()).toEqual([]);
  });

  it('seeds the default scaffold and starts with deterministic bag state', () => {
    const engine = new GameEngine({ random: () => 0 });

    const snapshot = engine.snapshot();
    expect(snapshot).toMatchObject({
      active: { kind: 'J', material: 'gold' },
      next: 'L',
      score: 0,
      level: 1,
      combo: 0,
      totalCleared: 0,
      angularSpeed: 0.55,
      phase: 'playing',
    });
    for (let row = 0; row < 8; row += 1) {
      expect(snapshot.rows[row]!.filter(Boolean)).toHaveLength(42);
    }
    expect(snapshot.rows[8]!.filter(Boolean)).toHaveLength(0);
  });

  it('does not seed over explicit initial rows', () => {
    const rows = emptyRows();
    rows[3]![10] = { source: 'piece', material: 'cinnabar' };

    const engine = new GameEngine({
      initialRows: rows,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    expect(engine.snapshot().rows).toEqual(rows);
  });

  it('clamps large updates to 100ms while damping angular speed', () => {
    const rows = emptyRows();
    rows[ROWS - 1]![0] = scaffoldCell;
    const options = {
      seedScaffold: false,
      initialRows: rows,
      initialPiece: horizontalI,
      nextKind: 'T' as const,
    };
    const largeUpdate = new GameEngine(options);
    const clampedUpdate = new GameEngine(options);

    largeUpdate.update(10_000);
    clampedUpdate.update(100);

    expect(largeUpdate.snapshot().angularSpeed).toBeLessThan(0.55);
    expect(largeUpdate.snapshot().angularSpeed).toBeCloseTo(
      clampedUpdate.snapshot().angularSpeed,
      12,
    );
    expect(largeUpdate.snapshot().active?.row).toBe(10);
    expect(clampedUpdate.snapshot().active?.row).toBe(10);

    for (let step = 0; step < 8; step += 1) {
      largeUpdate.update(100);
      clampedUpdate.update(100);
    }
    expect(largeUpdate.snapshot().active?.row).toBe(9);
    expect(clampedUpdate.snapshot().active?.row).toBe(9);
  });

  it('scores with the current level and emits a level change after ten clears', () => {
    const rows = emptyRows();
    for (let row = 0; row < 10; row += 1) {
      rows[row]!.fill(scaffoldCell);
    }
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      initialPiece: { ...horizontalI, column: 20, row: 20 },
      nextKind: 'T',
    });

    engine.dispatch('hardDrop');

    expect(engine.snapshot()).toMatchObject({
      score: 3_400,
      level: 2,
      combo: 1,
      totalCleared: 10,
    });
    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'ringsCleared', rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
      { type: 'levelChanged', level: 2 },
    ]);
  });

  it('ends after a blocked post-lock spawn and remains inert', () => {
    const rows = emptyRows();
    rows[ROWS - 1]![SPAWN_COLUMN + 1] = scaffoldCell;
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      initialPiece: horizontalI,
      nextKind: 'T',
    });

    engine.dispatch('hardDrop');

    expect(engine.snapshot().phase).toBe('gameOver');
    expect(engine.snapshot().active).toBeNull();
    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'gameOver' },
    ]);

    engine.dispatch('togglePause');
    engine.dispatch('hardDrop');
    engine.update(100);
    expect(engine.snapshot().phase).toBe('gameOver');
    expect(engine.drainEvents()).toEqual([]);
  });

  it('injects scaffold index 8 after eight locks on the seeded board', () => {
    const engine = new GameEngine({
      initialPiece: horizontalI,
      nextKind: 'I',
      random: () => 0,
    });

    for (let lock = 0; lock < 7; lock += 1) {
      engine.dispatch('hardDrop');
      expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
    }
    engine.dispatch('hardDrop');

    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'scaffoldInjected', index: 8 },
    ]);
    expect(engine.snapshot().rows[0]!.filter(Boolean)).toHaveLength(42);
  });

  it('resolves and scores the eighth-lock clear before scaffold injection', () => {
    const rows = emptyRows();
    rows[0]!.fill(scaffoldCell);
    rows[1]!.fill(scaffoldCell);
    rows[0]![28] = null;
    rows[1]![28] = null;
    rows[1]![29] = null;
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      initialPiece: horizontalI,
      nextKind: 'I',
      random: () => 0,
    });

    for (let lock = 0; lock < 7; lock += 1) {
      engine.dispatch('hardDrop');
      expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
    }
    engine.dispatch('rotateClockwise');
    for (let step = 0; step < 6; step += 1) {
      engine.dispatch('moveRight');
    }
    engine.dispatch('hardDrop');

    expect(engine.snapshot()).toMatchObject({
      score: 300,
      combo: 1,
      totalCleared: 2,
    });
    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'ringsCleared', rows: [0, 1] },
      { type: 'scaffoldInjected', index: 0 },
    ]);
  });

  it('ends immediately when scaffold injection overflows the top', () => {
    const rows = emptyRows();
    rows[ROWS - 1]![47] = scaffoldCell;
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      initialPiece: horizontalI,
      nextKind: 'I',
      random: () => 0,
    });

    for (let lock = 0; lock < 7; lock += 1) {
      engine.dispatch('hardDrop');
      expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
    }
    engine.dispatch('hardDrop');

    expect(engine.snapshot().phase).toBe('gameOver');
    expect(engine.drainEvents()).toEqual([
      { type: 'pieceLocked' },
      { type: 'gameOver' },
    ]);
  });

  it('owns supplied state and returns defensive snapshots', () => {
    const suppliedPiece = { ...horizontalI };
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: suppliedPiece,
      nextKind: 'T',
    });

    suppliedPiece.column = 12;
    const returned = engine.snapshot();
    returned.active!.column = 24;
    const mutableRows = returned.rows as Array<Array<Cell | null>>;
    mutableRows[0]![0] = scaffoldCell;

    expect(engine.snapshot().active?.column).toBe(0);
    expect(engine.snapshot().rows[0]![0]).toBeNull();
  });

  it('does not reset grounded lock time after a failed move', () => {
    const rows = emptyRows();
    rows[0]![4] = scaffoldCell;
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: rows,
      initialPiece: { ...horizontalI, row: 0 },
      nextKind: 'T',
    });

    for (let step = 0; step < 4; step += 1) {
      engine.update(100);
    }
    engine.update(49);
    engine.dispatch('moveRight');
    engine.update(1);

    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('resets the combo when a lock clears no rings', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialRows: nearlyFullBottom(),
      initialPiece: horizontalI,
      nextKind: 'T',
      random: () => 0,
    });

    engine.dispatch('hardDrop');
    expect(engine.snapshot().combo).toBe(1);
    engine.drainEvents();

    engine.dispatch('hardDrop');
    expect(engine.snapshot().combo).toBe(0);
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it('isolates newly queued events from caller mutation of a drained array', () => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: horizontalI,
      nextKind: 'T',
      random: () => 0,
    });

    engine.dispatch('hardDrop');
    const drained = engine.drainEvents();
    drained.push({ type: 'gameOver' });

    engine.dispatch('hardDrop');
    expect(engine.drainEvents()).toEqual([{ type: 'pieceLocked' }]);
  });

  it.each([
    ['I', 'jade'],
    ['J', 'gold'],
    ['L', 'cinnabar'],
    ['O', 'gold'],
    ['S', 'jade'],
    ['T', 'cinnabar'],
    ['Z', 'jade'],
  ] as const)('spawns %s pieces with %s material', (kind, material) => {
    const engine = new GameEngine({
      seedScaffold: false,
      initialPiece: { ...horizontalI, row: 0 },
      nextKind: kind,
      random: () => 0,
    });

    engine.dispatch('hardDrop');

    expect(engine.snapshot().active).toMatchObject({ kind, material });
  });
});
