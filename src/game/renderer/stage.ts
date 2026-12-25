/** Stop-motion beat: visuals are presented at 12 fps ("on twos") while the simulation runs at a fixed 60 Hz. */
export const PRESENT_FPS = 12;

/**
 * Shared studio-lamp lighting model for the tabletop: every shadow and sheet edge agrees on it.
 * Directions are in screen space; the lamp does not move when the field is drawn turned.
 */
export const STAGE_LIGHT = {
  /** Shadow cast ratios per unit of lift (away from the lamp, which stands at the top left). */
  shadowX: 0.65,
  shadowY: 0.92,
} as const;

/** Quarter turns of the drawn field: 0 upright, 1 clockwise, -1 counter-clockwise. */
export type Turn = 0 | 1 | -1;

export interface StagePlacement {
  /** CSS pixels per world unit. */
  scale: number;
  turn: Turn;
  /** Canvas position of the arena centre, which is the origin of stage space. */
  cx: number;
  cy: number;
}

interface Size {
  width: number;
  height: number;
}
interface Point {
  x: number;
  y: number;
}

/** The turned fit must be this much larger before the field turns, so near-square views never flicker. */
const TURN_GAIN = 1.15;

/**
 * Largest centred fit of the arena on the whole screen; turned by 90 degrees when that is clearly
 * larger. `dir` is the way to turn when a turn starts now; a turned field keeps its direction.
 */
export function placeArena(screen: Size, arena: Size, current: Turn = 0, dir: 1 | -1 = -1): StagePlacement {
  const upright = Math.min(screen.width / arena.width, screen.height / arena.height);
  const turned = Math.min(screen.width / arena.height, screen.height / arena.width);
  const turn = current !== 0 ? (upright >= turned ? 0 : current) : turned > upright * TURN_GAIN ? dir : 0;
  return { scale: turn ? turned : upright, turn, cx: screen.width / 2, cy: screen.height / 2 };
}

/** Bars and digits grow as the world shrinks, up to half as large again, so phones can read them. */
export const labelScaleFor = (scale: number) => Math.min(1.5, Math.max(1, 0.7 / scale));

/** Field (simulation) point to stage space: origin at the arena centre, axes along the screen. */
export function toStage(arena: Size, turn: Turn, x: number, y: number): Point {
  const dx = x - arena.width / 2;
  const dy = y - arena.height / 2;
  return turn ? { x: -turn * dy, y: turn * dx } : { x: dx, y: dy };
}

/** Inverse of `toStage`. */
export function toField(arena: Size, turn: Turn, x: number, y: number): Point {
  const d = turnVector(turn, x, y);
  return { x: d.x + arena.width / 2, y: d.y + arena.height / 2 };
}

/** A direction or offset given on screen ("down", "towards the lamp"), expressed in field space. */
export function turnVector(turn: Turn, x: number, y: number): Point {
  return turn ? { x: turn * y, y: -turn * x } : { x, y };
}

/** Rotation of the drawn field in radians: screen angle = field angle + fieldRotation(turn). */
export const fieldRotation = (turn: Turn) => (turn * Math.PI) / 2;

/** Angle on screen (0 = right, clockwise, radians) to a simulation heading in (-PI, PI]. */
export function screenToFieldAngle(angle: number, turn: Turn): number {
  const a = angle - fieldRotation(turn);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Which way the field turns when the device goes from `start` to `now` (screen.orientation.angle),
 * so that the sea stays still on the table while the device turns around it.
 */
export function turnDirection(start: number, now: number): 1 | -1 {
  return (((now - start) % 360) + 360) % 360 === 270 ? 1 : -1;
}
