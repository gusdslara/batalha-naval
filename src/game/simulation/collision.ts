import type { IslandConfig } from '../config/gameplay';
import { clamp } from './math';

/**
 * An island as the hot loops want it: centre, half sizes without the corners, the turn as cosine and
 * sine, and a circle that holds all of it for a cheap first "nowhere near".
 */
interface Shape {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  r: number;
  cos: number;
  sin: number;
  reach: number;
}

// Islands never change during a match, so each is measured once.
const shapes = new WeakMap<IslandConfig, Shape>();

function shapeOf(island: IslandConfig): Shape {
  let shape = shapes.get(island);
  if (!shape) {
    const hw = island.width / 2 - island.cornerRadius;
    const hh = island.height / 2 - island.cornerRadius;
    const turn = island.rotation ?? 0;
    shape = {
      cx: island.x + island.width / 2,
      cy: island.y + island.height / 2,
      hw,
      hh,
      r: island.cornerRadius,
      cos: Math.cos(turn),
      sin: turn === 0 ? 0 : Math.sin(turn),
      reach: Math.sqrt(hw * hw + hh * hh) + island.cornerRadius,
    };
    shapes.set(island, shape);
  }
  return shape;
}

/** Signed distance only: no normal, nothing allocated. */
function distanceTo(s: Shape, px: number, py: number): number {
  let dx = px - s.cx;
  let dy = py - s.cy;
  if (s.sin !== 0) {
    const lx = dx * s.cos + dy * s.sin;
    dy = dy * s.cos - dx * s.sin;
    dx = lx;
  }
  const qx = Math.abs(dx) - s.hw;
  const qy = Math.abs(dy) - s.hh;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - s.r;
}

/** Middle of an island and the radius of the circle that holds it. */
export function islandCircle(island: IslandConfig): { x: number; y: number; radius: number } {
  const s = shapeOf(island);
  return { x: s.cx, y: s.cy, radius: s.reach };
}

/** True when a point is within `room` of the circle that holds the island: the cheap test before the exact one. */
export function nearIsland(island: IslandConfig, px: number, py: number, room: number): boolean {
  const s = shapeOf(island);
  const far = s.reach + room;
  return (px - s.cx) ** 2 + (py - s.cy) ** 2 < far * far;
}

/** Signed distance from a point to the shore of an island (negative inside). */
export const shoreDistance = (px: number, py: number, island: IslandConfig): number => distanceTo(shapeOf(island), px, py);

/** Distance from a point to the nearest shore of all (Infinity without islands). */
export function nearestShore(px: number, py: number, islands: readonly IslandConfig[]): number {
  let nearest = Infinity;
  for (const island of islands) {
    const s = shapeOf(island);
    const dx = px - s.cx;
    const dy = py - s.cy;
    const far = nearest + s.reach;
    if (dx * dx + dy * dy >= far * far) continue;
    const d = distanceTo(s, px, py);
    if (d < nearest) nearest = d;
  }
  return nearest;
}

/**
 * Signed distance from a point to a rounded rectangle (negative inside), plus the outward normal.
 * Used for ship ↔ island resolution (with sliding) and projectile ↔ island hits.
 */
export function roundedRectSdf(px: number, py: number, r: IslandConfig): { d: number; nx: number; ny: number } {
  const s = shapeOf(r);
  // Into the island's own frame, where it lies straight.
  const wx = px - s.cx;
  const wy = py - s.cy;
  const lx = wx * s.cos + wy * s.sin;
  const ly = wy * s.cos - wx * s.sin;
  const qx = Math.abs(lx) - s.hw;
  const qy = Math.abs(ly) - s.hh;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const outside = Math.hypot(ox, oy);
  const inside = Math.min(Math.max(qx, qy), 0);
  const d = outside + inside - s.r;
  let nx: number, ny: number;
  if (outside > 0) {
    nx = ox / outside;
    ny = oy / outside;
  } else if (qx > qy) {
    nx = 1;
    ny = 0;
  } else {
    nx = 0;
    ny = 1;
  }
  nx *= Math.sign(lx || 1);
  ny *= Math.sign(ly || 1);
  // The normal goes back into the frame of the sea.
  return { d, nx: nx * s.cos - ny * s.sin, ny: nx * s.sin + ny * s.cos };
}

/** Pushes a circle out of every island it overlaps. Returns true when a contact happened. */
export function resolveCircleVsIslands(pos: { x: number; y: number }, radius: number, islands: readonly IslandConfig[]): boolean {
  let hit = false;
  for (let iteration = 0; iteration < 2; iteration++) {
    for (const island of islands) {
      const s = shapeOf(island);
      const far = s.reach + radius;
      if ((pos.x - s.cx) ** 2 + (pos.y - s.cy) ** 2 >= far * far) continue;
      const { d, nx, ny } = roundedRectSdf(pos.x, pos.y, island);
      if (d < radius) {
        const push = radius - d;
        pos.x += nx * push;
        pos.y += ny * push;
        hit = true;
      }
    }
  }
  return hit;
}

export function circleOverlapsIslands(x: number, y: number, radius: number, islands: readonly IslandConfig[]): boolean {
  return nearestShore(x, y, islands) < radius;
}

/** Islands a segment can touch: the rest are too far away to matter. Reused between calls. */
const near: Shape[] = [];
const nearIndex: number[] = [];
let lastHit = -1;
/** Index of the island found by the last segmentHitsIsland call that returned a hit. */
export const lastIslandHit = () => lastHit;

/**
 * Swept test of a segment against islands (sphere-traced), so fast projectiles can't tunnel through
 * thin corners. Returns the parametric hit position in [0,1] or null; lastIslandHit() then names the island.
 * `skip` leaves one island out (a fort firing over its own beach).
 */
export function segmentHitsIsland(ax: number, ay: number, bx: number, by: number, islands: readonly IslandConfig[], skip = -1): number | null {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  near.length = nearIndex.length = 0;
  for (let i = 0; i < islands.length; i++) {
    if (i === skip) continue;
    const s = shapeOf(islands[i]!);
    // Nearest point of the segment to the middle of the island.
    const t = len === 0 ? 0 : clamp(((s.cx - ax) * dx + (s.cy - ay) * dy) / (len * len), 0, 1);
    const ex = ax + dx * t - s.cx;
    const ey = ay + dy * t - s.cy;
    if (ex * ex + ey * ey < (s.reach + 1) * (s.reach + 1)) {
      near.push(s);
      nearIndex.push(i);
    }
  }
  if (near.length === 0) return null;
  let t = 0;
  for (let i = 0; i < 32 && t <= len; i++) {
    const x = len === 0 ? ax : ax + (dx * t) / len;
    const y = len === 0 ? ay : ay + (dy * t) / len;
    let nearest = Infinity;
    let which = -1;
    for (let k = 0; k < near.length; k++) {
      const d = distanceTo(near[k]!, x, y);
      if (d < nearest) {
        nearest = d;
        which = nearIndex[k]!;
      }
    }
    if (nearest <= 0.5) {
      lastHit = which;
      return len === 0 ? 0 : t / len;
    }
    if (len === 0) break;
    t += nearest;
  }
  return null;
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

/** Both ends of a segment in the frame of an island, where it lies straight around its own middle. */
export function toIslandFrame(ax: number, ay: number, bx: number, by: number, island: IslandConfig): { ax: number; ay: number; bx: number; by: number; hw: number; hh: number; r: number } {
  const s = shapeOf(island);
  const turn = (x: number, y: number) => ({ x: (x - s.cx) * s.cos + (y - s.cy) * s.sin, y: (y - s.cy) * s.cos - (x - s.cx) * s.sin });
  const a = turn(ax, ay);
  const b = turn(bx, by);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, hw: s.hw, hh: s.hh, r: s.r };
}

/** True when the island is too far from the segment for its shore to come within `room` of it. */
export function farFromSegment(ax: number, ay: number, bx: number, by: number, island: IslandConfig, room: number): boolean {
  const s = shapeOf(island);
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : clamp(((s.cx - ax) * dx + (s.cy - ay) * dy) / length2, 0, 1);
  const ex = ax + dx * t - s.cx;
  const ey = ay + dy * t - s.cy;
  const far = s.reach + room;
  return ex * ex + ey * ey >= far * far;
}
