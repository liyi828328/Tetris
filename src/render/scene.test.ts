import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface RendererDouble {
  parameters: Record<string, unknown>;
  pixelRatio: number;
  toneMapping: number;
  toneMappingExposure: number;
  dispose: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  setPixelRatio: ReturnType<typeof vi.fn>;
  setSize: ReturnType<typeof vi.fn>;
}

const webgl = vi.hoisted(() => ({
  instances: [] as RendererDouble[],
  constructionListeners: [] as Array<{
    listener: EventListener;
    type: string;
  }>,
  failConstruction: false,
  failResize: false,
  failRestore: false,
}));

const sceneResources = vi.hoisted(() => ({
  failPieceConstruction: false,
  pieces: [] as Array<{
    dispose: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>();

  class WebGLRendererDouble implements RendererDouble {
    private canvas!: HTMLCanvasElement;
    private readonly listeners: Array<{
      listener: EventListener;
      type: string;
    }> = [];
    pixelRatio = 1;
    toneMapping = 0;
    toneMappingExposure = 1;
    readonly dispose = vi.fn(() => {
      for (const { listener, type } of this.listeners) {
        this.canvas.removeEventListener(type, listener, false);
      }
    });
    readonly render = vi.fn();
    readonly setSize = vi.fn(() => {
      if (webgl.failResize) {
        throw new Error('renderer resize failed');
      }
    });
    readonly setPixelRatio = vi.fn((ratio: number) => {
      this.pixelRatio = ratio;
    });

    constructor(readonly parameters: Record<string, unknown>) {
      this.canvas = parameters.canvas as HTMLCanvasElement;
      for (const type of [
        'webglcontextlost',
        'webglcontextrestored',
        'webglcontextcreationerror',
      ]) {
        const listener = vi.fn(() => {
          if (type === 'webglcontextrestored' && webgl.failRestore) {
            throw new Error('renderer restoration failed');
          }
        });
        this.canvas.addEventListener(type, listener, false);
        this.listeners.push({ listener, type });
        webgl.constructionListeners.push({ listener, type });
      }
      if (webgl.failConstruction) {
        throw new Error('renderer construction failed');
      }
      webgl.instances.push(this);
    }
  }

  return { ...actual, WebGLRenderer: WebGLRendererDouble };
});

vi.mock('./piece-renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./piece-renderer')>();

  return {
    ...actual,
    PieceRenderer: class {
      private readonly delegate: InstanceType<typeof actual.PieceRenderer>;
      readonly mesh;
      readonly dispose = vi.fn(() => this.delegate.dispose());

      constructor() {
        if (sceneResources.failPieceConstruction) {
          throw new Error('piece construction failed');
        }
        this.delegate = new actual.PieceRenderer();
        this.mesh = this.delegate.mesh;
        sceneResources.pieces.push(this);
      }

      update(...args: Parameters<InstanceType<
        typeof actual.PieceRenderer
      >['update']>): void {
        this.delegate.update(...args);
      }
    },
  };
});

import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Vector3,
  WireframeGeometry,
} from 'three';

import { COLUMNS, ROWS, SPAWN_COLUMN } from '../game/constants';
import type { Cell, GamePhase, GameSnapshot } from '../game/types';
import { BoardRenderer } from './board-renderer';
import { CELL_SIZE, CYLINDER_RADIUS } from './cylinder-math';
import { SceneRenderer } from './scene';

function fakeContext(): CanvasRenderingContext2D {
  return {
    beginPath: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

function snapshot(phase: GamePhase, angularSpeed = 0.5): GameSnapshot {
  const rows = Array.from({ length: ROWS }, () =>
    Array<Cell | null>(COLUMNS).fill(null),
  );
  return {
    rows,
    active: null,
    next: 'I',
    score: 0,
    level: 1,
    combo: 0,
    totalCleared: 0,
    angularSpeed,
    phase,
  };
}

function createCanvas(width = 800, height = 400): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  Object.defineProperties(canvas, {
    clientWidth: { configurable: true, value: width },
    clientHeight: { configurable: true, value: height },
  });
  return canvas;
}

beforeEach(() => {
  webgl.instances.length = 0;
  webgl.constructionListeners.length = 0;
  webgl.failConstruction = false;
  webgl.failResize = false;
  webgl.failRestore = false;
  sceneResources.failPieceConstruction = false;
  sceneResources.pieces.length = 0;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeContext(),
  );
  vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(3);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SceneRenderer', () => {
  it('removes renderer listeners and allocates no scene resources when construction fails', () => {
    const canvas = createCanvas();
    const getContext = vi.mocked(HTMLCanvasElement.prototype.getContext);
    const removeEventListener = vi.spyOn(canvas, 'removeEventListener');
    webgl.failConstruction = true;

    expect(() => new SceneRenderer(canvas)).toThrow(
      'renderer construction failed',
    );
    expect(getContext).not.toHaveBeenCalled();
    expect(sceneResources.pieces).toHaveLength(0);
    expect(removeEventListener).toHaveBeenCalledTimes(3);
    for (const { listener, type } of webgl.constructionListeners) {
      expect(removeEventListener).toHaveBeenCalledWith(type, listener, false);
    }
  });

  it('preserves an unrelated matching listener registered reentrantly', () => {
    const canvas = createCanvas();
    const nativeAddEventListener = canvas.addEventListener;
    const unrelatedListener = vi.fn();
    let registeredUnrelatedListener = false;
    Object.defineProperty(canvas, 'addEventListener', {
      configurable: true,
      value: function addEventListenerWithInstrumentation(
        type: string,
        listener: EventListenerOrEventListenerObject,
        options?: AddEventListenerOptions | boolean,
      ): void {
        nativeAddEventListener.call(canvas, type, listener, options);
        if (!registeredUnrelatedListener && type === 'webglcontextlost') {
          registeredUnrelatedListener = true;
          canvas.addEventListener(type, unrelatedListener, false);
        }
      },
    });
    webgl.failConstruction = true;

    expect(() => new SceneRenderer(canvas)).toThrow(
      'renderer construction failed',
    );
    canvas.dispatchEvent(new Event('webglcontextlost'));

    expect(unrelatedListener).toHaveBeenCalledOnce();
    canvas.removeEventListener('webglcontextlost', unrelatedListener, false);
  });

  it('disposes the renderer and board when piece construction fails', () => {
    const boardDispose = vi.spyOn(BoardRenderer.prototype, 'dispose');
    sceneResources.failPieceConstruction = true;

    expect(() => new SceneRenderer(createCanvas())).toThrow(
      'piece construction failed',
    );

    expect(boardDispose).toHaveBeenCalledOnce();
    expect(webgl.instances[0]?.dispose).toHaveBeenCalledOnce();
  });

  it('disposes every acquired scene resource when initial resize fails', () => {
    const boardDispose = vi.spyOn(BoardRenderer.prototype, 'dispose');
    const guideDispose = vi.spyOn(WireframeGeometry.prototype, 'dispose');
    const materialDispose = vi.spyOn(LineBasicMaterial.prototype, 'dispose');
    webgl.failResize = true;

    expect(() => new SceneRenderer(createCanvas())).toThrow(
      'renderer resize failed',
    );

    expect(boardDispose).toHaveBeenCalledOnce();
    expect(sceneResources.pieces[0]?.dispose).toHaveBeenCalledOnce();
    expect(guideDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
    expect(webgl.instances[0]?.dispose).toHaveBeenCalledOnce();
  });

  it('contains renderer restoration errors and rejects recovery before resize', () => {
    const canvas = createCanvas();
    const sceneRenderer = new SceneRenderer(canvas);
    const renderer = webgl.instances[0]!;
    const restorationListener = webgl.constructionListeners.find(
      ({ type }) => type === 'webglcontextrestored',
    )!.listener;
    const preventUnhandled = vi.fn((event: ErrorEvent): void => {
      event.preventDefault();
    });
    window.addEventListener('error', preventUnhandled);
    webgl.failRestore = true;

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    const recovered = (sceneRenderer as unknown as {
      recoverContext?: () => boolean;
    }).recoverContext?.() ?? true;
    webgl.failRestore = false;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    const recoveredAgain = sceneRenderer.recoverContext();

    window.removeEventListener('error', preventUnhandled);
    expect(recovered).toBe(false);
    expect(recoveredAgain).toBe(false);
    expect(restorationListener).toHaveBeenCalledOnce();
    expect(preventUnhandled).not.toHaveBeenCalled();
    expect(renderer.setSize).toHaveBeenCalledOnce();
    sceneRenderer.dispose();
  });

  it('recovers after the renderer and removes the restoration wrapper on dispose', () => {
    const canvas = createCanvas();
    const sceneRenderer = new SceneRenderer(canvas);
    const renderer = webgl.instances[0]!;
    const restorationListener = webgl.constructionListeners.find(
      ({ type }) => type === 'webglcontextrestored',
    )!.listener;

    canvas.dispatchEvent(new Event('webglcontextrestored'));

    expect(sceneRenderer.recoverContext()).toBe(true);
    expect(restorationListener).toHaveBeenCalledOnce();
    expect(renderer.setSize).toHaveBeenCalledTimes(2);

    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(sceneRenderer.recoverContext()).toBe(true);
    expect(restorationListener).toHaveBeenCalledTimes(2);
    expect(renderer.setSize).toHaveBeenCalledTimes(3);

    sceneRenderer.dispose();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(restorationListener).toHaveBeenCalledTimes(2);
  });

  it('composes the specified camera, atmosphere, lights, and line guide', () => {
    const canvas = createCanvas();
    const sceneRenderer = new SceneRenderer(canvas);
    const renderer = webgl.instances[0]!;

    expect(renderer.parameters).toEqual({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(2);
    expect(renderer.toneMapping).toBe(ACESFilmicToneMapping);
    expect(renderer.toneMappingExposure).toBe(1.15);

    expect(sceneRenderer.camera).toMatchObject({
      fov: 42,
      aspect: 2,
      near: 0.1,
      far: 120,
    });
    expect(sceneRenderer.camera.position).toEqual(new Vector3(0, 3, 48));
    const direction = sceneRenderer.camera.getWorldDirection(new Vector3());
    const expectedDirection = new Vector3(0, -3, -48).normalize();
    expect(direction.x).toBeCloseTo(expectedDirection.x, 12);
    expect(direction.y).toBeCloseTo(expectedDirection.y, 12);
    expect(direction.z).toBeCloseTo(expectedDirection.z, 12);
    expect(sceneRenderer.cylinderRoot.rotation.y).toBeCloseTo(
      -(SPAWN_COLUMN / COLUMNS) * Math.PI * 2,
      12,
    );

    expect(sceneRenderer.scene.background).toBeInstanceOf(Color);
    expect((sceneRenderer.scene.background as Color).getHexString()).toBe(
      new Color('#070b0e').getHexString(),
    );
    expect(sceneRenderer.scene.fog).toBeInstanceOf(FogExp2);
    expect((sceneRenderer.scene.fog as FogExp2).density).toBe(0.014);

    const ambient = sceneRenderer.scene.children.find(
      (child) => child instanceof AmbientLight,
    ) as AmbientLight;
    expect(ambient.intensity).toBe(1.8);
    expect(ambient.color.getHexString()).toBe(
      new Color('#87b9ad').getHexString(),
    );
    const key = sceneRenderer.scene.children.find(
      (child) => child instanceof DirectionalLight,
    ) as DirectionalLight;
    expect(key.intensity).toBe(3.6);
    expect(key.color.getHexString()).toBe(
      new Color('#ffd78a').getHexString(),
    );
    expect(key.position).toEqual(new Vector3(8, 18, 16));

    const guide = sceneRenderer.cylinderRoot.children.find(
      (child) => child instanceof LineSegments,
    );
    expect(guide).toBeDefined();
    const lineGuide = guide as LineSegments<
      WireframeGeometry<CylinderGeometry>,
      LineBasicMaterial
    >;
    expect(lineGuide.geometry).toBeInstanceOf(WireframeGeometry);
    expect(lineGuide.material).toBeInstanceOf(LineBasicMaterial);
    expect(lineGuide.material.color.getHexString()).toBe(
      new Color('#275f5a').getHexString(),
    );
    expect(lineGuide.material).toMatchObject({
      transparent: true,
      opacity: 0.28,
    });
    expect(lineGuide.geometry.parameters.geometry.parameters).toMatchObject({
      radiusTop: CYLINDER_RADIUS - 0.22,
      radiusBottom: CYLINDER_RADIUS - 0.22,
      height: ROWS * CELL_SIZE,
      radialSegments: COLUMNS,
      heightSegments: ROWS,
      openEnded: true,
    });
    expect(
      sceneRenderer.cylinderRoot.children.filter(
        (child) => child instanceof InstancedMesh,
      ),
    ).toHaveLength(2);
    sceneRenderer.dispose();
  });

  it('applies and resets camera shake around the base framing', () => {
    const sceneRenderer = new SceneRenderer(createCanvas());
    const shakeable = sceneRenderer as unknown as {
      setCameraShake: (x: number, y: number) => void;
    };

    shakeable.setCameraShake(0.04, -0.03);
    expect(sceneRenderer.camera.position).toEqual(
      new Vector3(0.04, 2.97, 48),
    );

    shakeable.setCameraShake(0, 0);
    expect(sceneRenderer.camera.position).toEqual(new Vector3(0, 3, 48));
    sceneRenderer.dispose();
  });

  it('resizes from client dimensions and delegates rendering', () => {
    const canvas = createCanvas(960, 540);
    const sceneRenderer = new SceneRenderer(canvas);
    const renderer = webgl.instances[0]!;
    expect(renderer.setSize).toHaveBeenLastCalledWith(960, 540, false);
    expect(sceneRenderer.camera.aspect).toBe(960 / 540);

    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: 0 },
      clientHeight: { configurable: true, value: 0 },
    });
    const projectionUpdate = vi.spyOn(
      sceneRenderer.camera,
      'updateProjectionMatrix',
    );
    sceneRenderer.resize();

    expect(renderer.setSize).toHaveBeenLastCalledWith(1, 1, false);
    expect(sceneRenderer.camera.aspect).toBe(1);
    expect(projectionUpdate).toHaveBeenCalledOnce();

    sceneRenderer.render();
    expect(renderer.render).toHaveBeenCalledWith(
      sceneRenderer.scene,
      sceneRenderer.camera,
    );
    sceneRenderer.dispose();
  });

  it('re-samples and caps the device pixel ratio on every resize', () => {
    const devicePixelRatio = vi
      .spyOn(window, 'devicePixelRatio', 'get')
      .mockReturnValue(3);
    const sceneRenderer = new SceneRenderer(createCanvas());
    const renderer = webgl.instances[0]!;
    renderer.setPixelRatio.mockClear();

    devicePixelRatio.mockReturnValue(1.25);
    sceneRenderer.resize();
    devicePixelRatio.mockReturnValue(4);
    sceneRenderer.resize();

    expect(renderer.setPixelRatio.mock.calls).toEqual([[1.25], [2]]);
    sceneRenderer.dispose();
  });

  it('samples pixel ratio from the canvas owner window', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const ownerWindow = iframe.contentWindow!;
    const canvas = iframe.contentDocument!.createElement('canvas');
    Object.defineProperties(canvas, {
      clientWidth: { configurable: true, value: 800 },
      clientHeight: { configurable: true, value: 400 },
    });
    vi.spyOn(ownerWindow, 'devicePixelRatio', 'get').mockReturnValue(1.5);
    const sceneRenderer = new SceneRenderer(canvas);
    const renderer = webgl.instances[0]!;

    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(1.5);

    sceneRenderer.dispose();
    iframe.remove();
  });

  it('scales rotation only while playing and updates both instance meshes', () => {
    const sceneRenderer = new SceneRenderer(createCanvas());
    const initialRotation =
      -(SPAWN_COLUMN / COLUMNS) * Math.PI * 2;
    const [boardMesh, pieceMesh] = sceneRenderer.cylinderRoot.children.filter(
      (child) => child instanceof InstancedMesh,
    ) as InstancedMesh[];
    const rows = snapshot('playing').rows.map((row) => [...row]);
    rows[0]![0] = { source: 'piece', material: 'jade' };
    const playing: GameSnapshot = {
      ...snapshot('playing', 0.75),
      rows,
      active: {
        kind: 'O',
        rotation: 0,
        column: COLUMNS - 1,
        row: 10,
        material: 'gold',
      },
    };

    sceneRenderer.update(playing, 2, 0.4);
    expect(sceneRenderer.cylinderRoot.rotation.y).toBeCloseTo(
      initialRotation + 0.6,
      12,
    );
    expect(boardMesh!.count).toBe(1);
    expect(pieceMesh!.count).toBe(4);

    sceneRenderer.update(snapshot('paused', 10), 3, 1);
    expect(boardMesh!.count).toBe(0);
    expect(pieceMesh!.count).toBe(0);
    sceneRenderer.update(snapshot('gameOver', 10), 3, 0.7);
    expect(sceneRenderer.cylinderRoot.rotation.y).toBeCloseTo(
      initialRotation + 0.6,
      12,
    );
    sceneRenderer.dispose();
  });

  it('disposes the line guide and renderer only once', () => {
    const boardDispose = vi.spyOn(BoardRenderer.prototype, 'dispose');
    const sceneRenderer = new SceneRenderer(createCanvas());
    const renderer = webgl.instances[0]!;
    const guide = sceneRenderer.cylinderRoot.children.find(
      (child) => child instanceof LineSegments,
    )! as LineSegments;
    const geometryDispose = vi.spyOn(guide.geometry, 'dispose');
    const material = guide.material as LineBasicMaterial;
    const materialDispose = vi.spyOn(material, 'dispose');

    sceneRenderer.dispose();
    sceneRenderer.dispose();

    expect(boardDispose).toHaveBeenCalledOnce();
    expect(sceneResources.pieces[0]?.dispose).toHaveBeenCalledOnce();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });
});
