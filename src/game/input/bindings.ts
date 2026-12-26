import type { InputState } from '../simulation/types';

/** Held on/off controls. The direction stick (`InputState.steer`) is an analogue order, and a picked card or the aim help are no controls either. */
export type Control = Exclude<keyof InputState, 'steer' | 'choose' | 'assist'>;

/** Keyboard layout (KeyboardEvent.code, layout-independent). Shown in the menu and in README.md. */
export const KEY_BINDINGS: Record<Control, readonly string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  turnLeft: ['KeyA', 'ArrowLeft'],
  turnRight: ['KeyD', 'ArrowRight'],
  fireFront: ['Space', 'KeyJ'],
  fireLeft: ['KeyQ', 'KeyU'],
  fireRight: ['KeyE', 'KeyO'],
  ability: ['ShiftLeft', 'ShiftRight', 'KeyK'],
};

export const PAUSE_KEYS: readonly string[] = ['KeyP', 'Escape'];

/** Mouse buttons (MouseEvent.button) over the sea. Back and Forward stay with the browser. */
export const MOUSE_BINDINGS: Readonly<Record<number, Control>> = { 0: 'fireFront', 1: 'fireLeft', 2: 'fireRight' };

/** Gamepad buttons (standard mapping). The menu text must list the same ones. */
export const GAMEPAD_BINDINGS: Record<Control, readonly number[]> = {
  forward: [12], // D-pad up, besides the left stick
  turnLeft: [14],
  turnRight: [15],
  fireFront: [0, 2, 7], // A, X, RT
  fireLeft: [4, 6], // LB, LT
  fireRight: [5, 1], // RB, B
  ability: [3], // Y
};
export const GAMEPAD_PAUSE_BUTTON = 9; // Start
