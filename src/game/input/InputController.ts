import { EMPTY_INPUT, type InputState } from '../simulation/types';
import { CREW_KEYS, CREW_PAD, GAMEPAD_BINDINGS, GAMEPAD_PAUSE_BUTTON, KEY_BINDINGS, MOUSE_BINDINGS, PAUSE_KEYS, type Control, type CrewButton } from './bindings';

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
const CODE_TO_CREW = new Map<string, CrewButton>((Object.entries(CREW_KEYS) as Array<[CrewButton, readonly string[]]>).flatMap(([button, codes]) => codes.map((code) => [code, button] as const)));
/** Radians the camera turns for a pixel of the mouse. */
const MOUSE_LOOK = 0.0032;

/** What the hands tell a pirate on foot, before anybody knows which way the camera looks. */
export interface CrewHands {
  /** To the right of the screen and into it, each from -1 to 1. */
  x: number;
  y: number;
  run: boolean;
  jump: boolean;
  use: boolean;
  act: boolean;
  /** Pressed since the last read. */
  swap: boolean;
  camera: boolean;
  guard: boolean;
  shoot: boolean;
  dodge: boolean;
  grapple: boolean;
}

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
  /** A voyage: the same hands also move a pirate (see bindings.ts for what changes). */
  crewMode = false;
  private readonly crewKeys = new Set<CrewButton>();
  private readonly crewTouch = new Set<CrewButton>();
  private readonly crewTaps = new Set<CrewButton>();
  private crewPadPrev = new Set<CrewButton>();
  private touchMove = { x: 0, y: 0 };
  private touchLook = { x: 0, y: 0 };
  /** Turn of the camera asked for since the last frame, in radians: to the right, and down. */
  private looked = { yaw: 0, pitch: 0 };
  private locked = false;
  /** The browser took the mouse back (Esc under pointer lock sends no key). */
  onUnlock: (() => void) | null = null;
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
    const button = this.crewMode ? CODE_TO_CREW.get(event.code) : undefined;
    if (!control && !button) return;
    this.padSteers = false;
    event.preventDefault(); // stops Space/arrows from scrolling or activating focused buttons
    if (button) {
      this.crewKeys.add(button);
      if (!event.repeat) this.crewTaps.add(button);
    }
    if (!control) return;
    this.keys.add(control);
    if (!event.repeat) this.tap(control);
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    const control = CODE_TO_CONTROL.get(event.code);
    if (control) this.keys.delete(control);
    const button = CODE_TO_CREW.get(event.code);
    if (button) this.crewKeys.delete(button);
  };

  private readonly onMouseMove = (event: MouseEvent) => {
    // The mouse turns the camera while the page holds it, or while the right button drags.
    if (!this.crewMode || !this.enabled || (!this.locked && !(event.buttons & 2))) return;
    this.looked.yaw += event.movementX * MOUSE_LOOK;
    this.looked.pitch += event.movementY * MOUSE_LOOK;
  };

  private readonly onLockChange = () => {
    const was = this.locked;
    this.locked = this.mouseTarget !== null && document.pointerLockElement === this.mouseTarget;
    if (was && !this.locked && this.enabled) this.onUnlock?.();
  };

  /** Asks the browser for the mouse, so that it can turn the camera without leaving the window. */
  private lockMouse() {
    if (!this.crewMode || this.locked || this.lastPointerType !== 'mouse' || !this.mouseTarget?.requestPointerLock) return;
    try {
      void Promise.resolve(this.mouseTarget.requestPointerLock()).catch(() => {});
    } catch {
      // Not allowed here: the right button still drags the camera.
    }
  }

  private unlockMouse() {
    if (this.locked && typeof document !== 'undefined') document.exitPointerLock?.();
    this.locked = false;
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    this.lastPointerType = event.pointerType;
  };

  // Mouse events, not pointer events: a second button pressed while one is held sends no pointerdown.
  private readonly onMouseDown = (event: MouseEvent) => {
    if (!this.enabled || this.lastPointerType === 'touch') return;
    const control = MOUSE_BINDINGS[event.button];
    if (!control) return;
    event.preventDefault();
    if (event.button === 0) this.lockMouse();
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
    window.addEventListener('mousemove', this.onMouseMove);
    if (typeof document !== 'undefined') document.addEventListener('pointerlockchange', this.onLockChange);
    this.mouseTarget.addEventListener('contextmenu', this.onContextMenu);
  }

  private detachMouseListeners() {
    if (this.mouseTarget) {
      this.mouseTarget.removeEventListener('mousedown', this.onMouseDown);
      this.mouseTarget.removeEventListener('contextmenu', this.onContextMenu);
    }
    window.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    if (typeof document !== 'undefined') document.removeEventListener('pointerlockchange', this.onLockChange);
    this.unlockMouse();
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
    this.crewKeys.clear();
    this.crewTouch.clear();
    this.crewTaps.clear();
    this.touchMove = { x: 0, y: 0 };
    this.touchLook = { x: 0, y: 0 };
    this.looked = { yaw: 0, pitch: 0 };
  }

  /* ---- a pirate on foot */

  /** A button of the touch controls for the pirate. */
  setCrewTouch(button: CrewButton, pressed: boolean) {
    if (!this.enabled) return;
    if (pressed) {
      this.padSteers = false;
      this.crewTouch.add(button);
      this.crewTaps.add(button);
    } else {
      this.crewTouch.delete(button);
    }
  }

  /** The stick of the touch controls, while a pirate is on foot: right and up, each -1 to 1. */
  setTouchMove(x: number, y: number) {
    this.touchMove = this.enabled ? { x, y } : { x: 0, y: 0 };
  }

  /** The stick of the touch controls while it aims a gun: how fast the camera turns, each -1 to 1. */
  setTouchLook(x: number, y: number) {
    this.touchLook = this.enabled ? { x, y } : { x: 0, y: 0 };
  }

  /** A finger dragged the camera round. */
  addLook(yaw: number, pitch: number) {
    if (!this.enabled) return;
    this.looked.yaw += yaw;
    this.looked.pitch += pitch;
  }

  /** Turn of the camera since the last frame; the sticks and keys add theirs for `dt` seconds. */
  takeLook(dt: number): { yaw: number; pitch: number } {
    const out = this.looked;
    this.looked = { yaw: 0, pitch: 0 };
    if (!this.enabled || !this.crewMode) return { yaw: 0, pitch: 0 };
    const turn = (this.crewKeys.has('lookRight') ? 1 : 0) - (this.crewKeys.has('lookLeft') ? 1 : 0);
    out.yaw += (turn * 2.4 + this.touchLook.x * 2.2) * dt;
    out.pitch += this.touchLook.y * 1.2 * dt;
    const pad = this.activeGamepad();
    if (pad) {
      const [x, y] = [this.readAxis(pad, 2), this.readAxis(pad, 3)];
      if (Math.abs(x) > STICK_DEADZONE) out.yaw += x * 2.8 * dt;
      if (Math.abs(y) > STICK_DEADZONE) out.pitch += y * 1.6 * dt;
    }
    return out;
  }

  /** What the hands tell the pirate in this step. Consumes the taps since the last read. */
  private grappleHeld = false;
  readCrew(): CrewHands {
    const none = { x: 0, y: 0, run: false, jump: false, use: false, act: false, swap: false, camera: false, guard: false, shoot: false, dodge: false, grapple: false };
    if (!this.enabled || !this.crewMode) return none;
    const key = (b: CrewButton) => this.crewKeys.has(b) || this.crewTouch.has(b) || this.crewTaps.has(b);
    let x = (key('right') ? 1 : 0) - (key('left') ? 1 : 0) + this.touchMove.x;
    let y = (key('up') ? 1 : 0) - (key('down') ? 1 : 0) + this.touchMove.y;
    const pad = this.activeGamepad();
    const padNow = new Set<CrewButton>();
    if (pad) {
      const [px, py] = [this.readAxis(pad, 0), this.readAxis(pad, 1)];
      if (Math.hypot(px, py) > STICK_DEADZONE) {
        x += px;
        y -= py;
        this.padSteers = true;
      }
      for (const [button, indices] of Object.entries(CREW_PAD) as Array<[CrewButton, readonly number[]]>) {
        if (indices.some((i) => !this.padStale.has(i) && (Boolean(pad.buttons[i]?.pressed) || (pad.buttons[i]?.value ?? 0) > TRIGGER_THRESHOLD))) padNow.add(button);
      }
    }
    const long = Math.hypot(x, y);
    if (long > 1) {
      x /= long;
      y /= long;
    }
    const held = (b: CrewButton) => key(b) || padNow.has(b);
    const edge = (b: CrewButton) => this.crewTaps.has(b) || (padNow.has(b) && !this.crewPadPrev.has(b));
    const hands: CrewHands = { x, y, run: held('run'), jump: held('jump'), use: held('use'), act: held('act') || this.mouse.has('fireFront'), swap: edge('swap'), camera: edge('camera'), guard: held('guard'), shoot: held('shoot'), dodge: held('dodge'), grapple: edge('grapple') || (this.crewKeys.has('grapple') && !this.grappleHeld) };
    this.grappleHeld = this.crewKeys.has('grapple');
    this.crewPadPrev = padNow;
    this.crewTaps.clear();
    return hands;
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
    // On a voyage X is the context button, so it no longer fires the bow gun.
    const held = (control: Control) =>
      GAMEPAD_BINDINGS[control].some((i) => !(this.crewMode && control === 'fireFront' && i === 2) && !this.padStale.has(i) && (Boolean(pad.buttons[i]?.pressed) || (pad.buttons[i]?.value ?? 0) > TRIGGER_THRESHOLD));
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
