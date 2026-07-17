import { describe, expect, it, vi } from 'vitest';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  TorusGeometry,
} from 'three';

import { ROWS } from '../game/constants';
import { CELL_SIZE, CYLINDER_RADIUS } from './cylinder-math';
import { effectForClearCount, EffectsManager } from './effects';

type ParticlePool = Points<BufferGeometry, PointsMaterial>;

describe('effectForClearCount', () => {
  it('classifies supported positive safe-integer clear counts', () => {
    expect(effectForClearCount(1)).toBe('sword');
    expect(effectForClearCount(2)).toBe('runes');
    expect(effectForClearCount(3)).toBe('runes');
    expect(effectForClearCount(4)).toBe('dragon');
    expect(effectForClearCount(8)).toBe('dragon');
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid clear count %s',
    (count) => {
      expect(() => effectForClearCount(count)).toThrow(
        'Clear count must be a positive safe integer',
      );
    },
  );
});

describe('EffectsManager', () => {
  it('creates bounded particle, ring, and sword-scan pools', () => {
    const effects = new EffectsManager();

    expect(effects.group.children).toHaveLength(6);
    const points = effects.group.children[0];
    expect(points).toBeInstanceOf(Points);
    const particles = points as ParticlePool;
    const position = particles.geometry.getAttribute('position');
    const velocity = particles.geometry.getAttribute('velocity');
    expect(position).toBeInstanceOf(BufferAttribute);
    expect(position.array).toBeInstanceOf(Float32Array);
    expect(position.count).toBe(1200);
    expect(velocity).toBeInstanceOf(BufferAttribute);
    expect(velocity.array).toBeInstanceOf(Float32Array);
    expect(velocity.count).toBe(1200);
    expect(particles.geometry.drawRange).toEqual({ start: 0, count: 0 });
    expect(particles.visible).toBe(false);
    expect(particles.material).toBeInstanceOf(PointsMaterial);
    expect(particles.material).toMatchObject({
      size: 0.13,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    expect(particles.material.color.getHexString()).toBe('73f1d4');

    for (const child of effects.group.children.slice(1, 5)) {
      expect(child).toBeInstanceOf(Mesh);
      const sweep = child as Mesh<TorusGeometry, MeshBasicMaterial>;
      expect(sweep.geometry).toBeInstanceOf(TorusGeometry);
      expect(sweep.geometry.parameters).toMatchObject({
        radius: CYLINDER_RADIUS,
        tube: 0.08,
        radialSegments: 8,
        tubularSegments: 96,
      });
      expect(sweep.material).toBeInstanceOf(MeshBasicMaterial);
      expect(sweep.material).toMatchObject({
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      expect(sweep.rotation.x).toBeCloseTo(Math.PI / 2, 12);
      expect(sweep.visible).toBe(false);
    }
    const sword = effects.group.children[5] as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;
    expect(sword.name).toBe('sword-scan');
    expect(sword.geometry.parameters).toMatchObject({
      radius: CYLINDER_RADIUS,
      tube: 0.12,
      radialSegments: 8,
      tubularSegments: 48,
    });
    expect(sword.geometry.parameters.arc).toBeLessThan(Math.PI * 2);
    expect(sword.visible).toBe(false);

    effects.dispose();
  });

  it('uses distinct bounded particle counts for sword, runes, and dragon clears', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;

    effects.play([2]);
    expect(particles.geometry.drawRange.count).toBe(96);
    expect(particles.visible).toBe(true);

    effects.play([2, 3]);
    expect(particles.geometry.drawRange.count).toBe(240);

    effects.play([2, 3, 4, 5]);
    expect(particles.geometry.drawRange.count).toBe(480);

    effects.dispose();
  });

  it('animates a partial sword arc through a full circular scan', () => {
    const effects = new EffectsManager();

    effects.play([4]);
    const sword = effects.group.getObjectByName('sword-scan') as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;

    expect(sword).toBeInstanceOf(Mesh);
    expect(sword.geometry.parameters.arc).toBeLessThan(Math.PI * 2);
    expect(sword.visible).toBe(true);
    const initialRotation = sword.rotation.y;

    effects.update(0.3);

    expect(sword.rotation.y - initialRotation).toBeCloseTo(Math.PI, 1);
    effects.dispose();
  });

  it('lights multi-ring runes sequentially by cleared height', () => {
    const effects = new EffectsManager();

    effects.play([4, 7, 10]);
    const rings = Array.from({ length: 4 }, (_, index) =>
      effects.group.getObjectByName(`clear-ring-${index}`),
    );

    expect(rings.map((ring) => ring?.visible)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    effects.update(0.13);
    expect(rings.map((ring) => ring?.visible)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    effects.update(0.13);
    expect(rings.map((ring) => ring?.visible)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    effects.dispose();
  });

  it('spirals dragon particles upward and emits temporary camera shake', () => {
    const onCameraShake = vi.fn();
    const EffectsWithShake = EffectsManager as unknown as new (
      reducedMotion: boolean,
      onShake: (x: number, y: number) => void,
    ) => EffectsManager;
    const effects = new EffectsWithShake(false, onCameraShake);
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;

    effects.play([4, 5, 6, 7]);
    const initialAngle = Math.atan2(position.getX(0), position.getZ(0));
    const initialY = position.getY(0);
    effects.update(0.1);

    expect(Math.atan2(position.getX(0), position.getZ(0))).not.toBeCloseTo(
      initialAngle,
      3,
    );
    expect(position.getY(0)).toBeGreaterThan(initialY);
    const [shakeX, shakeY] = onCameraShake.mock.lastCall as [number, number];
    expect(Math.hypot(shakeX, shakeY)).toBeGreaterThan(0);

    effects.update(1);
    expect(onCameraShake).toHaveBeenLastCalledWith(0, 0);
    effects.dispose();
  });

  it('updates the dragon spiral with bounded frame-level trigonometry', () => {
    const effects = new EffectsManager();
    const sine = vi.spyOn(Math, 'sin');
    const cosine = vi.spyOn(Math, 'cos');
    effects.play([4, 5, 6, 7]);
    sine.mockClear();
    cosine.mockClear();

    effects.update(0.1);

    expect(sine.mock.calls.length).toBeLessThanOrEqual(6);
    expect(cosine.mock.calls.length).toBeLessThanOrEqual(6);
    sine.mockRestore();
    cosine.mockRestore();
    effects.dispose();
  });

  it('keeps reduced-motion feedback visible with quarter-sized particle bursts', () => {
    const effects = new EffectsManager(true);
    const particles = effects.group.children[0] as ParticlePool;

    effects.play([2]);
    expect(particles.geometry.drawRange.count).toBe(24);
    effects.play([2, 3, 4]);
    expect(particles.geometry.drawRange.count).toBe(60);
    effects.play([2, 3, 4, 5]);
    expect(particles.geometry.drawRange.count).toBe(120);

    effects.dispose();
  });

  it('places particles on cleared row centers with outward and class-specific velocities', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const velocity = particles.geometry.getAttribute(
      'velocity',
    ) as BufferAttribute;
    const version = position.version;

    effects.play([0, 7, 15, ROWS - 1]);

    expect(position.version).toBeGreaterThan(version);
    expect(Math.hypot(position.getX(0), position.getZ(0))).toBeCloseTo(
      CYLINDER_RADIUS,
      6,
    );
    expect(position.getY(0)).toBeCloseTo(
      (0 - (ROWS - 1) / 2) * CELL_SIZE,
      6,
    );
    expect(position.getY(1)).toBeCloseTo(
      (7 - (ROWS - 1) / 2) * CELL_SIZE,
      6,
    );
    expect(velocity.getY(0)).toBeCloseTo(2.4, 6);
    expect(
      Math.hypot(velocity.getX(0), velocity.getZ(0)),
    ).toBeCloseTo(1.5, 6);

    effects.play([5]);
    expect(position.getY(0)).toBeCloseTo(
      (5 - (ROWS - 1) / 2) * CELL_SIZE,
      6,
    );
    expect(velocity.getY(0)).toBeCloseTo(-0.66, 6);

    effects.dispose();
  });

  it('stages bronze rune rings, jade dragon shocks, and the sword scan', () => {
    const effects = new EffectsManager();
    const sweeps = Array.from({ length: 4 }, (_, index) =>
      effects.group.getObjectByName(`clear-ring-${index}`) as Mesh<
        TorusGeometry,
        MeshBasicMaterial
      >,
    );
    const sword = effects.group.getObjectByName('sword-scan') as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;

    effects.play([2, 8]);
    for (const [index, row] of [2, 8].entries()) {
      const sweep = sweeps[index]!;
      expect(sweep.position.y).toBeCloseTo(
        (row - (ROWS - 1) / 2) * CELL_SIZE,
        6,
      );
      expect(sweep.scale.x).toBeCloseTo(0.84, 12);
      expect(sweep.scale.y).toBeCloseTo(0.84, 12);
      expect(sweep.material.color.getHexString()).toBe('f3ca6a');
    }
    expect(sweeps[0]!.visible).toBe(true);
    expect(sweeps[0]!.material.opacity).toBe(1);
    expect(sweeps[1]!.visible).toBe(false);
    effects.update(0.13);
    expect(sweeps[1]!.visible).toBe(true);
    expect(sweeps[2]!.visible).toBe(false);
    expect(sweeps[2]!.material.opacity).toBe(0);
    expect(sweeps[3]!.visible).toBe(false);

    effects.play([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const [index, sweep] of sweeps.entries()) {
      expect(sweep.visible).toBe(true);
      expect(sweep.position.y).toBeCloseTo(
        (index - (ROWS - 1) / 2) * CELL_SIZE,
        6,
      );
      expect(sweep.material.color.getHexString()).toBe('54efd0');
    }

    effects.play([9]);
    expect(sword.visible).toBe(true);
    expect(sword.position.y).toBeCloseTo(
      (9 - (ROWS - 1) / 2) * CELL_SIZE,
      6,
    );
    for (const sweep of sweeps) {
      expect(sweep.visible).toBe(false);
      expect(sweep.material.opacity).toBe(0);
    }

    effects.dispose();
  });

  it('moves particles outward with an upward dragon pulse and expands/fades sweeps', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const sweep = effects.group.getObjectByName('clear-ring-0') as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;
    effects.play([10, 11, 12, 13]);
    const startX = position.getX(0);
    const startY = position.getY(0);
    const startZ = position.getZ(0);
    const startRadius = Math.hypot(startX, startZ);
    const startAngle = Math.atan2(startX, startZ);
    const version = position.version;

    effects.update(0.3);

    expect(position.getY(0)).toBeCloseTo(startY + 2.4 * 0.3, 6);
    expect(Math.hypot(position.getX(0), position.getZ(0))).toBeCloseTo(
      startRadius + 1.5 * 0.3,
      5,
    );
    expect(
      Math.atan2(position.getX(0), position.getZ(0)) - startAngle,
    ).toBeCloseTo(4.8 * 0.3, 5);
    expect(position.version).toBeGreaterThan(version);
    expect(particles.material.opacity).toBeCloseTo(
      0.9 * (1 - 0.3 / 0.95),
      6,
    );
    expect(sweep.scale.x).toBeCloseTo(0.84 * (1 + 0.3 * 1.4), 6);
    expect(sweep.material.opacity).toBeCloseTo(0.5, 6);

    effects.dispose();
  });

  it.each([
    { label: 'normal', reducedMotion: false, particleLife: 0.95, sweepLife: 0.6 },
    { label: 'reduced', reducedMotion: true, particleLife: 0.35, sweepLife: 0.25 },
  ])(
    'fades and immediately hides $label-motion resources at their configured lifetimes',
    ({ reducedMotion, particleLife, sweepLife }) => {
      const particleEffects = new EffectsManager(reducedMotion);
      const particles = particleEffects.group.children[0] as ParticlePool;
      particleEffects.play([4]);
      expect(particles.material.opacity).toBe(0.9);

      particleEffects.update(particleLife / 2);
      expect(particles.visible).toBe(true);
      expect(particles.material.opacity).toBeCloseTo(0.45, 6);
      particleEffects.update(particleLife / 2);
      expect(particles.visible).toBe(false);
      expect(particles.material.opacity).toBe(0);
      expect(particles.geometry.drawRange).toEqual({ start: 0, count: 0 });
      particleEffects.dispose();

      const sweepEffects = new EffectsManager(reducedMotion);
      const sweep = sweepEffects.group.getObjectByName(
        'sword-scan',
      ) as Mesh<TorusGeometry, MeshBasicMaterial>;
      sweepEffects.play([4]);
      expect(sweep.material.opacity).toBe(1);
      sweepEffects.update(sweepLife / 2);
      expect(sweep.visible).toBe(true);
      expect(sweep.material.opacity).toBeCloseTo(0.5, 6);
      sweepEffects.update(sweepLife / 2);
      expect(sweep.visible).toBe(false);
      expect(sweep.material.opacity).toBe(0);
      sweepEffects.dispose();
    },
  );

  it('fully resets an active or ended effect for immediate replay', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const sweeps = Array.from({ length: 4 }, (_, index) =>
      effects.group.getObjectByName(`clear-ring-${index}`) as Mesh<
        TorusGeometry,
        MeshBasicMaterial
      >,
    );
    const sword = effects.group.getObjectByName('sword-scan') as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;
    effects.play([3, 4, 5, 6]);
    effects.update(0.3);
    expect(particles.material.opacity).toBeLessThan(0.9);
    expect(sweeps[0]!.scale.x).toBeGreaterThan(0.84);

    effects.play([8, 9]);

    expect(particles.visible).toBe(true);
    expect(particles.material.opacity).toBe(0.9);
    expect(particles.geometry.drawRange.count).toBe(240);
    expect(position.getY(0)).toBeCloseTo(
      (8 - (ROWS - 1) / 2) * CELL_SIZE,
      6,
    );
    expect(Math.hypot(position.getX(0), position.getZ(0))).toBeCloseTo(
      CYLINDER_RADIUS,
      6,
    );
    expect(sweeps[0]!.visible).toBe(true);
    expect(sweeps[0]!.scale.x).toBeCloseTo(0.84, 12);
    expect(sweeps[0]!.material.opacity).toBe(1);

    effects.update(0.95);
    expect(particles.visible).toBe(false);
    effects.play([12]);
    expect(particles.visible).toBe(true);
    expect(particles.material.opacity).toBe(0.9);
    expect(particles.geometry.drawRange.count).toBe(96);
    expect(sword.visible).toBe(true);
    expect(sword.scale.x).toBeCloseTo(0.92, 12);
    expect(sword.material.opacity).toBe(1);

    effects.dispose();
  });

  it('treats an empty play as a strict no-op without cancelling active feedback', () => {
    const effects = new EffectsManager();
    const children = [...effects.group.children];
    const particles = children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const sweep = children[1] as Mesh<TorusGeometry, MeshBasicMaterial>;
    effects.play([6, 7]);
    effects.update(0.1);
    const particleState = {
      count: particles.geometry.drawRange.count,
      opacity: particles.material.opacity,
      visible: particles.visible,
      version: position.version,
      x: position.getX(0),
      y: position.getY(0),
      z: position.getZ(0),
    };
    const sweepState = {
      opacity: sweep.material.opacity,
      scale: sweep.scale.x,
      visible: sweep.visible,
    };

    expect(() => effects.play([])).not.toThrow();

    expect(effects.group.children).toEqual(children);
    expect({
      count: particles.geometry.drawRange.count,
      opacity: particles.material.opacity,
      visible: particles.visible,
      version: position.version,
      x: position.getX(0),
      y: position.getY(0),
      z: position.getZ(0),
    }).toEqual(particleState);
    expect({
      opacity: sweep.material.opacity,
      scale: sweep.scale.x,
      visible: sweep.visible,
    }).toEqual(sweepState);

    effects.dispose();
  });

  it.each([-1, ROWS, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid board row %s before changing an active effect',
    (invalidRow) => {
      const effects = new EffectsManager();
      const children = [...effects.group.children];
      const particles = children[0] as ParticlePool;
      const position = particles.geometry.getAttribute(
        'position',
      ) as BufferAttribute;
      const sweep = children[1] as Mesh<TorusGeometry, MeshBasicMaterial>;
      effects.play([6, 7]);
      effects.update(0.1);
      const positionSnapshot = Array.from(
        (position.array as Float32Array).subarray(0, 12),
      );
      const state = {
        count: particles.geometry.drawRange.count,
        opacity: particles.material.opacity,
        particleVisible: particles.visible,
        positionVersion: position.version,
        sweepOpacity: sweep.material.opacity,
        sweepScale: sweep.scale.x,
        sweepVisible: sweep.visible,
      };

      expect(() => effects.play([8, invalidRow, 9, 10])).toThrow(
        `Rows must contain safe integers in the range 0..${ROWS - 1}`,
      );

      expect(effects.group.children).toEqual(children);
      expect(
        Array.from((position.array as Float32Array).subarray(0, 12)),
      ).toEqual(positionSnapshot);
      expect({
        count: particles.geometry.drawRange.count,
        opacity: particles.material.opacity,
        particleVisible: particles.visible,
        positionVersion: position.version,
        sweepOpacity: sweep.material.opacity,
        sweepScale: sweep.scale.x,
        sweepVisible: sweep.visible,
      }).toEqual(state);

      effects.dispose();
    },
  );

  it.each([
    -0.1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])('rejects invalid delta %s atomically', (deltaSeconds) => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const sweep = effects.group.children[1] as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;
    effects.play([6]);
    effects.update(0.1);
    const positionSnapshot = Array.from(
      (position.array as Float32Array).subarray(0, 3),
    );
    const state = {
      opacity: particles.material.opacity,
      positionVersion: position.version,
      sweepOpacity: sweep.material.opacity,
      sweepScale: sweep.scale.x,
    };

    expect(() => effects.update(deltaSeconds)).toThrow(
      'Delta seconds must be a finite non-negative number',
    );

    expect(
      Array.from((position.array as Float32Array).subarray(0, 3)),
    ).toEqual(positionSnapshot);
    expect({
      opacity: particles.material.opacity,
      positionVersion: position.version,
      sweepOpacity: sweep.material.opacity,
      sweepScale: sweep.scale.x,
    }).toEqual(state);
    effects.dispose();
  });

  it('does not dirty or change resources for a zero-time update', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const sweep = effects.group.getObjectByName('sword-scan') as Mesh<
      TorusGeometry,
      MeshBasicMaterial
    >;
    effects.play([6]);
    const version = position.version;

    effects.update(0);

    expect(position.version).toBe(version);
    expect(particles.material.opacity).toBe(0.9);
    expect(sweep.scale.x).toBeCloseTo(0.92, 12);
    expect(sweep.material.opacity).toBe(1);
    effects.dispose();
  });

  it('keeps child and pooled resource identities stable across repeated playback', () => {
    const effects = new EffectsManager();
    const children = [...effects.group.children] as Array<Points | Mesh>;
    const resources = children.map((child) => ({
      geometry: child.geometry,
      material: child.material,
    }));
    const particleGeometry = (children[0] as ParticlePool).geometry;
    const positionArray = particleGeometry.getAttribute('position').array;
    const velocityArray = particleGeometry.getAttribute('velocity').array;

    for (const rows of [[0], [2, 3, 4], [5, 6, 7, 8, 9, 10]]) {
      effects.play(rows);
      effects.update(0.1);
      expect(effects.group.children).toEqual(children);
      expect(
        effects.group.children.map((child) => {
          const renderable = child as Points | Mesh;
          return {
            geometry: renderable.geometry,
            material: renderable.material,
          };
        }),
      ).toEqual(resources);
      expect(particleGeometry.getAttribute('position').array).toBe(
        positionArray,
      );
      expect(particleGeometry.getAttribute('velocity').array).toBe(
        velocityArray,
      );
    }

    effects.dispose();
  });

  it('cycles dragon particles through every row beyond the four-sweep pool', () => {
    const effects = new EffectsManager();
    const particles = effects.group.children[0] as ParticlePool;
    const position = particles.geometry.getAttribute(
      'position',
    ) as BufferAttribute;
    const rows = [0, 2, 4, 6, 8, 10, 12, 14];

    effects.play(rows);

    expect(particles.geometry.drawRange.count).toBe(480);
    for (const [index, row] of rows.entries()) {
      expect(position.getY(index)).toBeCloseTo(
        (row - (ROWS - 1) / 2) * CELL_SIZE,
        6,
      );
    }
    expect(
      effects.group.children.slice(1).filter((sweep) => sweep.visible),
    ).toHaveLength(4);
    effects.dispose();
  });

  it.each([
    {
      label: 'valid play',
      invoke: (effects: EffectsManager) => effects.play([8, 9]),
    },
    {
      label: 'valid update',
      invoke: (effects: EffectsManager) => effects.update(0.1),
    },
    {
      label: 'empty play',
      invoke: (effects: EffectsManager) => effects.play([]),
    },
    {
      label: 'invalid play',
      invoke: (effects: EffectsManager) => effects.play([-1]),
    },
    {
      label: 'invalid update',
      invoke: (effects: EffectsManager) => effects.update(Number.NaN),
    },
  ])(
    'rejects $label after disposal without mutating pooled state',
    ({ invoke }) => {
      const effects = new EffectsManager();
      const children = [...effects.group.children];
      const particle = children[0] as ParticlePool;
      const position = particle.geometry.getAttribute(
        'position',
      ) as BufferAttribute;
      const sweeps = children.slice(1) as Array<
        Mesh<TorusGeometry, MeshBasicMaterial>
      >;
      effects.play([6, 7]);
      effects.update(0.1);
      effects.dispose();
      const positionSnapshot = Array.from(
        (position.array as Float32Array).subarray(0, 12),
      );
      const state = {
        drawCount: particle.geometry.drawRange.count,
        particleOpacity: particle.material.opacity,
        particleVisible: particle.visible,
        positionVersion: position.version,
        sweeps: sweeps.map((sweep) => ({
          opacity: sweep.material.opacity,
          scale: sweep.scale.x,
          visible: sweep.visible,
        })),
      };

      expect(() => invoke(effects)).toThrow('EffectsManager has been disposed');

      expect(effects.group.children).toEqual(children);
      expect(
        Array.from((position.array as Float32Array).subarray(0, 12)),
      ).toEqual(positionSnapshot);
      expect({
        drawCount: particle.geometry.drawRange.count,
        particleOpacity: particle.material.opacity,
        particleVisible: particle.visible,
        positionVersion: position.version,
        sweeps: sweeps.map((sweep) => ({
          opacity: sweep.material.opacity,
          scale: sweep.scale.x,
          visible: sweep.visible,
        })),
      }).toEqual(state);
    },
  );

  it('disposes every owned geometry and material exactly once', () => {
    const effects = new EffectsManager();
    const particle = effects.group.children[0] as ParticlePool;
    const sweeps = effects.group.children.slice(1) as Array<
      Mesh<TorusGeometry, MeshBasicMaterial>
    >;
    const disposals = [
      vi.spyOn(particle.geometry, 'dispose'),
      vi.spyOn(particle.material, 'dispose'),
      ...sweeps.flatMap((sweep) => [
        vi.spyOn(sweep.geometry, 'dispose'),
        vi.spyOn(sweep.material, 'dispose'),
      ]),
    ];

    effects.dispose();
    effects.dispose();

    for (const dispose of disposals) {
      expect(dispose).toHaveBeenCalledTimes(1);
    }
  });
});
