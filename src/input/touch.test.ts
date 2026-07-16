import { beforeEach, describe, expect, it } from 'vitest';

import { TouchController } from './touch';

function pointer(target: Element, type: string, clientX: number): void {
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, clientX }),
  );
}

describe('TouchController', () => {
  let surface: HTMLElement;
  let controls: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = `
      <div data-surface></div>
      <nav data-controls>
        <button data-action="rotateClockwise"><span data-icon>顺转</span></button>
        <button data-action="rotateCounterClockwise">逆转</button>
        <button data-action="hardDrop">硬降</button>
        <button data-action="togglePause">暂停</button>
        <button data-action="moveLeft">伪造</button>
      </nav>
      <button data-outside data-action="hardDrop">外部</button>
    `;
    surface = document.querySelector<HTMLElement>('[data-surface]')!;
    controls = document.querySelector<HTMLElement>('[data-controls]')!;
  });

  it('converts horizontal gestures to thresholded, directed, capped steps', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    pointer(surface, 'pointerup', 200);
    pointer(surface, 'pointerdown', 100);
    pointer(surface, 'pointerup', 123);
    pointer(surface, 'pointerdown', 100);
    pointer(surface, 'pointerup', 76);
    pointer(surface, 'pointerdown', 100);
    pointer(surface, 'pointerup', 148);
    pointer(surface, 'pointerdown', 100);
    pointer(surface, 'pointerup', 500);
    pointer(surface, 'pointerup', 900);

    expect(actions).toEqual([
      'moveLeft',
      'moveRight',
      'moveRight',
      ...Array<string>(8).fill('moveRight'),
    ]);
    controller.dispose();
  });

  it('clears a pending gesture on pointercancel', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    pointer(surface, 'pointerdown', 100);
    pointer(surface, 'pointercancel', 100);
    pointer(surface, 'pointerup', 300);

    expect(actions).toEqual([]);
    controller.dispose();
  });

  it('delegates only the four approved button actions from within controls', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    controls.querySelector<HTMLElement>('[data-icon]')!.click();
    for (const action of [
      'rotateCounterClockwise',
      'hardDrop',
      'togglePause',
      'moveLeft',
    ]) {
      controls.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!
        .click();
    }
    document.querySelector<HTMLButtonElement>('[data-outside]')!.click();

    expect(actions).toEqual([
      'rotateClockwise',
      'rotateCounterClockwise',
      'hardDrop',
      'togglePause',
    ]);
    controller.dispose();
  });

  it('removes every listener and can be disposed repeatedly', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    pointer(surface, 'pointerdown', 100);
    controller.dispose();
    controller.dispose();
    pointer(surface, 'pointerup', 300);
    controls.querySelector<HTMLButtonElement>('[data-action="hardDrop"]')!
      .click();

    expect(actions).toEqual([]);
  });
});
