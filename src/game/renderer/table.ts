import type { ClayKit } from './clay/ClayKit';

/** What everybody who puts pieces on the table needs to know about this picture. */
export interface Table {
  readonly kit: ClayKit;
  /** Reduced motion: nothing moves that does not have to. */
  readonly still: boolean;
  /** Number of the pose, 12 a second. */
  readonly beat: number;
  /** Size of bars and signs: larger where the world is drawn small. */
  readonly labelScale: number;
  /** Visible part of the sea. */
  readonly view: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
  /** Where a sign held `h` over the table must stand to cover the point (x, z) of the table. */
  over: (x: number, z: number, h: number) => { x: number; y: number; z: number; scale: number; turn?: number; roll?: number };
  /** The camera stands on deck: there are no edges of a table to keep signs away from. */
  readonly low: boolean;
  /** How far the lens is from a point (x, z) of the table at height `h`; without end while it hangs over the table. */
  lensTo: (x: number, z: number, h: number) => number;
  /** Whether something with this reach around (x, y) can be in the picture. */
  shows: (x: number, y: number, reach: number) => boolean;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Small deterministic hash → [-0.5, 0.5): stop-motion "hand placement" jitter that tests can reproduce. */
export const jitter = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/** Blend of two colours, `t` from 0 to 1. */
export const blend = (a: number, b: number, t: number) =>
  [16, 8, 0].reduce((out, s) => out | (Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s), 0);

const BAR = {
  player: { backing: 'barPlayer', fill: 'fillPlayer', width: 60 },
  enemy: { backing: 'barEnemy', fill: 'fillEnemy', width: 44 },
  big: { backing: 'barBig', fill: 'fillBig', width: 92 },
} as const;
const BAR_STEPS = 16;
/** Height of signs over the table: above every mast and every hill. */
export const SIGN_HEIGHT = 165;

/** Health bar at (x, y). Never off the screen: near the top edge it slides down over what it belongs to. */
export function drawBar(table: Table, kind: keyof typeof BAR, share: number, tint: number, x: number, y: number, hand: number) {
  const { backing, fill, width } = BAR[kind];
  const ratio = Math.ceil(clamp(share, 0, 1) * BAR_STEPS) / BAR_STEPS;
  const { kit, view, labelScale: s } = table;
  const reach = (width / 2 + 6) * s;
  if (!table.low) {
    x = clamp(x, view.left + reach, view.right - reach);
    y = Math.max(y, view.top + 11 * s);
  }
  const under = table.over(x, y, SIGN_HEIGHT);
  kit.piece(backing)?.put({ ...under, size: s * under.scale, hand, boil: 0.2 });
  if (ratio <= 0) return;
  // From the deck the bar faces the camera, and what fills it shrinks towards its own left end.
  const front = table.low
    ? { ...under, x: under.x - Math.cos(under.turn ?? 0) * ((1 - ratio) * width * s * under.scale) / 2, y: under.y + 1, z: under.z - Math.sin(under.turn ?? 0) * ((1 - ratio) * width * s * under.scale) / 2 }
    : table.over(x - ((1 - ratio) * width * s) / 2, y, SIGN_HEIGHT + 3);
  kit.piece(fill)?.put({ ...front, size: s * front.scale, stretch: [ratio, 1, 1], tint, glow: 0.08, hand: hand + 3, boil: 0.15 });
}
