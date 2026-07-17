import { describe, expect, it } from 'vitest';

import { ROTATION_SPEED_PRESETS } from './rotation-speed';
import {
  loadStoredState,
  saveStoredState,
  type StoredState,
} from './storage';

describe('loadStoredState', () => {
  it('returns a fresh default when storage is missing the state', () => {
    const storage = {
      getItem: () => null,
      setItem: () => undefined,
    };

    const first = loadStoredState(storage);
    const second = loadStoredState(storage);

    expect(first).toEqual({
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    });
    expect(second).toEqual({
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    });
    expect(first).not.toBe(second);
  });

  it('normalizes valid fields independently and rejects wrong shapes', () => {
    const load = (raw: string) => loadStoredState({
      getItem: () => raw,
      setItem: () => undefined,
    });

    expect(load('{"highScore":42.9,"reducedMotion":true,"rotationSpeed":"fast"}')).toEqual({
      highScore: 42,
      reducedMotion: true,
      rotationSpeed: 'fast',
    });
    expect(load('{"highScore":7,"reducedMotion":true,"rotationSpeed":"turbo"}')).toEqual({
      highScore: 7,
      reducedMotion: true,
      rotationSpeed: 'slow',
    });
    expect(load('{"highScore":-1,"reducedMotion":true}')).toEqual({
      highScore: 0,
      reducedMotion: true,
      rotationSpeed: 'slow',
    });
    expect(load('{"highScore":"42","reducedMotion":"true"}')).toEqual({
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    });
    expect(load('{"highScore":1e309,"reducedMotion":1}')).toEqual({
      highScore: 0,
      reducedMotion: false,
      rotationSpeed: 'slow',
    });
    expect(load('[]')).toEqual({ highScore: 0, reducedMotion: false, rotationSpeed: 'slow' });
    expect(load('null')).toEqual({ highScore: 0, reducedMotion: false, rotationSpeed: 'slow' });
  });

  it('returns safe defaults for malformed JSON and storage read failures', () => {
    expect(loadStoredState({
      getItem: () => '{oops',
      setItem: () => undefined,
    })).toEqual({ highScore: 0, reducedMotion: false, rotationSpeed: 'slow' });

    expect(() => loadStoredState({
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => undefined,
    })).not.toThrow();
    expect(loadStoredState({
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => undefined,
    })).toEqual({ highScore: 0, reducedMotion: false, rotationSpeed: 'slow' });
  });
});

describe('saveStoredState', () => {
  it('writes the exact key and round-trips only normalized state fields', () => {
    let writtenKey = '';
    let writtenValue: string | null = null;
    const storage = {
      getItem: (key: string) => key === writtenKey ? writtenValue : null,
      setItem: (key: string, value: string) => {
        writtenKey = key;
        writtenValue = value;
      },
    };
    const state = {
      highScore: 42.9,
      reducedMotion: true,
      rotationSpeed: 'moderate',
      ignored: 'field',
    } as StoredState & { ignored: string };

    saveStoredState(state, storage);

    expect(writtenKey).toBe('tiangong-cylindrical-tetris');
    expect(JSON.parse(writtenValue!)).toEqual({
      highScore: 42,
      reducedMotion: true,
      rotationSpeed: 'moderate',
    });
    expect(loadStoredState(storage)).toEqual({
      highScore: 42,
      reducedMotion: true,
      rotationSpeed: 'moderate',
    });
  });

  it.each(ROTATION_SPEED_PRESETS)(
    'round-trips the %s rotation speed preset',
    (rotationSpeed) => {
      let writtenValue: string | null = null;
      const storage = {
        getItem: () => writtenValue,
        setItem: (_key: string, value: string) => {
          writtenValue = value;
        },
      };

      saveStoredState({
        highScore: 12,
        reducedMotion: false,
        rotationSpeed,
      }, storage);

      expect(loadStoredState(storage).rotationSpeed).toBe(rotationSpeed);
    },
  );

  it('never persists invalid scores or non-literal reduced motion', () => {
    const written: string[] = [];
    const storage = {
      getItem: () => null,
      setItem: (_key: string, value: string) => {
        written.push(value);
      },
    };

    for (const highScore of [Number.NaN, Number.POSITIVE_INFINITY, -1, '42']) {
      saveStoredState({
        highScore,
        reducedMotion: 'true',
        rotationSpeed: 'slow',
      } as unknown as StoredState, storage);
    }

    expect(written.map((value) => JSON.parse(value))).toEqual(
      Array.from({ length: 4 }, () => ({
        highScore: 0,
        reducedMotion: false,
        rotationSpeed: 'slow',
      })),
    );
  });

  it('swallows storage write failures', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('blocked', 'QuotaExceededError');
      },
    };

    expect(() => saveStoredState({
      highScore: 10,
      reducedMotion: false,
      rotationSpeed: 'slow',
    }, storage)).not.toThrow();
  });
});

describe('default localStorage safety boundary', () => {
  it('contains exceptions thrown while reading the localStorage property', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });

    try {
      expect(loadStoredState()).toEqual({
        highScore: 0,
        reducedMotion: false,
        rotationSpeed: 'slow',
      });
      expect(() => saveStoredState({
        highScore: 10,
        reducedMotion: true,
        rotationSpeed: 'slow',
      })).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', descriptor!);
    }
  });
});
