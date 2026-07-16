import { beforeEach, describe, expect, it } from 'vitest';

import { createAppShell } from './app';

describe('createAppShell', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('renders the game canvas and HUD labels', () => {
    const root = createAppShell(document);

    expect(root.querySelector('[data-game-canvas]')).toBeInstanceOf(
      HTMLCanvasElement,
    );
    expect(root.textContent).toContain('分数');
    expect(root.textContent).toContain('境界');
    expect(root.textContent).toContain('下一枚');
    expect([
      root.querySelector('[data-score]'),
      root.querySelector('[data-level]'),
      root.querySelector('[data-combo]'),
    ]).not.toContain(null);
    expect(root.querySelector('[data-next-piece]')).not.toBeNull();
  });

  it('throws when the app root is missing', () => {
    document.body.replaceChildren();

    expect(() => createAppShell(document)).toThrow('Missing #app root');
  });
});
