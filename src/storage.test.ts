import { describe, expect, it } from 'vitest';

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

    expect(first).toEqual({ highScore: 0, reducedMotion: false });
    expect(second).toEqual({ highScore: 0, reducedMotion: false });
    expect(first).not.toBe(second);
  });

  it('normalizes valid fields independently and rejects wrong shapes', () => {
    const load = (raw: string) => loadStoredState({
      getItem: () => raw,
      setItem: () => undefined,
    });

    expect(load('{"highScore":42.9,"reducedMotion":true}')).toEqual({
      highScore: 42,
      reducedMotion: true,
    });
    expect(load('{"highScore":-1,"reducedMotion":true}')).toEqual({
      highScore: 0,
      reducedMotion: true,
    });
    expect(load('{"highScore":"42","reducedMotion":"true"}')).toEqual({
      highScore: 0,
      reducedMotion: false,
    });
    expect(load('{"highScore":1e309,"reducedMotion":1}')).toEqual({
      highScore: 0,
      reducedMotion: false,
    });
    expect(load('[]')).toEqual({ highScore: 0, reducedMotion: false });
    expect(load('null')).toEqual({ highScore: 0, reducedMotion: false });
  });

  it('returns safe defaults for malformed JSON and storage read failures', () => {
    expect(loadStoredState({
      getItem: () => '{oops',
      setItem: () => undefined,
    })).toEqual({ highScore: 0, reducedMotion: false });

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
    })).toEqual({ highScore: 0, reducedMotion: false });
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
      ignored: 'field',
    } as StoredState & { ignored: string };

    saveStoredState(state, storage);

    expect(writtenKey).toBe('tiangong-cylindrical-tetris');
    expect(JSON.parse(writtenValue!)).toEqual({
      highScore: 42,
      reducedMotion: true,
    });
    expect(loadStoredState(storage)).toEqual({
      highScore: 42,
      reducedMotion: true,
    });
  });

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
      } as unknown as StoredState, storage);
    }

    expect(written.map((value) => JSON.parse(value))).toEqual(
      Array.from({ length: 4 }, () => ({
        highScore: 0,
        reducedMotion: false,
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
      });
      expect(() => saveStoredState({
        highScore: 10,
        reducedMotion: true,
      })).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', descriptor!);
    }
  });
});
