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
  });
});
