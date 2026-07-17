export const ROTATION_SPEED_PRESETS = [
  'slow',
  'moderate',
  'fast',
] as const;

export type RotationSpeedPreset = typeof ROTATION_SPEED_PRESETS[number];

export const DEFAULT_ROTATION_SPEED: RotationSpeedPreset = 'slow';

const MULTIPLIER_BY_PRESET: Readonly<Record<RotationSpeedPreset, number>> = {
  slow: 0.4,
  moderate: 0.7,
  fast: 1,
};

export function isRotationSpeedPreset(
  value: unknown,
): value is RotationSpeedPreset {
  return typeof value === 'string' &&
    Object.hasOwn(MULTIPLIER_BY_PRESET, value);
}

export function rotationSpeedMultiplier(
  preset: RotationSpeedPreset,
): number {
  return MULTIPLIER_BY_PRESET[preset];
}
