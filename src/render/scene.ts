import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  WireframeGeometry,
} from 'three';

import { COLUMNS, ROWS, SPAWN_COLUMN } from '../game/constants';
import type { GameSnapshot } from '../game/types';
import { BoardRenderer } from './board-renderer';
import { CELL_SIZE, CYLINDER_RADIUS } from './cylinder-math';
import { PieceRenderer } from './piece-renderer';

const WEBGL_RENDERER_CONTEXT_EVENTS = [
  'webglcontextlost',
  'webglcontextrestored',
  'webglcontextcreationerror',
] as const;
const CAMERA_X = 0;
const CAMERA_Y = 3;
const CAMERA_Z = 48;
const MAX_CAMERA_SHAKE = 0.08;

interface CapturedCanvasListener {
  listener: EventListenerOrEventListenerObject;
  options: AddEventListenerOptions | boolean | undefined;
  type: string;
}

interface ManagedRenderer {
  dispose: () => void;
  recoverContext: (resize: () => void) => boolean;
  renderer: WebGLRenderer;
}

function invokeListener(
  canvas: HTMLCanvasElement,
  listener: EventListenerOrEventListenerObject,
  event: Event,
): void {
  if (typeof listener === 'function') {
    listener.call(canvas, event);
  } else {
    listener.handleEvent(event);
  }
}

function createRenderer(canvas: HTMLCanvasElement): ManagedRenderer {
  const capturedListeners: CapturedCanvasListener[] = [];
  let captureDepth = 0;
  let nextContextListener = 0;
  const ownAddEventListener = Object.getOwnPropertyDescriptor(
    canvas,
    'addEventListener',
  );
  const addEventListener = canvas.addEventListener;
  const capturingAddEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean,
  ): void => {
    const isRendererContextListener = captureDepth === 0 &&
      type === WEBGL_RENDERER_CONTEXT_EVENTS[nextContextListener];
    if (isRendererContextListener) {
      capturedListeners.push({ listener, options, type });
      nextContextListener += 1;
    }
    captureDepth += 1;
    try {
      addEventListener.call(canvas, type, listener, options);
    } finally {
      captureDepth -= 1;
    }
  };

  Object.defineProperty(canvas, 'addEventListener', {
    configurable: true,
    value: capturingAddEventListener,
    writable: true,
  });

  let renderer: WebGLRenderer | undefined;
  let restorationWrapper: EventListener | undefined;
  let restorationOptions: AddEventListenerOptions | boolean | undefined;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const restorationListener = capturedListeners.find(
      ({ type }) => type === 'webglcontextrestored',
    );
    if (!restorationListener) {
      throw new Error('Missing WebGL renderer restoration listener');
    }

    let restorationSucceeded: boolean | undefined;
    let restorationTerminal = false;
    restorationOptions = restorationListener.options;
    restorationWrapper = (event): void => {
      if (restorationTerminal) {
        return;
      }
      try {
        invokeListener(canvas, restorationListener.listener, event);
        restorationSucceeded = true;
      } catch {
        restorationSucceeded = false;
        restorationTerminal = true;
      }
    };
    canvas.removeEventListener(
      restorationListener.type,
      restorationListener.listener,
      restorationListener.options,
    );
    addEventListener.call(
      canvas,
      restorationListener.type,
      restorationWrapper,
      restorationOptions,
    );

    const managedRenderer = renderer;
    let disposed = false;
    return {
      dispose: () => {
        if (disposed) {
          return;
        }
        disposed = true;
        canvas.removeEventListener(
          restorationListener.type,
          restorationWrapper!,
          restorationOptions,
        );
        managedRenderer.dispose();
      },
      recoverContext: (resize) => {
        if (restorationTerminal) {
          restorationSucceeded = undefined;
          return false;
        }
        const succeeded = restorationSucceeded === true;
        restorationSucceeded = undefined;
        if (!succeeded) {
          restorationTerminal = true;
          return false;
        }
        try {
          resize();
          return true;
        } catch {
          restorationTerminal = true;
          return false;
        }
      },
      renderer: managedRenderer,
    };
  } catch (error) {
    if (restorationWrapper) {
      canvas.removeEventListener(
        'webglcontextrestored',
        restorationWrapper,
        restorationOptions,
      );
    }
    if (renderer) {
      renderer.dispose();
    } else {
      for (let index = capturedListeners.length - 1; index >= 0; index -= 1) {
        const { listener, options, type } = capturedListeners[index]!;
        canvas.removeEventListener(type, listener, options);
      }
    }
    throw error;
  } finally {
    if (ownAddEventListener) {
      Object.defineProperty(canvas, 'addEventListener', ownAddEventListener);
    } else {
      Reflect.deleteProperty(canvas, 'addEventListener');
    }
  }
}

export class SceneRenderer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.1, 120);
  readonly cylinderRoot = new Group();
  readonly renderer: WebGLRenderer;

  private readonly managedRenderer: ManagedRenderer;
  private readonly board: BoardRenderer;
  private readonly piece: PieceRenderer;
  private readonly guide: LineSegments<
    WireframeGeometry<CylinderGeometry>,
    LineBasicMaterial
  >;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.managedRenderer = createRenderer(canvas);
    this.renderer = this.managedRenderer.renderer;
    let board: BoardRenderer | undefined;
    let piece: PieceRenderer | undefined;
    try {
      board = new BoardRenderer();
      piece = new PieceRenderer();
    } catch (error) {
      piece?.dispose();
      board?.dispose();
      this.managedRenderer.dispose();
      throw error;
    }
    this.board = board;
    this.piece = piece;
    let cylinderGeometry: CylinderGeometry | undefined;
    let guideGeometry: WireframeGeometry<CylinderGeometry> | undefined;
    let guideMaterial: LineBasicMaterial | undefined;
    try {
      this.renderer.toneMapping = ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;

      const background = new Color('#070b0e');
      this.scene.background = background;
      this.scene.fog = new FogExp2(background, 0.014);

      this.camera.position.set(CAMERA_X, CAMERA_Y, CAMERA_Z);
      this.camera.lookAt(0, 0, 0);
      this.cylinderRoot.rotation.y =
        -(SPAWN_COLUMN / COLUMNS) * Math.PI * 2;

      this.scene.add(new AmbientLight('#87b9ad', 1.8));
      const keyLight = new DirectionalLight('#ffd78a', 3.6);
      keyLight.position.set(8, 18, 16);
      this.scene.add(keyLight);

      cylinderGeometry = new CylinderGeometry(
        CYLINDER_RADIUS - 0.22,
        CYLINDER_RADIUS - 0.22,
        ROWS * CELL_SIZE,
        COLUMNS,
        ROWS,
        true,
      );
      guideGeometry = new WireframeGeometry(cylinderGeometry);
      cylinderGeometry.dispose();
      cylinderGeometry = undefined;
      guideMaterial = new LineBasicMaterial({
        color: '#275f5a',
        opacity: 0.28,
        transparent: true,
      });
      this.guide = new LineSegments(guideGeometry, guideMaterial);

      this.cylinderRoot.add(this.guide, this.board.mesh, this.piece.mesh);
      this.scene.add(this.cylinderRoot);
      this.resize();
    } catch (error) {
      cylinderGeometry?.dispose();
      guideGeometry?.dispose();
      guideMaterial?.dispose();
      this.piece.dispose();
      this.board.dispose();
      this.managedRenderer.dispose();
      throw error;
    }
  }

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

  setCameraShake(x: number, y: number): void {
    const offsetX = Number.isFinite(x)
      ? Math.max(-MAX_CAMERA_SHAKE, Math.min(MAX_CAMERA_SHAKE, x))
      : 0;
    const offsetY = Number.isFinite(y)
      ? Math.max(-MAX_CAMERA_SHAKE, Math.min(MAX_CAMERA_SHAKE, y))
      : 0;
    this.camera.position.set(
      CAMERA_X + offsetX,
      CAMERA_Y + offsetY,
      CAMERA_Z,
    );
    this.camera.lookAt(0, 0, 0);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const pixelRatio = this.canvas.ownerDocument.defaultView
      ?.devicePixelRatio ?? 1;
    this.renderer.setPixelRatio(Math.min(pixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  recoverContext(): boolean {
    return this.managedRenderer.recoverContext(() => this.resize());
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.board.dispose();
    this.piece.dispose();
    this.guide.geometry.dispose();
    this.guide.material.dispose();
    this.managedRenderer.dispose();
  }
}
