import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';

import { COLUMNS, ROWS } from '../game/constants';
import type { Cell } from '../game/types';
import { BoardRenderer } from './board-renderer';
import {
  CELL_GAP,
  CELL_SIZE,
  cellToCylinder,
} from './cylinder-math';

function emptyRows(): Array<Array<Cell | null>> {
  return Array.from({ length: ROWS }, () =>
    Array<Cell | null>(COLUMNS).fill(null),
  );
}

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

function instanceTransform(renderer: BoardRenderer, index: number) {
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  renderer.mesh.getMatrixAt(index, matrix);
  matrix.decompose(position, rotation, scale);
  return { position, rotation, scale };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BoardRenderer', () => {
  it('creates one dynamic instanced mesh for the complete board capacity', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext(),
    );

    const renderer = new BoardRenderer();

    expect(renderer.mesh.count).toBe(0);
    expect(renderer.mesh.instanceMatrix.count).toBe(COLUMNS * ROWS);
    expect(renderer.mesh.instanceMatrix.usage).toBe(DynamicDrawUsage);
    expect(renderer.mesh.instanceColor?.count).toBe(COLUMNS * ROWS);
    expect(renderer.mesh.instanceColor?.usage).toBe(DynamicDrawUsage);
    expect(renderer.mesh.frustumCulled).toBe(false);
    expect(renderer.mesh.geometry.parameters).toMatchObject({
      width: CELL_SIZE - CELL_GAP,
      height: CELL_SIZE - CELL_GAP,
      depth: 0.34,
    });
    expect(renderer.mesh.material).toMatchObject({
      roughness: 0.42,
      metalness: 0.52,
      vertexColors: false,
    });
    expect(renderer.mesh.material.map).toBeInstanceOf(CanvasTexture);
    renderer.dispose();
  });

  it('writes occupied cells in row-major order with cylindrical transforms and colors', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext(),
    );
    const renderer = new BoardRenderer();
    const rows = emptyRows();
    rows[0]![0] = { source: 'piece', material: 'jade' };
    rows[0]![COLUMNS / 4] = { source: 'scaffold', material: 'gold' };
    rows[1]![COLUMNS - 1] = { source: 'piece', material: 'cinnabar' };
    const matrixVersion = renderer.mesh.instanceMatrix.version;
    const colorVersion = renderer.mesh.instanceColor!.version;

    renderer.update(rows);

    expect(renderer.mesh.count).toBe(3);
    expect(renderer.mesh.instanceMatrix.version).toBeGreaterThan(matrixVersion);
    expect(renderer.mesh.instanceColor!.version).toBeGreaterThan(colorVersion);

    const first = instanceTransform(renderer, 0);
    const firstExpected = cellToCylinder(0, 0);
    expect(first.position.x).toBeCloseTo(firstExpected.x, 6);
    expect(first.position.y).toBeCloseTo(firstExpected.y, 6);
    expect(first.position.z).toBeCloseTo(firstExpected.z, 6);
    expect(first.scale).toEqual(new Vector3(1, 1, 1));

    const quarterTurn = instanceTransform(renderer, 1);
    const outward = new Vector3(0, 0, 1).applyQuaternion(
      quarterTurn.rotation,
    );
    expect(outward.x).toBeCloseTo(1, 6);
    expect(outward.z).toBeCloseTo(0, 6);

    const color = new Color();
    renderer.mesh.getColorAt(0, color);
    expect(color.getHexString()).toBe(new Color('#35d9b2').getHexString());
    renderer.mesh.getColorAt(1, color);
    expect(color.getHexString()).toBe(new Color('#d9ad57').getHexString());
    renderer.mesh.getColorAt(2, color);
    expect(color.getHexString()).toBe(new Color('#db5544').getHexString());
    renderer.dispose();
  });

  it('reduces the visible count on repeated updates without exposing stale cells', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext(),
    );
    const renderer = new BoardRenderer();
    const filled = emptyRows();
    filled[0]![0] = { source: 'piece', material: 'jade' };
    filled[0]![1] = { source: 'piece', material: 'gold' };
    renderer.update(filled);

    const reduced = emptyRows();
    reduced[ROWS - 1]![COLUMNS - 1] = {
      source: 'piece',
      material: 'cinnabar',
    };
    renderer.update(reduced);
    expect(renderer.mesh.count).toBe(1);

    renderer.update(emptyRows());
    expect(renderer.mesh.count).toBe(0);
    renderer.dispose();
  });

  it('disposes its geometry, material, and motif exactly once', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext(),
    );
    const renderer = new BoardRenderer();
    const texture = renderer.mesh.material.map!;
    const geometryDispose = vi.spyOn(renderer.mesh.geometry, 'dispose');
    const materialDispose = vi.spyOn(renderer.mesh.material, 'dispose');
    const textureDispose = vi.spyOn(texture, 'dispose');

    renderer.dispose();
    renderer.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
  });
});
