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

  it('renders one idempotent shell with the exact initial HUD and stage', () => {
    createAppShell(document);
    const root = createAppShell(document);
    const stage = root.querySelector<HTMLElement>('[data-touch-surface]');

    expect(root.querySelectorAll(':scope > main.game-shell')).toHaveLength(1);
    expect(root.querySelectorAll('[data-score]')).toHaveLength(1);
    expect(root.querySelector('[data-score]')!.textContent).toBe('000000');
    expect(root.querySelector('[data-high-score]')!.textContent).toBe('000000');
    expect(root.querySelector('[data-level]')!.textContent).toBe('1');
    expect(root.querySelector('[data-combo]')!.textContent).toBe('× 0');

    expect(stage?.tagName).toBe('SECTION');
    expect(stage?.getAttribute('aria-label')).toBe('3D 圆柱俄罗斯方块');
    expect(stage?.querySelector('.seal')?.textContent).toBe('天工');
    expect(stage?.querySelector('h1')?.textContent).toBe('天工局');
    expect(stage?.querySelector('[data-game-canvas]')).toBeInstanceOf(
      HTMLCanvasElement,
    );
    expect(stage?.querySelector('[data-status]')?.textContent).toBe('准备');
    expect(stage?.querySelector('[data-status]')?.getAttribute('role'))
      .toBe('status');

    const restart = stage?.querySelector<HTMLElement>('[data-restart]');
    expect(restart).toBeInstanceOf(HTMLButtonElement);
    expect(restart?.textContent).toBe('重新开始');
    expect(restart?.hidden).toBe(true);
  });

  it('renders the exact preview, reduced-motion input, and touch controls', () => {
    const root = createAppShell(document);

    expect(root.querySelector('[data-next-piece]')?.textContent).toBe('T');
    const reducedMotion = root.querySelector<HTMLInputElement>(
      '[data-reduced-motion]',
    );
    expect(reducedMotion).toBeInstanceOf(HTMLInputElement);
    expect(reducedMotion?.type).toBe('checkbox');
    expect(reducedMotion?.closest('label')?.textContent).toContain(
      '降低动态效果',
    );

    const controls = root.querySelector<HTMLElement>('[data-touch-controls]');
    expect(controls?.tagName).toBe('NAV');
    expect(controls?.getAttribute('aria-label')).toBe('触控操作');
    const buttons = [...controls!.querySelectorAll<HTMLButtonElement>(
      'button[data-action]',
    )];
    expect(buttons.map((button) => [
      button.dataset.action,
      button.textContent?.trim(),
    ])).toEqual([
      ['rotateClockwise', '顺转'],
      ['rotateCounterClockwise', '逆转'],
      ['hardDrop', '硬降'],
      ['togglePause', '暂停'],
    ]);
    expect(buttons.every((button) => button.type === 'button')).toBe(true);
    expect(root.querySelector('[data-action="softDrop"]')).toBeNull();
    expect(root.querySelector('[data-action="hold"]')).toBeNull();
    expect(root.textContent).not.toContain('软降');
    expect(root.textContent).not.toContain('暂存');
  });

  it('renders the rotation-speed radio group with slow selected', () => {
    const root = createAppShell(document);
    const form = root.querySelector<HTMLFormElement>('.rotation-speed-form');
    const control = root.querySelector<HTMLFieldSetElement>(
      '[data-rotation-speed-control]',
    );

    expect(form).toBeInstanceOf(HTMLFormElement);
    expect(control?.parentElement).toBe(form);
    expect(control).toBeInstanceOf(HTMLFieldSetElement);
    expect(control?.querySelector('legend')?.textContent?.trim()).toBe('转速');

    const inputs = [...control!.querySelectorAll<HTMLInputElement>(
      'input[data-rotation-speed]',
    )];
    expect(inputs.every((input) => input.form === form)).toBe(true);
    expect(inputs.map((input) => ({
      checked: input.checked,
      label: input.closest('label')?.textContent?.trim(),
      name: input.name,
      type: input.type,
      value: input.value,
    }))).toEqual([
      {
        checked: true,
        label: '慢',
        name: 'rotation-speed',
        type: 'radio',
        value: 'slow',
      },
      {
        checked: false,
        label: '适中',
        name: 'rotation-speed',
        type: 'radio',
        value: 'moderate',
      },
      {
        checked: false,
        label: '快速',
        name: 'rotation-speed',
        type: 'radio',
        value: 'fast',
      },
    ]);
  });

  it('throws when the app root is missing', () => {
    document.body.replaceChildren();

    expect(() => createAppShell(document)).toThrow('Missing #app root');
  });
});
