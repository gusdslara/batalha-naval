import type { GameplayConfig, IslandConfig } from '../config/gameplay';
import { dist2 } from './math';

/**
 * Shortest way around the islands for enemy ships. The islands of a match never move, so the corner
 * waypoints and the distances between them are computed once per arena and only read afterwards.
 * Nothing here keeps state per ship: the same world always gives the same course.
 */
type Arena = GameplayConfig['arena'];
export interface Point {
  x: number;
  y: number;
}

/** Clearance (units) a hull needs beside a shore while under way. */
const HULL_CLEARANCE = 23;
/** How far outside each island its corner waypoints sit. */
const CORNER_OFFSET = 34;

/** Distance from a segment to a rounded island shore (negative when it cuts into the island). */
export function segmentShoreDistance(ax: number, ay: number, bx: number, by: number, island: IslandConfig): number {
  const r = island.cornerRadius;
  const left = island.x + r;
  const right = island.x + island.width - r;
  const top = island.y + r;
  const bottom = island.y + island.height - r;
  // Slab test against the island core (the rectangle left after removing the corner radius).
  const dx = bx - ax;
  const dy = by - ay;
  let enter = 0;
  let leave = 1;
  let apart = false;
  if (dx === 0) {
    apart = ax < left || ax > right;
  } else {
    enter = Math.max(enter, Math.min((left - ax) / dx, (right - ax) / dx));
    leave = Math.min(leave, Math.max((left - ax) / dx, (right - ax) / dx));
  }
  if (dy === 0) {
    apart ||= ay < top || ay > bottom;
  } else {
    enter = Math.max(enter, Math.min((top - ay) / dy, (bottom - ay) / dy));
    leave = Math.min(leave, Math.max((top - ay) / dy, (bottom - ay) / dy));
  }
  if (!apart && enter <= leave) return -r;

  const toCore2 = (x: number, y: number) => Math.max(left - x, 0, x - right) ** 2 + Math.max(top - y, 0, y - bottom) ** 2;
  const length2 = dx * dx + dy * dy;
  const toSegment2 = (x: number, y: number) => {
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2));
    return dist2(x, y, ax + dx * t, ay + dy * t);
  };
  const nearest2 = Math.min(
    toCore2(ax, ay),
    toCore2(bx, by),
    toSegment2(left, top),
    toSegment2(right, top),
    toSegment2(left, bottom),
    toSegment2(right, bottom),
  );
  return Math.sqrt(nearest2) - r;
}

/** True when a hull can sail straight from a to b. An end that already hugs a shore only needs the room it has. */
export function hasClearCourse(ax: number, ay: number, bx: number, by: number, islands: readonly IslandConfig[]): boolean {
  return islands.every((island) => {
    const distance = segmentShoreDistance(ax, ay, bx, by, island);
    if (distance >= HULL_CLEARANCE) return true;
    if (distance <= 0) return false;
    return distance >= Math.min(segmentShoreDistance(ax, ay, ax, ay, island), segmentShoreDistance(bx, by, bx, by, island)) - 1;
  });
}

interface CourseGraph {
  nodes: Point[];
  /** Sailing distance between every pair of nodes (Infinity when not connected). */
  length: number[][];
}

const graphs = new WeakMap<Arena, CourseGraph>();

function courseGraph(arena: Arena): CourseGraph {
  const known = graphs.get(arena);
  if (known) return known;
  const { islands, width, height, margin } = arena;
  const edge = margin + HULL_CLEARANCE + 1;
  const inside = (v: number, size: number) => Math.min(size - edge, Math.max(edge, v));
  const nodes = islands
    .flatMap((island) =>
      [island.x - CORNER_OFFSET, island.x + island.width + CORNER_OFFSET].flatMap((x) =>
        [island.y - CORNER_OFFSET, island.y + island.height + CORNER_OFFSET].map((y) => ({ x: inside(x, width), y: inside(y, height) })),
      ),
    )
    .filter((n) => islands.every((island) => segmentShoreDistance(n.x, n.y, n.x, n.y, island) >= HULL_CLEARANCE));
  const length = nodes.map((a) =>
    nodes.map((b) => (a === b ? 0 : hasClearCourse(a.x, a.y, b.x, b.y, islands) ? Math.sqrt(dist2(a.x, a.y, b.x, b.y)) : Infinity)),
  );
  for (let via = 0; via < nodes.length; via++) {
    for (const row of length) {
      for (let to = 0; to < nodes.length; to++) row[to] = Math.min(row[to]!, row[via]! + length[via]![to]!);
    }
  }
  const graph = { nodes, length };
  graphs.set(arena, graph);
  return graph;
}

/** Next point to steer for on the shortest way to the target: the target itself when nothing is in between. */
export function nextWaypoint(arena: Arena, from: Point, target: Point): Point {
  const { islands } = arena;
  if (hasClearCourse(from.x, from.y, target.x, target.y, islands)) return target;
  const { nodes, length } = courseGraph(arena);
  const last = nodes.map((n) => (hasClearCourse(n.x, n.y, target.x, target.y, islands) ? Math.sqrt(dist2(n.x, n.y, target.x, target.y)) : Infinity));
  let best = target;
  let bestLength = Infinity;
  nodes.forEach((node, i) => {
    const leg = Math.sqrt(dist2(from.x, from.y, node.x, node.y));
    if (leg < 1) return; // already there: the next corner is just as short a way
    let total = Infinity;
    for (let j = 0; j < nodes.length; j++) total = Math.min(total, leg + length[i]![j]! + last[j]!);
    if (total < bestLength && hasClearCourse(from.x, from.y, node.x, node.y, islands)) {
      bestLength = total;
      best = node;
    }
  });
  return best;
}
