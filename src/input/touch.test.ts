import { beforeEach, describe, expect, it } from 'vitest';

import { TouchController } from './touch';

function pointer(
  target: Element,
  type: string,
  clientX: number,
  pointerId = 1,
): void {
  const event = new Event(type, { bubbles: true });
  Object.defineProperties(event, {
    clientX: { value: clientX },
    pointerId: { value: pointerId },
  });
  target.dispatchEvent(event);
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

  it('keeps the first pointer active when another pointer starts and ends', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    pointer(surface, 'pointerdown', 100, 1);
    pointer(surface, 'pointerdown', 400, 2);
    pointer(surface, 'pointerup', 448, 2);
    const afterForeignPointer = [...actions];
    pointer(surface, 'pointerup', 148, 1);
    controller.dispose();

    expect(afterForeignPointer).toEqual([]);
    expect(actions).toEqual(['moveRight', 'moveRight']);
  });

  it('does not cancel the active gesture for a different pointer', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
    });

    pointer(surface, 'pointerdown', 100, 1);
    pointer(surface, 'pointercancel', 0, 2);
    pointer(surface, 'pointerup', 124, 1);
    controller.dispose();

    expect(actions).toEqual(['moveRight']);
  });

  it('clears pointer ownership before dispatching gesture actions', () => {
    const actions: string[] = [];
    const controller = new TouchController(surface, controls, (action) => {
      actions.push(action);
      if (actions.length === 1) {
        pointer(surface, 'pointerdown', 200, 2);
      }
    });

    pointer(surface, 'pointerdown', 100, 1);
    pointer(surface, 'pointerup', 124, 1);
    pointer(surface, 'pointerup', 224, 2);
    controller.dispose();

    expect(actions).toEqual(['moveRight', 'moveRight']);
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

  it('handles a control button from the surface owner window realm', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const ownerDocument = iframe.contentDocument!;
    const childSurface = ownerDocument.createElement('div');
    const childControls = ownerDocument.createElement('nav');
    childControls.innerHTML = '<button data-action="hardDrop">硬降</button>';
    ownerDocument.body.append(childSurface, childControls);
    const actions: string[] = [];
    const controller = new TouchController(
      childSurface,
      childControls,
      (action) => {
        actions.push(action);
      },
    );

    childControls.querySelector<HTMLButtonElement>('button')!.click();

    expect(actions).toEqual(['hardDrop']);
    controller.dispose();
    iframe.remove();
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
