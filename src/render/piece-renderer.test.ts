import { describe, expect, it, vi } from 'vitest';
import {
  Color,
  DynamicDrawUsage,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';

import { placementCells } from '../game/collision';
import type { ActivePiece } from '../game/types';
import { CELL_GAP, CELL_SIZE, cellToCylinder } from './cylinder-math';
import { PieceRenderer } from './piece-renderer';

function instanceTransform(renderer: PieceRenderer, index: number) {
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  renderer.mesh.getMatrixAt(index, matrix);
  matrix.decompose(position, rotation, scale);
  return { position, rotation };
}

describe('PieceRenderer', () => {
  it('creates one dynamic four-cell instanced mesh', () => {
    const renderer = new PieceRenderer();

    expect(renderer.mesh.count).toBe(0);
    expect(renderer.mesh.instanceMatrix.count).toBe(4);
    expect(renderer.mesh.instanceMatrix.usage).toBe(DynamicDrawUsage);
    expect(renderer.mesh.instanceColor?.count).toBe(4);
    expect(renderer.mesh.instanceColor?.usage).toBe(DynamicDrawUsage);
    expect(renderer.mesh.frustumCulled).toBe(false);
    expect(renderer.mesh.geometry.parameters).toMatchObject({
      width: CELL_SIZE - CELL_GAP,
      height: CELL_SIZE - CELL_GAP,
      depth: 0.42,
    });
    expect(renderer.mesh.material).toMatchObject({
      roughness: 0.24,
      metalness: 0.3,
      emissiveIntensity: 0.65,
      vertexColors: false,
    });
    expect(renderer.mesh.material.emissive.getHexString()).toBe(
      new Color('#1c5148').getHexString(),
    );
    renderer.dispose();
  });

  it('renders all four placement cells across the seam with active color', () => {
    const renderer = new PieceRenderer();
    const piece: ActivePiece = {
      kind: 'O',
      rotation: 0,
      column: 47,
      row: 10,
      material: 'gold',
    };
    const matrixVersion = renderer.mesh.instanceMatrix.version;
    const colorVersion = renderer.mesh.instanceColor!.version;

    renderer.update(piece);

    expect(renderer.mesh.count).toBe(4);
    expect(renderer.mesh.instanceMatrix.version).toBeGreaterThan(matrixVersion);
    expect(renderer.mesh.instanceColor!.version).toBeGreaterThan(colorVersion);
    placementCells(piece).forEach((cell, index) => {
      const actual = instanceTransform(renderer, index);
      const expected = cellToCylinder(cell.column, cell.row);
      expect(actual.position.x).toBeCloseTo(expected.x, 6);
      expect(actual.position.y).toBeCloseTo(expected.y, 6);
      expect(actual.position.z).toBeCloseTo(expected.z, 6);

      const outward = new Vector3(0, 0, 1).applyQuaternion(actual.rotation);
      expect(outward.x).toBeCloseTo(Math.sin(expected.yaw), 6);
      expect(outward.z).toBeCloseTo(Math.cos(expected.yaw), 6);

      const color = new Color();
      renderer.mesh.getColorAt(index, color);
      expect(color.getHexString()).toBe(
        new Color('#f4cc72').getHexString(),
      );
    });
    renderer.dispose();
  });

  it('hides all active instances when the piece becomes null', () => {
    const renderer = new PieceRenderer();
    renderer.update({
      kind: 'I',
      rotation: 0,
      column: 0,
      row: 0,
      material: 'jade',
    });

    renderer.update(null);

    expect(renderer.mesh.count).toBe(0);
    renderer.dispose();
  });

  it('disposes its geometry and material exactly once', () => {
    const renderer = new PieceRenderer();
    const geometryDispose = vi.spyOn(renderer.mesh.geometry, 'dispose');
    const materialDispose = vi.spyOn(renderer.mesh.material, 'dispose');

    renderer.dispose();
    renderer.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
  });
});
