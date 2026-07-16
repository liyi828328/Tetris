# Cyber-Oriental Cylindrical Tetris Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a browser-only endless Tetris game on a continuously rotating 48 × 30 cylindrical grid with a renewable spiral scaffold, distinct ring-clear effects, responsive controls, and high-refresh rendering.

**Architecture:** Keep the deterministic 60Hz game simulation independent from Three.js. Model the cylinder as a row-major wrapped grid, emit domain events from the engine, and let an instanced renderer plus pooled effects consume immutable snapshots at the display refresh rate.

**Tech Stack:** TypeScript, Vite, Three.js, Vitest, jsdom, Playwright, CSS

---

## File map

- package.json: scripts and runtime/development dependencies.
- tsconfig.json, vite.config.ts, playwright.config.ts: build and test configuration.
- index.html, src/main.ts, src/styles.css: browser entry and responsive shell.
- src/app.ts: semantic DOM shell.
- src/runtime.ts, src/capabilities.ts: application composition, WebGL2 detection, and fixed-step loop.
- src/game/types.ts: shared game types, actions, events, and snapshots.
- src/game/constants.ts: grid, timing, and scoring constants.
- src/game/grid.ts: wrapped 48 × 30 storage.
- src/game/pieces.ts, src/game/bag.ts: tetromino geometry and seven-bag randomizer.
- src/game/collision.ts: placement, movement, rotation, gravity, and hard drop.
- src/game/spiral.ts, src/game/clear.ts: scaffold generation and ring clearing.
- src/game/difficulty.ts, src/game/scoring.ts: progression, rotation speed, and scores.
- src/game/engine.ts: game state machine and event production.
- src/render/cylinder-math.ts, src/render/motif-texture.ts: pure grid transforms and the shared cyber-oriental block motif.
- src/render/scene.ts, src/render/board-renderer.ts, src/render/piece-renderer.ts: Three.js scene and instanced meshes.
- src/render/effects.ts: pooled particles, sweep rings, and effect classification.
- src/input/keyboard.ts, src/input/touch.ts: input adapters.
- src/ui/hud.ts: score, level, next piece, pause, and game-over UI.
- src/storage.ts: safe localStorage access.
- src/**/*.test.ts: colocated unit tests.
- tests/e2e/game.spec.ts, tests/e2e/performance.spec.ts: browser behavior and frame sampling.

### Task 1: Scaffold the Vite and test environment

**Files:**
- Create: package.json
- Create: tsconfig.json
- Create: vite.config.ts
- Create: index.html
- Create: src/app.test.ts
- Create: src/app.ts
- Create: src/main.ts
- Create: src/styles.css

- [ ] **Step 1: Create the package and TypeScript configuration**

Write package.json:

    {
      "name": "cyber-oriental-cylindrical-tetris",
      "private": true,
      "version": "0.1.0",
      "type": "module",
      "scripts": {
        "dev": "vite",
        "build": "tsc --noEmit && vite build",
        "test": "vitest run",
        "test:watch": "vitest",
        "test:e2e": "playwright test",
        "typecheck": "tsc --noEmit"
      },
      "dependencies": {
        "three": "^0.178.0"
      },
      "devDependencies": {
        "@playwright/test": "^1.54.1",
        "@types/three": "^0.178.0",
        "jsdom": "^26.1.0",
        "typescript": "^5.8.3",
        "vite": "^7.0.4",
        "vitest": "^3.2.4"
      }
    }

Write tsconfig.json:

    {
      "compilerOptions": {
        "target": "ES2022",
        "useDefineForClassFields": true,
        "module": "ESNext",
        "lib": ["ES2022", "DOM", "DOM.Iterable"],
        "skipLibCheck": true,
        "moduleResolution": "Bundler",
        "allowImportingTsExtensions": false,
        "resolveJsonModule": true,
        "isolatedModules": true,
        "esModuleInterop": true,
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "noFallthroughCasesInSwitch": true,
        "types": ["vitest/globals"]
      },
      "include": ["src", "tests", "vite.config.ts", "playwright.config.ts"]
    }

Write vite.config.ts:

    import { defineConfig } from 'vitest/config';

    export default defineConfig({
      test: {
        environment: 'jsdom',
        include: ['src/**/*.test.ts'],
      },
    });

Run:

    npm install

Expected: package-lock.json is created and installation exits with code 0.

- [ ] **Step 2: Write the failing application-shell test**

Write src/app.test.ts:

    import { beforeEach, describe, expect, it } from 'vitest';
    import { createAppShell } from './app';

    describe('createAppShell', () => {
      beforeEach(() => {
        document.body.innerHTML = '<div id="app"></div>';
      });

      it('creates the game canvas and primary HUD labels', () => {
        const root = createAppShell(document);

        expect(root.querySelector('[data-game-canvas]')).toBeInstanceOf(HTMLCanvasElement);
        expect(root.textContent).toContain('分数');
        expect(root.textContent).toContain('境界');
        expect(root.textContent).toContain('下一枚');
      });
    });

- [ ] **Step 3: Run the test and verify the red state**

Run:

    npm test -- src/app.test.ts

Expected: FAIL because src/app.ts does not exist.

- [ ] **Step 4: Implement the minimal application shell**

Write index.html:

    <!doctype html>
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        <meta name="theme-color" content="#070b0e" />
        <title>天工局 · 3D 螺旋方块</title>
      </head>
      <body>
        <div id="app"></div>
        <script type="module" src="/src/main.ts"></script>
      </body>
    </html>

Write src/app.ts:

    export function createAppShell(doc: Document): HTMLElement {
      const root = doc.querySelector<HTMLElement>('#app');
      if (!root) throw new Error('Missing #app root');

      root.innerHTML = [
        '<main class="game-shell">',
        '  <aside class="hud hud-left">',
        '    <p>分数 <strong data-score>000000</strong></p>',
        '    <p>境界 <strong data-level>一</strong></p>',
        '    <p>连击 <strong data-combo>× 0</strong></p>',
        '  </aside>',
        '  <section class="stage" aria-label="3D 圆柱俄罗斯方块">',
        '    <header><span class="seal">天工</span><span>天工局</span></header>',
        '    <canvas data-game-canvas></canvas>',
        '    <p data-status aria-live="polite">准备</p>',
        '  </section>',
        '  <aside class="hud hud-right">',
        '    <p>下一枚</p><div data-next-piece></div>',
        '  </aside>',
        '</main>',
      ].join('');
      return root;
    }

Write src/main.ts:

    import './styles.css';
    import { createAppShell } from './app';

    createAppShell(document);

Write src/styles.css:

    :root {
      color-scheme: dark;
      font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: #070b0e;
      color: #edf7f4;
    }

    * { box-sizing: border-box; }
    html, body, #app { width: 100%; min-height: 100%; margin: 0; }
    body { overflow: hidden; }
    .game-shell {
      min-height: 100vh;
      display: grid;
      grid-template-columns: minmax(120px, 1fr) minmax(320px, 540px) minmax(120px, 1fr);
      align-items: center;
      gap: 24px;
      padding: 24px;
    }
    .stage { display: grid; justify-items: center; min-width: 0; }
    .stage header { display: flex; align-items: center; gap: 10px; }
    .seal { border: 1px solid #d5ad56; color: #d5ad56; padding: 6px; }
    [data-game-canvas] { width: 100%; height: min(80vh, 890px); display: block; }
    .hud { color: #92aaa5; }
    .hud strong { display: block; color: #edf7f4; font-variant-numeric: tabular-nums; }

- [ ] **Step 5: Verify tests, type checking, and production build**

Run:

    npm test -- src/app.test.ts
    npm run typecheck
    npm run build

Expected: one test passes; type checking exits 0; Vite produces dist/.

- [ ] **Step 6: Commit the scaffold**

Run:

    git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/app.test.ts src/app.ts src/main.ts src/styles.css
    git commit -m "chore: scaffold browser game"

### Task 2: Implement the wrapped cylindrical grid

**Files:**
- Create: src/game/constants.ts
- Create: src/game/types.ts
- Create: src/game/grid.test.ts
- Create: src/game/grid.ts

- [ ] **Step 1: Write failing tests for wrapping, storage, height, and bottom insertion**

Write src/game/grid.test.ts:

    import { describe, expect, it } from 'vitest';
    import { COLUMNS, ROWS } from './constants';
    import { GridModel } from './grid';
    import type { Cell } from './types';

    const jade: Cell = { source: 'piece', material: 'jade' };

    describe('GridModel', () => {
      it('wraps negative and overflowing columns', () => {
        const grid = new GridModel();
        grid.set(-1, 0, jade);
        grid.set(COLUMNS, 1, jade);
        expect(grid.get(COLUMNS - 1, 0)).toEqual(jade);
        expect(grid.get(0, 1)).toEqual(jade);
      });

      it('rejects rows outside the 30-row board', () => {
        const grid = new GridModel();
        expect(() => grid.set(0, -1, jade)).toThrow('Row out of range');
        expect(() => grid.set(0, ROWS, jade)).toThrow('Row out of range');
      });

      it('reports the highest occupied height', () => {
        const grid = new GridModel();
        expect(grid.maxHeight()).toBe(0);
        grid.set(4, 12, jade);
        expect(grid.maxHeight()).toBe(13);
      });

      it('pushes a row from the bottom and reports top overflow', () => {
        const grid = new GridModel();
        const bottom = Array.from<Cell | null>({ length: COLUMNS }).fill(null);
        bottom[0] = jade;
        expect(grid.pushBottom(bottom)).toBe(false);
        expect(grid.get(0, 0)).toEqual(jade);

        grid.set(2, ROWS - 1, jade);
        expect(grid.pushBottom(bottom)).toBe(true);
      });
    });

- [ ] **Step 2: Run the grid test and verify failure**

Run:

    npm test -- src/game/grid.test.ts

Expected: FAIL because constants.ts, types.ts, and grid.ts do not exist.

- [ ] **Step 3: Implement constants, shared types, and GridModel**

Write src/game/constants.ts:

    export const COLUMNS = 48;
    export const ROWS = 30;
    export const LOGIC_HZ = 60;
    export const FIXED_STEP_MS = 1000 / LOGIC_HZ;
    export const LOCK_DELAY_MS = 450;
    export const MAX_LOCK_RESETS = 8;
    export const SPAWN_COLUMN = 22;

Write src/game/types.ts:

    export type CellSource = 'scaffold' | 'piece';
    export type CellMaterial = 'jade' | 'gold' | 'cinnabar';
    export type PieceKind = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';
    export type Rotation = 0 | 1 | 2 | 3;

    export interface Cell {
      source: CellSource;
      material: CellMaterial;
    }

    export interface Point {
      column: number;
      row: number;
    }

    export interface ActivePiece {
      kind: PieceKind;
      rotation: Rotation;
      column: number;
      row: number;
      material: CellMaterial;
    }

    export type GameAction =
      | 'moveLeft'
      | 'moveRight'
      | 'rotateClockwise'
      | 'rotateCounterClockwise'
      | 'hardDrop'
      | 'togglePause';

    export type GamePhase = 'playing' | 'paused' | 'gameOver';

    export type GameEvent =
      | { type: 'pieceLocked' }
      | { type: 'ringsCleared'; rows: number[] }
      | { type: 'scaffoldInjected'; index: number }
      | { type: 'levelChanged'; level: number }
      | { type: 'gameOver' };

    export interface GameSnapshot {
      rows: ReadonlyArray<ReadonlyArray<Cell | null>>;
      active: ActivePiece | null;
      next: PieceKind;
      score: number;
      level: number;
      combo: number;
      totalCleared: number;
      angularSpeed: number;
      phase: GamePhase;
    }

Write src/game/grid.ts:

    import { COLUMNS, ROWS } from './constants';
    import type { Cell } from './types';

    export class GridModel {
      private rows: Array<Array<Cell | null>>;

      constructor(rows?: ReadonlyArray<ReadonlyArray<Cell | null>>) {
        this.rows = rows
          ? rows.map((row) => row.map((cell) => cell ? { ...cell } : null))
          : Array.from({ length: ROWS }, () => Array<Cell | null>(COLUMNS).fill(null));
        if (this.rows.length !== ROWS || this.rows.some((row) => row.length !== COLUMNS)) {
          throw new Error('Grid must be 48 × 30');
        }
      }

      wrapColumn(column: number): number {
        return ((column % COLUMNS) + COLUMNS) % COLUMNS;
      }

      private assertRow(row: number): void {
        if (row < 0 || row >= ROWS) throw new Error('Row out of range');
      }

      get(column: number, row: number): Cell | null {
        this.assertRow(row);
        return this.rows[row]![this.wrapColumn(column)] ?? null;
      }

      set(column: number, row: number, value: Cell | null): void {
        this.assertRow(row);
        this.rows[row]![this.wrapColumn(column)] = value ? { ...value } : null;
      }

      isOccupied(column: number, row: number): boolean {
        return row < 0 || row >= ROWS || this.get(column, row) !== null;
      }

      maxHeight(): number {
        for (let row = ROWS - 1; row >= 0; row -= 1) {
          if (this.rows[row]!.some(Boolean)) return row + 1;
        }
        return 0;
      }

      pushBottom(bottom: ReadonlyArray<Cell | null>): boolean {
        if (bottom.length !== COLUMNS) throw new Error('Bottom row must contain 48 cells');
        const overflow = this.rows[ROWS - 1]!.some(Boolean);
        this.rows.pop();
        this.rows.unshift(bottom.map((cell) => cell ? { ...cell } : null));
        return overflow;
      }

      replaceRows(rows: ReadonlyArray<ReadonlyArray<Cell | null>>): void {
        if (rows.length !== ROWS || rows.some((row) => row.length !== COLUMNS)) {
          throw new Error('Grid must be 48 × 30');
        }
        this.rows = rows.map((row) => row.map((cell) => cell ? { ...cell } : null));
      }

      snapshot(): ReadonlyArray<ReadonlyArray<Cell | null>> {
        return this.rows.map((row) => row.map((cell) => cell ? { ...cell } : null));
      }
    }

- [ ] **Step 4: Verify the grid tests**

Run:

    npm test -- src/game/grid.test.ts

Expected: four tests pass.

- [ ] **Step 5: Commit the grid**

Run:

    git add src/game/constants.ts src/game/types.ts src/game/grid.test.ts src/game/grid.ts
    git commit -m "feat: add wrapped cylindrical grid"

### Task 3: Add tetromino geometry and seven-bag randomization

**Files:**
- Create: src/game/pieces.test.ts
- Create: src/game/pieces.ts
- Create: src/game/bag.test.ts
- Create: src/game/bag.ts

- [ ] **Step 1: Write failing geometry and bag tests**

Write src/game/pieces.test.ts:

    import { describe, expect, it } from 'vitest';
    import { cellsFor, pieceHeight } from './pieces';

    describe('tetromino geometry', () => {
      it('returns four unique cells for every piece rotation', () => {
        for (const kind of ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const) {
          for (const rotation of [0, 1, 2, 3] as const) {
            const cells = cellsFor(kind, rotation);
            expect(cells).toHaveLength(4);
            expect(new Set(cells.map((cell) => cell.column + ':' + cell.row)).size).toBe(4);
          }
        }
      });

      it('rotates the I piece between horizontal and vertical forms', () => {
        expect(pieceHeight('I', 0)).toBe(1);
        expect(pieceHeight('I', 1)).toBe(4);
      });

      it('keeps the O piece unchanged in every rotation', () => {
        expect(cellsFor('O', 0)).toEqual(cellsFor('O', 3));
      });
    });

Write src/game/bag.test.ts:

    import { describe, expect, it } from 'vitest';
    import { SevenBag } from './bag';

    describe('SevenBag', () => {
      it('returns every tetromino exactly once per bag', () => {
        const bag = new SevenBag(() => 0.5);
        const firstBag = Array.from({ length: 7 }, () => bag.next()).sort();
        expect(firstBag).toEqual(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
      });
    });

- [ ] **Step 2: Verify both tests fail**

Run:

    npm test -- src/game/pieces.test.ts src/game/bag.test.ts

Expected: FAIL because pieces.ts and bag.ts do not exist.

- [ ] **Step 3: Implement tetromino rotation and seven-bag shuffling**

Write src/game/pieces.ts:

    import type { PieceKind, Point, Rotation } from './types';

    const BASE: Record<PieceKind, ReadonlyArray<Point>> = {
      I: [{ column: 0, row: 0 }, { column: 1, row: 0 }, { column: 2, row: 0 }, { column: 3, row: 0 }],
      J: [{ column: 0, row: 1 }, { column: 0, row: 0 }, { column: 1, row: 0 }, { column: 2, row: 0 }],
      L: [{ column: 2, row: 1 }, { column: 0, row: 0 }, { column: 1, row: 0 }, { column: 2, row: 0 }],
      O: [{ column: 0, row: 0 }, { column: 1, row: 0 }, { column: 0, row: 1 }, { column: 1, row: 1 }],
      S: [{ column: 1, row: 1 }, { column: 2, row: 1 }, { column: 0, row: 0 }, { column: 1, row: 0 }],
      T: [{ column: 1, row: 1 }, { column: 0, row: 0 }, { column: 1, row: 0 }, { column: 2, row: 0 }],
      Z: [{ column: 0, row: 1 }, { column: 1, row: 1 }, { column: 1, row: 0 }, { column: 2, row: 0 }],
    };

    function rotate(points: ReadonlyArray<Point>): Point[] {
      const rotated = points.map(({ column, row }) => ({ column: row, row: -column }));
      const minColumn = Math.min(...rotated.map((point) => point.column));
      const minRow = Math.min(...rotated.map((point) => point.row));
      return rotated
        .map((point) => ({ column: point.column - minColumn, row: point.row - minRow }))
        .sort((a, b) => a.row - b.row || a.column - b.column);
    }

    export function cellsFor(kind: PieceKind, rotation: Rotation): Point[] {
      if (kind === 'O') return BASE.O.map((point) => ({ ...point }));
      let points = BASE[kind].map((point) => ({ ...point }));
      for (let turn = 0; turn < rotation; turn += 1) points = rotate(points);
      return points.sort((a, b) => a.row - b.row || a.column - b.column);
    }

    export function pieceHeight(kind: PieceKind, rotation: Rotation): number {
      return Math.max(...cellsFor(kind, rotation).map((point) => point.row)) + 1;
    }

Write src/game/bag.ts:

    import type { PieceKind } from './types';

    const KINDS: PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

    export class SevenBag {
      private queue: PieceKind[] = [];

      constructor(private readonly random: () => number = Math.random) {}

      next(): PieceKind {
        if (this.queue.length === 0) this.refill();
        const next = this.queue.shift();
        if (!next) throw new Error('Seven-bag unexpectedly empty');
        return next;
      }

      private refill(): void {
        this.queue = [...KINDS];
        for (let index = this.queue.length - 1; index > 0; index -= 1) {
          const swap = Math.floor(this.random() * (index + 1));
          [this.queue[index], this.queue[swap]] = [this.queue[swap]!, this.queue[index]!];
        }
      }
    }

- [ ] **Step 4: Verify geometry and bag tests**

Run:

    npm test -- src/game/pieces.test.ts src/game/bag.test.ts

Expected: four tests pass.

- [ ] **Step 5: Commit tetromino support**

Run:

    git add src/game/pieces.test.ts src/game/pieces.ts src/game/bag.test.ts src/game/bag.ts
    git commit -m "feat: add tetromino geometry and seven bag"

### Task 4: Implement wrapped collision, rotation, and hard drop

**Files:**
- Create: src/game/collision.test.ts
- Create: src/game/collision.ts

- [ ] **Step 1: Write failing collision tests**

Write src/game/collision.test.ts:

    import { describe, expect, it } from 'vitest';
    import { GridModel } from './grid';
    import { canPlace, hardDropRow, movePiece, placementCells, rotatePiece } from './collision';
    import type { ActivePiece, Cell } from './types';

    const cell: Cell = { source: 'scaffold', material: 'gold' };
    const piece: ActivePiece = {
      kind: 'I', rotation: 0, column: 46, row: 5, material: 'jade',
    };

    describe('cylindrical collision', () => {
      it('wraps a piece across the cylinder seam', () => {
        expect(placementCells(piece).map((point) => point.column)).toEqual([46, 47, 0, 1]);
      });

      it('rejects an occupied wrapped destination', () => {
        const grid = new GridModel();
        grid.set(0, 5, cell);
        expect(canPlace(grid, piece)).toBe(false);
      });

      it('moves left and right by one angular column', () => {
        const grid = new GridModel();
        expect(movePiece(grid, piece, -1)?.column).toBe(45);
        expect(movePiece(grid, piece, 1)?.column).toBe(47);
      });

      it('rotates clockwise and counter-clockwise', () => {
        const grid = new GridModel();
        expect(rotatePiece(grid, piece, 1)?.rotation).toBe(1);
        expect(rotatePiece(grid, piece, -1)?.rotation).toBe(3);
      });

      it('returns the lowest legal row for hard drop', () => {
        const grid = new GridModel();
        grid.set(47, 0, cell);
        expect(hardDropRow(grid, piece)).toBe(1);
      });
    });

- [ ] **Step 2: Verify the collision test fails**

Run:

    npm test -- src/game/collision.test.ts

Expected: FAIL because collision.ts does not exist.

- [ ] **Step 3: Implement collision helpers**

Write src/game/collision.ts:

    import { COLUMNS, ROWS } from './constants';
    import { cellsFor } from './pieces';
    import type { ActivePiece, Point, Rotation } from './types';
    import type { GridModel } from './grid';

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
      return placementCells(piece).every(({ column, row }) =>
        row >= 0 && row < ROWS && !grid.isOccupied(column, row),
      );
    }

    export function movePiece(
      grid: GridModel,
      piece: ActivePiece,
      deltaColumn: -1 | 1,
    ): ActivePiece | null {
      const moved = { ...piece, column: wrap(piece.column + deltaColumn) };
      return canPlace(grid, moved) ? moved : null;
    }

    export function rotatePiece(
      grid: GridModel,
      piece: ActivePiece,
      direction: -1 | 1,
    ): ActivePiece | null {
      const rotation = ((piece.rotation + direction + 4) % 4) as Rotation;
      for (const kick of KICKS) {
        const candidate = { ...piece, rotation, column: wrap(piece.column + kick) };
        if (canPlace(grid, candidate)) return candidate;
      }
      return null;
    }

    export function hardDropRow(grid: GridModel, piece: ActivePiece): number {
      let row = piece.row;
      while (canPlace(grid, { ...piece, row: row - 1 })) row -= 1;
      return row;
    }

- [ ] **Step 4: Verify all collision tests**

Run:

    npm test -- src/game/collision.test.ts

Expected: five tests pass.

- [ ] **Step 5: Commit collision behavior**

Run:

    git add src/game/collision.test.ts src/game/collision.ts
    git commit -m "feat: add cylindrical collision and hard drop"

### Task 5: Generate spiral scaffold rows and clear complete rings

**Files:**
- Create: src/game/spiral.test.ts
- Create: src/game/spiral.ts
- Create: src/game/clear.test.ts
- Create: src/game/clear.ts

- [ ] **Step 1: Write failing scaffold and ring-clear tests**

Write src/game/spiral.test.ts:

    import { describe, expect, it } from 'vitest';
    import { COLUMNS, ROWS } from './constants';
    import { GridModel } from './grid';
    import { createScaffoldRow, injectScaffold, seedScaffold } from './spiral';

    describe('spiral scaffold', () => {
      it('creates a 42-cell ring with a six-cell gap', () => {
        const row = createScaffoldRow(0);
        expect(row).toHaveLength(COLUMNS);
        expect(row.filter(Boolean)).toHaveLength(42);
        expect(row.slice(0, 6).every((cell) => cell === null)).toBe(true);
      });

      it('moves the gap two columns for each generated layer', () => {
        const row = createScaffoldRow(1);
        expect(row.slice(2, 8).every((cell) => cell === null)).toBe(true);
      });

      it('reverses the spiral after 24 generated layers', () => {
        const row24 = createScaffoldRow(24);
        const row25 = createScaffoldRow(25);
        expect(row24.slice(0, 6).every((cell) => cell === null)).toBe(true);
        expect([46, 47, 0, 1, 2, 3].every((column) => row25[column] === null)).toBe(true);
      });

      it('seeds eight layers and reports injection overflow', () => {
        const grid = new GridModel();
        seedScaffold(grid);
        expect(grid.maxHeight()).toBe(8);
        expect(injectScaffold(grid, 8)).toBe(false);
        grid.set(0, ROWS - 1, { source: 'piece', material: 'jade' });
        expect(injectScaffold(grid, 9)).toBe(true);
      });
    });

Write src/game/clear.test.ts:

    import { describe, expect, it } from 'vitest';
    import { COLUMNS } from './constants';
    import { clearFullRings } from './clear';
    import { GridModel } from './grid';

    const filled = { source: 'piece', material: 'jade' } as const;

    describe('clearFullRings', () => {
      it('clears multiple full rings and stably compacts surviving rows', () => {
        const grid = new GridModel();
        for (const row of [0, 2]) {
          for (let column = 0; column < COLUMNS; column += 1) grid.set(column, row, filled);
        }
        grid.set(7, 1, filled);
        grid.set(9, 3, filled);

        expect(clearFullRings(grid)).toEqual([0, 2]);
        expect(grid.get(7, 0)).toEqual(filled);
        expect(grid.get(9, 1)).toEqual(filled);
        expect(grid.maxHeight()).toBe(2);
      });

      it('does nothing when no ring is complete', () => {
        const grid = new GridModel();
        grid.set(0, 0, filled);
        expect(clearFullRings(grid)).toEqual([]);
        expect(grid.maxHeight()).toBe(1);
      });
    });

- [ ] **Step 2: Verify scaffold and clear tests fail**

Run:

    npm test -- src/game/spiral.test.ts src/game/clear.test.ts

Expected: FAIL because spiral.ts and clear.ts do not exist.

- [ ] **Step 3: Implement spiral rows and stable compaction**

Write src/game/spiral.ts:

    import { COLUMNS } from './constants';
    import type { GridModel } from './grid';
    import type { Cell } from './types';

    const GAP_WIDTH = 6;
    const STEP = 2;
    const HALF_TURN_LAYERS = 24;
    const scaffold: Cell = { source: 'scaffold', material: 'gold' };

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
      const row = Array.from<Cell | null>({ length: COLUMNS }).fill(scaffold);
      const start = scaffoldGapStart(index);
      for (let offset = 0; offset < GAP_WIDTH; offset += 1) {
        row[wrap(start + offset)] = null;
      }
      return row.map((cell) => cell ? { ...cell } : null);
    }

    export function seedScaffold(grid: GridModel, layers = 8): void {
      for (let row = 0; row < layers; row += 1) {
        const scaffoldRow = createScaffoldRow(row);
        for (let column = 0; column < COLUMNS; column += 1) {
          grid.set(column, row, scaffoldRow[column] ?? null);
        }
      }
    }

    export function injectScaffold(grid: GridModel, index: number): boolean {
      return grid.pushBottom(createScaffoldRow(index));
    }

Write src/game/clear.ts:

    import { COLUMNS, ROWS } from './constants';
    import type { GridModel } from './grid';
    import type { Cell } from './types';

    export function clearFullRings(grid: GridModel): number[] {
      const rows = grid.snapshot();
      const cleared = rows
        .map((row, index) => row.every(Boolean) ? index : -1)
        .filter((index) => index >= 0);
      if (cleared.length === 0) return [];

      const clearedSet = new Set(cleared);
      const survivors = rows
        .filter((_, index) => !clearedSet.has(index))
        .map((row) => row.map((cell) => cell ? { ...cell } : null));
      while (survivors.length < ROWS) {
        survivors.push(Array<Cell | null>(COLUMNS).fill(null));
      }
      grid.replaceRows(survivors);
      return cleared;
    }

- [ ] **Step 4: Verify spiral and clear behavior**

Run:

    npm test -- src/game/spiral.test.ts src/game/clear.test.ts

Expected: six tests pass.

- [ ] **Step 5: Commit scaffold and clearing**

Run:

    git add src/game/spiral.test.ts src/game/spiral.ts src/game/clear.test.ts src/game/clear.ts
    git commit -m "feat: add spiral scaffold and ring clearing"

### Task 6: Implement difficulty, cylinder speed, and scoring

**Files:**
- Create: src/game/difficulty.test.ts
- Create: src/game/difficulty.ts
- Create: src/game/scoring.test.ts
- Create: src/game/scoring.ts

- [ ] **Step 1: Write failing progression and score tests**

Write src/game/difficulty.test.ts:

    import { describe, expect, it } from 'vitest';
    import { dampAngularSpeed, gravityMs, injectionInterval, levelForCleared, targetAngularSpeed } from './difficulty';

    describe('difficulty', () => {
      it('raises the level every ten cleared rings', () => {
        expect(levelForCleared(0)).toBe(1);
        expect(levelForCleared(9)).toBe(1);
        expect(levelForCleared(10)).toBe(2);
      });

      it('reduces gravity time but never below 120ms', () => {
        expect(gravityMs(1)).toBe(900);
        expect(gravityMs(99)).toBe(120);
      });

      it('reduces injection interval every two levels to a minimum of three', () => {
        expect(injectionInterval(1)).toBe(8);
        expect(injectionInterval(3)).toBe(7);
        expect(injectionInterval(99)).toBe(3);
      });

      it('slows cylinder rotation monotonically as stack height rises', () => {
        expect(targetAngularSpeed(0.1)).toBeCloseTo(0.55);
        expect(targetAngularSpeed(0.5)).toBeLessThan(targetAngularSpeed(0.25));
        expect(targetAngularSpeed(1)).toBeCloseTo(0.16);
      });

      it('damps toward a restored faster target after a clear', () => {
        const next = dampAngularSpeed(0.16, 0.55, 0.5);
        expect(next).toBeGreaterThan(0.16);
        expect(next).toBeLessThan(0.55);
      });
    });

Write src/game/scoring.test.ts:

    import { describe, expect, it } from 'vitest';
    import { scoreForClear } from './scoring';

    describe('scoreForClear', () => {
      it('uses the specified ring-clear table and level multiplier', () => {
        expect(scoreForClear(1, 2, 1)).toBe(200);
        expect(scoreForClear(2, 2, 1)).toBe(600);
        expect(scoreForClear(3, 2, 1)).toBe(1200);
        expect(scoreForClear(4, 2, 1)).toBe(2000);
      });

      it('adds 400 points per ring beyond four', () => {
        expect(scoreForClear(6, 1, 1)).toBe(1800);
      });

      it('adds combo bonus from the second consecutive clear', () => {
        expect(scoreForClear(1, 1, 2)).toBe(200);
      });
    });

- [ ] **Step 2: Verify progression tests fail**

Run:

    npm test -- src/game/difficulty.test.ts src/game/scoring.test.ts

Expected: FAIL because difficulty.ts and scoring.ts do not exist.

- [ ] **Step 3: Implement the exact curves and score table**

Write src/game/difficulty.ts:

    const MIN_GRAVITY_MS = 120;
    const FAST_ANGULAR_SPEED = 0.55;
    const SLOW_ANGULAR_SPEED = 0.16;
    const DAMP_TIME_SECONDS = 0.5;

    export function levelForCleared(totalCleared: number): number {
      return Math.floor(totalCleared / 10) + 1;
    }

    export function gravityMs(level: number): number {
      return Math.max(MIN_GRAVITY_MS, Math.round(900 * Math.pow(0.82, level - 1)));
    }

    export function injectionInterval(level: number): number {
      return Math.max(3, 8 - Math.floor((level - 1) / 2));
    }

    function smoothstep(edge0: number, edge1: number, value: number): number {
      const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    }

    export function targetAngularSpeed(heightRatio: number): number {
      const t = smoothstep(0.25, 0.9, heightRatio);
      return FAST_ANGULAR_SPEED + (SLOW_ANGULAR_SPEED - FAST_ANGULAR_SPEED) * t;
    }

    export function dampAngularSpeed(current: number, target: number, deltaSeconds: number): number {
      const factor = 1 - Math.exp(-deltaSeconds / DAMP_TIME_SECONDS);
      return current + (target - current) * factor;
    }

Write src/game/scoring.ts:

    const BASE = [0, 100, 300, 600, 1000] as const;

    export function scoreForClear(rings: number, level: number, combo: number): number {
      if (rings <= 0) return 0;
      const base = rings <= 4 ? BASE[rings]! : BASE[4] + (rings - 4) * 400;
      const comboBonus = combo >= 2 ? 50 * combo : 0;
      return (base + comboBonus) * level;
    }

- [ ] **Step 4: Verify progression and scoring**

Run:

    npm test -- src/game/difficulty.test.ts src/game/scoring.test.ts

Expected: eight tests pass.

- [ ] **Step 5: Commit difficulty and score rules**

Run:

    git add src/game/difficulty.test.ts src/game/difficulty.ts src/game/scoring.test.ts src/game/scoring.ts
    git commit -m "feat: add difficulty and scoring rules"

### Task 7: Build the deterministic game engine

**Files:**
- Create: src/game/engine.test.ts
- Create: src/game/engine.ts

- [ ] **Step 1: Write failing engine tests for controls, clearing, pause, and speed recovery**

Write src/game/engine.test.ts:

    import { describe, expect, it } from 'vitest';
    import { COLUMNS } from './constants';
    import { GameEngine } from './engine';
    import type { ActivePiece, Cell } from './types';

    const filled: Cell = { source: 'scaffold', material: 'gold' };
    const horizontalI: ActivePiece = {
      kind: 'I', rotation: 0, column: 0, row: 10, material: 'jade',
    };

    function nearlyFullBottom(): Array<Array<Cell | null>> {
      const rows = Array.from({ length: 30 }, () => Array<Cell | null>(COLUMNS).fill(null));
      for (let column = 4; column < COLUMNS; column += 1) rows[0]![column] = filled;
      return rows;
    }

    describe('GameEngine', () => {
      it('hard-drops, clears a completed ring, scores, and emits events', () => {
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
        expect(engine.drainEvents().map((event) => event.type)).toEqual([
          'pieceLocked', 'ringsCleared',
        ]);
      });

      it('maps left and right to angular movement', () => {
        const engine = new GameEngine({
          seedScaffold: false, initialPiece: horizontalI, nextKind: 'T',
        });
        engine.dispatch('moveLeft');
        expect(engine.snapshot().active?.column).toBe(47);
        engine.dispatch('moveRight');
        expect(engine.snapshot().active?.column).toBe(0);
      });

      it('maps clockwise and counter-clockwise to opposite rotations', () => {
        const engine = new GameEngine({
          seedScaffold: false, initialPiece: horizontalI, nextKind: 'T',
        });
        engine.dispatch('rotateClockwise');
        expect(engine.snapshot().active?.rotation).toBe(1);
        engine.dispatch('rotateCounterClockwise');
        expect(engine.snapshot().active?.rotation).toBe(0);
      });

      it('pauses without accepting movement and resumes on the next toggle', () => {
        const engine = new GameEngine({
          seedScaffold: false, initialPiece: horizontalI, nextKind: 'T',
        });
        engine.dispatch('togglePause');
        engine.dispatch('moveRight');
        expect(engine.snapshot().phase).toBe('paused');
        expect(engine.snapshot().active?.column).toBe(0);
        engine.dispatch('togglePause');
        expect(engine.snapshot().phase).toBe('playing');
      });

      it('locks a grounded piece after 450ms', () => {
        const grounded = { ...horizontalI, row: 0 };
        const engine = new GameEngine({
          seedScaffold: false, initialPiece: grounded, nextKind: 'T',
        });
        for (let step = 0; step < 4; step += 1) engine.update(100);
        engine.update(49);
        expect(engine.drainEvents()).toEqual([]);
        engine.update(1);
        expect(engine.drainEvents().map((event) => event.type)).toContain('pieceLocked');
      });

      it('limits grounded lock-delay resets to eight moves', () => {
        const grounded = { ...horizontalI, row: 0 };
        const engine = new GameEngine({
          seedScaffold: false, initialPiece: grounded, nextKind: 'T',
        });
        for (let reset = 0; reset < 8; reset += 1) {
          for (let step = 0; step < 4; step += 1) engine.update(100);
          engine.dispatch(reset % 2 === 0 ? 'moveRight' : 'moveLeft');
        }
        for (let step = 0; step < 4; step += 1) engine.update(100);
        engine.dispatch('moveRight');
        engine.update(50);
        expect(engine.drainEvents().map((event) => event.type)).toContain('pieceLocked');
      });

      it('ends immediately when the spawn area is occupied', () => {
        const rows = Array.from({ length: 30 }, () => Array<Cell | null>(COLUMNS).fill(null));
        for (let column = 0; column < COLUMNS; column += 1) rows[29]![column] = filled;
        const engine = new GameEngine({ seedScaffold: false, initialRows: rows });
        expect(engine.snapshot().phase).toBe('gameOver');
        expect(engine.drainEvents().map((event) => event.type)).toContain('gameOver');
      });

      it('advances automatic gravity after the level-one interval', () => {
        const engine = new GameEngine({
          seedScaffold: false,
          initialPiece: horizontalI,
          nextKind: 'T',
        });
        for (let step = 0; step < 9; step += 1) engine.update(100);
        expect(engine.snapshot().active?.row).toBe(9);
      });
    });

- [ ] **Step 2: Verify engine tests fail**

Run:

    npm test -- src/game/engine.test.ts

Expected: FAIL because engine.ts does not exist.

- [ ] **Step 3: Implement GameEngine**

Write src/game/engine.ts:

    import { LOCK_DELAY_MS, MAX_LOCK_RESETS, ROWS, SPAWN_COLUMN } from './constants';
    import { SevenBag } from './bag';
    import { clearFullRings } from './clear';
    import { canPlace, hardDropRow, movePiece, placementCells, rotatePiece } from './collision';
    import { dampAngularSpeed, gravityMs, injectionInterval, levelForCleared, targetAngularSpeed } from './difficulty';
    import { GridModel } from './grid';
    import { pieceHeight } from './pieces';
    import { scoreForClear } from './scoring';
    import { injectScaffold, seedScaffold } from './spiral';
    import type {
      ActivePiece, Cell, CellMaterial, GameAction, GameEvent, GamePhase,
      GameSnapshot, PieceKind,
    } from './types';

    interface EngineOptions {
      random?: () => number;
      seedScaffold?: boolean;
      initialRows?: ReadonlyArray<ReadonlyArray<Cell | null>>;
      initialPiece?: ActivePiece;
      nextKind?: PieceKind;
    }

    const MATERIALS: Record<PieceKind, CellMaterial> = {
      I: 'jade', J: 'gold', L: 'cinnabar', O: 'gold',
      S: 'jade', T: 'cinnabar', Z: 'jade',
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
      private groundedMs = 0;
      private lockResets = 0;
      private lockedSinceInjection = 0;
      private scaffoldIndex = 0;
      private events: GameEvent[] = [];

      constructor(options: EngineOptions = {}) {
        this.grid = new GridModel(options.initialRows);
        this.bag = new SevenBag(options.random);
        if (options.seedScaffold !== false && !options.initialRows) {
          seedScaffold(this.grid);
          this.scaffoldIndex = 8;
        }
        const initial = options.initialPiece ?? this.spawn(this.bag.next());
        this.active = initial;
        this.nextKind = options.nextKind ?? this.bag.next();
        if (!canPlace(this.grid, initial)) this.endGame();
      }

      dispatch(action: GameAction): void {
        if (action === 'togglePause') {
          if (this.phase === 'playing') this.phase = 'paused';
          else if (this.phase === 'paused') this.phase = 'playing';
          return;
        }
        if (this.phase !== 'playing' || !this.active) return;

        if (action === 'hardDrop') {
          this.active = { ...this.active, row: hardDropRow(this.grid, this.active) };
          this.lockActive();
          return;
        }

        const wasGrounded = this.isGrounded();
        const candidate = action === 'moveLeft'
          ? movePiece(this.grid, this.active, -1)
          : action === 'moveRight'
            ? movePiece(this.grid, this.active, 1)
            : action === 'rotateClockwise'
              ? rotatePiece(this.grid, this.active, 1)
              : rotatePiece(this.grid, this.active, -1);
        if (!candidate) return;
        this.active = candidate;
        if (wasGrounded && this.lockResets < MAX_LOCK_RESETS) {
          this.groundedMs = 0;
          this.lockResets += 1;
        }
      }

      update(deltaMs: number): void {
        if (this.phase !== 'playing' || !this.active) return;
        const clamped = Math.min(deltaMs, 100);
        const target = targetAngularSpeed(this.grid.maxHeight() / ROWS);
        this.angularSpeed = dampAngularSpeed(this.angularSpeed, target, clamped / 1000);
        this.gravityAccumulator += clamped;

        while (this.gravityAccumulator >= gravityMs(this.level) && this.active) {
          this.gravityAccumulator -= gravityMs(this.level);
          const lower = { ...this.active, row: this.active.row - 1 };
          if (canPlace(this.grid, lower)) {
            this.active = lower;
            this.groundedMs = 0;
          } else {
            break;
          }
        }

        if (this.isGrounded()) {
          this.groundedMs += clamped;
          if (this.groundedMs >= LOCK_DELAY_MS) this.lockActive();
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
        return Boolean(this.active && !canPlace(this.grid, { ...this.active, row: this.active.row - 1 }));
      }

      private lockActive(): void {
        if (!this.active) return;
        for (const point of placementCells(this.active)) {
          this.grid.set(point.column, point.row, {
            source: 'piece', material: this.active.material,
          });
        }
        this.events.push({ type: 'pieceLocked' });
        this.lockedSinceInjection += 1;

        const clearBatches: number[][] = [];
        const first = clearFullRings(this.grid);
        if (first.length) clearBatches.push(first);

        if (this.lockedSinceInjection >= injectionInterval(this.level)) {
          this.lockedSinceInjection = 0;
          const index = this.scaffoldIndex;
          if (injectScaffold(this.grid, index)) {
            this.endGame();
            return;
          }
          this.scaffoldIndex += 1;
          this.events.push({ type: 'scaffoldInjected', index });
          const afterInjection = clearFullRings(this.grid);
          if (afterInjection.length) clearBatches.push(afterInjection);
        }

        for (const rows of clearBatches) this.events.push({ type: 'ringsCleared', rows });
        const cleared = clearBatches.reduce((sum, rows) => sum + rows.length, 0);
        if (cleared > 0) {
          this.combo += 1;
          this.score += scoreForClear(cleared, this.level, this.combo);
          this.totalCleared += cleared;
          const nextLevel = levelForCleared(this.totalCleared);
          if (nextLevel !== this.level) {
            this.level = nextLevel;
            this.events.push({ type: 'levelChanged', level: this.level });
          }
        } else {
          this.combo = 0;
        }

        this.active = this.spawn(this.nextKind);
        this.nextKind = this.bag.next();
        this.groundedMs = 0;
        this.lockResets = 0;
        this.gravityAccumulator = 0;
        if (!canPlace(this.grid, this.active)) this.endGame();
      }

      private endGame(): void {
        if (this.phase === 'gameOver') return;
        this.phase = 'gameOver';
        this.active = null;
        this.events.push({ type: 'gameOver' });
      }
    }

- [ ] **Step 4: Run engine and all core tests**

Run:

    npm test -- src/game

Expected: all game tests pass with no warnings.

- [ ] **Step 5: Commit the deterministic engine**

Run:

    git add src/game/engine.test.ts src/game/engine.ts
    git commit -m "feat: add deterministic cylindrical game engine"

### Task 8: Render the cylindrical grid with instanced Three.js meshes

**Files:**
- Create: src/render/cylinder-math.test.ts
- Create: src/render/cylinder-math.ts
- Create: src/render/motif-texture.test.ts
- Create: src/render/motif-texture.ts
- Create: src/render/board-renderer.ts
- Create: src/render/piece-renderer.ts
- Create: src/render/scene.ts

- [ ] **Step 1: Write the failing grid-to-cylinder transform test**

Write src/render/cylinder-math.test.ts:

    import { describe, expect, it } from 'vitest';
    import { CELL_SIZE, CYLINDER_RADIUS, cellToCylinder } from './cylinder-math';

    describe('cellToCylinder', () => {
      it('places column zero on the front of the cylinder', () => {
        const transform = cellToCylinder(0, 0);
        expect(transform.x).toBeCloseTo(0);
        expect(transform.z).toBeCloseTo(CYLINDER_RADIUS);
        expect(transform.y).toBeCloseTo(-14.5 * CELL_SIZE);
      });

      it('maps a full 48-column turn to the same position', () => {
        expect(cellToCylinder(48, 7)).toEqual(cellToCylinder(0, 7));
      });

      it('places opposite columns on opposite sides', () => {
        const front = cellToCylinder(0, 10);
        const back = cellToCylinder(24, 10);
        expect(back.z).toBeCloseTo(-front.z);
        expect(back.x).toBeCloseTo(-front.x);
      });
    });

Write src/render/motif-texture.test.ts:

    import { describe, expect, it } from 'vitest';
    import { MOTIF_GLYPHS } from './motif-texture';

    describe('cyber-oriental motif set', () => {
      it('contains all eight trigrams exactly once', () => {
        expect([...MOTIF_GLYPHS].sort()).toEqual(['乾', '兑', '坎', '坤', '巽', '艮', '离', '震'].sort());
        expect(new Set(MOTIF_GLYPHS).size).toBe(8);
      });
    });

- [ ] **Step 2: Verify transform tests fail**

Run:

    npm test -- src/render/cylinder-math.test.ts src/render/motif-texture.test.ts

Expected: FAIL because cylinder-math.ts and motif-texture.ts do not exist.

- [ ] **Step 3: Implement the pure transform**

Write src/render/cylinder-math.ts:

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

    export function cellToCylinder(column: number, row: number): CylinderTransform {
      const wrapped = ((column % COLUMNS) + COLUMNS) % COLUMNS;
      const yaw = (wrapped / COLUMNS) * Math.PI * 2;
      return {
        x: Math.sin(yaw) * CYLINDER_RADIUS,
        y: (row - (ROWS - 1) / 2) * CELL_SIZE,
        z: Math.cos(yaw) * CYLINDER_RADIUS,
        yaw,
      };
    }

Write src/render/motif-texture.ts:

    import { CanvasTexture, SRGBColorSpace } from 'three';

    export const MOTIF_GLYPHS = ['乾', '坎', '艮', '震', '巽', '离', '坤', '兑'] as const;

    export function createLeiwenTexture(): CanvasTexture {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas is required for motif texture');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, 128, 128);
      context.strokeStyle = 'rgba(28,42,40,0.28)';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(10, 42);
      context.lineTo(42, 42);
      context.lineTo(42, 10);
      context.lineTo(86, 10);
      context.lineTo(86, 42);
      context.lineTo(118, 42);
      context.lineTo(118, 86);
      context.lineTo(86, 86);
      context.lineTo(86, 118);
      context.lineTo(42, 118);
      context.lineTo(42, 86);
      context.lineTo(10, 86);
      context.closePath();
      context.stroke();
      context.fillStyle = 'rgba(28,42,40,0.18)';
      context.font = '42px serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(MOTIF_GLYPHS[0], 64, 66);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
    }

- [ ] **Step 4: Verify the transform and motif tests**

Run:

    npm test -- src/render/cylinder-math.test.ts src/render/motif-texture.test.ts

Expected: four tests pass.

- [ ] **Step 5: Implement the instanced board and active-piece renderers**

Write src/render/board-renderer.ts:

    import {
      BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4,
      MeshStandardMaterial, Object3D,
    } from 'three';
    import { COLUMNS, ROWS } from '../game/constants';
    import type { Cell } from '../game/types';
    import { CELL_GAP, CELL_SIZE, cellToCylinder } from './cylinder-math';
    import { createLeiwenTexture } from './motif-texture';

    const COLORS = {
      jade: new Color('#35d9b2'),
      gold: new Color('#d9ad57'),
      cinnabar: new Color('#db5544'),
    } as const;

    export class BoardRenderer {
      readonly mesh: InstancedMesh;
      private readonly dummy = new Object3D();
      private readonly matrix = new Matrix4();
      private readonly motif = createLeiwenTexture();

      constructor() {
        const size = CELL_SIZE - CELL_GAP;
        this.mesh = new InstancedMesh(
          new BoxGeometry(size, size, 0.34),
          new MeshStandardMaterial({
            roughness: 0.42,
            metalness: 0.58,
            vertexColors: true,
            map: this.motif,
          }),
          COLUMNS * ROWS,
        );
        this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
      }

      update(rows: ReadonlyArray<ReadonlyArray<Cell | null>>): void {
        let instance = 0;
        for (let row = 0; row < ROWS; row += 1) {
          for (let column = 0; column < COLUMNS; column += 1) {
            const cell = rows[row]?.[column] ?? null;
            if (!cell) continue;
            const transform = cellToCylinder(column, row);
            this.dummy.position.set(transform.x, transform.y, transform.z);
            this.dummy.rotation.set(0, transform.yaw, 0);
            this.dummy.updateMatrix();
            this.matrix.copy(this.dummy.matrix);
            this.mesh.setMatrixAt(instance, this.matrix);
            this.mesh.setColorAt(instance, COLORS[cell.material]);
            instance += 1;
          }
        }
        this.mesh.count = instance;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      }

      dispose(): void {
        this.mesh.geometry.dispose();
        (this.mesh.material as MeshStandardMaterial).dispose();
        this.motif.dispose();
      }
    }

Write src/render/piece-renderer.ts:

    import {
      BoxGeometry, Color, DynamicDrawUsage, InstancedMesh,
      MeshStandardMaterial, Object3D,
    } from 'three';
    import { placementCells } from '../game/collision';
    import type { ActivePiece } from '../game/types';
    import { CELL_GAP, CELL_SIZE, cellToCylinder } from './cylinder-math';

    const COLORS = {
      jade: new Color('#55f2cf'),
      gold: new Color('#f4cc72'),
      cinnabar: new Color('#ff705d'),
    } as const;

    export class PieceRenderer {
      readonly mesh: InstancedMesh;
      private readonly dummy = new Object3D();

      constructor() {
        const size = CELL_SIZE - CELL_GAP;
        this.mesh = new InstancedMesh(
          new BoxGeometry(size, size, 0.42),
          new MeshStandardMaterial({
            roughness: 0.24,
            metalness: 0.36,
            emissive: new Color('#163d38'),
            emissiveIntensity: 0.5,
            vertexColors: true,
          }),
          4,
        );
        this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
      }

      update(piece: ActivePiece | null): void {
        if (!piece) {
          this.mesh.count = 0;
          return;
        }
        const cells = placementCells(piece);
        cells.forEach((cell, index) => {
          const transform = cellToCylinder(cell.column, cell.row);
          this.dummy.position.set(transform.x, transform.y, transform.z);
          this.dummy.rotation.set(0, transform.yaw, 0);
          this.dummy.updateMatrix();
          this.mesh.setMatrixAt(index, this.dummy.matrix);
          this.mesh.setColorAt(index, COLORS[piece.material]);
        });
        this.mesh.count = cells.length;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      }

      dispose(): void {
        this.mesh.geometry.dispose();
        (this.mesh.material as MeshStandardMaterial).dispose();
      }
    }

- [ ] **Step 6: Build the responsive Three.js scene**

Write src/render/scene.ts:

    import {
      ACESFilmicToneMapping, AmbientLight, BufferGeometry, Color,
      DirectionalLight, FogExp2, Group, LineBasicMaterial, LineSegments,
      PerspectiveCamera, Scene, WebGLRenderer, WireframeGeometry,
      CylinderGeometry,
    } from 'three';
    import type { GameSnapshot } from '../game/types';
    import { BoardRenderer } from './board-renderer';
    import { CYLINDER_RADIUS } from './cylinder-math';
    import { PieceRenderer } from './piece-renderer';

    export class SceneRenderer {
      readonly scene = new Scene();
      readonly camera = new PerspectiveCamera(42, 1, 0.1, 120);
      readonly cylinderRoot = new Group();
      readonly renderer: WebGLRenderer;
      private readonly board = new BoardRenderer();
      private readonly piece = new PieceRenderer();
      private readonly guide: LineSegments;

      constructor(private readonly canvas: HTMLCanvasElement) {
        this.renderer = new WebGLRenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.scene.background = new Color('#070b0e');
        this.scene.fog = new FogExp2('#070b0e', 0.018);

        this.camera.position.set(0, 3, 42);
        this.camera.lookAt(0, 0, 0);
        this.scene.add(new AmbientLight('#87b9ad', 1.5));
        const key = new DirectionalLight('#ffd78a', 3.2);
        key.position.set(8, 18, 16);
        this.scene.add(key);

        const guideGeometry = new WireframeGeometry(
          new CylinderGeometry(CYLINDER_RADIUS - 0.22, CYLINDER_RADIUS - 0.22, 30, 48, 30, true),
        );
        this.guide = new LineSegments(
          guideGeometry,
          new LineBasicMaterial({ color: '#1c4d4a', transparent: true, opacity: 0.2 }),
        );
        this.cylinderRoot.add(this.guide, this.board.mesh, this.piece.mesh);
        this.scene.add(this.cylinderRoot);
        this.resize();
      }

      update(snapshot: GameSnapshot, deltaSeconds: number): void {
        this.board.update(snapshot.rows);
        this.piece.update(snapshot.active);
        if (snapshot.phase === 'playing') {
          this.cylinderRoot.rotation.y += snapshot.angularSpeed * deltaSeconds;
        }
      }

      render(): void {
        this.renderer.render(this.scene, this.camera);
      }

      resize(): void {
        const width = Math.max(1, this.canvas.clientWidth);
        const height = Math.max(1, this.canvas.clientHeight);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
      }

      dispose(): void {
        this.board.dispose();
        this.piece.dispose();
        this.guide.geometry.dispose();
        (this.guide.material as LineBasicMaterial).dispose();
        this.renderer.dispose();
      }
    }

- [ ] **Step 7: Run tests, type checking, and build**

Run:

    npm test -- src/render/cylinder-math.test.ts src/render/motif-texture.test.ts
    npm run typecheck
    npm run build

Expected: transform tests pass, TypeScript exits 0, and Vite builds.

- [ ] **Step 8: Commit instanced rendering**

Run:

    git add src/render
    git commit -m "feat: render instanced cylindrical board"

### Task 9: Add distinct pooled ring-clear effects

**Files:**
- Create: src/render/effects.test.ts
- Create: src/render/effects.ts

- [ ] **Step 1: Write the failing effect-classification test**

Write src/render/effects.test.ts:

    import { describe, expect, it } from 'vitest';
    import { effectForClearCount } from './effects';

    describe('effectForClearCount', () => {
      it('uses sword light for a single ring', () => {
        expect(effectForClearCount(1)).toBe('sword');
      });

      it('uses chained runes for two or three rings', () => {
        expect(effectForClearCount(2)).toBe('runes');
        expect(effectForClearCount(3)).toBe('runes');
      });

      it('uses dragon pulse for four or more rings', () => {
        expect(effectForClearCount(4)).toBe('dragon');
        expect(effectForClearCount(8)).toBe('dragon');
      });
    });

- [ ] **Step 2: Verify the classification test fails**

Run:

    npm test -- src/render/effects.test.ts

Expected: FAIL because effects.ts does not exist.

- [ ] **Step 3: Implement pooled particles and a reusable sweep ring**

Write src/render/effects.ts:

    import {
      AdditiveBlending, BufferAttribute, BufferGeometry, Group,
      Mesh, MeshBasicMaterial, Points, PointsMaterial, TorusGeometry,
    } from 'three';
    import { ROWS } from '../game/constants';
    import { CELL_SIZE, CYLINDER_RADIUS } from './cylinder-math';

    export type ClearEffect = 'sword' | 'runes' | 'dragon';

    export function effectForClearCount(count: number): ClearEffect {
      if (count >= 4) return 'dragon';
      if (count >= 2) return 'runes';
      return 'sword';
    }

    const MAX_PARTICLES = 1200;

    export class EffectsManager {
      readonly group = new Group();
      private readonly geometry = new BufferGeometry();
      private readonly positions = new Float32Array(MAX_PARTICLES * 3);
      private readonly velocities = new Float32Array(MAX_PARTICLES * 3);
      private readonly particles: Points;
      private readonly sweeps = Array.from({ length: 4 }, () => {
        const material = new MeshBasicMaterial({
          color: '#f3ca6a',
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new Mesh(new TorusGeometry(CYLINDER_RADIUS, 0.08, 8, 96), material);
        mesh.rotation.x = Math.PI / 2;
        mesh.visible = false;
        return mesh;
      });
      private activeParticles = 0;
      private particleLife = 0;
      private sweepLife = 0;

      constructor(private readonly reducedMotion = false) {
        this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
        this.geometry.setDrawRange(0, 0);
        this.particles = new Points(
          this.geometry,
          new PointsMaterial({
            color: '#73f1d4',
            size: 0.13,
            transparent: true,
            opacity: 0.9,
            blending: AdditiveBlending,
            depthWrite: false,
          }),
        );
        this.group.add(this.particles, ...this.sweeps);
      }

      play(rows: readonly number[]): void {
        if (rows.length === 0) return;
        const effect = effectForClearCount(rows.length);
        const requested = effect === 'dragon' ? 480 : effect === 'runes' ? 240 : 96;
        const count = this.reducedMotion ? Math.floor(requested * 0.25) : requested;
        this.activeParticles = Math.min(count, MAX_PARTICLES);

        for (let index = 0; index < this.activeParticles; index += 1) {
          const row = rows[index % rows.length]!;
          const angle = (index / this.activeParticles) * Math.PI * 2;
          const offset = index * 3;
          this.positions[offset] = Math.sin(angle) * CYLINDER_RADIUS;
          this.positions[offset + 1] = (row - (ROWS - 1) / 2) * CELL_SIZE;
          this.positions[offset + 2] = Math.cos(angle) * CYLINDER_RADIUS;
          const outward = 1.5 + (index % 17) / 12;
          this.velocities[offset] = Math.sin(angle) * outward;
          this.velocities[offset + 1] = effect === 'dragon' ? 2.4 + (index % 9) * 0.12 : (index % 7 - 3) * 0.22;
          this.velocities[offset + 2] = Math.cos(angle) * outward;
        }
        this.particleLife = this.reducedMotion ? 0.35 : 0.95;
        this.particles.visible = true;
        this.geometry.setDrawRange(0, this.activeParticles);
        (this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;

        this.sweeps.forEach((sweep, index) => {
          const row = rows[index];
          sweep.visible = row !== undefined;
          if (row === undefined) return;
          sweep.position.y = (row - (ROWS - 1) / 2) * CELL_SIZE;
          sweep.scale.setScalar(0.84);
          const material = sweep.material as MeshBasicMaterial;
          material.opacity = 1;
          material.color.set(effect === 'dragon' ? '#54efd0' : '#f3ca6a');
        });
        this.sweepLife = this.reducedMotion ? 0.25 : 0.6;
      }

      update(deltaSeconds: number): void {
        if (this.particleLife > 0) {
          this.particleLife -= deltaSeconds;
          for (let index = 0; index < this.activeParticles; index += 1) {
            const offset = index * 3;
            this.positions[offset] += this.velocities[offset]! * deltaSeconds;
            this.positions[offset + 1] += this.velocities[offset + 1]! * deltaSeconds;
            this.positions[offset + 2] += this.velocities[offset + 2]! * deltaSeconds;
          }
          (this.particles.material as PointsMaterial).opacity = Math.max(0, this.particleLife / 0.95);
        } else {
          this.particles.visible = false;
          this.geometry.setDrawRange(0, 0);
        }
        (this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;

        if (this.sweepLife > 0) {
          this.sweepLife -= deltaSeconds;
          this.sweeps.forEach((sweep, index) => {
            if (!sweep.visible) return;
            sweep.scale.multiplyScalar(1 + deltaSeconds * (1.4 + index * 0.15));
            (sweep.material as MeshBasicMaterial).opacity = Math.max(0, this.sweepLife / 0.6);
          });
        } else {
          this.sweeps.forEach((sweep) => {
            sweep.visible = false;
            (sweep.material as MeshBasicMaterial).opacity = 0;
          });
        }
      }

      dispose(): void {
        this.geometry.dispose();
        (this.particles.material as PointsMaterial).dispose();
        this.sweeps.forEach((sweep) => {
          sweep.geometry.dispose();
          (sweep.material as MeshBasicMaterial).dispose();
        });
      }
    }

- [ ] **Step 4: Verify effects and the full build**

Run:

    npm test -- src/render/effects.test.ts
    npm run typecheck
    npm run build

Expected: three tests pass and the build exits 0.

- [ ] **Step 5: Commit clear effects**

Run:

    git add src/render/effects.test.ts src/render/effects.ts
    git commit -m "feat: add pooled ring clear effects"

### Task 10: Add exact keyboard/touch input, HUD, and safe storage

**Files:**
- Create: src/input/keyboard.test.ts
- Create: src/input/keyboard.ts
- Create: src/input/touch.ts
- Create: src/storage.test.ts
- Create: src/storage.ts
- Create: src/ui/hud.test.ts
- Create: src/ui/hud.ts
- Modify: src/app.ts

- [ ] **Step 1: Write failing input, storage, and HUD tests**

Write src/input/keyboard.test.ts:

    import { describe, expect, it } from 'vitest';
    import { actionForKey } from './keyboard';

    describe('actionForKey', () => {
      it('maps only the approved desktop controls', () => {
        expect(actionForKey('ArrowLeft')).toBe('moveLeft');
        expect(actionForKey('ArrowRight')).toBe('moveRight');
        expect(actionForKey('ArrowUp')).toBe('rotateClockwise');
        expect(actionForKey('ArrowDown')).toBe('rotateCounterClockwise');
        expect(actionForKey(' ')).toBe('hardDrop');
        expect(actionForKey('Escape')).toBe('togglePause');
        expect(actionForKey('c')).toBeNull();
        expect(actionForKey('s')).toBeNull();
      });
    });

Write src/storage.test.ts:

    import { describe, expect, it } from 'vitest';
    import { loadStoredState, saveStoredState } from './storage';

    describe('safe storage', () => {
      it('round-trips high score and reduced-motion setting', () => {
        const values = new Map<string, string>();
        const storage = {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
        } as Storage;
        saveStoredState({ highScore: 4200, reducedMotion: true }, storage);
        expect(loadStoredState(storage)).toEqual({ highScore: 4200, reducedMotion: true });
      });

      it('falls back when storage throws', () => {
        const storage = {
          getItem: () => { throw new Error('denied'); },
          setItem: () => { throw new Error('denied'); },
        } as unknown as Storage;
        expect(loadStoredState(storage)).toEqual({ highScore: 0, reducedMotion: false });
        expect(() => saveStoredState({ highScore: 1, reducedMotion: false }, storage)).not.toThrow();
      });
    });

Write src/ui/hud.test.ts:

    import { beforeEach, describe, expect, it } from 'vitest';
    import { createAppShell } from '../app';
    import { HUD } from './hud';
    import type { GameSnapshot } from '../game/types';

    const snapshot: GameSnapshot = {
      rows: Array.from({ length: 30 }, () => Array(48).fill(null)),
      active: null,
      next: 'T',
      score: 1234,
      level: 3,
      combo: 2,
      totalCleared: 14,
      angularSpeed: 0.3,
      phase: 'paused',
    };

    describe('HUD', () => {
      beforeEach(() => {
        document.body.innerHTML = '<div id="app"></div>';
      });

      it('renders score, level, combo, next piece, and pause state', () => {
        const root = createAppShell(document);
        new HUD(root).render(snapshot, 9000);
        expect(root.querySelector('[data-score]')?.textContent).toBe('001234');
        expect(root.querySelector('[data-level]')?.textContent).toBe('3');
        expect(root.querySelector('[data-combo]')?.textContent).toBe('× 2');
        expect(root.querySelector('[data-next-piece]')?.textContent).toBe('T');
        expect(root.querySelector('[data-status]')?.textContent).toBe('已暂停');
      });
    });

- [ ] **Step 2: Verify the three test files fail**

Run:

    npm test -- src/input/keyboard.test.ts src/storage.test.ts src/ui/hud.test.ts

Expected: FAIL because the input, storage, and HUD modules do not exist.

- [ ] **Step 3: Implement keyboard and touch adapters**

Write src/input/keyboard.ts:

    import type { GameAction } from '../game/types';

    const KEY_ACTIONS: Readonly<Record<string, GameAction>> = {
      ArrowLeft: 'moveLeft',
      ArrowRight: 'moveRight',
      ArrowUp: 'rotateClockwise',
      ArrowDown: 'rotateCounterClockwise',
      ' ': 'hardDrop',
      Escape: 'togglePause',
    };

    export function actionForKey(key: string): GameAction | null {
      return KEY_ACTIONS[key] ?? null;
    }

    export class KeyboardController {
      private readonly onKeyDown = (event: KeyboardEvent): void => {
        const action = actionForKey(event.key);
        if (!action) return;
        event.preventDefault();
        this.dispatch(action);
      };

      constructor(
        private readonly target: Window,
        private readonly dispatch: (action: GameAction) => void,
      ) {
        target.addEventListener('keydown', this.onKeyDown);
      }

      dispose(): void {
        this.target.removeEventListener('keydown', this.onKeyDown);
      }
    }

Write src/input/touch.ts:

    import type { GameAction } from '../game/types';

    export class TouchController {
      private startX: number | null = null;
      private readonly onPointerDown = (event: PointerEvent): void => {
        this.startX = event.clientX;
      };
      private readonly onPointerUp = (event: PointerEvent): void => {
        if (this.startX === null) return;
        const delta = event.clientX - this.startX;
        this.startX = null;
        const steps = Math.min(8, Math.floor(Math.abs(delta) / 24));
        const action: GameAction = delta < 0 ? 'moveLeft' : 'moveRight';
        for (let index = 0; index < steps; index += 1) this.dispatch(action);
      };
      private readonly onButton = (event: Event): void => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
        const action = button?.dataset.action as GameAction | undefined;
        if (action) this.dispatch(action);
      };

      constructor(
        private readonly surface: HTMLElement,
        private readonly controls: HTMLElement,
        private readonly dispatch: (action: GameAction) => void,
      ) {
        surface.addEventListener('pointerdown', this.onPointerDown);
        surface.addEventListener('pointerup', this.onPointerUp);
        controls.addEventListener('click', this.onButton);
      }

      dispose(): void {
        this.surface.removeEventListener('pointerdown', this.onPointerDown);
        this.surface.removeEventListener('pointerup', this.onPointerUp);
        this.controls.removeEventListener('click', this.onButton);
      }
    }

- [ ] **Step 4: Implement safe local storage**

Write src/storage.ts:

    const STORAGE_KEY = 'tiangong-cylindrical-tetris';

    export interface StoredState {
      highScore: number;
      reducedMotion: boolean;
    }

    const fallback: StoredState = { highScore: 0, reducedMotion: false };

    export function loadStoredState(storage: Storage = localStorage): StoredState {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return { ...fallback };
        const parsed = JSON.parse(raw) as Partial<StoredState>;
        const highScore = typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore)
          ? Math.max(0, parsed.highScore)
          : 0;
        return {
          highScore,
          reducedMotion: parsed.reducedMotion === true,
        };
      } catch {
        return { ...fallback };
      }
    }

    export function saveStoredState(state: StoredState, storage: Storage = localStorage): void {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Storage is optional; the current game remains playable.
      }
    }

- [ ] **Step 5: Expand the shell and implement HUD rendering**

Replace src/app.ts with:

    export function createAppShell(doc: Document): HTMLElement {
      const root = doc.querySelector<HTMLElement>('#app');
      if (!root) throw new Error('Missing #app root');

      root.innerHTML = [
        '<main class="game-shell">',
        '  <aside class="hud hud-left">',
        '    <p>分数 <strong data-score>000000</strong></p>',
        '    <p>最高 <strong data-high-score>000000</strong></p>',
        '    <p>境界 <strong data-level>1</strong></p>',
        '    <p>连击 <strong data-combo>× 0</strong></p>',
        '  </aside>',
        '  <section class="stage" data-touch-surface aria-label="3D 圆柱俄罗斯方块">',
        '    <header><span class="seal">天工</span><span>天工局</span></header>',
        '    <canvas data-game-canvas></canvas>',
        '    <p data-status aria-live="polite">准备</p>',
        '    <button type="button" data-restart hidden>重新开始</button>',
        '  </section>',
        '  <aside class="hud hud-right">',
        '    <p>下一枚</p><div data-next-piece>T</div>',
        '    <label><input type="checkbox" data-reduced-motion /> 降低动态效果</label>',
        '  </aside>',
        '  <nav class="touch-controls" data-touch-controls aria-label="触控操作">',
        '    <button type="button" data-action="rotateClockwise">顺转</button>',
        '    <button type="button" data-action="rotateCounterClockwise">逆转</button>',
        '    <button type="button" data-action="hardDrop">硬降</button>',
        '    <button type="button" data-action="togglePause">暂停</button>',
        '  </nav>',
        '</main>',
      ].join('');
      return root;
    }

Write src/ui/hud.ts:

    import type { GameSnapshot } from '../game/types';

    function required<T extends Element>(root: ParentNode, selector: string): T {
      const element = root.querySelector<T>(selector);
      if (!element) throw new Error('Missing HUD element: ' + selector);
      return element;
    }

    export class HUD {
      private readonly score: HTMLElement;
      private readonly highScore: HTMLElement;
      private readonly level: HTMLElement;
      private readonly combo: HTMLElement;
      private readonly next: HTMLElement;
      private readonly status: HTMLElement;
      private readonly restart: HTMLButtonElement;

      constructor(root: HTMLElement) {
        this.score = required(root, '[data-score]');
        this.highScore = required(root, '[data-high-score]');
        this.level = required(root, '[data-level]');
        this.combo = required(root, '[data-combo]');
        this.next = required(root, '[data-next-piece]');
        this.status = required(root, '[data-status]');
        this.restart = required(root, '[data-restart]');
      }

      render(snapshot: GameSnapshot, highScore: number): void {
        this.score.textContent = String(snapshot.score).padStart(6, '0');
        this.highScore.textContent = String(highScore).padStart(6, '0');
        this.level.textContent = String(snapshot.level);
        this.combo.textContent = '× ' + snapshot.combo;
        this.next.textContent = snapshot.next;
        this.status.textContent = snapshot.phase === 'paused'
          ? '已暂停'
          : snapshot.phase === 'gameOver'
            ? '天工局终'
            : '旋转中';
        this.restart.hidden = snapshot.phase !== 'gameOver';
      }
    }

- [ ] **Step 6: Verify input, storage, HUD, and application-shell tests**

Run:

    npm test -- src/input/keyboard.test.ts src/storage.test.ts src/ui/hud.test.ts src/app.test.ts
    npm run typecheck

Expected: all tests pass and TypeScript exits 0.

- [ ] **Step 7: Commit input and HUD**

Run:

    git add src/input src/storage.test.ts src/storage.ts src/ui src/app.ts
    git commit -m "feat: add controls hud and safe storage"

### Task 11: Integrate the fixed-step runtime and responsive cyber-oriental UI

**Files:**
- Create: src/capabilities.test.ts
- Create: src/capabilities.ts
- Create: src/runtime.ts
- Modify: src/main.ts
- Modify: src/styles.css

- [ ] **Step 1: Write the failing WebGL2 capability test**

Write src/capabilities.test.ts:

    import { describe, expect, it, vi } from 'vitest';
    import { supportsWebGL2 } from './capabilities';

    describe('supportsWebGL2', () => {
      it('returns true only when a WebGL2 context is available', () => {
        const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
        getContext.mockReturnValueOnce({} as WebGL2RenderingContext);
        expect(supportsWebGL2(document)).toBe(true);
        getContext.mockReturnValueOnce(null);
        expect(supportsWebGL2(document)).toBe(false);
        getContext.mockRestore();
      });
    });

- [ ] **Step 2: Verify the capability test fails**

Run:

    npm test -- src/capabilities.test.ts

Expected: FAIL because capabilities.ts does not exist.

- [ ] **Step 3: Implement WebGL2 detection**

Write src/capabilities.ts:

    export function supportsWebGL2(doc: Document): boolean {
      const canvas = doc.createElement('canvas');
      return canvas.getContext('webgl2') !== null;
    }

- [ ] **Step 4: Implement application composition and the fixed-step loop**

Write src/runtime.ts:

    import { createAppShell } from './app';
    import { supportsWebGL2 } from './capabilities';
    import { FIXED_STEP_MS } from './game/constants';
    import { GameEngine } from './game/engine';
    import type { GameAction, GameSnapshot } from './game/types';
    import { KeyboardController } from './input/keyboard';
    import { TouchController } from './input/touch';
    import { EffectsManager } from './render/effects';
    import { SceneRenderer } from './render/scene';
    import { loadStoredState, saveStoredState } from './storage';
    import { HUD } from './ui/hud';

    declare global {
      interface Window {
        __TETRIS_TEST__?: {
          snapshot: () => GameSnapshot;
          playEffect: (rows: number[]) => void;
        };
      }
    }

    function required<T extends Element>(root: ParentNode, selector: string): T {
      const element = root.querySelector<T>(selector);
      if (!element) throw new Error('Missing runtime element: ' + selector);
      return element;
    }

    export class GameRuntime {
      private engine = new GameEngine();
      private readonly scene: SceneRenderer;
      private effects: EffectsManager;
      private readonly hud: HUD;
      private readonly keyboard: KeyboardController;
      private readonly touch: TouchController;
      private frame = 0;
      private lastTime = 0;
      private accumulator = 0;
      private highScore: number;
      private reducedMotion: boolean;

      constructor(root: HTMLElement) {
        const canvas = required<HTMLCanvasElement>(root, '[data-game-canvas]');
        const touchSurface = required<HTMLElement>(root, '[data-touch-surface]');
        const touchControls = required<HTMLElement>(root, '[data-touch-controls]');
        const reducedMotionInput = required<HTMLInputElement>(root, '[data-reduced-motion]');
        const stored = loadStoredState();
        this.highScore = stored.highScore;
        this.reducedMotion = stored.reducedMotion;
        reducedMotionInput.checked = this.reducedMotion;

        this.scene = new SceneRenderer(canvas);
        this.effects = new EffectsManager(this.reducedMotion);
        this.scene.cylinderRoot.add(this.effects.group);
        this.hud = new HUD(root);
        this.keyboard = new KeyboardController(window, (action) => this.dispatch(action));
        this.touch = new TouchController(touchSurface, touchControls, (action) => this.dispatch(action));

        required<HTMLButtonElement>(root, '[data-restart]').addEventListener('click', () => this.restart());
        reducedMotionInput.addEventListener('change', () => {
          this.reducedMotion = reducedMotionInput.checked;
          this.replaceEffects();
          saveStoredState({ highScore: this.highScore, reducedMotion: this.reducedMotion });
        });
        window.addEventListener('resize', () => this.scene.resize());
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && this.engine.snapshot().phase === 'playing') {
            this.engine.dispatch('togglePause');
          }
        });
        canvas.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          if (this.engine.snapshot().phase === 'playing') this.engine.dispatch('togglePause');
        });
        canvas.addEventListener('webglcontextrestored', () => this.scene.resize());
        window.__TETRIS_TEST__ = {
          snapshot: () => this.engine.snapshot(),
          playEffect: (rows) => this.effects.play(rows),
        };
      }

      start(): void {
        this.lastTime = performance.now();
        this.frame = requestAnimationFrame((time) => this.loop(time));
      }

      dispose(): void {
        cancelAnimationFrame(this.frame);
        this.keyboard.dispose();
        this.touch.dispose();
        this.effects.dispose();
        this.scene.dispose();
        delete window.__TETRIS_TEST__;
      }

      private dispatch(action: GameAction): void {
        this.engine.dispatch(action);
      }

      private restart(): void {
        this.engine = new GameEngine();
        this.accumulator = 0;
      }

      private replaceEffects(): void {
        this.scene.cylinderRoot.remove(this.effects.group);
        this.effects.dispose();
        this.effects = new EffectsManager(this.reducedMotion);
        this.scene.cylinderRoot.add(this.effects.group);
      }

      private loop(time: number): void {
        const delta = Math.min(100, time - this.lastTime);
        this.lastTime = time;
        this.accumulator += delta;
        while (this.accumulator >= FIXED_STEP_MS) {
          this.engine.update(FIXED_STEP_MS);
          this.accumulator -= FIXED_STEP_MS;
        }

        for (const event of this.engine.drainEvents()) {
          if (event.type === 'ringsCleared') this.effects.play(event.rows);
        }
        const snapshot = this.engine.snapshot();
        if (snapshot.score > this.highScore) {
          this.highScore = snapshot.score;
          saveStoredState({ highScore: this.highScore, reducedMotion: this.reducedMotion });
        }
        this.scene.update(snapshot, delta / 1000);
        this.effects.update(delta / 1000);
        this.hud.render(snapshot, this.highScore);
        this.scene.render();
        this.frame = requestAnimationFrame((next) => this.loop(next));
      }
    }

    export function startGame(doc: Document = document): GameRuntime | null {
      const root = createAppShell(doc);
      if (!supportsWebGL2(doc)) {
        const status = required<HTMLElement>(root, '[data-status]');
        status.textContent = '当前浏览器不支持 WebGL2，请使用最新版 Safari、Chrome 或 Edge。';
        root.dataset.webglError = 'true';
        return null;
      }
      const runtime = new GameRuntime(root);
      runtime.start();
      return runtime;
    }

Replace src/main.ts with:

    import './styles.css';
    import { startGame } from './runtime';

    startGame(document);

- [ ] **Step 5: Replace the temporary CSS with the responsive final shell**

Replace src/styles.css with:

    :root {
      color-scheme: dark;
      font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: #05090c;
      color: #edf7f4;
      font-synthesis: none;
    }
    * { box-sizing: border-box; }
    html, body, #app { width: 100%; min-height: 100%; margin: 0; }
    body {
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 42%, #0d3c3b 0, #071216 34%, #05090c 68%);
    }
    button, input { font: inherit; }
    button {
      border: 1px solid #315a57;
      background: #0a171a;
      color: #edf7f4;
      min-height: 44px;
      padding: 0 16px;
      cursor: pointer;
    }
    button:hover { border-color: #d7af5b; }
    button:focus-visible { outline: 2px solid #64e7cf; outline-offset: 2px; }
    .game-shell {
      min-height: 100dvh;
      display: grid;
      grid-template-columns: minmax(140px, 1fr) minmax(360px, 560px) minmax(140px, 1fr);
      align-items: center;
      gap: clamp(16px, 3vw, 44px);
      padding: max(20px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right))
        max(20px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
      position: relative;
      isolation: isolate;
    }
    .game-shell::before {
      content: "乾  坎  艮  震  巽  离  坤  兑";
      position: absolute;
      inset: 5% 0 auto;
      color: #62dbc91c;
      text-align: center;
      letter-spacing: 2.8vw;
      pointer-events: none;
      z-index: -1;
    }
    .stage { display: grid; justify-items: center; min-width: 0; touch-action: none; }
    .stage header { display: flex; align-items: center; gap: 10px; letter-spacing: .16em; }
    .seal {
      border: 1px solid #d7af5b;
      color: #d7af5b;
      padding: 6px;
      letter-spacing: 0;
      transform: rotate(-3deg);
    }
    [data-game-canvas] {
      display: block;
      width: 100%;
      height: min(80dvh, 890px);
      max-height: 890px;
    }
    [data-status] { color: #90aaa4; min-height: 1.5em; }
    [data-restart] { border-color: #d7af5b; }
    .hud { color: #839d98; display: grid; gap: 18px; }
    .hud p { margin: 0; padding-top: 8px; border-top: 1px solid #24413f; }
    .hud strong { display: block; color: #edf7f4; font-variant-numeric: tabular-nums; letter-spacing: .08em; }
    [data-next-piece] { color: #64e7cf; font-size: 2rem; }
    .touch-controls { display: none; }
    [data-webgl-error="true"] [data-game-canvas] { display: none; }

    @media (max-width: 760px) {
      body { overflow: auto; }
      .game-shell {
        grid-template-columns: 1fr 1fr;
        align-content: start;
        gap: 12px;
        padding-bottom: calc(76px + env(safe-area-inset-bottom));
      }
      .stage { grid-column: 1 / -1; grid-row: 1; }
      [data-game-canvas] { height: min(62dvh, 620px); }
      .hud { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .hud-left { grid-column: 1; }
      .hud-right { grid-column: 2; }
      .touch-controls {
        position: fixed;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 5;
        padding: 8px max(8px, env(safe-area-inset-right))
          max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
        background: #05090ce8;
        backdrop-filter: blur(14px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: .01ms !important;
        animation-iteration-count: 1 !important;
        scroll-behavior: auto !important;
      }
    }

- [ ] **Step 6: Verify capability, unit, type, and build checks**

Run:

    npm test
    npm run typecheck
    npm run build

Expected: every unit test passes, TypeScript exits 0, and dist/ is generated.

- [ ] **Step 7: Commit the integrated browser game**

Run:

    git add src/capabilities.test.ts src/capabilities.ts src/runtime.ts src/main.ts src/styles.css
    git commit -m "feat: integrate high refresh browser runtime"

### Task 12: Add browser, visual, and performance verification

**Files:**
- Create: playwright.config.ts
- Create: tests/e2e/game.spec.ts
- Create: tests/e2e/performance.spec.ts
- Modify: README.md

- [ ] **Step 1: Configure Playwright and install Chromium**

Write playwright.config.ts:

    import { defineConfig, devices } from '@playwright/test';

    export default defineConfig({
      testDir: './tests/e2e',
      fullyParallel: false,
      use: {
        baseURL: 'http://127.0.0.1:4173',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
      },
      webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 4173',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: true,
      },
      projects: [
        { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1728, height: 1117 } } },
        { name: 'mobile-chromium', use: { ...devices['iPhone 14 Pro'] } },
      ],
    });

Run:

    npx playwright install chromium

Expected: Chromium installation exits 0.

- [ ] **Step 2: Write browser tests before changing production behavior**

Write tests/e2e/game.spec.ts:

    import { expect, test } from '@playwright/test';

    test('desktop controls move, rotate, hard drop, and pause', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('[data-game-canvas]')).toBeVisible();

      const snapshot = () => page.evaluate(() => window.__TETRIS_TEST__?.snapshot());
      const initial = await snapshot();
      expect(initial?.active?.column).toBe(22);

      await page.keyboard.press('ArrowLeft');
      expect((await snapshot())?.active?.column).toBe(21);
      await page.keyboard.press('ArrowRight');
      expect((await snapshot())?.active?.column).toBe(22);
      await page.keyboard.press('ArrowUp');
      expect((await snapshot())?.active?.rotation).toBe(1);
      await page.keyboard.press('ArrowDown');
      expect((await snapshot())?.active?.rotation).toBe(0);

      const kind = (await snapshot())?.active?.kind;
      await page.keyboard.press('Space');
      expect((await snapshot())?.active?.kind).not.toBe(kind);

      await page.keyboard.press('Escape');
      expect((await snapshot())?.phase).toBe('paused');
      await expect(page.locator('[data-status]')).toHaveText('已暂停');
      await page.keyboard.press('Escape');
      expect((await snapshot())?.phase).toBe('playing');
    });

    test('mobile exposes the four approved touch actions', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile-chromium');
      await page.goto('/');
      const controls = page.locator('[data-touch-controls]');
      await expect(controls.getByRole('button', { name: '顺转' })).toBeVisible();
      await expect(controls.getByRole('button', { name: '逆转' })).toBeVisible();
      await expect(controls.getByRole('button', { name: '硬降' })).toBeVisible();
      await expect(controls.getByRole('button', { name: '暂停' })).toBeVisible();
      const initialColumn = await page.evaluate(() => window.__TETRIS_TEST__?.snapshot().active?.column);
      const surface = page.locator('[data-touch-surface]');
      await surface.dispatchEvent('pointerdown', { clientX: 220 });
      await surface.dispatchEvent('pointerup', { clientX: 124 });
      expect(await page.evaluate(() => window.__TETRIS_TEST__?.snapshot().active?.column))
        .toBe((initialColumn ?? 0) - 4);
      await controls.getByRole('button', { name: '暂停' }).click();
      await expect(page.locator('[data-status]')).toHaveText('已暂停');
    });

    test('WebGL context loss pauses the game without advancing state', async ({ page }) => {
      await page.goto('/');
      await page.locator('[data-game-canvas]').dispatchEvent('webglcontextlost');
      expect(await page.evaluate(() => window.__TETRIS_TEST__?.snapshot().phase)).toBe('paused');
      await expect(page.locator('[data-status]')).toHaveText('已暂停');
    });

    test('desktop layout matches the approved full-screen composition', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop-chromium');
      await page.addInitScript(() => {
        Math.random = () => 0.5;
      });
      await page.goto('/');
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-status]')).toHaveText('已暂停');
      await expect(page.locator('.game-shell')).toHaveScreenshot('desktop-game-shell.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
      });
    });

Write tests/e2e/performance.spec.ts:

    import { expect, test } from '@playwright/test';

    test('render loop has no sustained long-frame regression', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop-chromium');
      await page.goto('/');
      const result = await page.evaluate(async () => {
        const durations: number[] = [];
        await new Promise<void>((resolve) => {
          let previous = performance.now();
          function sample(now: number): void {
            durations.push(now - previous);
            previous = now;
            if (durations.length >= 240) resolve();
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
        durations.sort((a, b) => a - b);
        return {
          p95: durations[Math.floor(durations.length * 0.95)] ?? 999,
          longFrames: durations.filter((duration) => duration > 50).length,
        };
      });
      expect(result.longFrames).toBeLessThanOrEqual(2);
      expect(result.p95).toBeLessThan(25);
    });

- [ ] **Step 3: Run browser tests and capture the approved snapshot**

Run:

    npx playwright test tests/e2e/game.spec.ts --project=desktop-chromium --update-snapshots
    npm run test:e2e

Expected: desktop snapshot is created; all desktop and mobile browser tests pass.

- [ ] **Step 4: Document setup, controls, and target-device performance acceptance**

Replace README.md with:

    # 天工局：3D 螺旋俄罗斯方块

    浏览器中的 48 × 30 圆柱俄罗斯方块。圆柱持续旋转，底部生成可消除的螺旋基础层，补齐完整圆环即可触发赛博东方消除效果。

    ## 开发

        npm install
        npm run dev

    ## 操作

    - ← / →：沿圆周移动
    - ↑：顺时针旋转
    - ↓：逆时针旋转
    - Space：硬降
    - Esc：暂停或继续

    手机端使用横向滑动，以及底部的顺转、逆转、硬降和暂停按钮。

    ## 验证

        npm test
        npm run typecheck
        npm run build
        npm run test:e2e

    ## 目标设备性能

    在 16 英寸 M4 Pro MacBook Pro 上使用最新版 Chrome 或 Safari 全屏运行：

    1. 保持默认 48 × 30 网格与 Retina 像素比。
    2. 连续游戏 30 秒，确认常规画面跟随 120Hz ProMotion。
    3. 触发四圈“龙脉升腾”，确认效果期间不持续低于 90 FPS。
    4. 确认输入、重力和计时在帧率波动时不加速。

- [ ] **Step 5: Run the complete verification suite**

Run:

    npm test
    npm run typecheck
    npm run build
    npm run test:e2e
    git diff --check

Expected: all unit and browser tests pass, type checking and build exit 0, and git diff reports no whitespace errors.

- [ ] **Step 6: Perform target-device visual and performance QA**

Run:

    npm run dev -- --host 127.0.0.1

On the user's 16-inch M4 Pro MacBook Pro:

1. Open the printed local URL in Chrome and Safari.
2. Enter full screen and verify the cylinder occupies roughly 450 × 890 CSS px with both HUD columns visible.
3. In DevTools, call window.__TETRIS_TEST__.playEffect([10]), then [10, 11], [10, 11, 12], and [10, 11, 12, 13]; record each effect and verify sword, rune, and dragon treatments are visually distinct.
4. Use the browser performance panel for a 30-second capture; confirm normal play follows 120Hz and the four-ring effect does not remain below 90 FPS.
5. Resize to 390 × 844, verify there is no horizontal scrolling, and verify all four touch controls remain at least 44 CSS px.

Expected: every item in the design specification acceptance checklist is observed on the target device.

- [ ] **Step 7: Commit documentation and browser verification**

Run:

    git add playwright.config.ts tests/e2e README.md
    git commit -m "test: verify browser gameplay and performance"
