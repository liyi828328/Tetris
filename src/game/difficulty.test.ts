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

  it.each([
    { level: 2, timing: 738 },
    { level: 3, timing: 605 },
    { level: 4, timing: 496 },
  ])('applies 0.82 decay at level $level', ({ level, timing }) => {
    expect(gravityMs(level)).toBe(timing);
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
    { level: 1, interval: 8 },
    { level: 2, interval: 8 },
    { level: 3, interval: 7 },
    { level: 99, interval: 3 },
  ])('uses an interval of $interval at level $level', ({ level, interval }) => {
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

  it('uses smoothstep interpolation inside the transition', () => {
    expect(targetAngularSpeed(0.5)).toBeCloseTo(
      0.42130177514792905,
      12,
    );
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
  it.each([
    {
      direction: 'accelerating',
      current: 0.16,
      target: 0.55,
      expected: 0.4065270179431375,
    },
    {
      direction: 'decelerating',
      current: 0.55,
      target: 0.16,
      expected: 0.3034729820568626,
    },
  ])(
    'uses a 0.5-second time constant while $direction',
    ({ current, target, expected }) => {
      expect(dampAngularSpeed(current, target, 0.5)).toBeCloseTo(
        expected,
        12,
      );
    },
  );

  it('returns the current speed when no time passes', () => {
    expect(dampAngularSpeed(0.16, 0.55, 0)).toBe(0.16);
  });

  it.each([
    { current: 0.16, target: 0.55 },
    { current: 0.55, target: 0.16 },
  ])(
    'approaches $target from $current without overshooting',
    ({ current: initial, target }) => {
      let current = initial;

      for (let step = 0; step < 300; step += 1) {
        const next = dampAngularSpeed(current, target, 1 / 60);
        expect(next).toBeGreaterThanOrEqual(Math.min(current, target));
        expect(next).toBeLessThanOrEqual(Math.max(current, target));
        current = next;
      }

      expect(current).toBeCloseTo(target, 2);
    },
  );
});
