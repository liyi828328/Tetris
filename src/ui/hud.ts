import type { GamePhase, GameSnapshot } from '../game/types';

const STATUS_BY_PHASE: Readonly<Record<GamePhase, string>> = {
  playing: '旋转中',
  paused: '已暂停',
  gameOver: '天工局终',
};

function requiredElement<T extends HTMLElement>(
  root: HTMLElement,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing HUD element: ${selector}`);
  }

  return element;
}

function paddedScore(value: number): string {
  return String(value).padStart(6, '0');
}

export class HUD {
  private readonly score: HTMLElement;
  private readonly highScore: HTMLElement;
  private readonly level: HTMLElement;
  private readonly combo: HTMLElement;
  private readonly next: HTMLElement;
  private readonly status: HTMLElement;
  private readonly restart: HTMLElement;

  constructor(root: HTMLElement) {
    this.score = requiredElement(root, '[data-score]');
    this.highScore = requiredElement(root, '[data-high-score]');
    this.level = requiredElement(root, '[data-level]');
    this.combo = requiredElement(root, '[data-combo]');
    this.next = requiredElement(root, '[data-next-piece]');
    this.status = requiredElement(root, '[data-status]');
    this.restart = requiredElement(root, '[data-restart]');
  }

  render(snapshot: GameSnapshot, highScore: number): void {
    this.score.textContent = paddedScore(snapshot.score);
    this.highScore.textContent = paddedScore(highScore);
    this.level.textContent = String(snapshot.level);
    this.combo.textContent = `× ${snapshot.combo}`;
    this.next.textContent = snapshot.next;
    this.status.textContent = STATUS_BY_PHASE[snapshot.phase];
    this.restart.hidden = snapshot.phase !== 'gameOver';
  }
}
