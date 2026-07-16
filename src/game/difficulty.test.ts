import { describe, expect, it } from 'vitest';

import {
  dampAngularSpeed,
  gravityMs,
  injectionInterval,
  levelForCleared,
  targetAngularSpeed,
} from './difficulty';

describe('levelForCleared', () => {
  it.each([
    [0, 1],
    [9, 1],
    [10, 2],
    [99, 10],
  ])('maps %i cleared rings to level %i', (cleared, level) => {
    expect(levelForCleared(cleared)).toBe(level);
  });
});

describe('gravityMs', () => {
  it('starts at 900 milliseconds for level 1', () => {
    expect(gravityMs(1)).toBe(900);
  });

  it('never increases as the level rises', () => {
    const timings = Array.from({ length: 50 }, (_, index) =>
      gravityMs(index + 1),
    );

    for (let index = 1; index < timings.length; index += 1) {
      expect(timings[index]).toBeLessThanOrEqual(timings[index - 1]!);
    }
  });

  it('has a floor of 120 milliseconds', () => {
    expect(gravityMs(99)).toBe(120);

    for (let level = 1; level <= 200; level += 1) {
      expect(gravityMs(level)).toBeGreaterThanOrEqual(120);
    }
  });
});

describe('injectionInterval', () => {
  it.each([
    [1, 8],
    [3, 7],
    [99, 3],
  ])('returns %i turns at level %i', (level, interval) => {
    expect(injectionInterval(level)).toBe(interval);
  });

  it('never increases and has a minimum of 3 turns', () => {
    const intervals = Array.from({ length: 100 }, (_, index) =>
      injectionInterval(index + 1),
    );

    for (let index = 1; index < intervals.length; index += 1) {
      expect(intervals[index]).toBeLessThanOrEqual(intervals[index - 1]!);
    }
    expect(Math.min(...intervals)).toBe(3);
  });
});

describe('targetAngularSpeed', () => {
  it.each([
    { heightRatio: 0.25, speed: 0.55 },
    { heightRatio: 0.9, speed: 0.16 },
  ])(
    'returns $speed rad/s at transition endpoint $heightRatio',
    ({ heightRatio, speed }) => {
      expect(targetAngularSpeed(heightRatio)).toBe(speed);
    },
  );

  it('is fast near the bottom, slows with height, and is slow at the top', () => {
    expect(targetAngularSpeed(0.1)).toBeCloseTo(0.55);
    expect(targetAngularSpeed(0.5)).toBeLessThan(targetAngularSpeed(0.25));
    expect(targetAngularSpeed(1)).toBeCloseTo(0.16);
  });

  it('clamps height ratios outside the board range', () => {
    expect(targetAngularSpeed(-1)).toBe(targetAngularSpeed(0));
    expect(targetAngularSpeed(2)).toBe(targetAngularSpeed(1));
  });

  it('never increases over sampled height ratios', () => {
    const speeds = Array.from({ length: 101 }, (_, index) =>
      targetAngularSpeed(index / 100),
    );

    for (let index = 1; index < speeds.length; index += 1) {
      expect(speeds[index]).toBeLessThanOrEqual(speeds[index - 1]!);
    }
  });
});

describe('dampAngularSpeed', () => {
  it('moves the current speed toward the target', () => {
    const damped = dampAngularSpeed(0.16, 0.55, 0.5);

    expect(damped).toBeGreaterThan(0.16);
    expect(damped).toBeLessThan(0.55);
  });

  it('returns the current speed when no time passes', () => {
    expect(dampAngularSpeed(0.16, 0.55, 0)).toBe(0.16);
  });

  it('approaches the target without overshooting', () => {
    const target = 0.55;
    let current = 0.16;

    for (let step = 0; step < 300; step += 1) {
      const next = dampAngularSpeed(current, target, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(current);
      expect(next).toBeLessThanOrEqual(target);
      current = next;
    }

    expect(current).toBeCloseTo(target, 2);
  });
});
