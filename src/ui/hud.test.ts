import { beforeEach, describe, expect, it } from 'vitest';

import type { GamePhase, GameSnapshot } from '../game/types';
import { HUD } from './hud';

function snapshot(
  phase: GamePhase,
  overrides: Partial<GameSnapshot> = {},
): GameSnapshot {
  return {
    rows: [],
    active: null,
    next: 'T',
    score: 0,
    level: 1,
    combo: 0,
    totalCleared: 0,
    angularSpeed: 0.5,
    phase,
    ...overrides,
  };
}

function renderFixture(): HTMLElement {
  document.body.innerHTML = `
    <main data-root>
      <span data-score></span>
      <span data-high-score></span>
      <span data-level></span>
      <span data-combo></span>
      <span data-next-piece></span>
      <span data-status></span>
      <button data-restart hidden>重新开始</button>
    </main>
  `;
  return document.querySelector<HTMLElement>('[data-root]')!;
}

describe('HUD', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = renderFixture();
  });

  it('renders every field for a playing snapshot without mutating it', () => {
    const hud = new HUD(root);
    const state = snapshot('playing', {
      score: 42,
      level: 3,
      combo: 2,
      next: 'Z',
    });
    const before = structuredClone(state);

    hud.render(state, 1_234_567);

    expect(root.querySelector('[data-score]')!.textContent).toBe('000042');
    expect(root.querySelector('[data-high-score]')!.textContent)
      .toBe('1234567');
    expect(root.querySelector('[data-level]')!.textContent).toBe('3');
    expect(root.querySelector('[data-combo]')!.textContent).toBe('× 2');
    expect(root.querySelector('[data-next-piece]')!.textContent).toBe('Z');
    expect(root.querySelector('[data-status]')!.textContent).toBe('旋转中');
    expect(root.querySelector<HTMLElement>('[data-restart]')!.hidden).toBe(true);
    expect(state).toEqual(before);
  });

  it('updates the same elements across paused and game-over transitions', () => {
    const hud = new HUD(root);

    hud.render(snapshot('paused', { score: 0, next: 'I' }), 0);
    expect(root.querySelector('[data-score]')!.textContent).toBe('000000');
    expect(root.querySelector('[data-high-score]')!.textContent).toBe('000000');
    expect(root.querySelector('[data-status]')!.textContent).toBe('已暂停');
    expect(root.querySelector<HTMLElement>('[data-restart]')!.hidden).toBe(true);

    hud.render(snapshot('gameOver', { score: 9, next: 'O' }), 12);
    expect(root.querySelector('[data-score]')!.textContent).toBe('000009');
    expect(root.querySelector('[data-next-piece]')!.textContent).toBe('O');
    expect(root.querySelector('[data-status]')!.textContent).toBe('天工局终');
    expect(root.querySelector<HTMLElement>('[data-restart]')!.hidden).toBe(false);
    expect(root.querySelectorAll('[data-score]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-status]')).toHaveLength(1);
  });

  it('reports the selector for every missing required element', () => {
    for (const selector of [
      '[data-score]',
      '[data-high-score]',
      '[data-level]',
      '[data-combo]',
      '[data-next-piece]',
      '[data-status]',
      '[data-restart]',
    ]) {
      root = renderFixture();
      root.querySelector(selector)!.remove();

      expect(() => new HUD(root), selector).toThrow(
        `Missing HUD element: ${selector}`,
      );
    }
  });
});
