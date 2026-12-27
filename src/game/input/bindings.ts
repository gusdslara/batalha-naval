import type { InputState } from '../simulation/types';

/** Held on/off controls. The direction stick (`InputState.steer`) is an analogue order, and a picked card or the aim help are no controls either. */
export type Control = Exclude<keyof InputState, 'steer' | 'choose' | 'assist' | 'pirate' | 'swap' | 'retire' | 'grapple'>;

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

/**
 * A voyage: what the same hands do when they move a pirate. On foot W/A/S/D and the arrows walk, as
 * seen by the camera; at the wheel they sail as before. Nothing here takes a key away from the ship.
 */
export type CrewButton = 'up' | 'down' | 'left' | 'right' | 'run' | 'jump' | 'use' | 'act' | 'swap' | 'camera' | 'lookLeft' | 'lookRight' | 'guard' | 'shoot' | 'dodge' | 'grapple';
export const CREW_KEYS: Record<CrewButton, readonly string[]> = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  jump: ['Space'],
  /** The context button: wheel, gun, ladder, and whatever else is in reach. */
  use: ['KeyF'],
  act: ['KeyJ'],
  swap: ['Tab', 'KeyC'],
  camera: ['KeyV'],
  lookLeft: ['KeyQ'],
  lookRight: ['KeyE'],
  /** On foot J is the cutlass; these are the rest of a fight. */
  guard: ['KeyL', 'KeyZ'],
  shoot: ['KeyI', 'KeyR'],
  dodge: ['KeyH', 'KeyX'],
  /** At the wheel: grapnels at the ship alongside, or let her go. */
  grapple: ['KeyG'],
};
/** The same on a gamepad (standard mapping); the left stick walks and the right one looks. */
export const CREW_PAD: Record<CrewButton, readonly number[]> = {
  up: [12],
  down: [13],
  left: [14],
  right: [15],
  run: [1, 10], // B, left stick pressed
  jump: [0], // A
  use: [2], // X
  act: [7, 5], // RT, RB
  swap: [8], // Back
  camera: [11], // right stick pressed
  lookLeft: [],
  lookRight: [],
  guard: [6], // LT
  shoot: [3], // Y
  dodge: [4], // LB
  grapple: [13], // D-pad down, at the wheel (every face button there belongs to the guns)
};
