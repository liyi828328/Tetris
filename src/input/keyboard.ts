import type { GameAction } from '../game/types';

const ACTIONS_BY_KEY: Readonly<Record<string, GameAction>> = {
  ArrowLeft: 'moveLeft',
  ArrowRight: 'moveRight',
  ArrowUp: 'rotateClockwise',
  ArrowDown: 'rotateCounterClockwise',
  ' ': 'hardDrop',
  Escape: 'togglePause',
};

export function actionForKey(key: string): GameAction | null {
  return Object.hasOwn(ACTIONS_BY_KEY, key) ? ACTIONS_BY_KEY[key]! : null;
}

export class KeyboardController {
  private readonly onKeydown = (event: KeyboardEvent): void => {
    const action = actionForKey(event.key);
    if (action === null) {
      return;
    }

    event.preventDefault();
    this.dispatch(action);
  };

  constructor(
    private readonly target: Window,
    private readonly dispatch: (action: GameAction) => void,
  ) {
    target.addEventListener('keydown', this.onKeydown);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeydown);
  }
}
