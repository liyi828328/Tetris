import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';

import { COLUMNS, ROWS } from '../game/constants';
import type { Cell, CellMaterial } from '../game/types';
import {
  CELL_GAP,
  CELL_SIZE,
  cellToCylinder,
  type CylinderTransform,
} from './cylinder-math';
import { createLeiwenTexture } from './motif-texture';

const BOARD_COLORS: Record<CellMaterial, Color> = {
  jade: new Color('#35d9b2'),
  gold: new Color('#d9ad57'),
  cinnabar: new Color('#db5544'),
};

const CAPACITY = COLUMNS * ROWS;

export class BoardRenderer {
  readonly mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;

  private readonly transform = new Object3D();
  private readonly cylinderTransform: CylinderTransform = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
  };
  private readonly motif = createLeiwenTexture();
  private disposed = false;

  constructor() {
    const faceSize = CELL_SIZE - CELL_GAP;
    const geometry = new BoxGeometry(faceSize, faceSize, 0.34);
    const material = new MeshStandardMaterial({
      map: this.motif,
      metalness: 0.52,
      roughness: 0.42,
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

  update(rows: readonly (readonly (Cell | null)[])[]): void {
    let instance = 0;

    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLUMNS; column += 1) {
        const cell = rows[row]![column]!;
        if (cell === null) {
          continue;
        }

        const { x, y, z, yaw } = cellToCylinder(
          column,
          row,
          this.cylinderTransform,
        );
        this.transform.position.set(x, y, z);
        this.transform.rotation.set(0, yaw, 0);
        this.transform.updateMatrix();
        this.mesh.setMatrixAt(instance, this.transform.matrix);
        this.mesh.setColorAt(instance, BOARD_COLORS[cell.material]);
        instance += 1;
      }
    }

    this.mesh.count = instance;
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
    this.motif.dispose();
  }
}
