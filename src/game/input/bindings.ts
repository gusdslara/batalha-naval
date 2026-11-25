import type { InputState } from '../simulation/types';

export type Control = keyof InputState;

/** Keyboard layout (KeyboardEvent.code, layout-independent). Shown in the menu and in README.md. */
export const KEY_BINDINGS: Record<Control, readonly string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  turnLeft: ['KeyA', 'ArrowLeft'],
  turnRight: ['KeyD', 'ArrowRight'],
  fireFront: ['Space', 'KeyJ'],
  fireLeft: ['KeyQ', 'KeyU'],
  fireRight: ['KeyE', 'KeyO'],
};

export const PAUSE_KEYS: readonly string[] = ['KeyP', 'Escape'];

export const CONTROL_LABELS: Record<Control, string> = {
  forward: 'Sail forward',
  turnLeft: 'Turn to port (left)',
  turnRight: 'Turn to starboard (right)',
  fireFront: 'Fire bow cannon',
  fireLeft: 'Fire port broadside',
  fireRight: 'Fire starboard broadside',
};
