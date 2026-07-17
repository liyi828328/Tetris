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
import type { RotationSpeedPreset } from './rotation-speed';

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
  recoverContext: ReturnType<typeof vi.fn>;
  rendererRestore: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  setCameraShake: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

interface EffectsDouble {
  reducedMotion: boolean;
  group: object;
  onShake: (x: number, y: number) => void;
  dispose: ReturnType<typeof vi.fn>;
  play: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

interface ControllerDouble {
  dispose: ReturnType<typeof vi.fn>;
}

const capability = vi.hoisted(() => ({
  supported: true,
}));

const doubles = vi.hoisted(() => ({
  effects: [] as EffectsDouble[],
  engines: [] as EngineDouble[],
  keyboards: [] as ControllerDouble[],
  scenes: [] as SceneDouble[],
  touches: [] as ControllerDouble[],
  failStage: null as null | 'scene' | 'effects' | 'keyboard' | 'touch',
  failRendererRestore: false,
  stored: {
    highScore: 0,
    reducedMotion: false,
    rotationSpeed: 'slow',
  } as {
    highScore: number;
    reducedMotion: boolean;
    rotationSpeed: RotationSpeedPreset;
  },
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
    private restorationSucceeded: boolean | undefined;
    private restorationTerminal = false;
    private readonly onRendererContextRestored = (): void => {
      if (this.restorationTerminal) {
        return;
      }
      try {
        this.rendererRestore();
        this.restorationSucceeded = true;
      } catch {
        this.restorationSucceeded = false;
        this.restorationTerminal = true;
      }
    };
    readonly cylinderRoot = {
      add: vi.fn(),
      remove: vi.fn(),
    };
    readonly dispose = vi.fn(() => {
      this.canvas.removeEventListener(
        'webglcontextrestored',
        this.onRendererContextRestored,
      );
    });
    readonly render = vi.fn();
    readonly rendererRestore = vi.fn(() => {
      if (doubles.failRendererRestore) {
        throw new Error('renderer restoration failed');
      }
    });
    readonly resize = vi.fn();
    readonly setCameraShake = vi.fn();
    readonly update = vi.fn();
    readonly recoverContext = vi.fn(() => {
      if (this.restorationTerminal) {
        this.restorationSucceeded = undefined;
        return false;
      }
      const restored = this.restorationSucceeded === true;
      this.restorationSucceeded = undefined;
      if (!restored) {
        this.restorationTerminal = true;
        return false;
      }
      try {
        this.resize();
        return true;
      } catch {
        this.restorationTerminal = true;
        return false;
      }
    });

    constructor(private readonly canvas: HTMLCanvasElement) {
      if (doubles.failStage === 'scene') {
        throw new Error('scene construction failed');
      }
      canvas.addEventListener(
        'webglcontextrestored',
        this.onRendererContextRestored,
      );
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

    constructor(
      readonly reducedMotion = false,
      readonly onShake: (x: number, y: number) => void = () => {},
    ) {
      if (doubles.failStage === 'effects') {
        throw new Error('effects construction failed');
      }
      doubles.effects.push(this);
    }
  },
}));

vi.mock('./input/keyboard', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./input/keyboard')>();

  return {
    ...actual,
    KeyboardController: class {
      private readonly delegate: InstanceType<
        typeof actual.KeyboardController
      >;
      readonly dispose = vi.fn(() => this.delegate.dispose());

      constructor(target: Window, dispatch: (action: GameAction) => void) {
        if (doubles.failStage === 'keyboard') {
          throw new Error('keyboard construction failed');
        }
        this.delegate = new actual.KeyboardController(target, dispatch);
        doubles.keyboards.push(this);
      }
    },
  };
});

vi.mock('./input/touch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./input/touch')>();

  return {
    ...actual,
    TouchController: class {
      private readonly delegate: InstanceType<typeof actual.TouchController>;
      readonly dispose = vi.fn(() => this.delegate.dispose());

      constructor(
        surface: HTMLElement,
        controls: HTMLElement,
        dispatch: (action: GameAction) => void,
      ) {
        if (doubles.failStage === 'touch') {
          throw new Error('touch construction failed');
        }
        this.delegate = new actual.TouchController(
          surface,
          controls,
          dispatch,
        );
        doubles.touches.push(this);
      }
    },
  };
});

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
    doubles.keyboards.length = 0;
    doubles.scenes.length = 0;
    doubles.touches.length = 0;
    doubles.failStage = null;
    doubles.failRendererRestore = false;
    doubles.stored = {
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    };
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
    doubles.stored = {
      highScore: 41,
      reducedMotion: true,
      rotationSpeed: 'slow',
    };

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

  it('routes effect camera shake through the scene renderer', () => {
    const runtime = startGame(document);

    doubles.effects[0]!.onShake(0.04, -0.03);

    expect(doubles.scenes[0]!.setCameraShake).toHaveBeenCalledWith(
      0.04,
      -0.03,
    );
    runtime!.dispose();
  });

  it('validates the complete HUD before allocating GPU resources', () => {
    const root = createAppShell(document);
    root.querySelector('[data-score]')!.remove();

    expect(() => new GameRuntime(root)).toThrow(
      'Missing HUD element: [data-score]',
    );
    expect(doubles.scenes).toHaveLength(0);
    expect(doubles.effects).toHaveLength(0);
    expect(window.__TETRIS_TEST__).toBeUndefined();
  });

  it.each([
    { stage: 'scene', scenes: 0, effects: 0, keyboards: 0 },
    { stage: 'effects', scenes: 1, effects: 0, keyboards: 0 },
    { stage: 'keyboard', scenes: 1, effects: 1, keyboards: 0 },
    { stage: 'touch', scenes: 1, effects: 1, keyboards: 1 },
  ] as const)(
    'rolls back acquired resources when $stage construction fails',
    ({ stage, scenes, effects, keyboards }) => {
      doubles.failStage = stage;

      const runtime = startGame(document);
      const root = document.querySelector<HTMLElement>('#app')!;

      expect(runtime).toBeNull();
      expect(root.dataset.webglError).toBe('true');
      expect(root.querySelector('[data-status]')?.textContent).toBe(
        'WebGL 初始化失败，请重新加载页面后重试。',
      );
      expect(doubles.scenes).toHaveLength(scenes);
      expect(doubles.effects).toHaveLength(effects);
      expect(doubles.keyboards).toHaveLength(keyboards);
      expect(doubles.touches).toHaveLength(0);
      if (scenes === 1) {
        expect(doubles.scenes[0]?.dispose).toHaveBeenCalledOnce();
      }
      if (effects === 1) {
        expect(doubles.effects[0]?.dispose).toHaveBeenCalledOnce();
      }
      if (keyboards === 1) {
        expect(doubles.keyboards[0]?.dispose).toHaveBeenCalledOnce();
      }
      if (effects === 1) {
        const remove = doubles.scenes[0]!.cylinderRoot.remove;
        expect(remove).toHaveBeenCalledWith(
          doubles.effects[0]?.group,
        );
        expect(remove.mock.invocationCallOrder[0]).toBeLessThan(
          doubles.effects[0]!.dispose.mock.invocationCallOrder[0]!,
        );
        expect(
          doubles.effects[0]!.dispose.mock.invocationCallOrder[0],
        ).toBeLessThan(
          doubles.scenes[0]!.dispose.mock.invocationCallOrder[0]!,
        );
      }
      expect(window.__TETRIS_TEST__).toBeUndefined();
      expect(requestAnimationFrame).not.toHaveBeenCalled();

      doubles.engines[0]?.dispatch.mockClear();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      root.querySelector<HTMLButtonElement>(
        '[data-action="togglePause"]',
      )!.click();
      expect(doubles.engines[0]?.dispatch).not.toHaveBeenCalled();
    },
  );

  it('disposes a fully constructed runtime when animation startup fails', () => {
    requestAnimationFrame.mockImplementationOnce(() => {
      throw new Error('RAF unavailable');
    });

    const runtime = startGame(document);
    const root = document.querySelector<HTMLElement>('#app')!;

    expect(runtime).toBeNull();
    expect(root.dataset.webglError).toBe('true');
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      'WebGL 初始化失败，请重新加载页面后重试。',
    );
    expect(doubles.scenes[0]?.cylinderRoot.remove).toHaveBeenCalledWith(
      doubles.effects[0]?.group,
    );
    expect(doubles.effects[0]?.dispose).toHaveBeenCalledOnce();
    expect(doubles.scenes[0]?.dispose).toHaveBeenCalledOnce();
    expect(doubles.keyboards[0]?.dispose).toHaveBeenCalledOnce();
    expect(doubles.touches[0]?.dispose).toHaveBeenCalledOnce();
    expect(
      doubles.scenes[0]!.cylinderRoot.remove.mock.invocationCallOrder[0],
    ).toBeLessThan(
      doubles.effects[0]!.dispose.mock.invocationCallOrder[0]!,
    );
    expect(
      doubles.effects[0]!.dispose.mock.invocationCallOrder[0],
    ).toBeLessThan(
      doubles.scenes[0]!.dispose.mock.invocationCallOrder[0]!,
    );
    expect(window.__TETRIS_TEST__).toBeUndefined();
    expect(frames).toHaveLength(0);
  });
});

describe('GameRuntime fixed-step loop', () => {
  beforeEach(() => {
    capability.supported = true;
    doubles.effects.length = 0;
    doubles.engines.length = 0;
    doubles.keyboards.length = 0;
    doubles.scenes.length = 0;
    doubles.touches.length = 0;
    doubles.failStage = null;
    doubles.failRendererRestore = false;
    doubles.stored = {
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    };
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

  it('matches ideal fixed-step counts across 5,000 frames at 144 Hz', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    let previousSteps = 0;

    for (let frame = 1; frame <= 5_000; frame += 1) {
      runNextFrame((frame * 1_000) / 144);
      const steps = engine.update.mock.calls.length;
      expect(steps - previousSteps, `frame ${frame}`).toBeLessThanOrEqual(1);
      previousSteps = steps;
    }

    expect(engine.update).toHaveBeenCalledTimes(2_083);
    runtime.dispose();
  });

  it('matches ideal counts with deterministic jitter around 120 Hz', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    let timestamp = 0;
    let previousSteps = 0;

    for (let frame = 1; frame <= 4_000; frame += 1) {
      timestamp += FIXED_STEP_MS / 2 + (frame % 2 === 0 ? 0.25 : -0.25);
      runNextFrame(timestamp);
      const steps = engine.update.mock.calls.length;
      expect(steps - previousSteps, `frame ${frame}`).toBeLessThanOrEqual(1);
      previousSteps = steps;
    }

    expect(engine.update).toHaveBeenCalledTimes(2_000);
    runtime.dispose();
  });

  it('ignores an out-of-order timestamp after forward progress without a burst', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;

    runNextFrame(FIXED_STEP_MS);
    runNextFrame(FIXED_STEP_MS * 2);
    const stepsBeforeRegression = engine.update.mock.calls.length;
    runNextFrame(FIXED_STEP_MS);
    expect(engine.update).toHaveBeenCalledTimes(stepsBeforeRegression);
    runNextFrame(FIXED_STEP_MS * 3);

    expect(engine.update).toHaveBeenCalledTimes(3);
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
    expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0, 0.4);
    expect(effects.update).toHaveBeenLastCalledWith(0);

    runNextFrame(250);
    expect(engine.update).toHaveBeenCalledTimes(6);
    expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0.1, 0.4);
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
    doubles.stored = {
      highScore: 4,
      reducedMotion: false,
      rotationSpeed: 'slow',
    };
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
      rotationSpeed: 'slow',
    }, doubles.load.mock.calls[0]?.[0]);

    runNextFrame(0);
    expect(doubles.save).toHaveBeenCalledOnce();
    engine.state.score = 11;
    runNextFrame(0);
    expect(doubles.save).toHaveBeenCalledTimes(2);
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 11,
      reducedMotion: false,
      rotationSpeed: 'slow',
    }, doubles.load.mock.calls[0]?.[0]);

    runtime.dispose();
  });

  it('routes input and restarts with fresh state, effects, and timing', () => {
    doubles.stored = {
      highScore: 9,
      reducedMotion: true,
      rotationSpeed: 'slow',
    };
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

  it('loads, applies, persists, retains, and disposes rotation speed preferences', () => {
    doubles.stored = {
      highScore: 9,
      reducedMotion: false,
      rotationSpeed: 'fast',
    };
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const fast = document.querySelector<HTMLInputElement>(
      '[data-rotation-speed][value="fast"]',
    )!;
    const moderate = document.querySelector<HTMLInputElement>(
      '[data-rotation-speed][value="moderate"]',
    )!;
    const reducedMotion = document.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;

    expect(fast.checked).toBe(true);
    runNextFrame(0);
    expect(scene.update).toHaveBeenLastCalledWith(engine.state, 0, 1);

    moderate.checked = true;
    moderate.dispatchEvent(new Event('change'));
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 9,
      reducedMotion: false,
      rotationSpeed: 'moderate',
    }, doubles.load.mock.calls[0]?.[0]);

    doubles.save.mockClear();
    engine.state.score = 10;
    runNextFrame(FIXED_STEP_MS);
    expect(scene.update).toHaveBeenLastCalledWith(
      engine.state,
      FIXED_STEP_MS / 1_000,
      0.7,
    );
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 10,
      reducedMotion: false,
      rotationSpeed: 'moderate',
    }, doubles.load.mock.calls[0]?.[0]);

    doubles.save.mockClear();
    reducedMotion.checked = true;
    reducedMotion.dispatchEvent(new Event('change'));
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 10,
      reducedMotion: true,
      rotationSpeed: 'moderate',
    }, doubles.load.mock.calls[0]?.[0]);
    doubles.save.mockClear();

    now = FIXED_STEP_MS;
    runtime.restart();
    const restartedEngine = doubles.engines[1]!;
    runNextFrame(FIXED_STEP_MS * 2);
    expect(moderate.checked).toBe(true);
    expect(scene.update).toHaveBeenLastCalledWith(
      restartedEngine.state,
      FIXED_STEP_MS / 1_000,
      0.7,
    );

    runtime.dispose();
    fast.checked = true;
    fast.dispatchEvent(new Event('change'));
    expect(doubles.save).not.toHaveBeenCalled();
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
      rotationSpeed: 'slow',
    }, doubles.load.mock.calls[0]?.[0]);

    hook.playEffect([3, 4]);
    expect(firstEffects.play).not.toHaveBeenCalled();
    expect(secondEffects.play).toHaveBeenCalledWith([3, 4]);

    runtime.dispose();
  });

  it('locks play and skips GPU paths until a lost context is restored', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const effects = doubles.effects[0]!;
    const root = document.querySelector<HTMLElement>('#app')!;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;

    const lost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(root.dataset.webglContext).toBe('lost');
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      'WebGL 上下文已丢失，游戏已暂停，正在等待恢复。',
    );
    expect(engine.dispatch).toHaveBeenCalledOnce();
    expect(engine.state.phase).toBe('paused');

    runtime.dispatch('togglePause');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.querySelector<HTMLButtonElement>(
      '[data-action="togglePause"]',
    )!.click();
    expect(engine.dispatch).toHaveBeenCalledOnce();
    expect(engine.state.phase).toBe('paused');

    window.dispatchEvent(new Event('resize'));
    window.__TETRIS_TEST__?.playEffect([3]);
    expect(scene.resize).not.toHaveBeenCalled();
    expect(effects.play).not.toHaveBeenCalled();

    engine.state.score = 12;
    runNextFrame(FIXED_STEP_MS);
    runNextFrame(FIXED_STEP_MS * 2);
    expect(scene.update).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
    expect(effects.update).not.toHaveBeenCalled();
    expect(doubles.save).toHaveBeenCalledOnce();
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      'WebGL 上下文已丢失，游戏已暂停，正在等待恢复。',
    );

    now = 10_000;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(scene.resize).toHaveBeenCalledOnce();
    expect(root.dataset.webglContext).toBeUndefined();
    expect(engine.state.phase).toBe('paused');

    runtime.dispatch('togglePause');
    expect(engine.dispatch).toHaveBeenCalledTimes(2);
    expect(engine.state.phase).toBe('playing');
    runNextFrame(now);
    expect(engine.update).not.toHaveBeenCalled();
    runNextFrame(now + FIXED_STEP_MS);
    expect(engine.update).toHaveBeenCalledOnce();

    runtime.dispose();
  });

  it('contains context-restore failure and preserves a locked paused game', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const effects = doubles.effects[0]!;
    const root = document.querySelector<HTMLElement>('#app')!;
    const canvas = root.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    engine.state.score = 73;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    scene.resize.mockImplementationOnce(() => {
      throw new Error('restore failed');
    });

    expect(() => {
      canvas.dispatchEvent(new Event('webglcontextrestored'));
    }).not.toThrow();

    expect(root.dataset.webglContext).toBe('restore-failed');
    expect(root.dataset.webglError).toBe('true');
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      'WebGL 恢复失败，请重新加载页面后重试。',
    );
    expect(window.__TETRIS_TEST__?.snapshot()).toMatchObject({
      score: 73,
      phase: 'paused',
    });
    engine.dispatch.mockClear();
    runtime.dispatch('togglePause');
    expect(engine.dispatch).not.toHaveBeenCalled();

    const repeatedLost = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(repeatedLost);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    runNextFrame(FIXED_STEP_MS);
    expect(repeatedLost.defaultPrevented).toBe(true);
    expect(scene.rendererRestore).toHaveBeenCalledOnce();
    expect(scene.recoverContext).toHaveBeenCalledOnce();
    expect(scene.resize).toHaveBeenCalledOnce();
    expect(scene.update).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
    expect(effects.update).not.toHaveBeenCalled();
    expect(root.dataset.webglContext).toBe('restore-failed');
    expect(root.dataset.webglError).toBe('true');
    expect(engine.state.phase).toBe('paused');

    runtime.dispose();
  });

  it('keeps the GPU locked when renderer restoration fails before resize', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;
    const scene = doubles.scenes[0]!;
    const effects = doubles.effects[0]!;
    const root = document.querySelector<HTMLElement>('#app')!;
    const canvas = root.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    doubles.failRendererRestore = true;

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    runtime.dispatch('togglePause');
    runNextFrame(FIXED_STEP_MS);

    expect(scene.recoverContext).toHaveBeenCalledOnce();
    expect(scene.resize).not.toHaveBeenCalled();
    expect(root.dataset.webglContext).toBe('restore-failed');
    expect(root.dataset.webglError).toBe('true');
    expect(root.querySelector('[data-status]')?.textContent).toBe(
      'WebGL 恢复失败，请重新加载页面后重试。',
    );
    expect(engine.state.phase).toBe('paused');
    expect(engine.dispatch).toHaveBeenCalledOnce();
    expect(scene.update).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
    expect(effects.update).not.toHaveBeenCalled();

    runtime.dispose();
  });

  it('defers lost-context effect replacement and applies only the final preference after recovery', () => {
    const runtime = startGame(document)!;
    const scene = doubles.scenes[0]!;
    const firstEffects = doubles.effects[0]!;
    const root = document.querySelector<HTMLElement>('#app')!;
    const canvas = root.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    const input = root.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));

    for (const checked of [true, false, true]) {
      input.checked = checked;
      input.dispatchEvent(new Event('change'));
    }

    expect(doubles.effects).toHaveLength(1);
    expect(firstEffects.dispose).not.toHaveBeenCalled();
    expect(scene.cylinderRoot.remove).not.toHaveBeenCalled();
    expect(doubles.save).toHaveBeenCalledTimes(3);
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 0,
      reducedMotion: true,
      rotationSpeed: 'slow',
    }, doubles.load.mock.calls[0]?.[0]);

    canvas.dispatchEvent(new Event('webglcontextrestored'));

    expect(doubles.effects).toHaveLength(2);
    expect(firstEffects.dispose).toHaveBeenCalledOnce();
    expect(doubles.effects[1]?.reducedMotion).toBe(true);
    expect(scene.cylinderRoot.remove).toHaveBeenCalledOnce();
    expect(scene.cylinderRoot.add).toHaveBeenCalledTimes(2);
    runtime.dispose();
  });

  it('never replaces deferred effects when context recovery fails', () => {
    const runtime = startGame(document)!;
    const scene = doubles.scenes[0]!;
    const firstEffects = doubles.effects[0]!;
    const root = document.querySelector<HTMLElement>('#app')!;
    const canvas = root.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    )!;
    const input = root.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    )!;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    doubles.failRendererRestore = true;

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    input.checked = false;
    input.dispatchEvent(new Event('change'));

    expect(doubles.effects).toHaveLength(1);
    expect(firstEffects.dispose).not.toHaveBeenCalled();
    expect(scene.cylinderRoot.remove).not.toHaveBeenCalled();
    expect(scene.cylinderRoot.add).toHaveBeenCalledOnce();
    expect(doubles.save).toHaveBeenCalledTimes(2);
    expect(doubles.save).toHaveBeenLastCalledWith({
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    }, doubles.load.mock.calls[0]?.[0]);
    runtime.dispose();
  });

  it('pauses once on blur without toggling paused, ended, or visibility-paused games', () => {
    const runtime = startGame(document)!;
    const engine = doubles.engines[0]!;

    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).toHaveBeenCalledOnce();
    expect(engine.state.phase).toBe('paused');

    engine.state.phase = 'gameOver';
    window.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).toHaveBeenCalledOnce();

    engine.state.phase = 'playing';
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).toHaveBeenCalledTimes(2);
    expect(engine.state.phase).toBe('paused');

    runtime.dispose();
    engine.dispatch.mockClear();
    window.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).not.toHaveBeenCalled();
  });

  it('listens for blur on the root owner window only', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const ownerDocument = iframe.contentDocument!;
    const ownerWindow = iframe.contentWindow!;
    ownerDocument.body.innerHTML = '<div id="app"></div>';
    const runtime = new GameRuntime(createAppShell(ownerDocument));
    const engine = doubles.engines[0]!;

    window.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).not.toHaveBeenCalled();

    ownerWindow.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).toHaveBeenCalledOnce();
    expect(engine.state.phase).toBe('paused');

    engine.state.phase = 'playing';
    runtime.dispose();
    ownerWindow.dispatchEvent(new Event('blur'));
    expect(engine.dispatch).toHaveBeenCalledOnce();
    iframe.remove();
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
    expect(scene.cylinderRoot.remove).toHaveBeenCalledOnce();
    expect(scene.cylinderRoot.remove).toHaveBeenCalledWith(effects.group);
    expect(
      scene.cylinderRoot.remove.mock.invocationCallOrder[0],
    ).toBeLessThan(effects.dispose.mock.invocationCallOrder[0]!);
    expect(effects.dispose.mock.invocationCallOrder[0]).toBeLessThan(
      scene.dispose.mock.invocationCallOrder[0]!,
    );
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

  it('restores the previous test hook when the older runtime is still live', () => {
    const firstRoot = createAppShell(document);
    firstRoot.id = 'first-app';
    const secondMount = document.createElement('div');
    secondMount.id = 'app';
    document.body.append(secondMount);
    const secondRoot = createAppShell(document);
    const firstRuntime = new GameRuntime(firstRoot);
    const firstHook = window.__TETRIS_TEST__;
    const secondRuntime = new GameRuntime(secondRoot);

    secondRuntime.dispose();

    expect(window.__TETRIS_TEST__).toBe(firstHook);
    firstRuntime.dispose();
    expect(window.__TETRIS_TEST__).toBeUndefined();
  });

  it('keeps same-named rotation speed radios independent across runtimes', () => {
    const firstRoot = createAppShell(document);
    firstRoot.id = 'first-app';
    const secondMount = document.createElement('div');
    secondMount.id = 'app';
    document.body.append(secondMount);
    const secondRoot = createAppShell(document);
    const firstRuntime = new GameRuntime(firstRoot);
    const secondRuntime = new GameRuntime(secondRoot);
    const firstModerate = firstRoot.querySelector<HTMLInputElement>(
      '[data-rotation-speed][value="moderate"]',
    )!;
    const secondFast = secondRoot.querySelector<HTMLInputElement>(
      '[data-rotation-speed][value="fast"]',
    )!;

    firstModerate.checked = true;
    firstModerate.dispatchEvent(new Event('change'));
    secondFast.checked = true;
    secondFast.dispatchEvent(new Event('change'));
    const checked = {
      firstModerate: firstModerate.checked,
      secondFast: secondFast.checked,
    };

    secondRuntime.dispose();
    firstRuntime.dispose();
    expect(firstModerate.name).toBe('rotation-speed');
    expect(secondFast.name).toBe('rotation-speed');
    expect(checked).toEqual({
      firstModerate: true,
      secondFast: true,
    });
  });

  it('reports every missing required runtime element before composing', () => {
    for (const selector of [
      '[data-game-canvas]',
      '[data-touch-surface]',
      '[data-touch-controls]',
      '[data-reduced-motion]',
      '[data-rotation-speed][value="slow"]',
      '[data-rotation-speed][value="moderate"]',
      '[data-rotation-speed][value="fast"]',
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
