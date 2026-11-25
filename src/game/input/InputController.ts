import { EMPTY_INPUT, type InputState } from '../simulation/types';
import { KEY_BINDINGS, PAUSE_KEYS, type Control } from './bindings';

const CODE_TO_CONTROL = new Map<string, Control>(
  (Object.entries(KEY_BINDINGS) as Array<[Control, readonly string[]]>).flatMap(([control, codes]) => codes.map((code) => [code, control] as const)),
);

/** Elements that own the keyboard: game keys are never captured while they have focus. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('[role="dialog"]') !== null;
}

/**
 * Collects held controls from keyboard and touch. Listeners exist only while gameplay is active
 * (`enable`/`disable`), so menus, dialogs and form fields keep normal keyboard behaviour.
 */
export class InputController {
  private readonly keys = new Set<Control>();
  private readonly touch = new Set<Control>();
  private enabled = false;

  constructor(private readonly onPauseKey: () => void) {}

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (PAUSE_KEYS.includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) this.onPauseKey();
      return;
    }
    const control = CODE_TO_CONTROL.get(event.code);
    if (!control) return;
    event.preventDefault(); // stops Space/arrows from scrolling or activating focused buttons
    this.keys.add(control);
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    const control = CODE_TO_CONTROL.get(event.code);
    if (control) this.keys.delete(control);
  };

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  disable() {
    if (!this.enabled) return;
    this.enabled = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.clear();
  }

  /** Releases everything (pause, blur): held keys must not keep acting after a resume. */
  clear() {
    this.keys.clear();
    this.touch.clear();
  }

  setTouch(control: Control, pressed: boolean) {
    if (!this.enabled) return;
    if (pressed) this.touch.add(control);
    else this.touch.delete(control);
  }

  read(): InputState {
    if (!this.enabled) return EMPTY_INPUT;
    const held = (c: Control) => this.keys.has(c) || this.touch.has(c);
    return {
      forward: held('forward'),
      turnLeft: held('turnLeft'),
      turnRight: held('turnRight'),
      fireFront: held('fireFront'),
      fireLeft: held('fireLeft'),
      fireRight: held('fireRight'),
    };
  }

  destroy() {
    this.disable();
  }
}
