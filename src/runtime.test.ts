import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createAppShell } from './app';
import { FIXED_STEP_MS } from './game/constants';
import type { GameAction, GameEvent, GameSnapshot } from './game/types';

interface EngineDouble {
  state: GameSnapshot;
  events: GameEvent[];
  dispatch: ReturnType<typeof vi.fn>;
  drainEvents: ReturnType<typeof vi.fn>;
  snapshot: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

interface SceneDouble {
  cylinderRoot: {
    add: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  dispose: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

interface EffectsDouble {
  reducedMotion: boolean;
  group: object;
  dispose: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

const capability = vi.hoisted(() => ({
  supported: true,
}));

const doubles = vi.hoisted(() => ({
  effects: [] as EffectsDouble[],
  engines: [] as EngineDouble[],
  scenes: [] as SceneDouble[],
  stored: { highScore: 0, reducedMotion: false },
  load: vi.fn(),
  save: vi.fn(),
}));

vi.mock('./capabilities', () => ({
  supportsWebGL2: vi.fn(() => capability.supported),
}));

vi.mock('./game/engine', () => ({
  GameEngine: class implements EngineDouble {
    state: GameSnapshot = {
      rows: [],
      active: null,
      next: 'T',
      score: 0,
      level: 1,
      combo: 0,
      totalCleared: 0,
      angularSpeed: 0.5,
      phase: 'playing',
    };
    events: GameEvent[] = [];
    readonly update = vi.fn();
    readonly dispatch = vi.fn((action: GameAction) => {
      if (action !== 'togglePause') return;
      if (this.state.phase === 'playing') this.state.phase = 'paused';
      else if (this.state.phase === 'paused') this.state.phase = 'playing';
    });
    readonly drainEvents = vi.fn(() => this.events.splice(0));
    readonly snapshot = vi.fn(() => this.state);

    constructor() {
      doubles.engines.push(this);
    }
  },
}));

vi.mock('./render/scene', () => ({
  SceneRenderer: class implements SceneDouble {
    readonly cylinderRoot = {
      add: vi.fn(),
      remove: vi.fn(),
    };
    readonly dispose = vi.fn();
    readonly render = vi.fn();
    readonly resize = vi.fn();
    readonly update = vi.fn();

    constructor() {
      doubles.scenes.push(this);
    }
  },
}));

vi.mock('./render/effects', () => ({
  EffectsManager: class implements EffectsDouble {
    readonly group = {};
    readonly dispose = vi.fn();
    readonly play = vi.fn();
    readonly update = vi.fn();

    constructor(readonly reducedMotion = false) {
      doubles.effects.push(this);
    }
  },
}));

vi.mock('./storage', () => ({
  loadStoredState: doubles.load,
  saveStoredState: doubles.save,
}));

import { GameRuntime, startGame } from './runtime';

let nextFrameId = 1;
let now = 0;
let frames: Map<number, FrameRequestCallback>;
let requestAnimationFrame: ReturnType<typeof vi.fn>;
let cancelAnimationFrame: ReturnType<typeof vi.fn>;

function runNextFrame(time: number): FrameRequestCallback {
  const next = [...frames.entries()][0];
  if (!next) throw new Error('Expected a pending animation frame');
  const [id, callback] = next;
  frames.delete(id);
  callback(time);
  return callback;
}

describe('startGame', () => {
  beforeEach(() => {
    capability.supported = true;
    doubles.effects.length = 0;
    doubles.engines.length = 0;
    doubles.scenes.length = 0;
    doubles.stored = { highScore: 0, reducedMotion: false };
    doubles.load.mockReset().mockImplementation(() => ({ ...doubles.stored }));
    doubles.save.mockReset();
    document.body.innerHTML = '<div id="app"></div>';
    delete window.__TETRIS_TEST__;
    frames = new Map();
    nextFrameId = 1;
    now = 0;
    requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrameId;
      nextFrameId += 1;
      frames.set(id, callback);
      return id;
    });
    cancelAnimationFrame = vi.fn((id: number) => {
      frames.delete(id);
    });
    Object.defineProperties(window, {
      requestAnimationFrame: {
        configurable: true,
        value: requestAnimationFrame,
      },
      cancelAnimationFrame: {
        configurable: true,
        value: cancelAnimationFrame,
      },
    });
    vi.spyOn(window.performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.__TETRIS_TEST__;
  });

  it('renders an exact fallback without starting a runtime when WebGL2 is unavailable', () => {
    capability.supported = false;
    const runtime = startGame(document);
    const root = document.querySelector<HTMLElement>('#app')!;

    expect(runtime).toBeNull();
    expect(root.dataset.webglError).toBe('true');
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      '当前浏览器不支持 WebGL2，请使用最新版 Safari、Chrome 或 Edge。',
    );
    expect(root.querySelector('[data-game-canvas]')).not.toBeNull();
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect(doubles.engines).toHaveLength(0);
    expect(doubles.scenes).toHaveLength(0);
    expect(doubles.effects).toHaveLength(0);
  });

  it('composes the runtime and starts exactly one animation-frame chain', () => {
    doubles.stored = { highScore: 41, reducedMotion: true };

    const runtime = startGame(document);
    const reducedMotion = document.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;

    expect(runtime).toBeInstanceOf(GameRuntime);
    expect(doubles.engines).toHaveLength(1);
    expect(doubles.scenes).toHaveLength(1);
    expect(doubles.effects).toHaveLength(1);
    expect(doubles.effects[0]?.reducedMotion).toBe(true);
    expect(reducedMotion.checked).toBe(true);
    expect(doubles.load).toHaveBeenCalledOnce();
    expect(doubles.load).toHaveBeenCalledWith(expect.objectContaining({
      getItem: expect.any(Function),
      setItem: expect.any(Function),
    }));
    expect(doubles.scenes[0]?.cylinderRoot.add).toHaveBeenCalledOnce();
    expect(doubles.scenes[0]?.cylinderRoot.add).toHaveBeenCalledWith(
      doubles.effects[0]?.group,
    );
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(frames).toHaveLength(1);

    runtime!.start();
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(frames).toHaveLength(1);

    runtime!.dispose();
  });
});

describe('GameRuntime fixed-step loop', () => {
  beforeEach(() => {
    capability.supported = true;
    doubles.effects.length = 0;
    doubles.engines.length = 0;
    doubles.scenes.length = 0;
    doubles.stored = { highScore: 0, reducedMotion: false };
    doubles.load.mockReset().mockImplementation(() => ({ ...doubles.stored }));
    doubles.save.mockReset();
    document.body.innerHTML = '<div id="app"></div>';
    delete window.__TETRIS_TEST__;
    frames = new Map();
    nextFrameId = 1;
    now = 0;
    requestAnimationFrame = vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrameId;
      nextFrameId += 1;
      frames.set(id, callback);
      return id;
    });
    cancelAnimationFrame = vi.fn((id: number) => {
      frames.delete(id);
    });
    Object.defineProperties(window, {
      requestAnimationFrame: {
        configurable: true,
        value: requestAnimationFrame,
      },
      cancelAnimationFrame: {
        configurable: true,
        value: cancelAnimationFrame,
      },
    });
    vi.spyOn(window.performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.__TETRIS_TEST__;
  });

  it.each([
    {
      refreshRate: 60,
      timestamps: [FIXED_STEP_MS, FIXED_STEP_MS * 2, FIXED_STEP_MS * 3],
    },
    {
      refreshRate: 120,
      timestamps: [
        FIXED_STEP_MS / 2,
        FIXED_STEP_MS,
        FIXED_STEP_MS * 1.5,
        FIXED_STEP_MS * 2,
        FIXED_STEP_MS * 2.5,
        FIXED_STEP_MS * 3,
      ],
    },
  ])(
    'runs three 60 Hz logic steps across equal time at $refreshRate Hz',
    ({ timestamps }) => {
      const runtime = startGame(document)!;
      const engine = doubles.engines[0]!;

      for (const timestamp of timestamps) {
        runNextFrame(timestamp);
        expect(frames).toHaveLength(1);
      }

      expect(engine.update).toHaveBeenCalledTimes(3);
      expect(engine.update).toHaveBeenNthCalledWith(1, FIXED_STEP_MS);
      expect(engine.update).toHaveBeenNthCalledWith(2, FIXED_STEP_MS);
      expect(engine.update).toHaveBeenNthCalledWith(3, FIXED_STEP_MS);
      expect(requestAnimationFrame).toHaveBeenCalledTimes(
        timestamps.length + 1,
      );

      runtime.dispose();
    },
  );

  it('hits every nominal 60 Hz boundary during a long-running RAF timeline', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;

    for (let frame = 1; frame <= 240; frame += 1) {
      runNextFrame(FIXED_STEP_MS * frame);
      expect(engine.update, `frame ${frame}`).toHaveBeenCalledTimes(frame);
    }

    runtime.dispose();
  });

  it('clamps long frames, preserves remainder, and renders nonnegative deltas', () => {
    now = 50;
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const effects = doubles.effects[0]!;

    runNextFrame(40);
    expect(engine.update).not.toHaveBeenCalled();
    expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0);
    expect(effects.update).toHaveBeenLastCalledWith(0);

    runNextFrame(250);
    expect(engine.update).toHaveBeenCalledTimes(6);
    expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0.1);
    expect(effects.update).toHaveBeenLastCalledWith(0.1);

    runNextFrame(250 + FIXED_STEP_MS / 2);
    expect(engine.update).toHaveBeenCalledTimes(6);
    runNextFrame(250 + FIXED_STEP_MS);
    expect(engine.update).toHaveBeenCalledTimes(7);
    expect(engine.update).toHaveBeenLastCalledWith(FIXED_STEP_MS);
    expect(scene.render).toHaveBeenCalledTimes(4);
    expect(document.querySelector('[data-status]')?.textContent).toBe(
      '旋转中',
    );

    runtime.dispose();
  });

  it('plays ring events in order and persists each actual high-score increase once', () => {
    doubles.stored = { highScore: 4, reducedMotion: false };
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const effects = doubles.effects[0]!;
    engine.events.push(
      { type: 'pieceLocked' },
      { type: 'ringsCleared', rows: [2, 8] },
      { type: 'ringsCleared', rows: [5] },
    );
    engine.state.score = 10;

    runNextFrame(0);

    expect(effects.play.mock.calls).toEqual([[[2, 8]], [[5]]]);
    expect(doubles.save).toHaveBeenCalledOnce();
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 10,
      reducedMotion: false,
    }, doubles.load.mock.calls[0]?.[0]);

    runNextFrame(0);
    expect(doubles.save).toHaveBeenCalledOnce();
    engine.state.score = 11;
    runNextFrame(0);
    expect(doubles.save).toHaveBeenCalledTimes(2);
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 11,
      reducedMotion: false,
    }, doubles.load.mock.calls[0]?.[0]);

    runtime.dispose();
  });

  it('routes input and restarts with fresh state, effects, and timing', () => {
    doubles.stored = { highScore: 9, reducedMotion: true };
    const runtime = startGame(document)!;
    const firstEngine = doubles.engines[0]!;
    const firstEffects = doubles.effects[0]!;

    runtime.dispatch('moveLeft');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    document.querySelector<HTMLButtonElement>(
      '[data-action="rotateClockwise"]',
    )!.click();
    expect(firstEngine.dispatch.mock.calls.map(([action]) => action)).toEqual([
      'moveLeft',
      'moveRight',
      'rotateClockwise',
    ]);

    runNextFrame(FIXED_STEP_MS / 2);
    firstEngine.state.score = 77;
    firstEngine.state.phase = 'gameOver';
    now = 1_000;
    document.querySelector<HTMLButtonElement>('[data-restart]')!.click();

    const secondEngine = doubles.engines[1]!;
    const secondEffects = doubles.effects[1]!;
    expect(secondEngine).toBeDefined();
    expect(window.__TETRIS_TEST__?.snapshot()).toBe(secondEngine.state);
    expect(window.__TETRIS_TEST__?.snapshot()).toMatchObject({
      score: 0,
      phase: 'playing',
    });
    expect(firstEffects.dispose).toHaveBeenCalledOnce();
    expect(doubles.scenes[0]?.cylinderRoot.remove).toHaveBeenCalledWith(
      firstEffects.group,
    );
    expect(secondEffects.reducedMotion).toBe(true);
    expect(doubles.scenes[0]?.cylinderRoot.add).toHaveBeenLastCalledWith(
      secondEffects.group,
    );

    runNextFrame(1_000);
    expect(secondEngine.update).not.toHaveBeenCalled();
    runNextFrame(1_000 + FIXED_STEP_MS);
    expect(secondEngine.update).toHaveBeenCalledOnce();

    runtime.dispose();
  });

  it('terminally replaces effects when reduced motion changes and keeps the hook current', () => {
    const runtime = startGame(document)!;
    const scene = doubles.scenes[0]!;
    const firstEffects = doubles.effects[0]!;
    const hook = window.__TETRIS_TEST__!;
    const input = document.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;

    input.checked = true;
    input.dispatchEvent(new Event('change'));

    const secondEffects = doubles.effects[1]!;
    expect(secondEffects.reducedMotion).toBe(true);
    expect(scene.cylinderRoot.remove).toHaveBeenCalledOnce();
    expect(scene.cylinderRoot.remove).toHaveBeenCalledWith(firstEffects.group);
    expect(firstEffects.dispose).toHaveBeenCalledOnce();
    expect(scene.cylinderRoot.add.mock.calls).toEqual([
      [firstEffects.group],
      [secondEffects.group],
    ]);
    expect(doubles.save).toHaveBeenCalledOnce();
    expect(doubles.save).toHaveBeenCalledWith({
      highScore: 0,
      reducedMotion: true,
    }, doubles.load.mock.calls[0]?.[0]);

    hook.playEffect([3, 4]);
    expect(firstEffects.play).not.toHaveBeenCalled();
    expect(secondEffects.play).toHaveBeenCalledWith([3, 4]);

    runtime.dispose();
  });

  it('pauses once when hidden or context-lost and resizes on window or context restore', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(engine.dispatch).toHaveBeenCalledTimes(1);
    expect(engine.dispatch).toHaveBeenLastCalledWith('togglePause');
    expect(engine.state.phase).toBe('paused');

    engine.state.phase = 'playing';
    const lost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(engine.dispatch).toHaveBeenCalledTimes(2);
    expect(engine.state.phase).toBe('paused');

    const alreadyPaused = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(alreadyPaused);
    expect(alreadyPaused.defaultPrevented).toBe(true);
    expect(engine.dispatch).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new Event('resize'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(scene.resize).toHaveBeenCalledTimes(2);

    runtime.dispose();
  });

  it('removes all behavior, cancels one pending frame, and disposes exactly once', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const effects = doubles.effects[0]!;
    const [frameId, queuedCallback] = [...frames.entries()][0]!;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    const input = document.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    runtime.dispose();
    runtime.dispose();

    expect(cancelAnimationFrame).toHaveBeenCalledOnce();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(frameId);
    expect(frames).toHaveLength(0);
    expect(effects.dispose).toHaveBeenCalledOnce();
    expect(scene.dispose).toHaveBeenCalledOnce();
    expect(window.__TETRIS_TEST__).toBeUndefined();

    engine.dispatch.mockClear();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    document.querySelector<HTMLButtonElement>(
      '[data-action="hardDrop"]',
    )!.click();
    document.querySelector<HTMLButtonElement>('[data-restart]')!.click();
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('resize'));
    const lost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lost);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    queuedCallback(100);

    expect(engine.dispatch).not.toHaveBeenCalled();
    expect(doubles.engines).toHaveLength(1);
    expect(doubles.effects).toHaveLength(1);
    expect(doubles.save).not.toHaveBeenCalled();
    expect(scene.resize).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
    expect(effects.update).not.toHaveBeenCalled();
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(lost.defaultPrevented).toBe(false);
  });

  it('does not reschedule when disposal occurs during a running frame', () => {
    const runtime = startGame(document)!;
    doubles.scenes[0]!.render.mockImplementationOnce(() => {
      runtime.dispose();
    });

    runNextFrame(0);

    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(frames).toHaveLength(0);
    expect(doubles.effects[0]?.dispose).toHaveBeenCalledOnce();
    expect(doubles.scenes[0]?.dispose).toHaveBeenCalledOnce();
  });

  it('removes only its own test hook when a newer runtime owns the window', () => {
    const firstRoot = createAppShell(document);
    firstRoot.id = 'first-app';
    const secondMount = document.createElement('div');
    secondMount.id = 'app';
    document.body.append(secondMount);
    const secondRoot = createAppShell(document);
    const firstRuntime = new GameRuntime(firstRoot);
    const firstHook = window.__TETRIS_TEST__;
    const secondRuntime = new GameRuntime(secondRoot);
    const secondHook = window.__TETRIS_TEST__;

    expect(firstHook).not.toBe(secondHook);
    firstRuntime.dispose();
    expect(window.__TETRIS_TEST__).toBe(secondHook);
    secondRuntime.dispose();
    expect(window.__TETRIS_TEST__).toBeUndefined();
  });

  it('reports every missing required runtime element before composing', () => {
    for (const selector of [
      '[data-game-canvas]',
      '[data-touch-surface]',
      '[data-touch-controls]',
      '[data-reduced-motion]',
      '[data-restart]',
    ]) {
      document.body.innerHTML = '<div id="app"></div>';
      const root = createAppShell(document);
      const element = root.querySelector(selector)!;
      if (selector === '[data-touch-surface]') {
        element.removeAttribute('data-touch-surface');
      } else {
        element.remove();
      }
      const engineCount = doubles.engines.length;

      expect(() => new GameRuntime(root), selector).toThrow(
        `Missing runtime element: ${selector}`,
      );
      expect(doubles.engines).toHaveLength(engineCount);
    }
  });
});
