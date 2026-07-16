import type { GameAction } from '../game/types';

const TOUCH_BUTTON_ACTIONS = new Set<GameAction>([
  'rotateClockwise',
  'rotateCounterClockwise',
  'hardDrop',
  'togglePause',
]);

export class TouchController {
  private activePointer: { pointerId: number; startX: number } | null = null;

  private readonly onPointerdown = (event: PointerEvent): void => {
    if (this.activePointer !== null) {
      return;
    }

    this.activePointer = {
      pointerId: event.pointerId,
      startX: event.clientX,
    };
  };

  private readonly onPointerup = (event: PointerEvent): void => {
    if (
      this.activePointer === null ||
      event.pointerId !== this.activePointer.pointerId
    ) {
      return;
    }

    const delta = event.clientX - this.activePointer.startX;
    this.activePointer = null;
    const steps = Math.min(8, Math.floor(Math.abs(delta) / 24));
    const action: GameAction = delta < 0 ? 'moveLeft' : 'moveRight';

    for (let step = 0; step < steps; step += 1) {
      this.dispatch(action);
    }
  };

  private readonly onPointercancel = (event: PointerEvent): void => {
    if (event.pointerId === this.activePointer?.pointerId) {
      this.activePointer = null;
    }
  };

  private readonly onClick = (event: MouseEvent): void => {
    const target = event.target;
    const ElementConstructor = this.controls.ownerDocument.defaultView
      ?.Element;
    if (
      ElementConstructor === undefined ||
      !(target instanceof ElementConstructor)
    ) {
      return;
    }

    const button = (target as Element).closest<HTMLButtonElement>(
      'button[data-action]',
    );
    if (!button || !this.controls.contains(button)) {
      return;
    }

    const action = button.dataset.action;
    if (!TOUCH_BUTTON_ACTIONS.has(action as GameAction)) {
      return;
    }

    this.dispatch(action as GameAction);
  };

  constructor(
    private readonly surface: HTMLElement,
    private readonly controls: HTMLElement,
    private readonly dispatch: (action: GameAction) => void,
  ) {
    surface.addEventListener('pointerdown', this.onPointerdown);
    surface.addEventListener('pointerup', this.onPointerup);
    surface.addEventListener('pointercancel', this.onPointercancel);
    controls.addEventListener('click', this.onClick);
  }

  dispose(): void {
    this.surface.removeEventListener('pointerdown', this.onPointerdown);
    this.surface.removeEventListener('pointerup', this.onPointerup);
    this.surface.removeEventListener('pointercancel', this.onPointercancel);
    this.controls.removeEventListener('click', this.onClick);
    this.activePointer = null;
  }
}
