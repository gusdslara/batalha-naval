import { fingersSteer } from './input/inputDevice';

/** Short knocks in the hand, only while fingers steer: a phone on a table with a gamepad would rattle. */
export function buzz(pattern: number | readonly number[]) {
  if (!fingersSteer()) return;
  try {
    navigator.vibrate?.(typeof pattern === 'number' ? pattern : [...pattern]);
  } catch {
    // Not allowed here: the game goes on without it.
  }
}
