import { SevenBag } from './bag';
import { clearFullRings } from './clear';
import {
  canPlace,
  hardDropRow,
  movePiece,
  placementCells,
  rotatePiece,
} from './collision';
import {
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  ROWS,
  SPAWN_COLUMN,
} from './constants';
import {
  dampAngularSpeed,
  gravityMs,
  injectionInterval,
  levelForCleared,
  targetAngularSpeed,
} from './difficulty';
import { GridModel } from './grid';
import { pieceHeight } from './pieces';
import { scoreForClear } from './scoring';
import { injectScaffold, seedScaffold } from './spiral';
import type {
  ActivePiece,
  Cell,
  CellMaterial,
  GameAction,
  GameEvent,
  GamePhase,
  GameSnapshot,
  PieceKind,
} from './types';

export interface EngineOptions {
  random?: () => number;
  seedScaffold?: boolean;
  initialRows?: ReadonlyArray<ReadonlyArray<Cell | null>>;
  initialPiece?: ActivePiece;
  nextKind?: PieceKind;
}

const MATERIALS: Record<PieceKind, CellMaterial> = {
  I: 'jade',
  J: 'gold',
  L: 'cinnabar',
  O: 'gold',
  S: 'jade',
  T: 'cinnabar',
  Z: 'jade',
};

export class GameEngine {
  private readonly grid: GridModel;
  private readonly bag: SevenBag;
  private active: ActivePiece | null;
  private nextKind: PieceKind;
  private phase: GamePhase = 'playing';
  private score = 0;
  private level = 1;
  private combo = 0;
  private totalCleared = 0;
  private angularSpeed = 0.55;
  private gravityAccumulator = 0;
  private gravityCompensation = 0;
  private groundedMs = 0;
  private lockResets = 0;
  private lockedSinceInjection = 0;
  private scaffoldIndex = 0;
  private events: GameEvent[] = [];

  constructor(options: EngineOptions = {}) {
    this.grid = new GridModel(options.initialRows);
    this.bag = new SevenBag(options.random);
    if (options.seedScaffold !== false && options.initialRows === undefined) {
      seedScaffold(this.grid);
      this.scaffoldIndex = 8;
    }
    this.active = options.initialPiece
      ? { ...options.initialPiece }
      : this.spawn(this.bag.next());
    this.nextKind = options.nextKind ?? this.bag.next();
    if (!canPlace(this.grid, this.active)) {
      this.endGame();
    }
  }

  dispatch(action: GameAction): void {
    if (action === 'togglePause') {
      if (this.phase === 'playing') {
        this.phase = 'paused';
      } else if (this.phase === 'paused') {
        this.phase = 'playing';
      }
      return;
    }

    if (this.phase !== 'playing' || !this.active) {
      return;
    }

    if (action === 'hardDrop') {
      this.active = {
        ...this.active,
        row: hardDropRow(this.grid, this.active),
      };
      this.lockActive();
      return;
    }

    const wasGrounded = this.isGrounded();
    const changed = action === 'moveLeft'
      ? movePiece(this.grid, this.active, -1)
      : action === 'moveRight'
        ? movePiece(this.grid, this.active, 1)
        : action === 'rotateClockwise'
          ? rotatePiece(this.grid, this.active, 1)
          : action === 'rotateCounterClockwise'
            ? rotatePiece(this.grid, this.active, -1)
            : null;
    if (changed) {
      this.active = changed;
      if (wasGrounded && this.lockResets < MAX_LOCK_RESETS) {
        this.groundedMs = 0;
        this.lockResets += 1;
      }
    }
  }

  /** Callers provide a nonnegative elapsed time in milliseconds. */
  update(deltaMs: number): void {
    if (this.phase !== 'playing' || !this.active) {
      return;
    }

    const clamped = Math.min(deltaMs, 100);
    const target = targetAngularSpeed(this.grid.maxHeight() / ROWS);
    this.angularSpeed = dampAngularSpeed(
      this.angularSpeed,
      target,
      clamped / 1000,
    );
    const interval = gravityMs(this.level);
    let elapsedUntilGravity = interval - this.gravityAccumulator;
    let groundedDelta = clamped;
    const adjustedDelta = clamped - this.gravityCompensation;
    const nextAccumulator = this.gravityAccumulator + adjustedDelta;
    this.gravityCompensation =
      (nextAccumulator - this.gravityAccumulator) - adjustedDelta;
    this.gravityAccumulator = nextAccumulator;

    while (this.gravityAccumulator >= interval) {
      this.gravityAccumulator -= interval;
      if (
        Math.abs(this.gravityAccumulator) <=
        Number.EPSILON * Math.max(1, interval)
      ) {
        this.gravityAccumulator = 0;
      }
      this.gravityCompensation = 0;
      const active: ActivePiece | null = this.active;
      if (!active) {
        break;
      }
      const lower: ActivePiece = { ...active, row: active.row - 1 };
      if (!canPlace(this.grid, lower)) {
        break;
      }
      this.active = lower;
      this.groundedMs = 0;
      groundedDelta = clamped - elapsedUntilGravity;
      elapsedUntilGravity += interval;
    }

    if (this.isGrounded()) {
      this.groundedMs += groundedDelta;
      if (this.groundedMs >= LOCK_DELAY_MS) {
        this.lockActive();
      }
    }
  }

  snapshot(): GameSnapshot {
    return {
      rows: this.grid.snapshot(),
      active: this.active ? { ...this.active } : null,
      next: this.nextKind,
      score: this.score,
      level: this.level,
      combo: this.combo,
      totalCleared: this.totalCleared,
      angularSpeed: this.angularSpeed,
      phase: this.phase,
    };
  }

  drainEvents(): GameEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  private spawn(kind: PieceKind): ActivePiece {
    return {
      kind,
      rotation: 0,
      column: SPAWN_COLUMN,
      row: ROWS - pieceHeight(kind, 0),
      material: MATERIALS[kind],
    };
  }

  private isGrounded(): boolean {
    return Boolean(
      this.active &&
      !canPlace(this.grid, { ...this.active, row: this.active.row - 1 }),
    );
  }

  private lockActive(): void {
    if (!this.active) {
      return;
    }

    for (const { column, row } of placementCells(this.active)) {
      this.grid.set(column, row, {
        source: 'piece',
        material: this.active.material,
      });
    }
    this.events.push({ type: 'pieceLocked' });
    this.lockedSinceInjection += 1;

    let clearedThisLock = false;
    const firstBatch = clearFullRings(this.grid);
    if (firstBatch.length > 0) {
      this.resolveClear(firstBatch, true);
      clearedThisLock = true;
    }

    if (this.lockedSinceInjection >= injectionInterval(this.level)) {
      this.lockedSinceInjection = 0;
      const injectedIndex = this.scaffoldIndex;
      if (injectScaffold(this.grid, injectedIndex)) {
        this.endGame();
        return;
      }
      this.scaffoldIndex += 1;
      this.events.push({
        type: 'scaffoldInjected',
        index: injectedIndex,
      });

      const secondBatch = clearFullRings(this.grid);
      if (secondBatch.length > 0) {
        this.resolveClear(secondBatch, !clearedThisLock);
        clearedThisLock = true;
      }
    }

    if (!clearedThisLock) {
      this.combo = 0;
    }

    this.active = this.spawn(this.nextKind);
    this.nextKind = this.bag.next();
    this.groundedMs = 0;
    this.lockResets = 0;
    this.gravityAccumulator = 0;
    this.gravityCompensation = 0;
    if (!canPlace(this.grid, this.active)) {
      this.endGame();
    }
  }

  private resolveClear(rows: number[], startsCombo: boolean): void {
    if (startsCombo) {
      this.combo += 1;
    }
    this.events.push({ type: 'ringsCleared', rows });
    this.score += scoreForClear(rows.length, this.level, this.combo);
    this.totalCleared += rows.length;
    const nextLevel = levelForCleared(this.totalCleared);
    if (nextLevel !== this.level) {
      this.level = nextLevel;
      this.events.push({ type: 'levelChanged', level: this.level });
    }
  }

  private endGame(): void {
    if (this.phase === 'gameOver') {
      return;
    }

    this.phase = 'gameOver';
    this.active = null;
    this.events.push({ type: 'gameOver' });
  }
}
