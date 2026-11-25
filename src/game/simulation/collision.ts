import type { IslandConfig } from '../config/gameplay';
import { clamp } from './math';

/**
 * Signed distance from a point to a rounded rectangle (negative inside), plus the outward normal.
 * Used for ship ↔ island resolution (with sliding) and projectile ↔ island hits.
 */
export function roundedRectSdf(px: number, py: number, r: IslandConfig): { d: number; nx: number; ny: number } {
  const hw = r.width / 2 - r.cornerRadius;
  const hh = r.height / 2 - r.cornerRadius;
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  const qx = Math.abs(px - cx) - hw;
  const qy = Math.abs(py - cy) - hh;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const outside = Math.hypot(ox, oy);
  const inside = Math.min(Math.max(qx, qy), 0);
  const d = outside + inside - r.cornerRadius;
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
  return { d, nx: nx * Math.sign(px - cx || 1), ny: ny * Math.sign(py - cy || 1) };
}

/** Pushes a circle out of every island it overlaps. Returns true when a contact happened. */
export function resolveCircleVsIslands(pos: { x: number; y: number }, radius: number, islands: readonly IslandConfig[]): boolean {
  let hit = false;
  for (let iteration = 0; iteration < 2; iteration++) {
    for (const island of islands) {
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
  return islands.some((island) => roundedRectSdf(x, y, island).d < radius);
}

/**
 * Swept test of a segment against islands (sphere-traced), so fast projectiles can't tunnel through
 * thin corners. Returns the parametric hit position in [0,1] or null.
 */
export function segmentHitsIsland(ax: number, ay: number, bx: number, by: number, islands: readonly IslandConfig[]): number | null {
  const len = Math.hypot(bx - ax, by - ay);
  if (len === 0) return circleOverlapsIslands(ax, ay, 0, islands) ? 0 : null;
  let t = 0;
  for (let i = 0; i < 32 && t <= len; i++) {
    const x = ax + ((bx - ax) * t) / len;
    const y = ay + ((by - ay) * t) / len;
    let nearest = Infinity;
    for (const island of islands) nearest = Math.min(nearest, roundedRectSdf(x, y, island).d);
    if (nearest <= 0.5) return t / len;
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
