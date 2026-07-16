const MIN_GRAVITY_MS = 120;
const FAST_ANGULAR_SPEED = 0.55;
const SLOW_ANGULAR_SPEED = 0.16;
const DAMP_TIME_SECONDS = 0.5;

/** Callers provide a nonnegative integer number of cleared rings. */
export function levelForCleared(totalCleared: number): number {
  return Math.floor(totalCleared / 10) + 1;
}

/** Callers provide a level greater than or equal to 1. */
export function gravityMs(level: number): number {
  return Math.max(
    MIN_GRAVITY_MS,
    Math.round(900 * 0.82 ** (level - 1)),
  );
}

/** Callers provide a level greater than or equal to 1. */
export function injectionInterval(level: number): number {
  return Math.max(3, 8 - Math.floor((level - 1) / 2));
}

function smoothstep(value: number): number {
  const t = Math.max(0, Math.min(1, (value - 0.25) / (0.9 - 0.25)));
  return t * t * (3 - 2 * t);
}

export function targetAngularSpeed(heightRatio: number): number {
  const t = smoothstep(heightRatio);
  return FAST_ANGULAR_SPEED + (SLOW_ANGULAR_SPEED - FAST_ANGULAR_SPEED) * t;
}

/** Callers provide a nonnegative delta in seconds. */
export function dampAngularSpeed(
  current: number,
  target: number,
  deltaSeconds: number,
): number {
  const factor = 1 - Math.exp(-deltaSeconds / DAMP_TIME_SECONDS);
  return current + (target - current) * factor;
}
