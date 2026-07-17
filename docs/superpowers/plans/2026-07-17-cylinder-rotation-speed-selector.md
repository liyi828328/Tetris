# Cylinder Rotation Speed Selector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a persistent three-level cylinder rotation speed selector whose first-visit default is slow, with slow/moderate/fast applying 0.4/0.7/1.0 multipliers to the current visual rotation curve.

**Architecture:** Keep the game engine's existing height-sensitive `angularSpeed` unchanged. A focused top-level speed-preset module defines the shared type, validation, default, and multipliers; storage and runtime own the preference, while `SceneRenderer` receives a numeric multiplier for each frame. The HUD exposes an accessible native radio group and the existing responsive shell accommodates it without changing the four gameplay controls.

**Tech Stack:** TypeScript 5.8, Three.js, DOM APIs, localStorage, Vitest/jsdom, Playwright, Vite, CSS

**Design:** `docs/superpowers/specs/2026-07-17-cylinder-rotation-speed-selector-design.md`

---

## File map

- Create `src/rotation-speed.ts`: canonical preset type, ordered values, default, validation, and multiplier lookup.
- Create `src/rotation-speed.test.ts`: exact preset mapping and validation contract.
- Modify `src/storage.ts`: persist and normalize `rotationSpeed` with backward-compatible slow fallback.
- Modify `src/storage.test.ts`: cover old, valid, invalid, and round-trip storage values.
- Modify `src/app.ts`: render the labeled slow/moderate/fast native radio group.
- Modify `src/app.test.ts`: verify semantics, order, values, and the static slow default.
- Modify `src/styles.css`: style the radio group as a compact segmented selector on desktop and mobile.
- Modify `src/styles.test.ts`: lock in selector focus, checked-state, and responsive layout rules.
- Modify `src/render/scene.ts`: multiply only the playing-phase cylinder angle increment.
- Modify `src/render/scene.test.ts`: prove multiplier math and unchanged paused/game-over behavior.
- Modify `src/runtime.ts`: load, apply, save, and dispose the speed preference wiring.
- Modify `src/runtime.test.ts`: verify initial selection, immediate frame application, persistence, restart survival, and cleanup.
- Modify `tests/e2e/game.spec.ts`: verify real-browser accessibility, persistence, and mobile layout.
- Update `tests/e2e/game.spec.ts-snapshots/desktop-game-shell-desktop-chromium-darwin.png`: approved shell appearance with the new selector.
- Update `tests/e2e/game.spec.ts-snapshots/desktop-game-canvas-desktop-chromium-darwin.png` only if the deterministic paused canvas changes because the slower pre-pause rotation produces a new angle.
- Modify `README.md`: document the three ratios, slow default, and saved preference.

### Task 1: Define the rotation-speed preset model

**Files:**
- Create: `src/rotation-speed.test.ts`
- Create: `src/rotation-speed.ts`

- [ ] **Step 1: Write the failing preset tests**

Create `src/rotation-speed.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ROTATION_SPEED,
  isRotationSpeedPreset,
  ROTATION_SPEED_PRESETS,
  rotationSpeedMultiplier,
} from './rotation-speed';

describe('rotation speed presets', () => {
  it('keeps the displayed order and defaults to slow', () => {
    expect(ROTATION_SPEED_PRESETS).toEqual(['slow', 'moderate', 'fast']);
    expect(DEFAULT_ROTATION_SPEED).toBe('slow');
  });

  it.each([
    ['slow', 0.4],
    ['moderate', 0.7],
    ['fast', 1],
  ] as const)('maps %s to a %f multiplier', (preset, multiplier) => {
    expect(rotationSpeedMultiplier(preset)).toBe(multiplier);
  });

  it('accepts only the three exact stored values', () => {
    for (const preset of ROTATION_SPEED_PRESETS) {
      expect(isRotationSpeedPreset(preset)).toBe(true);
    }
    for (const value of ['', 'medium', 'slow ', 1, null, undefined, {}]) {
      expect(isRotationSpeedPreset(value)).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
npm test -- src/rotation-speed.test.ts
```

Expected: FAIL because `./rotation-speed` does not exist.

- [ ] **Step 3: Implement the minimal preset module**

Create `src/rotation-speed.ts`:

```ts
export const ROTATION_SPEED_PRESETS = [
  'slow',
  'moderate',
  'fast',
] as const;

export type RotationSpeedPreset = typeof ROTATION_SPEED_PRESETS[number];

export const DEFAULT_ROTATION_SPEED: RotationSpeedPreset = 'slow';

const MULTIPLIER_BY_PRESET: Readonly<Record<RotationSpeedPreset, number>> = {
  slow: 0.4,
  moderate: 0.7,
  fast: 1,
};

export function isRotationSpeedPreset(
  value: unknown,
): value is RotationSpeedPreset {
  return typeof value === 'string' &&
    Object.hasOwn(MULTIPLIER_BY_PRESET, value);
}

export function rotationSpeedMultiplier(
  preset: RotationSpeedPreset,
): number {
  return MULTIPLIER_BY_PRESET[preset];
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```bash
npm test -- src/rotation-speed.test.ts
```

Expected: PASS, 5 tests including the three parameterized multiplier cases.

- [ ] **Step 5: Commit the preset model**

```bash
git add src/rotation-speed.ts src/rotation-speed.test.ts
git commit -m "feat: define cylinder rotation speed presets"
```

### Task 2: Persist the selected speed safely

**Files:**
- Modify: `src/storage.test.ts:1-164`
- Modify: `src/storage.ts:1-67`

- [ ] **Step 1: Extend storage tests with the new field**

Import the preset list in `src/storage.test.ts`:

```ts
import { ROTATION_SPEED_PRESETS } from './rotation-speed';
```

Update every complete stored-state literal in the file to include
`rotationSpeed: 'slow'` unless that case explicitly supplies another valid
value. In particular, the default object asserted for missing state, invalid
shapes, malformed JSON, read failures, invalid writes, and default-localStorage
failures becomes:

```ts
{
  highScore: 0,
  reducedMotion: false,
  rotationSpeed: 'slow',
}
```

Change the first valid normalization assertion to prove a valid value loads:

```ts
expect(load(
  '{"highScore":42.9,"reducedMotion":true,"rotationSpeed":"fast"}',
)).toEqual({
  highScore: 42,
  reducedMotion: true,
  rotationSpeed: 'fast',
});
```

Add this assertion to the same test to prove invalid speed falls back
independently while the other fields survive:

```ts
expect(load(
  '{"highScore":7,"reducedMotion":true,"rotationSpeed":"turbo"}',
)).toEqual({
  highScore: 7,
  reducedMotion: true,
  rotationSpeed: 'slow',
});
```

In the exact write/round-trip test, use this input and exact output:

```ts
const state = {
  highScore: 42.9,
  reducedMotion: true,
  rotationSpeed: 'moderate',
  ignored: 'field',
} as StoredState & { ignored: string };

// After saveStoredState(state, storage):
expect(JSON.parse(writtenValue!)).toEqual({
  highScore: 42,
  reducedMotion: true,
  rotationSpeed: 'moderate',
});
expect(loadStoredState(storage)).toEqual({
  highScore: 42,
  reducedMotion: true,
  rotationSpeed: 'moderate',
});
```

Add a dedicated round-trip test under `describe('saveStoredState')`:

```ts
it.each(ROTATION_SPEED_PRESETS)(
  'round-trips the %s rotation speed preset',
  (rotationSpeed) => {
    let written: string | null = null;
    const storage = {
      getItem: () => written,
      setItem: (_key: string, value: string) => {
        written = value;
      },
    };

    saveStoredState({
      highScore: 12,
      reducedMotion: false,
      rotationSpeed,
    }, storage);

    expect(loadStoredState(storage).rotationSpeed).toBe(rotationSpeed);
  },
);
```

Add `rotationSpeed: 'slow'` to all remaining `saveStoredState` calls so they
satisfy the new complete state contract.

- [ ] **Step 2: Run the storage test and verify RED**

Run:

```bash
npm test -- src/storage.test.ts
```

Expected: FAIL because loaded and written objects do not yet contain
`rotationSpeed`, and valid stored presets are not preserved.

- [ ] **Step 3: Extend storage normalization**

At the top of `src/storage.ts`, import the preset contract:

```ts
import {
  DEFAULT_ROTATION_SPEED,
  isRotationSpeedPreset,
  type RotationSpeedPreset,
} from './rotation-speed';
```

Replace the stored interface and default factory with:

```ts
export interface StoredState {
  highScore: number;
  reducedMotion: boolean;
  rotationSpeed: RotationSpeedPreset;
}

function defaults(): StoredState {
  return {
    highScore: 0,
    reducedMotion: false,
    rotationSpeed: DEFAULT_ROTATION_SPEED,
  };
}
```

Add the normalized field to the existing object returned by `normalize`:

```ts
return {
  highScore: normalizedHighScore(record.highScore),
  reducedMotion: record.reducedMotion === true,
  rotationSpeed: isRotationSpeedPreset(record.rotationSpeed)
    ? record.rotationSpeed
    : DEFAULT_ROTATION_SPEED,
};
```

Do not change the existing exception boundaries or storage key.

- [ ] **Step 4: Run storage and preset tests and verify GREEN**

Run:

```bash
npm test -- src/storage.test.ts src/rotation-speed.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit persistence**

```bash
git add src/storage.ts src/storage.test.ts
git commit -m "feat: persist cylinder rotation speed"
```

### Task 3: Render and style the accessible three-segment selector

**Files:**
- Modify: `src/app.test.ts:56-88`
- Modify: `src/app.ts:41-48`
- Modify: `src/styles.test.ts:7-33`
- Modify: `src/styles.css:35-256`
- Modify: `tests/e2e/game.spec.ts:183-242`

- [ ] **Step 1: Write the failing shell contract**

Add this test to `src/app.test.ts`:

```ts
it('renders an accessible rotation speed group defaulted to slow', () => {
  const root = createAppShell(document);
  const group = root.querySelector<HTMLFieldSetElement>(
    '[data-rotation-speed-control]',
  );
  const inputs = [...group!.querySelectorAll<HTMLInputElement>(
    'input[data-rotation-speed]',
  )];

  expect(group).toBeInstanceOf(HTMLFieldSetElement);
  expect(group?.querySelector('legend')?.textContent?.trim()).toBe('转速');
  expect(inputs.map((input) => ({
    checked: input.checked,
    label: input.closest('label')?.textContent?.trim(),
    name: input.name,
    type: input.type,
    value: input.value,
  }))).toEqual([
    {
      checked: true,
      label: '慢',
      name: 'rotation-speed',
      type: 'radio',
      value: 'slow',
    },
    {
      checked: false,
      label: '适中',
      name: 'rotation-speed',
      type: 'radio',
      value: 'moderate',
    },
    {
      checked: false,
      label: '快速',
      name: 'rotation-speed',
      type: 'radio',
      value: 'fast',
    },
  ]);
});
```

In the mobile portrait test in `tests/e2e/game.spec.ts`, after locating the
touch controls, add:

```ts
await expect(page.locator('[data-rotation-speed-control]')).toBeVisible();
await expect(page.getByRole('radio', { name: '慢', exact: true }))
  .toBeChecked();
```

In the short-landscape test, add:

```ts
await expect(page.locator('[data-rotation-speed-control]')).toBeVisible();
```

The existing `expectNoHorizontalOverflow` and HUD bounding-box assertions will
then cover the new control in both mobile layouts.

- [ ] **Step 2: Run the shell test and verify RED**

Run:

```bash
npm test -- src/app.test.ts
npm run test:e2e -- --grep "mobile portrait|short landscape"
```

Expected: both commands FAIL because `[data-rotation-speed-control]` is absent.

- [ ] **Step 3: Add the native radio group to the right HUD**

Insert this block in `src/app.ts` after the next-piece element and before the
reduced-motion label:

```html
<fieldset class="rotation-speed-control" data-rotation-speed-control>
  <legend>转速</legend>
  <div class="rotation-speed-options">
    <label>
      <input
        type="radio"
        name="rotation-speed"
        value="slow"
        data-rotation-speed
        checked
      >
      <span>慢</span>
    </label>
    <label>
      <input
        type="radio"
        name="rotation-speed"
        value="moderate"
        data-rotation-speed
      >
      <span>适中</span>
    </label>
    <label>
      <input
        type="radio"
        name="rotation-speed"
        value="fast"
        data-rotation-speed
      >
      <span>快速</span>
    </label>
  </div>
</fieldset>
```

- [ ] **Step 4: Run the shell test and verify GREEN**

Run:

```bash
npm test -- src/app.test.ts
```

Expected: PASS.

- [ ] **Step 5: Write the failing CSS contract**

Add these tests inside the existing `describe` in `src/styles.test.ts`:

```ts
it('styles the speed radios as a visible keyboard-focusable segment group', () => {
  expect(styles).toContain('.rotation-speed-options {');
  expect(styles).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
  expect(styles).toContain(
    '.rotation-speed-options input:checked + span {',
  );
  expect(styles).toContain(
    '.rotation-speed-options input:focus-visible + span {',
  );
});

it('keeps the speed group across the right HUD on responsive layouts', () => {
  const responsiveStart = styles.indexOf('@media (max-width: 820px),');
  const reducedMotionStart = styles.indexOf(
    '@media (prefers-reduced-motion: reduce)',
  );
  const responsive = styles.slice(responsiveStart, reducedMotionStart);

  expect(responsive).toContain(
    '.hud--right .rotation-speed-control {\n    grid-column: 1 / -1;',
  );
});
```

- [ ] **Step 6: Run the CSS test and verify RED**

Run:

```bash
npm test -- src/styles.test.ts
```

Expected: FAIL because the segmented selector rules are absent.

- [ ] **Step 7: Add the selector styles**

Extend the existing HUD heading selector from:

```css
.hud dt,
.hud h2 {
```

to:

```css
.hud dt,
.hud h2,
.rotation-speed-control legend {
```

Insert these rules after `.next-piece`:

```css
.rotation-speed-control {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.rotation-speed-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.rotation-speed-options label {
  position: relative;
  min-width: 0;
  cursor: pointer;
}

.rotation-speed-options input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.rotation-speed-options span {
  display: grid;
  min-height: 44px;
  padding: 0 8px;
  place-items: center;
  border: 1px solid #315a57;
  color: #839d98;
  font-size: 0.75rem;
}

.rotation-speed-options label + label span {
  border-left: 0;
}

.rotation-speed-options input:checked + span {
  border-color: #d7af5b;
  background: #18312f;
  color: #edf7f4;
}

.rotation-speed-options input:focus-visible {
  outline: none;
}

.rotation-speed-options input:focus-visible + span {
  outline: 2px solid #64e7cf;
  outline-offset: 2px;
}

.rotation-speed-options label:hover span {
  color: #edf7f4;
}
```

Inside the existing responsive media query, after `.hud--right`, add:

```css
.hud--right .rotation-speed-control {
  grid-column: 1 / -1;
}
```

- [ ] **Step 8: Run shell and style tests and verify GREEN**

Run:

```bash
npm test -- src/app.test.ts src/styles.test.ts
npm run test:e2e -- --grep "mobile portrait|short landscape"
```

Expected: PASS with no mobile horizontal overflow or HUD clipping.

- [ ] **Step 9: Commit the UI**

```bash
git add src/app.ts src/app.test.ts src/styles.css src/styles.test.ts tests/e2e/game.spec.ts
git commit -m "feat: add cylinder speed selector UI"
```

### Task 4: Apply the multiplier only to visual cylinder rotation

**Files:**
- Modify: `src/render/scene.test.ts:488-526`
- Modify: `src/render/scene.ts:281-288`

- [ ] **Step 1: Change the scene test to require multiplier math**

Rename the existing rotation test to
`'scales rotation only while playing and updates both instance meshes'`.
Change its playing call and expected angle to:

```ts
sceneRenderer.update(playing, 2, 0.4);
expect(sceneRenderer.cylinderRoot.rotation.y).toBeCloseTo(
  initialRotation + 0.6,
  12,
);
```

Pass explicit multipliers to the paused and game-over calls, and keep the
expected angle unchanged:

```ts
sceneRenderer.update(snapshot('paused', 10), 3, 1);
expect(boardMesh!.count).toBe(0);
expect(pieceMesh!.count).toBe(0);
sceneRenderer.update(snapshot('gameOver', 10), 3, 0.7);
expect(sceneRenderer.cylinderRoot.rotation.y).toBeCloseTo(
  initialRotation + 0.6,
  12,
);
```

- [ ] **Step 2: Run the focused scene test and verify RED**

Run:

```bash
npm test -- src/render/scene.test.ts
```

Expected: FAIL because the third argument is ignored and the playing increment
is still `1.5` radians.

- [ ] **Step 3: Add the explicit multiplier parameter**

Replace the scene update signature and playing increment in
`src/render/scene.ts` with:

```ts
update(
  snapshot: GameSnapshot,
  deltaSeconds: number,
  rotationSpeedMultiplier: number,
): void {
  this.board.update(snapshot.rows);
  this.piece.update(snapshot.active);

  if (snapshot.phase === 'playing') {
    this.cylinderRoot.rotation.y +=
      snapshot.angularSpeed * rotationSpeedMultiplier * deltaSeconds;
  }
}
```

- [ ] **Step 4: Run the scene test and verify GREEN**

Run:

```bash
npm test -- src/render/scene.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit the renderer change**

```bash
git add src/render/scene.ts src/render/scene.test.ts
git commit -m "feat: scale visual cylinder rotation"
```

### Task 5: Wire the preference through the runtime

**Files:**
- Modify: `src/runtime.test.ts:1-1180`
- Modify: `src/runtime.ts:1-458`
- Modify: `tests/e2e/game.spec.ts:106-183`

- [ ] **Step 1: Update runtime test fixtures to the new stored-state contract**

Add this type import to `src/runtime.test.ts`:

```ts
import type { RotationSpeedPreset } from './rotation-speed';
```

Type the hoisted stored double and initialize it with the slow default:

```ts
stored: {
  highScore: 0,
  reducedMotion: false,
  rotationSpeed: 'slow',
} as {
  highScore: number;
  reducedMotion: boolean;
  rotationSpeed: RotationSpeedPreset;
},
```

In both `beforeEach` blocks, reset with:

```ts
doubles.stored = {
  highScore: 0,
  reducedMotion: false,
  rotationSpeed: 'slow',
};
```

Add `rotationSpeed: 'slow'` to every other `doubles.stored` assignment and to
every expected `doubles.save` state, except where the new behavior test below
uses `fast` or `moderate`.

Update the two existing scene-call assertions to include the default
multiplier:

```ts
expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0, 0.4);
expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0.1, 0.4);
```

Add these selectors to the existing missing-runtime-element table:

```ts
'[data-rotation-speed][value="slow"]',
'[data-rotation-speed][value="moderate"]',
'[data-rotation-speed][value="fast"]',
```

- [ ] **Step 2: Add the failing runtime behavior test**

Add this test in `describe('GameRuntime fixed-step loop')` near the existing
reduced-motion preference test:

```ts
it('loads, applies, persists, and retains the selected rotation speed', () => {
  doubles.stored = {
    highScore: 9,
    reducedMotion: false,
    rotationSpeed: 'fast',
  };
  const runtime = startGame(document)!;
  const scene = doubles.scenes[0]!;
  const engine = doubles.engines[0]!;
  const fast = document.querySelector<HTMLInputElement>(
    '[data-rotation-speed][value="fast"]',
  )!;
  const moderate = document.querySelector<HTMLInputElement>(
    '[data-rotation-speed][value="moderate"]',
  )!;

  expect(fast.checked).toBe(true);
  runNextFrame(0);
  expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0, 1);

  moderate.checked = true;
  moderate.dispatchEvent(new Event('change'));
  expect(doubles.save).toHaveBeenCalledOnce();
  expect(doubles.save).toHaveBeenLastCalledWith({
    highScore: 9,
    reducedMotion: false,
    rotationSpeed: 'moderate',
  }, doubles.load.mock.calls[0]?.[0]);

  doubles.save.mockClear();
  engine.state.score = 10;
  scene.update.mockClear();
  runNextFrame(FIXED_STEP_MS);
  expect(scene.update).toHaveBeenLastCalledWith(
    engine.state,
    FIXED_STEP_MS / 1000,
    0.7,
  );
  expect(doubles.save).toHaveBeenCalledOnce();
  expect(doubles.save).toHaveBeenLastCalledWith({
    highScore: 10,
    reducedMotion: false,
    rotationSpeed: 'moderate',
  }, doubles.load.mock.calls[0]?.[0]);

  doubles.save.mockClear();
  const reducedMotion = document.querySelector<HTMLInputElement>(
    '[data-reduced-motion]',
  )!;
  reducedMotion.checked = true;
  reducedMotion.dispatchEvent(new Event('change'));
  expect(doubles.save).toHaveBeenCalledOnce();
  expect(doubles.save).toHaveBeenLastCalledWith({
    highScore: 10,
    reducedMotion: true,
    rotationSpeed: 'moderate',
  }, doubles.load.mock.calls[0]?.[0]);
  doubles.save.mockClear();

  now = FIXED_STEP_MS;
  runtime.restart();
  const restartedEngine = doubles.engines[1]!;
  scene.update.mockClear();
  runNextFrame(FIXED_STEP_MS * 2);
  expect(moderate.checked).toBe(true);
  expect(scene.update).toHaveBeenLastCalledWith(
    restartedEngine.state,
    FIXED_STEP_MS / 1000,
    0.7,
  );

  runtime.dispose();
  moderate.checked = false;
  fast.checked = true;
  fast.dispatchEvent(new Event('change'));
  expect(doubles.save).not.toHaveBeenCalled();
});
```

Insert this desktop test in `tests/e2e/game.spec.ts` after the existing
keyboard-controls test:

```ts
test('@desktop rotation speed defaults slow, remains keyboard-safe, and persists', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  const slow = page.getByRole('radio', { name: '慢', exact: true });
  const moderate = page.getByRole('radio', { name: '适中', exact: true });
  const fast = page.getByRole('radio', { name: '快速', exact: true });
  await expect(page.locator('[data-rotation-speed-control]')).toBeVisible();
  await expect(slow).toBeChecked();
  await expect(moderate).not.toBeChecked();
  await expect(fast).not.toBeChecked();

  const column = (await snapshot(page)).active?.column;
  await slow.focus();
  await page.keyboard.press('ArrowRight');
  await expect(moderate).toBeChecked();
  await expect.poll(async () => (await snapshot(page)).active?.column)
    .toBe(column);

  await fast.check();
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('tiangong-cylindrical-tetris');
    return raw === null ? null : JSON.parse(raw).rotationSpeed;
  })).toBe('fast');

  await openGame(page);
  await expect(fast).toBeChecked();
});
```

- [ ] **Step 3: Run the runtime test and verify RED**

Run:

```bash
npm test -- src/runtime.test.ts
npm run test:e2e -- --grep "rotation speed"
```

Expected: FAIL because the saved selection is not loaded, scene updates have no
third argument, and radio changes are not persisted across navigation.

- [ ] **Step 4: Add runtime imports, state, and event handling**

Add these imports to `src/runtime.ts`:

```ts
import {
  isRotationSpeedPreset,
  ROTATION_SPEED_PRESETS,
  rotationSpeedMultiplier,
  type RotationSpeedPreset,
} from './rotation-speed';
```

Add these class fields beside the existing preference fields:

```ts
private readonly rotationSpeedInputs: readonly HTMLInputElement[];
private rotationSpeed: RotationSpeedPreset;
```

Add this event handler beside `onReducedMotionChange`:

```ts
private readonly onRotationSpeedChange = (event: Event): void => {
  const input = event.currentTarget as HTMLInputElement | null;
  if (
    input === null ||
    !input.checked ||
    !isRotationSpeedPreset(input.value)
  ) {
    return;
  }

  this.rotationSpeed = input.value;
  this.persistStoredState();
};
```

- [ ] **Step 5: Initialize and subscribe the three required inputs**

In the constructor, after resolving `[data-reduced-motion]`, resolve all three
inputs in canonical order:

```ts
this.rotationSpeedInputs = ROTATION_SPEED_PRESETS.map((preset) =>
  required<HTMLInputElement>(
    root,
    `[data-rotation-speed][value="${preset}"]`,
  )
);
```

After `const stored = loadStoredState(this.storage)`, initialize the preference
and checked state:

```ts
this.rotationSpeed = stored.rotationSpeed;
for (const input of this.rotationSpeedInputs) {
  input.checked = input.value === this.rotationSpeed;
}
```

Where the existing restart and reduced-motion listeners are installed, add:

```ts
for (const input of this.rotationSpeedInputs) {
  input.addEventListener('change', this.onRotationSpeedChange);
}
```

Add the matching loop to both constructor rollback and `dispose`:

```ts
for (const input of this.rotationSpeedInputs) {
  input.removeEventListener('change', this.onRotationSpeedChange);
}
```

- [ ] **Step 6: Centralize complete preference saves**

Add this private method before `replaceEffects`:

```ts
private persistStoredState(): void {
  saveStoredState(
    {
      highScore: this.highScore,
      reducedMotion: this.reducedMotion,
      rotationSpeed: this.rotationSpeed,
    },
    this.storage,
  );
}
```

Replace each of the three existing inline `saveStoredState(...)` calls—the
reduced-motion handler, lost-context high-score path, and active-frame
high-score path—with:

```ts
this.persistStoredState();
```

- [ ] **Step 7: Pass the current multiplier on every active scene update**

Replace the scene update call in the animation loop with:

```ts
this.scene.update(
  snapshot,
  deltaSeconds,
  rotationSpeedMultiplier(this.rotationSpeed),
);
```

- [ ] **Step 8: Run focused runtime tests and verify GREEN**

Run:

```bash
npm test -- src/runtime.test.ts src/storage.test.ts src/render/scene.test.ts
npm run test:e2e -- --grep "rotation speed"
```

Expected: PASS.

- [ ] **Step 9: Run the full unit suite and typecheck**

Run:

```bash
npm test
npm run typecheck
```

Expected: both commands exit 0 with no failed tests or TypeScript errors.

- [ ] **Step 10: Commit runtime wiring**

```bash
git add src/runtime.ts src/runtime.test.ts tests/e2e/game.spec.ts
git commit -m "feat: apply selected cylinder rotation speed"
```

### Task 6: Verify browser behavior, responsive layout, and documentation

**Files:**
- Update: `tests/e2e/game.spec.ts-snapshots/desktop-game-shell-desktop-chromium-darwin.png`
- Update only if produced by Playwright: `tests/e2e/game.spec.ts-snapshots/desktop-game-canvas-desktop-chromium-darwin.png`
- Modify: `README.md:17-30`

- [ ] **Step 1: Re-run the selector and responsive browser coverage**

Run:

```bash
npm run test:e2e -- --grep "rotation speed|mobile portrait|short landscape"
```

Expected: PASS. Any layout failure is fixed in `src/styles.css`, not by
weakening the viewport checks.

- [ ] **Step 2: Update the approved visual snapshot**

Run on the existing macOS Chromium snapshot platform:

```bash
npm run test:e2e -- --grep "approved full-screen composition" --update-snapshots
```

Expected: PASS and update the shell screenshot. Keep a canvas snapshot change
only if Playwright actually produces one due to the new slow default; do not
modify binary snapshots by hand.

- [ ] **Step 3: Visually inspect the generated shell snapshot**

Open
`tests/e2e/game.spec.ts-snapshots/desktop-game-shell-desktop-chromium-darwin.png`
and verify all of the following before continuing:

- “转速” and all three labels are readable.
- “慢” is visibly selected.
- The selector does not collide with “下一枚” or “降低动态效果”.
- The left HUD, cylinder, and right HUD remain balanced and uncropped.

If the canvas snapshot changed, compare it with the prior committed image and
confirm the only meaningful difference is the deterministic cylinder angle.

- [ ] **Step 4: Update README behavior documentation**

Replace the current preference sentence under “操作” with:

```md
界面提供圆柱转速“慢 / 适中 / 快速”三档，首次访问默认慢档；三档分别使用当前
动态转速的 40%、70% 和 100%，快速档即原有速度。转速选择、最高分与“降低动态
效果”偏好都会保存在浏览器本地存储中。
```

- [ ] **Step 5: Run all verification commands from a clean build state**

Run:

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
git diff --check
```

Expected:

- Vitest reports zero failed tests.
- TypeScript exits 0 with no diagnostics.
- Vite completes a production build.
- Both Playwright projects report zero failures, including updated snapshots.
- `git diff --check` prints nothing and exits 0.

- [ ] **Step 6: Review the final diff against the design**

Run:

```bash
git status --short
git diff --stat
git diff -- src/rotation-speed.ts src/storage.ts src/app.ts src/styles.css src/render/scene.ts src/runtime.ts README.md tests/e2e/game.spec.ts
```

Confirm the diff contains all of these and nothing outside the approved scope:

- slow/moderate/fast map to 0.4/0.7/1.0;
- old or invalid saved speed defaults to slow;
- selection is native-radio accessible, immediate, and persistent;
- engine difficulty and `GameSnapshot.angularSpeed` are unchanged;
- restart retains the current runtime preference;
- mobile bottom controls remain exactly four buttons.

- [ ] **Step 7: Commit visual baselines and documentation**

```bash
git add README.md tests/e2e/game.spec.ts-snapshots
git commit -m "docs: document cylinder speed selector"
```

Before committing, verify `git status --short` contains no unrelated user
changes. If neither screenshot changed, stage and commit only `README.md`.
