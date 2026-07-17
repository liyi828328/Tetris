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

type CameraShakeSink = (x: number, y: number) => void;

const MAX_PARTICLES = 1200;
const SWEEP_POOL_SIZE = 4;
const PARTICLE_OPACITY = 0.9;
const PARTICLE_LIFETIME = 0.95;
const SWEEP_LIFETIME = 0.6;
const RUNE_DELAY = 0.12;
const SWORD_ARC = Math.PI * 0.55;
const DRAGON_ANGULAR_SPEED = 4.8;
const CAMERA_SHAKE_STRENGTH = 0.055;
const NO_CAMERA_SHAKE: CameraShakeSink = () => {};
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
  private readonly swordScan: Mesh<TorusGeometry, MeshBasicMaterial>;
  private readonly dragonRadii = new Float32Array(MAX_PARTICLES);
  private readonly dragonRadialSpeeds = new Float32Array(MAX_PARTICLES);
  private readonly dragonRotationSines = new Float64Array(5);
  private readonly dragonRotationCosines = new Float64Array(5);
  private readonly particleLifetime: number;
  private readonly sweepLifetime: number;
  private particleElapsed = 0;
  private sweepElapsed = 0;
  private activeSweepCount = 0;
  private activeEffect: ClearEffect | null = null;
  private sweepsActive = false;
  private cameraShakeActive = false;
  private disposed = false;

  constructor(
    private readonly reducedMotion = false,
    private readonly onCameraShake: CameraShakeSink = NO_CAMERA_SHAKE,
  ) {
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
    this.particles.name = 'clear-particles';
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
      sweep.name = `clear-ring-${index}`;
      sweep.rotation.x = Math.PI / 2;
      sweep.visible = false;
      this.sweeps.push(sweep);
      this.group.add(sweep);
    }

    this.swordScan = new Mesh(
      new TorusGeometry(CYLINDER_RADIUS, 0.12, 8, 48, SWORD_ARC),
      new MeshBasicMaterial({
        color: '#ffe39a',
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.swordScan.name = 'sword-scan';
    this.swordScan.rotation.x = Math.PI / 2;
    this.swordScan.visible = false;
    this.group.add(this.swordScan);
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
      const verticalSpeed = effect === 'dragon'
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
      this.dragonRadii[index] = CYLINDER_RADIUS;
      this.dragonRadialSpeeds[index] = outwardSpeed;
    }

    position.needsUpdate = true;
    this.particles.geometry.setDrawRange(0, count);
    this.particles.visible = true;
    this.particles.material.opacity = PARTICLE_OPACITY;
    this.particles.material.color.set(
      effect === 'dragon'
        ? '#73f1d4'
        : effect === 'runes'
          ? '#f3ca6a'
          : '#ffe39a',
    );
    this.particles.material.size = effect === 'dragon' ? 0.16 : 0.13;
    this.particleElapsed = 0;

    this.activeEffect = effect;
    this.activeSweepCount = Math.min(rows.length, SWEEP_POOL_SIZE);
    this.sweepElapsed = 0;
    this.sweepsActive = true;
    this.resetCameraShake();
    this.swordScan.visible = false;
    this.swordScan.material.opacity = 0;

    for (let index = 0; index < this.sweeps.length; index += 1) {
      const sweep = this.sweeps[index]!;
      const row = rows[index];
      sweep.visible = false;
      sweep.material.opacity = 0;
      sweep.scale.setScalar(0.84);
      if (row === undefined) {
        continue;
      }
      sweep.position.y = (row - (ROWS - 1) / 2) * CELL_SIZE;
      sweep.material.color.set(
        effect === 'dragon' ? '#54efd0' : '#f3ca6a',
      );
      sweep.visible = effect === 'dragon' || index === 0;
      sweep.material.opacity = sweep.visible ? 1 : 0;
    }

    if (effect === 'sword') {
      for (const sweep of this.sweeps) {
        sweep.visible = false;
        sweep.material.opacity = 0;
      }
      this.swordScan.position.y =
        (rows[0]! - (ROWS - 1) / 2) * CELL_SIZE;
      this.swordScan.rotation.y = -SWORD_ARC / 2;
      this.swordScan.scale.setScalar(0.92);
      this.swordScan.material.opacity = 1;
      this.swordScan.visible = true;
    }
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

      if (this.activeEffect === 'dragon') {
        for (let phase = 0; phase < 5; phase += 1) {
          const rotation = DRAGON_ANGULAR_SPEED *
            (1 + phase * 0.035) *
            deltaSeconds;
          this.dragonRotationSines[phase] = Math.sin(rotation);
          this.dragonRotationCosines[phase] = Math.cos(rotation);
        }
      }

      for (let index = 0; index < count; index += 1) {
        if (this.activeEffect === 'dragon') {
          const x = position.getX(index);
          const z = position.getZ(index);
          const radius = this.dragonRadii[index]!;
          const nextRadius = radius +
            this.dragonRadialSpeeds[index]! * deltaSeconds;
          const radialScale = nextRadius / radius;
          const phase = index % 5;
          const sine = this.dragonRotationSines[phase]!;
          const cosine = this.dragonRotationCosines[phase]!;
          position.setXYZ(
            index,
            (x * cosine + z * sine) * radialScale,
            position.getY(index) + velocity.getY(index) * deltaSeconds,
            (z * cosine - x * sine) * radialScale,
          );
          this.dragonRadii[index] = nextRadius;
        } else {
          position.setXYZ(
            index,
            position.getX(index) + velocity.getX(index) * deltaSeconds,
            position.getY(index) + velocity.getY(index) * deltaSeconds,
            position.getZ(index) + velocity.getZ(index) * deltaSeconds,
          );
        }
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

    if (this.sweepsActive && this.activeEffect) {
      this.sweepElapsed += deltaSeconds;
      if (this.activeEffect === 'sword') {
        const progress = Math.min(1, this.sweepElapsed / this.sweepLifetime);
        this.swordScan.rotation.y =
          -SWORD_ARC / 2 + Math.PI * 2 * progress;
        this.swordScan.scale.setScalar(0.92 + progress * 0.12);
        this.swordScan.material.opacity = 1 - progress;
        if (progress >= 1) {
          this.swordScan.visible = false;
          this.sweepsActive = false;
        }
      } else if (this.activeEffect === 'runes') {
        for (let index = 0; index < this.sweeps.length; index += 1) {
          const sweep = this.sweeps[index]!;
          if (index >= this.activeSweepCount) {
            sweep.visible = false;
            sweep.material.opacity = 0;
            continue;
          }
          const localElapsed = this.sweepElapsed - index * RUNE_DELAY;
          if (localElapsed < 0 || localElapsed >= this.sweepLifetime) {
            sweep.visible = false;
            sweep.material.opacity = 0;
            continue;
          }
          sweep.visible = true;
          sweep.scale.setScalar(0.84 * (1 + localElapsed * 1.4));
          sweep.material.opacity = 1 - localElapsed / this.sweepLifetime;
        }
        const totalLifetime = this.sweepLifetime +
          Math.max(0, this.activeSweepCount - 1) * RUNE_DELAY;
        if (this.sweepElapsed >= totalLifetime) {
          this.sweepsActive = false;
        }
      } else {
        const progress = Math.min(1, this.sweepElapsed / this.sweepLifetime);
        for (let index = 0; index < this.sweeps.length; index += 1) {
          const sweep = this.sweeps[index]!;
          if (index >= this.activeSweepCount) {
            sweep.visible = false;
            sweep.material.opacity = 0;
            continue;
          }
          sweep.visible = progress < 1;
          sweep.scale.setScalar(
            0.84 * (1 + this.sweepElapsed * (1.4 + index * 0.15)),
          );
          sweep.material.opacity = 1 - progress;
        }
        if (progress >= 1) {
          this.sweepsActive = false;
        }
      }
    }

    if (
      this.activeEffect === 'dragon' &&
      !this.reducedMotion &&
      this.particleElapsed < this.particleLifetime
    ) {
      const strength = CAMERA_SHAKE_STRENGTH *
        (1 - this.particleElapsed / this.particleLifetime);
      this.onCameraShake(
        Math.sin(this.particleElapsed * 71) * strength,
        Math.cos(this.particleElapsed * 53) * strength,
      );
      this.cameraShakeActive = true;
    } else {
      this.resetCameraShake();
    }

    if (!this.sweepsActive && this.particles.geometry.drawRange.count === 0) {
      this.activeEffect = null;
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
    this.resetCameraShake();

    this.particles.geometry.dispose();
    this.particles.material.dispose();
    for (const sweep of this.sweeps) {
      sweep.geometry.dispose();
      sweep.material.dispose();
    }
    this.swordScan.geometry.dispose();
    this.swordScan.material.dispose();
  }

  private resetCameraShake(): void {
    if (!this.cameraShakeActive) {
      return;
    }
    this.onCameraShake(0, 0);
    this.cameraShakeActive = false;
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('EffectsManager has been disposed');
    }
  }
}
