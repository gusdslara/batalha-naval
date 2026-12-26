import type { IslandConfig } from '../config/gameplay';
import { formOf, read, type Form } from './landform';
import { clamp } from './math';

/**
 * Where an island lies, as the hot loops want it: its form (outline and heights in its own frame), its
 * middle, the turn as cosine and sine, and a circle that holds all of it for a cheap "nowhere near".
 */
export interface Lie {
  form: Form;
  cx: number;
  cy: number;
  cos: number;
  sin: number;
  reach: number;
}

// Islands never move during a match, so each is looked up once.
const lies = new WeakMap<IslandConfig, Lie>();

export function lieOf(island: IslandConfig): Lie {
  let lie = lies.get(island);
  if (!lie) {
    const turn = island.rotation ?? 0;
    const form = formOf(island);
    lie = {
      form,
      cx: island.x + island.width / 2,
      cy: island.y + island.height / 2,
      cos: Math.cos(turn),
      sin: turn === 0 ? 0 : Math.sin(turn),
      reach: form.reach,
    };
    lies.set(island, lie);
  }
  return lie;
}

/** A point of the sea in the island's own frame. */
export const localX = (l: Lie, px: number, py: number) => (px - l.cx) * l.cos + (py - l.cy) * l.sin;
export const localZ = (l: Lie, px: number, py: number) => (py - l.cy) * l.cos - (px - l.cx) * l.sin;
/** And back. */
export const worldX = (l: Lie, x: number, z: number) => l.cx + x * l.cos - z * l.sin;
export const worldY = (l: Lie, x: number, z: number) => l.cy + x * l.sin + z * l.cos;

/** Signed distance to the shore: exact near the island, never more than the truth farther out. */
function distanceTo(l: Lie, px: number, py: number): number {
  const { form } = l;
  const x = localX(l, px, py);
  const z = localZ(l, px, py);
  const ex = Math.abs(x) + form.x0;
  const ez = Math.abs(z) + form.z0;
  if (ex < 0 && ez < 0) return read(form.shore, form, x, z);
  return Math.max(Math.sqrt((px - l.cx) ** 2 + (py - l.cy) ** 2) - l.reach, read(form.shore, form, x, z) * 0.5);
}

/** Middle of an island and the radius of the circle that holds it. */
export function islandCircle(island: IslandConfig): { x: number; y: number; radius: number } {
  const l = lieOf(island);
  return { x: l.cx, y: l.cy, radius: l.reach };
}

/** True when a point is within `room` of the circle that holds the island: the cheap test before the exact one. */
export function nearIsland(island: IslandConfig, px: number, py: number, room: number): boolean {
  const l = lieOf(island);
  const far = l.reach + room;
  return (px - l.cx) ** 2 + (py - l.cy) ** 2 < far * far;
}

/** Signed distance from a point to the shore of an island (negative inside). */
export const shoreDistance = (px: number, py: number, island: IslandConfig): number => distanceTo(lieOf(island), px, py);

/** Distance from a point to the nearest shore of all (Infinity without islands). */
export function nearestShore(px: number, py: number, islands: readonly IslandConfig[]): number {
  let nearest = Infinity;
  for (const island of islands) {
    const l = lieOf(island);
    const dx = px - l.cx;
    const dy = py - l.cy;
    const far = nearest + l.reach;
    if (dx * dx + dy * dy >= far * far) continue;
    const d = distanceTo(l, px, py);
    if (d < nearest) nearest = d;
  }
  return nearest;
}

/** Signed distance to the shore and the way out to open water. Any outline: capes, bays and lagoons alike. */
export function shoreNormal(px: number, py: number, island: IslandConfig): { d: number; nx: number; ny: number } {
  const l = lieOf(island);
  const d = distanceTo(l, px, py);
  const e = 3;
  const x = localX(l, px, py);
  const z = localZ(l, px, py);
  const { form } = l;
  const gx = read(form.shore, form, x + e, z) - read(form.shore, form, x - e, z);
  const gz = read(form.shore, form, x, z + e) - read(form.shore, form, x, z - e);
  const long = Math.sqrt(gx * gx + gz * gz);
  if (long < 1e-4) {
    // The very middle of a ridge between two shores: any way out will do, as long as it is always the same.
    const away = Math.sqrt((px - l.cx) ** 2 + (py - l.cy) ** 2) || 1;
    return { d, nx: (px - l.cx) / away || 1, ny: (py - l.cy) / away };
  }
  return { d, nx: (gx * l.cos - gz * l.sin) / long, ny: (gx * l.sin + gz * l.cos) / long };
}

/** Pushes a circle out of every island it overlaps. Returns true when a contact happened. */
export function resolveCircleVsIslands(pos: { x: number; y: number }, radius: number, islands: readonly IslandConfig[]): boolean {
  let hit = false;
  for (let iteration = 0; iteration < 3; iteration++) {
    let moved = false;
    for (const island of islands) {
      const l = lieOf(island);
      const far = l.reach + radius;
      if ((pos.x - l.cx) ** 2 + (pos.y - l.cy) ** 2 >= far * far) continue;
      if (distanceTo(l, pos.x, pos.y) >= radius) continue;
      const { d, nx, ny } = shoreNormal(pos.x, pos.y, island);
      pos.x += nx * (radius - d);
      pos.y += ny * (radius - d);
      hit = moved = true;
    }
    if (!moved) break;
  }
  return hit;
}

export function circleOverlapsIslands(x: number, y: number, radius: number, islands: readonly IslandConfig[]): boolean {
  return nearestShore(x, y, islands) < radius;
}

/** Least distance between a segment and a shore (negative where it cuts into the land); the search ends below `enough`. */
export function segmentShoreDistance(ax: number, ay: number, bx: number, by: number, island: IslandConfig, enough = -Infinity): number {
  const l = lieOf(island);
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.sqrt(dx * dx + dy * dy);
  let least = Infinity;
  // A shore cannot come nearer than the way sailed towards it: big steps in open water, small ones along the land.
  for (let t = 0; ; ) {
    const k = length === 0 ? 0 : t / length;
    const d = distanceTo(l, ax + dx * k, ay + dy * k);
    if (d < least) least = d;
    if (least < enough || t >= length) return least;
    t = Math.min(length, t + Math.max(4, d - Math.max(least, enough)));
  }
}

/** Closest-approach test between a moving point (segment) and a circle. Returns t in [0,1] or null. */
export function segmentHitsCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number): number | null {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;
  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  if (a === 0) return null;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

export const clampToArena = (pos: { x: number; y: number }, radius: number, width: number, height: number, margin: number) => {
  const x = clamp(pos.x, radius + margin, width - radius - margin);
  const y = clamp(pos.y, radius + margin, height - radius - margin);
  const hit = x !== pos.x || y !== pos.y;
  pos.x = x;
  pos.y = y;
  return hit;
};


/** True when the island is too far from the segment for its shore to come within `room` of it. */
export function farFromSegment(ax: number, ay: number, bx: number, by: number, island: IslandConfig, room: number): boolean {
  const l = lieOf(island);
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : clamp(((l.cx - ax) * dx + (l.cy - ay) * dy) / length2, 0, 1);
  const ex = ax + dx * t - l.cx;
  const ey = ay + dy * t - l.cy;
  const far = l.reach + room;
  return ex * ex + ey * ey >= far * far;
}
