import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ROTATION_SPEED,
  isRotationSpeedPreset,
  ROTATION_SPEED_PRESETS,
  rotationSpeedMultiplier,
} from './rotation-speed';

describe('rotation speed presets', () => {
  it('keeps the displayed order and defaults to slow', () => {
    expect(ROTATION_SPEED_PRESETS).toEqual(['slow', 'moderate', 'fast']);
    expect(DEFAULT_ROTATION_SPEED).toBe('slow');
  });

  it.each([
    ['slow', 0.4],
    ['moderate', 0.7],
    ['fast', 1],
  ] as const)('maps %s to a %f multiplier', (preset, multiplier) => {
    expect(rotationSpeedMultiplier(preset)).toBe(multiplier);
  });

  it('accepts only the three exact stored values', () => {
    for (const preset of ROTATION_SPEED_PRESETS) {
      expect(isRotationSpeedPreset(preset)).toBe(true);
    }
    for (const value of ['', 'medium', 'slow ', 1, null, undefined, {}]) {
      expect(isRotationSpeedPreset(value)).toBe(false);
    }
  });
});
