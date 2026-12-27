import type { ShipKind } from '../types';

/**
 * The part of a ship that pirates walk on, in the ship's own frame: x to the bow, z to starboard,
 * y up from the water. The clay model (renderer/clay/ships.ts) is built from the same numbers, so
 * what is seen is what is stood on.
 */
export type PostKind = 'wheel' | 'gun' | 'ladder' | 'barrel' | 'capstan' | 'plank';

export interface Post {
  kind: PostKind;
  /** Where the thing is. */
  x: number;
  z: number;
  /** Where whoever uses it stands, and the way they look (radians from the bow, clockwise). */
  standX: number;
  standZ: number;
  face: number;
  /** Guns: half the arc they swing through around `face`. */
  arc?: number;
}

/** A rectangle of floor. With `to` it is a flight of stairs that climbs from `y` at x0 to `to` at x1. */
export interface Floor {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  to?: number;
}

export interface DeckPlan {
  /** Outline of the planks: the curve of a clay hull with this half length and half beam, cut off at the stern. */
  length: number;
  beam: number;
  stern: number;
  /** Outline of the hull at the waterline, which swimmers bump into. */
  hullLength: number;
  hullBeam: number;
  /** Height of the main deck, and of the rail above whatever floor it runs along. */
  base: number;
  rail: number;
  floors: readonly Floor[];
  /** Masts and other things nobody walks through; with `h`, things low enough to jump over. */
  pillars: ReadonlyArray<{ x: number; z: number; r: number; h?: number }>;
  posts: readonly Post[];
  /** Where a crew stands when the voyage begins. */
  berths: ReadonlyArray<{ x: number; z: number }>;
}

/** Half the width of a clay hull at x: the same curve as `hull` in kiln/src/shape.rs. */
export function halfBeam(x: number, length: number, beam: number): number {
  const t = x / length;
  if (t >= 1) return 0;
  if (t > 0.1) {
    const u = (t - 0.1) / 0.9;
    return beam * Math.max(0, 1 - u * u) ** 0.78;
  }
  const u = Math.min((0.1 - t) / 1.1, 1.2);
  return beam * (1 - 0.34 * u * u);
}

/** Distance to the edge of an outline, negative inside. Good near the edge, which is where it is asked. */
export function toOutline(x: number, z: number, length: number, beam: number, stern: number): number {
  if (x >= length) return Math.hypot(x - length, z);
  return Math.max((Math.abs(z) - halfBeam(x, length, beam)) * 0.82, -stern - x);
}

/** Distance to the edge of the planks, negative on board. */
export const toRail = (plan: DeckPlan, x: number, z: number) => toOutline(x, z, plan.length, plan.beam, plan.stern);
/** Distance to the hull at the waterline, negative under the ship. */
export const toHull = (plan: DeckPlan, x: number, z: number) => toOutline(x, z, plan.hullLength, plan.hullBeam, plan.hullLength);

/** Height of the floor at a spot on board. The caller knows that the spot is inside the rail. */
export function floorAt(plan: DeckPlan, x: number, z: number): number {
  let y = plan.base;
  for (const f of plan.floors) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    y = f.to === undefined ? f.y : f.y + ((f.to - f.y) * (x - f.x0)) / (f.x1 - f.x0);
  }
  return y;
}

/** The way out, across the nearest edge. */
export function outward(plan: DeckPlan, x: number, z: number): { nx: number; nz: number } {
  const e = 0.5;
  const gx = toRail(plan, x + e, z) - toRail(plan, x - e, z);
  const gz = toRail(plan, x, z + e) - toRail(plan, x, z - e);
  const long = Math.hypot(gx, gz);
  return long < 1e-6 ? { nx: 0, nz: z < 0 ? -1 : 1 } : { nx: gx / long, nz: gz / long };
}

const QUARTER = 27;
const MAIN = 16;

/**
 * The hull of the player's ship, the chaser and the shooter: a main deck, a quarterdeck with the wheel
 * and two flights of stairs up to it, a step at the bow, two masts.
 */
const CLASSIC: DeckPlan = {
  length: 52,
  beam: 19.4,
  stern: 51,
  hullLength: 57,
  hullBeam: 24,
  base: MAIN,
  rail: 6.5,
  floors: [
    { x0: -60, x1: -30, z0: -30, z1: 30, y: QUARTER },
    { x0: -30, x1: -19, z0: 8, z1: 30, y: QUARTER, to: MAIN },
    { x0: -30, x1: -19, z0: -30, z1: -8, y: QUARTER, to: MAIN },
    { x0: 35, x1: 60, z0: -30, z1: 30, y: MAIN + 3.5 },
  ],
  pillars: [
    { x: -8, z: 0, r: 3 },
    { x: 25, z: 0, r: 2.6 },
    { x: -37.5, z: 0, r: 1.6 },
    { x: 30, z: -9, r: 2.6 },
    // The capstan: low enough to vault.
    { x: 17, z: 0, r: 2.4, h: 3.4 },
    // The breeches of the broadside guns.
    ...[-16, 0, 16].flatMap((x) => [{ x, z: 19.5, r: 3.6, h: 2.5 }, { x, z: -19.5, r: 3.6, h: 2.5 }]),
  ],
  posts: [
    { kind: 'wheel', x: -38.6, z: 0, standX: -42, standZ: 0, face: 0 },
    { kind: 'gun', x: 9, z: 19, standX: 9, standZ: 14.5, face: Math.PI / 2, arc: 1.15 },
    { kind: 'gun', x: 9, z: -19, standX: 9, standZ: -14.5, face: -Math.PI / 2, arc: 1.15 },
    { kind: 'gun', x: -45, z: 14.3, standX: -45, standZ: 10, face: Math.PI / 2 + 0.5, arc: 1.15 },
    { kind: 'gun', x: -45, z: -14.3, standX: -45, standZ: -10, face: -Math.PI / 2 - 0.5, arc: 1.15 },
    { kind: 'ladder', x: -4, z: 26, standX: -4, standZ: 15, face: -Math.PI / 2 },
    { kind: 'ladder', x: -4, z: -26, standX: -4, standZ: -15, face: Math.PI / 2 },
    { kind: 'barrel', x: 30, z: -9, standX: 30, standZ: -9, face: Math.PI },
    { kind: 'capstan', x: 17, z: 0, standX: 17, standZ: 4.6, face: -Math.PI / 2 },
    { kind: 'plank', x: 25.5, z: 17, standX: 25.5, standZ: 11.5, face: Math.PI / 2 },
    { kind: 'plank', x: 25.5, z: -17, standX: 25.5, standZ: -11.5, face: -Math.PI / 2 },
  ],
  berths: [
    { x: -42, z: 0 },
    { x: 2, z: 9 },
    { x: 16, z: -8 },
    { x: -14, z: -10 },
    { x: 32, z: 6 },
    { x: -24, z: 4 },
  ],
};

const PLANS: Partial<Record<ShipKind, DeckPlan>> = { player: CLASSIC, chaser: CLASSIC, shooter: CLASSIC };

/** The decks of a kind of ship, or null when nobody can walk on it. */
export const deckOf = (kind: ShipKind): DeckPlan | null => PLANS[kind] ?? null;

/** A spot on board, on the sea chart. */
export function toSea(ship: { x: number; y: number; heading: number }, x: number, z: number): { x: number; y: number } {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  return { x: ship.x + c * x - s * z, y: ship.y + s * x + c * z };
}

/** A point of the sea, in the frame of a ship. */
export function toDeck(ship: { x: number; y: number; heading: number }, wx: number, wy: number): { x: number; z: number } {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const dx = wx - ship.x;
  const dy = wy - ship.y;
  return { x: dx * c + dy * s, z: dy * c - dx * s };
}
