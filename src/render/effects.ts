import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  TorusGeometry,
} from 'three';

import { ROWS } from '../game/constants';
import { CELL_SIZE, CYLINDER_RADIUS } from './cylinder-math';

export type ClearEffect = 'sword' | 'runes' | 'dragon';

const MAX_PARTICLES = 1200;
const SWEEP_POOL_SIZE = 4;
const PARTICLE_OPACITY = 0.9;
const PARTICLE_LIFETIME = 0.95;
const SWEEP_LIFETIME = 0.6;
const PARTICLE_COUNTS: Record<ClearEffect, number> = {
  sword: 96,
  runes: 240,
  dragon: 480,
};

/**
 * Classifies a positive, safe-integer number of simultaneously cleared rows.
 */
export function effectForClearCount(count: number): ClearEffect {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('Clear count must be a positive safe integer');
  }

  if (count === 1) {
    return 'sword';
  }
  if (count <= 3) {
    return 'runes';
  }
  return 'dragon';
}

export class EffectsManager {
  readonly group = new Group();

  private readonly particles: Points<BufferGeometry, PointsMaterial>;
  private readonly sweeps: Array<Mesh<TorusGeometry, MeshBasicMaterial>> = [];
  private readonly particleLifetime: number;
  private readonly sweepLifetime: number;
  private particleElapsed = 0;
  private sweepElapsed = 0;
  private sweepsActive = false;
  private disposed = false;

  constructor(private readonly reducedMotion = false) {
    this.particleLifetime = reducedMotion ? 0.35 : PARTICLE_LIFETIME;
    this.sweepLifetime = reducedMotion ? 0.25 : SWEEP_LIFETIME;
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(
        DynamicDrawUsage,
      ),
    );
    geometry.setAttribute(
      'velocity',
      new BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3),
    );
    geometry.setDrawRange(0, 0);

    const material = new PointsMaterial({
      color: '#73f1d4',
      size: 0.13,
      transparent: true,
      opacity: PARTICLE_OPACITY,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.particles = new Points(geometry, material);
    this.particles.visible = false;
    this.group.add(this.particles);

    for (let index = 0; index < SWEEP_POOL_SIZE; index += 1) {
      const sweep = new Mesh(
        new TorusGeometry(CYLINDER_RADIUS, 0.08, 8, 96),
        new MeshBasicMaterial({
          color: '#f3ca6a',
          transparent: true,
          opacity: 0,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      sweep.rotation.x = Math.PI / 2;
      sweep.visible = false;
      this.sweeps.push(sweep);
      this.group.add(sweep);
    }
  }

  play(rows: readonly number[]): void {
    this.assertNotDisposed();

    if (rows.length === 0) {
      return;
    }

    for (const row of rows) {
      if (!Number.isSafeInteger(row) || row < 0 || row >= ROWS) {
        throw new RangeError(
          `Rows must contain safe integers in the range 0..${ROWS - 1}`,
        );
      }
    }

    const effect = effectForClearCount(rows.length);
    const requested = PARTICLE_COUNTS[effect];
    const count = Math.min(
      this.reducedMotion ? Math.floor(requested * 0.25) : requested,
      MAX_PARTICLES,
    );
    const position = this.particles.geometry.getAttribute('position');
    const velocity = this.particles.geometry.getAttribute('velocity');

    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const outwardX = Math.sin(angle);
      const outwardZ = Math.cos(angle);
      const row = rows[index % rows.length]!;
      const y = (row - (ROWS - 1) / 2) * CELL_SIZE;
      const outwardSpeed = 1.5 + (index % 17) / 12;
      const verticalSpeed =
        effect === 'dragon'
          ? 2.4 + (index % 9) * 0.12
          : ((index % 7) - 3) * 0.22;

      position.setXYZ(
        index,
        outwardX * CYLINDER_RADIUS,
        y,
        outwardZ * CYLINDER_RADIUS,
      );
      velocity.setXYZ(
        index,
        outwardX * outwardSpeed,
        verticalSpeed,
        outwardZ * outwardSpeed,
      );
    }

    position.needsUpdate = true;
    this.particles.geometry.setDrawRange(0, count);
    this.particles.visible = true;
    this.particles.material.opacity = PARTICLE_OPACITY;
    this.particleElapsed = 0;

    for (let index = 0; index < this.sweeps.length; index += 1) {
      const sweep = this.sweeps[index]!;
      const row = rows[index];
      if (row === undefined) {
        sweep.visible = false;
        sweep.material.opacity = 0;
        continue;
      }

      sweep.position.y = (row - (ROWS - 1) / 2) * CELL_SIZE;
      sweep.scale.setScalar(0.84);
      sweep.material.opacity = 1;
      sweep.material.color.set(
        effect === 'dragon' ? '#54efd0' : '#f3ca6a',
      );
      sweep.visible = true;
    }
    this.sweepElapsed = 0;
    this.sweepsActive = true;
  }

  update(deltaSeconds: number): void {
    this.assertNotDisposed();

    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
      throw new RangeError(
        'Delta seconds must be a finite non-negative number',
      );
    }
    if (deltaSeconds === 0) {
      return;
    }

    const count = this.particles.geometry.drawRange.count;
    if (count > 0) {
      const position = this.particles.geometry.getAttribute('position');
      const velocity = this.particles.geometry.getAttribute('velocity');
      this.particleElapsed += deltaSeconds;

      for (let index = 0; index < count; index += 1) {
        position.setXYZ(
          index,
          position.getX(index) + velocity.getX(index) * deltaSeconds,
          position.getY(index) + velocity.getY(index) * deltaSeconds,
          position.getZ(index) + velocity.getZ(index) * deltaSeconds,
        );
      }
      position.needsUpdate = true;
      if (this.particleElapsed >= this.particleLifetime) {
        this.particles.visible = false;
        this.particles.material.opacity = 0;
        this.particles.geometry.setDrawRange(0, 0);
      } else {
        this.particles.material.opacity =
          PARTICLE_OPACITY *
          (1 - this.particleElapsed / this.particleLifetime);
      }
    }

    if (this.sweepsActive) {
      this.sweepElapsed += deltaSeconds;
      for (let index = 0; index < this.sweeps.length; index += 1) {
        const sweep = this.sweeps[index]!;
        if (!sweep.visible) {
          continue;
        }
        sweep.scale.multiplyScalar(1 + deltaSeconds * (1.4 + index * 0.15));
        if (this.sweepElapsed >= this.sweepLifetime) {
          sweep.visible = false;
          sweep.material.opacity = 0;
        } else {
          sweep.material.opacity =
            1 - this.sweepElapsed / this.sweepLifetime;
        }
      }
      if (this.sweepElapsed >= this.sweepLifetime) {
        this.sweepsActive = false;
      }
    }
  }

  /**
   * Permanently releases owned resources. Play and update reject afterward;
   * repeated disposal remains a no-op.
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.particles.geometry.dispose();
    this.particles.material.dispose();
    for (const sweep of this.sweeps) {
      sweep.geometry.dispose();
      sweep.material.dispose();
    }
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('EffectsManager has been disposed');
    }
  }
}
