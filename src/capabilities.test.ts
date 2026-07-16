import { afterEach, describe, expect, it, vi } from 'vitest';

import { supportsWebGL2 } from './capabilities';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('supportsWebGL2', () => {
  it('requests only a WebGL2 context and reports it as supported', () => {
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({} as WebGL2RenderingContext);

    expect(supportsWebGL2(document)).toBe(true);
    expect(getContext).toHaveBeenCalledOnce();
    expect(getContext).toHaveBeenCalledWith('webgl2');
  });

  it('reports a null WebGL2 context as unsupported', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(supportsWebGL2(document)).toBe(false);
  });

  it('contains context-access failures and reports them as unsupported', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    );

    expect(() => supportsWebGL2(document)).not.toThrow();
    expect(supportsWebGL2(document)).toBe(false);
  });
});
