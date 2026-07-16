export interface StoredState {
  highScore: number;
  reducedMotion: boolean;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const STORAGE_KEY = 'tiangong-cylindrical-tetris';

function defaults(): StoredState {
  return { highScore: 0, reducedMotion: false };
}

function normalizedHighScore(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }

  return value === 0 ? 0 : Math.floor(value);
}

function normalize(value: unknown): StoredState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return defaults();
  }

  const record = value as Record<string, unknown>;
  return {
    highScore: normalizedHighScore(record.highScore),
    reducedMotion: record.reducedMotion === true,
  };
}

function defaultStorage(): StorageLike | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadStoredState(storage?: StorageLike): StoredState {
  try {
    const raw = (storage ?? defaultStorage())?.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return defaults();
    }

    return normalize(JSON.parse(raw) as unknown);
  } catch {
    return defaults();
  }
}

export function saveStoredState(
  state: StoredState,
  storage?: StorageLike,
): void {
  try {
    (storage ?? defaultStorage())?.setItem(
      STORAGE_KEY,
      JSON.stringify(normalize(state)),
    );
  } catch {
    // Storage is optional persistence; failures must not stop play.
  }
}
