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
