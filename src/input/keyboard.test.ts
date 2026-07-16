import { describe, expect, it } from 'vitest';

import { actionForKey, KeyboardController } from './keyboard';

describe('actionForKey', () => {
  it('maps only the approved keyboard keys', () => {
    expect(actionForKey('ArrowLeft')).toBe('moveLeft');
    expect(actionForKey('ArrowRight')).toBe('moveRight');
    expect(actionForKey('ArrowUp')).toBe('rotateClockwise');
    expect(actionForKey('ArrowDown')).toBe('rotateCounterClockwise');
    expect(actionForKey(' ')).toBe('hardDrop');
    expect(actionForKey('Escape')).toBe('togglePause');

    for (const key of [
      'c',
      's',
      'C',
      'Shift',
      'Enter',
      'Space',
      'Spacebar',
      'w',
      'a',
      'd',
      'W',
      'A',
      'S',
      'D',
      '',
    ]) {
      expect(actionForKey(key), key).toBeNull();
    }
  });

  it.each(['toString', 'constructor', '__proto__'])(
    'rejects inherited object key %s',
    (key) => {
      expect(actionForKey(key)).toBeNull();
    },
  );
});

describe('KeyboardController', () => {
  it('prevents default and dispatches once for every approved keydown', () => {
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const approved = [
      ['ArrowLeft', 'moveLeft'],
      ['ArrowRight', 'moveRight'],
      ['ArrowUp', 'rotateClockwise'],
      ['ArrowDown', 'rotateCounterClockwise'],
      [' ', 'hardDrop'],
      ['Escape', 'togglePause'],
    ] as const;

    for (const [key] of approved) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented, key).toBe(true);
    }

    const repeat = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      cancelable: true,
      repeat: true,
    });
    window.dispatchEvent(repeat);

    expect(repeat.defaultPrevented).toBe(true);
    expect(actions).toEqual([
      ...approved.map(([, action]) => action),
      'moveLeft',
    ]);
    controller.dispose();
  });

  it('ignores unknown keys without preventing default', () => {
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key: 'Space',
      cancelable: true,
    });

    window.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(false);
    expect(actions).toEqual([]);
  });

  it.each(['toString', 'constructor', '__proto__'])(
    'ignores inherited object key %s without preventing default',
    (key) => {
      const actions: unknown[] = [];
      const controller = new KeyboardController(window, (action) => {
        actions.push(action);
      });
      const event = new KeyboardEvent('keydown', {
        key,
        cancelable: true,
      });

      window.dispatchEvent(event);
      controller.dispose();

      expect(event.defaultPrevented).toBe(false);
      expect(actions).toEqual([]);
    },
  );

  it.each([
    [
      'checkbox',
      '<label><input data-focus type="checkbox"></label>',
      '[data-focus]',
      '[data-focus]',
    ],
    [
      'restart button',
      '<button data-focus data-restart>重新开始</button>',
      '[data-focus]',
      '[data-focus]',
    ],
    [
      'touch-control button',
      '<nav><button data-focus data-action="hardDrop"><span data-target>硬降</span></button></nav>',
      '[data-focus]',
      '[data-target]',
    ],
    [
      'select',
      '<select data-focus><option>一</option></select>',
      '[data-focus]',
      '[data-focus]',
    ],
    [
      'textarea',
      '<textarea data-focus></textarea>',
      '[data-focus]',
      '[data-focus]',
    ],
    [
      'contenteditable descendant',
      '<div data-focus contenteditable="true" tabindex="0"><span data-target>编辑</span></div>',
      '[data-focus]',
      '[data-target]',
    ],
  ])(
    'leaves Space to the focused native %s',
    (_name, markup, focusSelector, targetSelector) => {
      document.body.innerHTML = markup;
      const focusTarget = document.querySelector<HTMLElement>(focusSelector)!;
      const eventTarget = document.querySelector<HTMLElement>(targetSelector)!;
      const actions: string[] = [];
      let clicks = 0;
      focusTarget.addEventListener('click', () => {
        clicks += 1;
      });
      focusTarget.focus();
      const controller = new KeyboardController(window, (action) => {
        actions.push(action);
      });
      const event = new KeyboardEvent('keydown', {
        key: ' ',
        bubbles: true,
        cancelable: true,
      });

      eventTarget.dispatchEvent(event);
      controller.dispose();
      if (!event.defaultPrevented) {
        focusTarget.click();
      }

      expect(document.activeElement).toBe(focusTarget);
      expect(event.defaultPrevented).toBe(false);
      expect(actions).toEqual([]);
      expect(clicks).toBe(1);
    },
  );

  it('ignores non-Space actions from a nested interactive target', () => {
    document.body.innerHTML = `
      <button data-focus><span data-target>重新开始</span></button>
    `;
    const button = document.querySelector<HTMLButtonElement>('[data-focus]')!;
    const target = document.querySelector<HTMLElement>('[data-target]')!;
    const actions: string[] = [];
    button.focus();
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });

    target.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(false);
    expect(actions).toEqual([]);
  });

  it('leaves Space to an input from the controller window realm', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const ownerWindow = iframe.contentWindow!;
    const input = iframe.contentDocument!.createElement('input');
    iframe.contentDocument!.body.append(input);
    const actions: string[] = [];
    const controller = new KeyboardController(ownerWindow, (action) => {
      actions.push(action);
    });
    const event = new (ownerWindow as Window & typeof globalThis)
      .KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    });

    input.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(actions).toEqual([]);
    controller.dispose();
    iframe.remove();
  });

  it('ignores a keydown that an earlier listener already prevented', () => {
    document.body.innerHTML = '<canvas data-target></canvas>';
    const target = document.querySelector<HTMLCanvasElement>('[data-target]')!;
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();

    target.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(true);
    expect(actions).toEqual([]);
  });

  it.each([
    ['ArrowLeft', 'moveLeft'],
    ['ArrowRight', 'moveRight'],
    ['ArrowUp', 'rotateClockwise'],
    ['ArrowDown', 'rotateCounterClockwise'],
  ])('continues dispatching repeat keydown %s', (key, expectedAction) => {
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key,
      cancelable: true,
      repeat: true,
    });

    window.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(true);
    expect(actions).toEqual([expectedAction]);
  });

  it.each([
    [' ', 'hardDrop'],
    ['Escape', 'togglePause'],
  ])('ignores repeat keydown %s for one-shot action %s', (key) => {
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key,
      cancelable: true,
      repeat: true,
    });

    window.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(true);
    expect(actions).toEqual([]);
  });

  it.each([
    ['body', '<canvas></canvas>', 'body'],
    ['canvas', '<canvas data-target></canvas>', '[data-target]'],
    ['stage', '<section data-target></section>', '[data-target]'],
  ])('still handles approved keys targeted at the %s', (_name, markup, selector) => {
    document.body.innerHTML = markup;
    const target = document.querySelector<HTMLElement>(selector)!;
    const actions: string[] = [];
    const controller = new KeyboardController(window, (action) => {
      actions.push(action);
    });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });

    target.dispatchEvent(event);
    controller.dispose();

    expect(event.defaultPrevented).toBe(true);
    expect(actions).toEqual(['moveLeft']);
  });

  it('disposes only its listener and remains safe when disposed twice', () => {
    const firstActions: string[] = [];
    const secondActions: string[] = [];
    const first = new KeyboardController(window, (action) => {
      firstActions.push(action);
    });
    const second = new KeyboardController(window, (action) => {
      secondActions.push(action);
    });

    first.dispose();
    first.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(firstActions).toEqual([]);
    expect(secondActions).toEqual(['togglePause']);
    second.dispose();
  });
});
