import { createAppShell } from './app';
import { supportsWebGL2 } from './capabilities';
import { FIXED_STEP_MS } from './game/constants';
import { GameEngine } from './game/engine';
import type { GameAction, GameSnapshot } from './game/types';
import { KeyboardController } from './input/keyboard';
import { TouchController } from './input/touch';
import { EffectsManager } from './render/effects';
import { SceneRenderer } from './render/scene';
import {
  isRotationSpeedPreset,
  ROTATION_SPEED_PRESETS,
  rotationSpeedMultiplier,
  type RotationSpeedPreset,
} from './rotation-speed';
import { loadStoredState, saveStoredState } from './storage';
import { HUD } from './ui/hud';

const WEBGL2_ERROR =
  '当前浏览器不支持 WebGL2，请使用最新版 Safari、Chrome 或 Edge。';
const WEBGL_CONTEXT_LOST =
  'WebGL 上下文已丢失，游戏已暂停，正在等待恢复。';
const WEBGL_RESTORE_FAILED =
  'WebGL 恢复失败，请重新加载页面后重试。';
const WEBGL_INITIALIZATION_FAILED =
  'WebGL 初始化失败，请重新加载页面后重试。';

interface TetrisTestHook {
  snapshot: () => GameSnapshot;
  playEffect: (rows: number[]) => void;
}

interface TestHookEntry {
  active: boolean;
  previous: TetrisTestHook | undefined;
}

const testHookEntries = new WeakMap<TetrisTestHook, TestHookEntry>();

declare global {
  interface Window {
    __TETRIS_TEST__?: TetrisTestHook;
  }
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing runtime element: ${selector}`);
  }
  return element;
}

export class GameRuntime {
  private readonly root: HTMLElement;
  private readonly document: Document;
  private readonly view: Window;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'>;
  private readonly canvas: HTMLCanvasElement;
  private readonly status: HTMLElement;
  private readonly scene: SceneRenderer;
  private effects: EffectsManager;
  private readonly hud: HUD;
  private readonly keyboard: KeyboardController;
  private readonly touch: TouchController;
  private readonly restartButton: HTMLButtonElement;
  private readonly reducedMotionInput: HTMLInputElement;
  private readonly rotationSpeedInputs: readonly HTMLInputElement[];
  private engine: GameEngine;
  private frame: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private accumulatorCompensation = 0;
  private highScore: number;
  private reducedMotion: boolean;
  private rotationSpeed: RotationSpeedPreset;
  private effectsReducedMotion: boolean;
  private running = false;
  private disposed = false;
  private contextState: 'active' | 'lost' | 'restore-failed' = 'active';
  private hookRegistered = false;
  private previousTestHook: TetrisTestHook | undefined;

  private readonly testHook: TetrisTestHook = {
    snapshot: () => this.engine.snapshot(),
    playEffect: (rows) => {
      if (!this.disposed && this.contextState === 'active') {
        this.effects.play(rows);
      }
    },
  };

  private readonly onRestart = (): void => {
    this.restart();
  };

  private readonly onReducedMotionChange = (): void => {
    this.reducedMotion = this.reducedMotionInput.checked;
    if (
      this.contextState === 'active' &&
      this.effectsReducedMotion !== this.reducedMotion
    ) {
      this.replaceEffects();
    }
    this.persistStoredState();
  };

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

  private readonly onResize = (): void => {
    if (this.contextState === 'active') {
      this.scene.resize();
    }
  };

  private readonly onVisibilityChange = (): void => {
    if (this.document.hidden) {
      this.pauseIfPlaying();
    }
  };

  private readonly onBlur = (): void => {
    this.pauseIfPlaying();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.contextState === 'restore-failed') {
      return;
    }
    this.contextState = 'lost';
    this.root.dataset.webglContext = 'lost';
    this.status.textContent = WEBGL_CONTEXT_LOST;
    this.scene.setCameraShake(0, 0);
    this.resetTiming();
    this.pauseIfPlaying();
  };

  private readonly onContextRestored = (): void => {
    if (this.contextState !== 'lost') {
      return;
    }
    if (!this.scene.recoverContext()) {
      this.contextState = 'restore-failed';
      this.root.dataset.webglContext = 'restore-failed';
      this.root.dataset.webglError = 'true';
      this.status.textContent = WEBGL_RESTORE_FAILED;
      this.resetTiming();
      return;
    }
    if (this.effectsReducedMotion !== this.reducedMotion) {
      this.replaceEffects();
    }
    this.contextState = 'active';
    delete this.root.dataset.webglContext;
    this.resetTiming();
    this.hud.render(this.engine.snapshot(), this.highScore);
  };

  private readonly loop = (time: number): void => {
    if (this.disposed || !this.running) {
      return;
    }
    this.frame = null;

    if (this.contextState !== 'active') {
      this.lastTime = Math.max(this.lastTime, time);
      this.accumulator = 0;
      this.accumulatorCompensation = 0;
      this.engine.drainEvents();
      const snapshot = this.engine.snapshot();
      if (snapshot.score > this.highScore) {
        this.highScore = snapshot.score;
        this.persistStoredState();
      }
      this.hud.render(snapshot, this.highScore);
      this.status.textContent = this.contextState === 'lost'
        ? WEBGL_CONTEXT_LOST
        : WEBGL_RESTORE_FAILED;
      if (!this.disposed && this.running) {
        this.frame = this.view.requestAnimationFrame(this.loop);
      }
      return;
    }

    const elapsed = Math.max(0, time - this.lastTime);
    if (time > this.lastTime) {
      this.lastTime = time;
    }
    const delta = Math.min(100, elapsed);
    const adjustedDelta = delta - this.accumulatorCompensation;
    const nextAccumulator = this.accumulator + adjustedDelta;
    this.accumulatorCompensation =
      (nextAccumulator - this.accumulator) - adjustedDelta;
    this.accumulator = nextAccumulator;

    const tolerance = Number.EPSILON * Math.max(
      1,
      this.accumulator,
      FIXED_STEP_MS,
      Math.abs(time),
      Math.abs(this.lastTime),
    ) * 8;
    const stepCount = Math.floor(
      (this.accumulator + tolerance) / FIXED_STEP_MS,
    );
    for (let step = 0; step < stepCount; step += 1) {
      this.engine.update(FIXED_STEP_MS);
    }
    this.accumulator -= stepCount * FIXED_STEP_MS;
    if (Math.abs(this.accumulator) <= tolerance) {
      this.accumulator = 0;
    }
    if (stepCount > 0) {
      this.accumulatorCompensation = 0;
    }

    for (const event of this.engine.drainEvents()) {
      if (event.type === 'ringsCleared') {
        this.effects.play(event.rows);
      }
    }
    const snapshot = this.engine.snapshot();
    if (snapshot.score > this.highScore) {
      this.highScore = snapshot.score;
      this.persistStoredState();
    }
    const deltaSeconds = delta / 1000;
    this.scene.update(
      snapshot,
      deltaSeconds,
      rotationSpeedMultiplier(this.rotationSpeed),
    );
    this.effects.update(deltaSeconds);
    this.hud.render(snapshot, this.highScore);
    this.scene.render();
    if (this.disposed || !this.running) {
      return;
    }
    this.frame = this.view.requestAnimationFrame(this.loop);
  };

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = required<HTMLCanvasElement>(root, '[data-game-canvas]');
    const touchSurface = required<HTMLElement>(root, '[data-touch-surface]');
    const touchControls = required<HTMLElement>(root, '[data-touch-controls]');
    this.reducedMotionInput = required<HTMLInputElement>(
      root,
      '[data-reduced-motion]',
    );
    this.rotationSpeedInputs = ROTATION_SPEED_PRESETS.map((preset) =>
      required<HTMLInputElement>(
        root,
        `[data-rotation-speed][value="${preset}"]`,
      ),
    );
    this.restartButton = required<HTMLButtonElement>(root, '[data-restart]');
    this.status = required<HTMLElement>(root, '[data-status]');

    this.document = root.ownerDocument;
    const view = this.document.defaultView;
    if (!view) {
      throw new Error('Missing runtime window');
    }
    this.view = view;
    this.hud = new HUD(root);

    this.storage = {
      getItem: (key) => this.view.localStorage.getItem(key),
      setItem: (key, value) => this.view.localStorage.setItem(key, value),
    };
    const stored = loadStoredState(this.storage);
    this.highScore = stored.highScore;
    this.reducedMotion = stored.reducedMotion;
    this.rotationSpeed = stored.rotationSpeed;
    for (const input of this.rotationSpeedInputs) {
      input.checked = input.value === this.rotationSpeed;
    }
    this.effectsReducedMotion = stored.reducedMotion;
    this.reducedMotionInput.checked = stored.reducedMotion;
    this.engine = new GameEngine();

    let scene: SceneRenderer | undefined;
    let effects: EffectsManager | undefined;
    let keyboard: KeyboardController | undefined;
    let touch: TouchController | undefined;
    let effectsAttached = false;
    try {
      scene = new SceneRenderer(this.canvas);
      const effectsScene = scene;
      effects = new EffectsManager(
        stored.reducedMotion,
        (x, y) => effectsScene.setCameraShake(x, y),
      );
      scene.cylinderRoot.add(effects.group);
      effectsAttached = true;
      keyboard = new KeyboardController(view, (action) => {
        this.dispatch(action);
      });
      touch = new TouchController(
        touchSurface,
        touchControls,
        (action) => {
          this.dispatch(action);
        },
      );
      this.scene = scene;
      this.effects = effects;
      this.keyboard = keyboard;
      this.touch = touch;
      this.restartButton.addEventListener('click', this.onRestart);
      this.reducedMotionInput.addEventListener(
        'change',
        this.onReducedMotionChange,
      );
      for (const input of this.rotationSpeedInputs) {
        input.addEventListener('change', this.onRotationSpeedChange);
      }
      this.view.addEventListener('resize', this.onResize);
      this.view.addEventListener('blur', this.onBlur);
      this.document.addEventListener(
        'visibilitychange',
        this.onVisibilityChange,
      );
      this.canvas.addEventListener('webglcontextlost', this.onContextLost);
      this.canvas.addEventListener(
        'webglcontextrestored',
        this.onContextRestored,
      );
      this.registerTestHook();
    } catch (error) {
      this.restartButton.removeEventListener('click', this.onRestart);
      this.reducedMotionInput.removeEventListener(
        'change',
        this.onReducedMotionChange,
      );
      for (const input of this.rotationSpeedInputs) {
        input.removeEventListener('change', this.onRotationSpeedChange);
      }
      this.view.removeEventListener('resize', this.onResize);
      this.view.removeEventListener('blur', this.onBlur);
      this.document.removeEventListener(
        'visibilitychange',
        this.onVisibilityChange,
      );
      this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
      this.canvas.removeEventListener(
        'webglcontextrestored',
        this.onContextRestored,
      );
      touch?.dispose();
      keyboard?.dispose();
      if (effectsAttached && effects && scene) {
        scene.cylinderRoot.remove(effects.group);
      }
      effects?.dispose();
      scene?.dispose();
      this.releaseTestHook();
      throw error;
    }
  }

  start(): void {
    if (this.disposed || this.running) {
      return;
    }
    this.running = true;
    this.lastTime = this.view.performance.now();
    this.frame = this.view.requestAnimationFrame(this.loop);
  }

  dispatch(action: GameAction): void {
    if (
      !this.disposed &&
      !(action === 'togglePause' && this.contextState !== 'active')
    ) {
      this.engine.dispatch(action);
    }
  }

  restart(): void {
    if (this.disposed || this.contextState !== 'active') {
      return;
    }
    this.engine = new GameEngine();
    this.resetTiming();
    this.replaceEffects();
  }

  private resetTiming(): void {
    this.accumulator = 0;
    this.accumulatorCompensation = 0;
    this.lastTime = this.view.performance.now();
  }

  private replaceEffects(): void {
    this.scene.cylinderRoot.remove(this.effects.group);
    this.effects.dispose();
    this.effects = new EffectsManager(
      this.reducedMotion,
      (x, y) => this.scene.setCameraShake(x, y),
    );
    this.effectsReducedMotion = this.reducedMotion;
    this.scene.cylinderRoot.add(this.effects.group);
  }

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

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.running = false;
    if (this.frame !== null) {
      this.view.cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    this.keyboard.dispose();
    this.touch.dispose();
    this.restartButton.removeEventListener('click', this.onRestart);
    this.reducedMotionInput.removeEventListener(
      'change',
      this.onReducedMotionChange,
    );
    for (const input of this.rotationSpeedInputs) {
      input.removeEventListener('change', this.onRotationSpeedChange);
    }
    this.view.removeEventListener('resize', this.onResize);
    this.view.removeEventListener('blur', this.onBlur);
    this.document.removeEventListener(
      'visibilitychange',
      this.onVisibilityChange,
    );
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    );
    this.scene.cylinderRoot.remove(this.effects.group);
    this.effects.dispose();
    this.scene.dispose();
    this.releaseTestHook();
  }

  private registerTestHook(): void {
    this.previousTestHook = this.view.__TETRIS_TEST__;
    testHookEntries.set(this.testHook, {
      active: true,
      previous: this.previousTestHook,
    });
    this.view.__TETRIS_TEST__ = this.testHook;
    this.hookRegistered = true;
  }

  private releaseTestHook(): void {
    if (!this.hookRegistered) {
      return;
    }
    this.hookRegistered = false;
    const ownEntry = testHookEntries.get(this.testHook);
    if (ownEntry) {
      ownEntry.active = false;
    }
    if (this.view.__TETRIS_TEST__ !== this.testHook) {
      return;
    }

    let previous = this.previousTestHook;
    while (previous) {
      const previousEntry = testHookEntries.get(previous);
      if (!previousEntry || previousEntry.active) {
        break;
      }
      previous = previousEntry.previous;
    }
    if (previous) {
      this.view.__TETRIS_TEST__ = previous;
    } else {
      delete this.view.__TETRIS_TEST__;
    }
  }

  private pauseIfPlaying(): void {
    if (this.engine.snapshot().phase === 'playing') {
      this.engine.dispatch('togglePause');
    }
  }
}

export function startGame(doc: Document = document): GameRuntime | null {
  const root = createAppShell(doc);
  if (!supportsWebGL2(doc)) {
    required<HTMLElement>(root, '[data-status]').textContent = WEBGL2_ERROR;
    root.dataset.webglError = 'true';
    return null;
  }

  let runtime: GameRuntime | undefined;
  try {
    runtime = new GameRuntime(root);
    runtime.start();
    return runtime;
  } catch {
    runtime?.dispose();
    required<HTMLElement>(root, '[data-status]').textContent =
      WEBGL_INITIALIZATION_FAILED;
    root.dataset.webglError = 'true';
    return null;
  }
}
