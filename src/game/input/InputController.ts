import { EMPTY_INPUT, type InputState } from '../simulation/types';
import { GAMEPAD_BINDINGS, GAMEPAD_PAUSE_BUTTON, KEY_BINDINGS, MOUSE_BINDINGS, PAUSE_KEYS, type Control } from './bindings';

const CODE_TO_CONTROL = new Map<string, Control>(
  (Object.entries(KEY_BINDINGS) as Array<[Control, readonly string[]]>).flatMap(([control, codes]) =>
    codes.map((code) => [code, control] as const),
  ),
);

const STICK_DEADZONE = 0.28;
const TRIGGER_THRESHOLD = 0.35;
/** An axis of an unknown device counts only after it has been seen this close to its centre. */
const AXIS_CENTRE = 0.15;
const FIRE_CONTROLS: ReadonlySet<Control> = new Set(['fireFront', 'fireLeft', 'fireRight', 'ability']);

/** Elements that own the keyboard: game keys are never captured while they have focus. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"]') !== null
  );
}

/**
 * Collects held controls from keyboard, touch, mouse (on canvas) and Gamepad API.
 * Listeners exist only while gameplay is active (`enable`/`disable`), so menus,
 * dialogs and form fields keep normal behaviour.
 */
export class InputController {
  private readonly keys = new Set<Control>();
  private readonly touch = new Set<Control>();
  private readonly mouse = new Set<Control>();
  private readonly mousePointers = new Map<number, Control>();
  /** Fire presses since the last read: a tap shorter than one step still fires once. */
  private readonly tapped = new Set<Control>();
  /** Device of the last pointer press: browsers send mouse events after every touch. */
  private lastPointerType = 'mouse';
  /** Axes of a non-standard gamepad that have been seen at rest, as "pad:axis". */
  private readonly centredAxes = new Set<string>();
  /** Pad buttons still held from the menu or the pause: the press on Play or Resume must not fire. */
  private readonly padStale = new Set<number>();
  /** True while a pad gave the last order: only then its loss stops the match. */
  padSteers = false;
  private enabled = false;
  private pauseHeldPrev = false;
  private mouseTarget: HTMLElement | null = null;

  constructor(private readonly onPauseKey: () => void) {}

  attachMouseTarget(el: HTMLElement | null) {
    if (this.mouseTarget === el) return;
    this.detachMouseListeners();
    this.mouseTarget = el;
    if (this.enabled) this.attachMouseListeners();
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (PAUSE_KEYS.includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) this.onPauseKey();
      return;
    }
    const control = CODE_TO_CONTROL.get(event.code);
    if (!control) return;
    this.padSteers = false;
    event.preventDefault(); // stops Space/arrows from scrolling or activating focused buttons
    this.keys.add(control);
    if (!event.repeat) this.tap(control);
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    const control = CODE_TO_CONTROL.get(event.code);
    if (control) this.keys.delete(control);
  };

  private readonly onPointerDown = (event: PointerEvent) => {
    this.lastPointerType = event.pointerType;
  };

  // Mouse events, not pointer events: a second button pressed while one is held sends no pointerdown.
  private readonly onMouseDown = (event: MouseEvent) => {
    if (!this.enabled || this.lastPointerType === 'touch') return;
    const control = MOUSE_BINDINGS[event.button];
    if (!control) return;
    event.preventDefault();
    this.mousePointers.set(event.button, control);
    this.mouse.add(control);
    this.tap(control);
  };

  private readonly onMouseUp = (event: MouseEvent) => {
    const control = this.mousePointers.get(event.button);
    if (!control) return;
    this.mousePointers.delete(event.button);
    if (![...this.mousePointers.values()].includes(control)) this.mouse.delete(control);
  };

  private readonly onContextMenu = (event: MouseEvent) => {
    if (this.enabled) event.preventDefault();
  };

  private attachMouseListeners() {
    if (!this.mouseTarget) return;
    window.addEventListener('pointerdown', this.onPointerDown, true);
    this.mouseTarget.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.mouseTarget.addEventListener('contextmenu', this.onContextMenu);
  }

  private detachMouseListeners() {
    if (this.mouseTarget) {
      this.mouseTarget.removeEventListener('mousedown', this.onMouseDown);
      this.mouseTarget.removeEventListener('contextmenu', this.onContextMenu);
    }
    window.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.mouse.clear();
    this.mousePointers.clear();
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.ignoreHeldPad();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.attachMouseListeners();
  }

  disable() {
    if (!this.enabled) return;
    this.enabled = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.detachMouseListeners();
    this.clear();
  }

  /** Releases everything (pause, blur): held keys must not keep acting after a resume. */
  clear() {
    this.keys.clear();
    this.touch.clear();
    this.mouse.clear();
    this.mousePointers.clear();
    this.tapped.clear();
  }

  /** Pad buttons that are down now do nothing until they are let go and pressed again. */
  ignoreHeldPad() {
    this.padStale.clear();
    this.activeGamepad()?.buttons.forEach((b, i) => b.pressed && this.padStale.add(i));
  }

  private tap(control: Control) {
    if (FIRE_CONTROLS.has(control)) this.tapped.add(control);
  }

  setTouch(control: Control, pressed: boolean) {
    if (!this.enabled) return;
    if (pressed) {
      this.padSteers = false;
      this.touch.add(control);
      this.tap(control);
    } else {
      this.touch.delete(control);
    }
  }

  /** Call once per frame, outside the simulation step, in every phase: Start toggles the pause on its press edge. */
  pollGamepadPause() {
    const pressed = Boolean(this.activeGamepad()?.buttons[GAMEPAD_PAUSE_BUTTON]?.pressed);
    const edge = pressed && !this.pauseHeldPrev;
    this.pauseHeldPrev = pressed;
    if (edge) this.onPauseKey();
    return edge;
  }

  /** A standard-mapping pad when there is one, otherwise the first connected device. */
  private activeGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    try {
      const pads = navigator.getGamepads().filter((pad): pad is Gamepad => pad?.connected === true);
      return pads.find((pad) => pad.mapping === 'standard') ?? pads[0] ?? null;
    } catch {
      return null; // blocked by a permissions policy
    }
  }

  private readAxis(pad: Gamepad, axis: number): number {
    const value = pad.axes[axis] ?? 0;
    if (pad.mapping === 'standard') return value;
    // Pedals, wheels and odd adapters can rest at -1, which would steer the ship with nobody touching it.
    const key = `${pad.index}:${axis}`;
    if (Math.abs(value) < AXIS_CENTRE) this.centredAxes.add(key);
    return this.centredAxes.has(key) ? value : 0;
  }

  private readGamepad(): InputState {
    const pad = this.activeGamepad();
    if (!pad) return EMPTY_INPUT;
    const x = this.readAxis(pad, 0);
    const y = this.readAxis(pad, 1);
    for (const i of this.padStale) if (!pad.buttons[i]?.pressed) this.padStale.delete(i);
    const held = (control: Control) =>
      GAMEPAD_BINDINGS[control].some((i) => !this.padStale.has(i) && (Boolean(pad.buttons[i]?.pressed) || (pad.buttons[i]?.value ?? 0) > TRIGGER_THRESHOLD));
    return {
      forward: y < -STICK_DEADZONE || held('forward'),
      turnLeft: x < -STICK_DEADZONE || held('turnLeft'),
      turnRight: x > STICK_DEADZONE || held('turnRight'),
      fireFront: held('fireFront'),
      fireLeft: held('fireLeft'),
      fireRight: held('fireRight'),
      ability: held('ability'),
    };
  }

  /** Input for one simulation step. Consumes the taps made since the previous read. */
  read(): InputState {
    if (!this.enabled) return EMPTY_INPUT;
    const gp = this.readGamepad();
    if (gp.forward || gp.turnLeft || gp.turnRight || gp.fireFront || gp.fireLeft || gp.fireRight) this.padSteers = true;
    const held = (c: Control) => this.keys.has(c) || this.touch.has(c) || this.mouse.has(c) || this.tapped.has(c) || gp[c];
    const state: InputState = {
      forward: held('forward'),
      turnLeft: held('turnLeft'),
      turnRight: held('turnRight'),
      fireFront: held('fireFront'),
      fireLeft: held('fireLeft'),
      fireRight: held('fireRight'),
      ability: held('ability'),
    };
    this.tapped.clear();
    return state;
  }

  destroy() {
    this.disable();
  }
}
