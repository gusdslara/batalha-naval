import { fingersSteer } from './input/inputDevice';
import type { GameEvent } from './simulation/types';

/** How close a blast has to be for the hand to feel it, in units. */
const FELT = 200;

/** What an event does to the hand that holds the phone, or null. */
export function knockOf(e: GameEvent, player: { x: number; y: number }): number | readonly number[] | null {
  const felt = (at: { x: number; y: number }) => Math.hypot(at.x - player.x, at.y - player.y) <= FELT;
  switch (e.type) {
    case 'shipHit': return e.kind === 'player' && e.cause !== 'burn' ? 35 : null;
    case 'shieldHit': return 15;
    case 'chaserRammed': return [60, 30, 60];
    case 'lowHealth': return [40, 60, 40];
    case 'dashed': return 15;
    case 'rammed': return 40;
    case 'choiceOpened': return 20;
    case 'explosion': return felt(e) ? 25 : null;
    case 'fortDestroyed': return 40;
    case 'aground': return e.kind === 'player' ? 20 : null;
    case 'thingBroken': return e.last && e.height > 40 && felt(e) ? 25 : null;
    case 'bossDefeated': return 120;
    case 'warning': return e.what === 'boss' ? [60, 80, 60] : null;
    case 'objectiveDone': return 20;
    case 'pirate': return !e.mine ? null : e.what === 'thud' ? 30 : e.what === 'splash' ? [15, 30, 15] : e.what === 'land' ? 8 : e.what === 'hole' ? [50, 40, 50] : e.what === 'hammer' ? 10 : e.what === 'patched' ? 25 : null;
    case 'fired': return e.weapon === 'swivel' && e.gunner !== undefined ? 12 : null;
    default: return null;
  }
}

/** Short knocks in the hand, only while fingers steer: a phone on a table with a gamepad would rattle. */
export function buzz(pattern: number | readonly number[]) {
  if (!fingersSteer()) return;
  try {
    navigator.vibrate?.(typeof pattern === 'number' ? pattern : [...pattern]);
  } catch {
    // Not allowed here: the game goes on without it.
  }
}
