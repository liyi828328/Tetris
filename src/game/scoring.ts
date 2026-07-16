const BASE = [0, 100, 300, 600, 1_000] as const;

/**
 * Callers provide nonnegative integers for rings and combo, and a level of
 * at least 1.
 */
export function scoreForClear(
  rings: number,
  level: number,
  combo: number,
): number {
  if (rings <= 0) {
    return 0;
  }

  const base = rings <= 4 ? BASE[rings]! : 1_000 + (rings - 4) * 400;
  const comboBonus = combo >= 2 ? 50 * combo : 0;
  return (base + comboBonus) * level;
}
