import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';

import { placementCells } from '../game/collision';
import type { ActivePiece, CellMaterial } from '../game/types';
import {
  CELL_GAP,
  CELL_SIZE,
  cellToCylinder,
  type CylinderTransform,
} from './cylinder-math';

const ACTIVE_COLORS: Record<CellMaterial, Color> = {
  jade: new Color('#55f2cf'),
  gold: new Color('#f4cc72'),
  cinnabar: new Color('#ff705d'),
};

const CAPACITY = 4;

export class PieceRenderer {
  readonly mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;

  private readonly transform = new Object3D();
  private readonly cylinderTransform: CylinderTransform = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
  };
  private disposed = false;

  constructor() {
    const faceSize = CELL_SIZE - CELL_GAP;
    const geometry = new BoxGeometry(faceSize, faceSize, 0.42);
    const material = new MeshStandardMaterial({
      emissive: '#1c5148',
      emissiveIntensity: 0.65,
      metalness: 0.3,
      roughness: 0.24,
      vertexColors: false,
    });

    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(
      new Float32Array(CAPACITY * 3),
      3,
    );
    this.mesh.instanceColor.setUsage(DynamicDrawUsage);
  }

  update(piece: ActivePiece | null): void {
    if (piece === null) {
      this.mesh.count = 0;
      return;
    }

    const cells = placementCells(piece);
    for (let instance = 0; instance < cells.length; instance += 1) {
      const cell = cells[instance]!;
      const { x, y, z, yaw } = cellToCylinder(
        cell.column,
        cell.row,
        this.cylinderTransform,
      );
      this.transform.position.set(x, y, z);
      this.transform.rotation.set(0, yaw, 0);
      this.transform.updateMatrix();
      this.mesh.setMatrixAt(instance, this.transform.matrix);
      this.mesh.setColorAt(instance, ACTIVE_COLORS[piece.material]);
    }

    this.mesh.count = cells.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
