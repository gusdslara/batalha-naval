/**
 * Which device is steering right now. Pure: no DOM, so every rule here is unit-tested.
 * The last device the player really used wins. Fingers win at once; the others need a deliberate act.
 */
export type InputMode = 'touch' | 'mouse' | 'keyboard' | 'gamepad';

/** What the browser says before anybody touched anything. */
export interface DeviceHints {
  touchPoints: number;
  /** Android, iPhone, or iPad (which introduces itself as a Mac). */
  mobileOs: boolean;
  coarse: boolean;
  anyCoarse: boolean;
  anyFine: boolean;
}

export const canTouch = (h: DeviceHints) => h.touchPoints > 0 || h.anyCoarse;
/** Never from `hover: none` or `pointer: coarse` alone: virtual machines and some Windows PCs report them. */
export const initialMode = (h: DeviceHints): InputMode => (canTouch(h) && (h.mobileOs || (h.coarse && !h.anyFine)) ? 'touch' : 'keyboard');

export const isMobileOs = (ua: string, platform: string, touchPoints: number, uaMobile?: boolean) =>
  uaMobile === true || /Android|iPhone|iPad|iPod/i.test(ua) || (/^Mac/i.test(platform) && touchPoints > 1);

export type InputSignal =
  | { type: 'fingers'; count: number; at: number }
  | { type: 'mouse-press'; at: number }
  | { type: 'mouse-move'; distance: number; at: number }
  | { type: 'key'; at: number }
  | { type: 'pad'; at: number }
  | { type: 'pad-lost'; at: number };

export interface InputModeState {
  mode: InputMode;
  /** Mode to go back to when the gamepad leaves. */
  home: InputMode;
  fingers: number;
  lastTouchAt: number;
  travel: number;
  lastMoveAt: number;
}

export const startState = (home: InputMode): InputModeState => ({ mode: home, home, fingers: 0, lastTouchAt: -Infinity, travel: 0, lastMoveAt: -Infinity });

/** After a touch, some systems also move the mouse pointer to the finger: the mouse stays mute this long. */
export const MOUSE_QUIET_MS = 700;
/** A nudged table is not a player: the mouse has to travel, in several steps and without a rest. */
export const MOUSE_TRAVEL_PX = 24;
export const MOUSE_STEP_CAP_PX = 10;
export const MOUSE_REST_MS = 250;

export function nextMode(s: InputModeState, e: InputSignal): InputModeState {
  if (e.type === 'fingers') {
    return { ...s, fingers: e.count, lastTouchAt: e.at, travel: 0, mode: e.count > s.fingers ? 'touch' : s.mode };
  }
  if (e.type === 'pad-lost') return s.mode === 'gamepad' ? { ...s, mode: s.home } : s;
  // Nothing takes the controls away from under a finger. The next key, button or click after it lifts does.
  if (s.fingers > 0) return s;
  if (e.type === 'key') return s.mode === 'keyboard' ? s : { ...s, mode: 'keyboard', travel: 0 };
  if (e.type === 'pad') return s.mode === 'gamepad' ? s : { ...s, mode: 'gamepad', travel: 0 };
  if (e.at - s.lastTouchAt < MOUSE_QUIET_MS) return s;
  if (e.type === 'mouse-press') return s.mode === 'mouse' ? s : { ...s, mode: 'mouse', travel: 0 };
  if (s.mode === 'mouse') return s;
  const travel = (e.at - s.lastMoveAt > MOUSE_REST_MS ? 0 : s.travel) + Math.min(MOUSE_STEP_CAP_PX, e.distance);
  return travel >= MOUSE_TRAVEL_PX ? { ...s, mode: 'mouse', travel: 0, lastMoveAt: e.at } : { ...s, travel, lastMoveAt: e.at };
}

const NAVIGATION = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Tab']);
const NOT_PLAYING = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'PrintScreen', 'Unidentified', 'Process', 'Dead', 'GoBack', 'BrowserBack', 'Power', 'WakeUp']);

/** A key of a real keyboard or remote control. The on-screen keyboard of a phone never counts. */
export function isPlayedKey(k: { key: string; code: string; repeat: boolean; isComposing: boolean; editable: boolean }) {
  if (k.repeat || k.isComposing || k.editable) return false;
  if (NOT_PLAYING.has(k.key) || /^(Audio|Media|Brightness|Launch)/.test(k.key)) return false;
  return k.code !== '' || NAVIGATION.has(k.key);
}

export interface PadLike {
  index: number;
  connected: boolean;
  mapping: string;
  axes: readonly number[];
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
}

const AXIS_REST = 0.25;
const AXIS_USED = 0.5;

/**
 * True on the frame a pad is really used: a button goes down or a stick leaves its centre. A held button, a
 * drifting stick, a pedal resting at -1 or a pad lying on the sofa are silent.
 */
export class PadWatcher {
  /** Buttons and axes that have been seen at rest and may speak next, as "pad:b3" or "pad:a1". */
  private readonly armed = new Set<string>();
  private readonly known = new Set<number>();

  sample(pads: ReadonlyArray<PadLike | null>): boolean {
    let used = false;
    for (const pad of pads) {
      if (!pad?.connected) continue;
      // Browsers reveal a pad with the very press that woke it: on a standard pad that press counts.
      const first = !this.known.has(pad.index) && pad.mapping === 'standard';
      this.known.add(pad.index);
      const see = (id: string, resting: boolean, active: boolean) => {
        const key = `${pad.index}:${id}`;
        if (active && (first || this.armed.has(key))) used = true;
        if (resting) this.armed.add(key);
        else if (active) this.armed.delete(key);
      };
      pad.buttons.forEach((b, i) => see(`b${i}`, !b.pressed && b.value < AXIS_REST, b.pressed || b.value > AXIS_USED));
      pad.axes.forEach((v, i) => see(`a${i}`, Math.abs(v) < AXIS_REST, Math.abs(v) > AXIS_USED));
    }
    return used;
  }

  forget(index: number) {
    this.known.delete(index);
    for (const key of [...this.armed]) if (key.startsWith(`${index}:`)) this.armed.delete(key);
  }
}
