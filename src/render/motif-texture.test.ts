import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasTexture, SRGBColorSpace } from 'three';

import { TRIGRAM_GLYPHS, createLeiwenTexture } from './motif-texture';

function fakeContext(): CanvasRenderingContext2D {
  return {
    beginPath: vi.fn(),
    closePath: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('motif texture', () => {
  it('exports each trigram glyph exactly once in the approved order', () => {
    expect(TRIGRAM_GLYPHS).toEqual([
      '乾',
      '坎',
      '艮',
      '震',
      '巽',
      '离',
      '坤',
      '兑',
    ]);
    expect(new Set(TRIGRAM_GLYPHS)).toHaveLength(8);
  });

  it('throws a clear error when a 2D canvas context is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(() => createLeiwenTexture()).toThrow(
      'Unable to create leiwen texture: 2D canvas context unavailable',
    );
  });

  it('creates a 128px sRGB canvas texture', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext(),
    );

    const texture = createLeiwenTexture();

    expect(texture).toBeInstanceOf(CanvasTexture);
    expect(texture.image).toBeInstanceOf(HTMLCanvasElement);
    expect(texture.image.width).toBe(128);
    expect(texture.image.height).toBe(128);
    expect(texture.colorSpace).toBe(SRGBColorSpace);
    texture.dispose();
  });

  it('uses a white base so instance colors remain visible after multiplication', () => {
    const context = fakeContext();
    const fills: string[] = [];
    context.fillRect = vi.fn(() => {
      fills.push(String(context.fillStyle));
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context,
    );

    const texture = createLeiwenTexture();

    expect(fills[0]).toBe('#ffffff');
    texture.dispose();
  });
});
