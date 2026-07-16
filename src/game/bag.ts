import type { PieceKind } from './types';

const KINDS: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

export class SevenBag {
  private queue: PieceKind[] = [];

  /** `random` must return Math.random-compatible values in the range [0, 1). */
  constructor(private readonly random: () => number = Math.random) {}

  next(): PieceKind {
    if (this.queue.length === 0) {
      this.refill();
    }

    const kind = this.queue.shift();
    if (kind === undefined) {
      throw new Error('Seven-bag unexpectedly empty');
    }

    return kind;
  }

  private refill(): void {
    const shuffled = [...KINDS];

    for (let index = shuffled.length - 1; index >= 1; index -= 1) {
      const swapIndex = Math.floor(this.random() * (index + 1));
      const current = shuffled[index]!;
      shuffled[index] = shuffled[swapIndex]!;
      shuffled[swapIndex] = current;
    }

    this.queue = shuffled;
  }
}
