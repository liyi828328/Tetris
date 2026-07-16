import type { GameAction } from '../game/types';

const ACTIONS_BY_KEY: Readonly<Record<string, GameAction>> = {
  ArrowLeft: 'moveLeft',
  ArrowRight: 'moveRight',
  ArrowUp: 'rotateClockwise',
  ArrowDown: 'rotateCounterClockwise',
  ' ': 'hardDrop',
  Escape: 'togglePause',
};

const NATIVE_INTERACTIVE_SELECTOR = [
  'button',
  'input',
  'select',
  'textarea',
  '[contenteditable]:not([contenteditable="false" i])',
].join(',');

function isNativeInteractiveTarget(target: EventTarget | null): boolean {
  if (target === null) {
    return false;
  }
  const ownerDocument = (target as Node).ownerDocument;
  const ElementConstructor = ownerDocument?.defaultView?.Element;
  return ElementConstructor !== undefined &&
    target instanceof ElementConstructor &&
    (target as Element).closest(NATIVE_INTERACTIVE_SELECTOR) !== null;
}

export function actionForKey(key: string): GameAction | null {
  return Object.hasOwn(ACTIONS_BY_KEY, key) ? ACTIONS_BY_KEY[key]! : null;
}

export class KeyboardController {
  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isNativeInteractiveTarget(event.target)) {
      return;
    }

    const action = actionForKey(event.key);
    if (action === null) {
      return;
    }
    event.preventDefault();
    if (
      event.repeat &&
      (action === 'hardDrop' || action === 'togglePause')
    ) {
      return;
    }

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
