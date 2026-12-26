import type { GameplayConfig, IslandConfig } from '../config/gameplay';
import { farFromSegment, nearestShore, toIslandFrame } from './collision';
import { dist2 } from './math';

/**
 * Ways around the islands for enemy ships. The islands of a match never move, so the chart of open
 * water is drawn once per arena. On it, the distance of every cell to the target is a flood from the
 * target's cell, done again only when the target sails into another cell. Nothing here keeps state
 * per ship: the same world always gives the same course.
 */
type Arena = GameplayConfig['arena'];
export interface Point {
  x: number;
  y: number;
}

/** Clearance (units) a hull needs beside a shore while under way. */
const HULL_CLEARANCE = 23;
/** Side of a chart cell. Small enough for a row of open cells in the narrowest channel an arena may have (88 units). */
const CELL = 24;
/** A cell is open water when a hull fits at its middle, with a little to spare. */
const CELL_CLEARANCE = HULL_CLEARANCE + 3;
/** Cells a course is followed ahead when looking for the farthest one in a straight clear line. */
const LOOK_AHEAD = 48;

/** Distance from a segment to a rounded island shore (negative when it cuts into the island). */
export function segmentShoreDistance(ax0: number, ay0: number, bx0: number, by0: number, island: IslandConfig): number {
  // In the island's own frame it lies straight around (0, 0), whatever its turn.
  const { ax, ay, bx, by, hw, hh, r } = toIslandFrame(ax0, ay0, bx0, by0, island);
  // Slab test against the island core (the rectangle left after removing the corner radius).
  const dx = bx - ax;
  const dy = by - ay;
  let enter = 0;
  let leave = 1;
  let apart = false;
  if (dx === 0) {
    apart = ax < -hw || ax > hw;
  } else {
    enter = Math.max(enter, Math.min((-hw - ax) / dx, (hw - ax) / dx));
    leave = Math.min(leave, Math.max((-hw - ax) / dx, (hw - ax) / dx));
  }
  if (dy === 0) {
    apart ||= ay < -hh || ay > hh;
  } else {
    enter = Math.max(enter, Math.min((-hh - ay) / dy, (hh - ay) / dy));
    leave = Math.min(leave, Math.max((-hh - ay) / dy, (hh - ay) / dy));
  }
  if (!apart && enter <= leave) return -r;

  const toCore2 = (x: number, y: number) => Math.max(-hw - x, 0, x - hw) ** 2 + Math.max(-hh - y, 0, y - hh) ** 2;
  const length2 = dx * dx + dy * dy;
  const toSegment2 = (x: number, y: number) => {
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2));
    return dist2(x, y, ax + dx * t, ay + dy * t);
  };
  const nearest2 = Math.min(toCore2(ax, ay), toCore2(bx, by), toSegment2(-hw, -hh), toSegment2(hw, -hh), toSegment2(-hw, hh), toSegment2(hw, hh));
  return Math.sqrt(nearest2) - r;
}

/** True when a hull can sail straight from a to b. An end that already hugs a shore only needs the room it has. */
export function hasClearCourse(ax: number, ay: number, bx: number, by: number, islands: readonly IslandConfig[]): boolean {
  for (const island of islands) {
    if (farFromSegment(ax, ay, bx, by, island, HULL_CLEARANCE)) continue;
    const distance = segmentShoreDistance(ax, ay, bx, by, island);
    if (distance >= HULL_CLEARANCE) continue;
    if (distance <= 0) return false;
    if (distance < Math.min(segmentShoreDistance(ax, ay, ax, ay, island), segmentShoreDistance(bx, by, bx, by, island)) - 1) return false;
  }
  return true;
}

interface Chart {
  cols: number;
  rows: number;
  /** 1 where a hull fits. */
  open: Uint8Array;
  /** Cells to sail to the goal, -1 where none is known. */
  steps: Int32Array;
  goal: number;
  queue: Int32Array;
}

const charts = new WeakMap<Arena, Chart>();

function chartOf(arena: Arena): Chart {
  const known = charts.get(arena);
  if (known) return known;
  const cols = Math.ceil(arena.width / CELL);
  const rows = Math.ceil(arena.height / CELL);
  const open = new Uint8Array(cols * rows);
  const edge = arena.margin + HULL_CLEARANCE;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      if (x < edge || y < edge || x > arena.width - edge || y > arena.height - edge) continue;
      if (nearestShore(x, y, arena.islands) >= CELL_CLEARANCE) open[j * cols + i] = 1;
    }
  }
  const chart: Chart = { cols, rows, open, steps: new Int32Array(cols * rows), goal: -1, queue: new Int32Array(cols * rows) };
  charts.set(arena, chart);
  return chart;
}

/** The open cell at a point, or the nearest one around it (a ship that hugs a shore is in a closed cell); -1 if none is near. */
function openCellAt(chart: Chart, x: number, y: number): number {
  const { cols, rows, open } = chart;
  const ci = Math.min(cols - 1, Math.max(0, Math.floor(x / CELL)));
  const cj = Math.min(rows - 1, Math.max(0, Math.floor(y / CELL)));
  if (open[cj * cols + ci]) return cj * cols + ci;
  let best = -1;
  let bestD = Infinity;
  for (let ring = 1; ring <= 4 && best < 0; ring++) {
    for (let j = cj - ring; j <= cj + ring; j++) {
      if (j < 0 || j >= rows) continue;
      for (let i = ci - ring; i <= ci + ring; i++) {
        if (i < 0 || i >= cols || !open[j * cols + i]) continue;
        const d = dist2(x, y, (i + 0.5) * CELL, (j + 0.5) * CELL);
        if (d < bestD) {
          bestD = d;
          best = j * cols + i;
        }
      }
    }
  }
  return best;
}

/** Floods the chart from the goal cell: afterwards `steps` falls towards it from everywhere it can be reached. */
function flood(chart: Chart, goal: number) {
  if (chart.goal === goal) return;
  const { cols, rows, open, steps, queue } = chart;
  steps.fill(-1);
  chart.goal = goal;
  if (goal < 0) return;
  let head = 0;
  let tail = 0;
  queue[tail++] = goal;
  steps[goal] = 0;
  while (head < tail) {
    const cell = queue[head++]!;
    const next = steps[cell]! + 1;
    const i = cell % cols;
    // West, east, north, south; -1 marks "not a neighbour" at the rim of the chart.
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (i > 0 ? cell - 1 : -1) : k === 1 ? (i < cols - 1 ? cell + 1 : -1) : k === 2 ? cell - cols : cell < cols * (rows - 1) ? cell + cols : -1;
      if (n < 0 || !open[n] || steps[n]! >= 0) continue;
      steps[n] = next;
      queue[tail++] = n;
    }
  }
}

/** True when a hull fits at that point of the chart: used for spawn points, crates and the generator. */
export function isOpenWater(arena: Arena, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return false;
  const chart = chartOf(arena);
  return chart.open[Math.floor(y / CELL) * chart.cols + Math.floor(x / CELL)] === 1;
}

/** How much of the open water can be reached from a point: a sea without closed basins has reached === open. */
export function measureSea(arena: Arena, from: Point): { open: number; reached: number } {
  const chart = chartOf(arena);
  flood(chart, openCellAt(chart, from.x, from.y));
  let open = 0;
  let reached = 0;
  for (let i = 0; i < chart.open.length; i++) {
    open += chart.open[i]!;
    if (chart.steps[i]! >= 0) reached++;
  }
  return { open, reached };
}

/** Next point to steer for on the shortest way to the target: the target itself when nothing is in between. */
export function nextWaypoint(arena: Arena, from: Point, target: Point): Point {
  const { islands } = arena;
  if (hasClearCourse(from.x, from.y, target.x, target.y, islands)) return target;
  const chart = chartOf(arena);
  flood(chart, openCellAt(chart, target.x, target.y));
  const { cols, rows, open, steps } = chart;
  let cell = openCellAt(chart, from.x, from.y);
  if (cell < 0 || steps[cell]! < 0) return target; // no way is known: steer at it and let the shore turn the bow
  // Follow the falling numbers, and keep the farthest cell that can be reached in one straight leg.
  let best: Point | null = null;
  let first: Point | null = null;
  for (let walked = 0; walked < LOOK_AHEAD && steps[cell]! > 0; walked++) {
    const i = cell % cols;
    const j = (cell - i) / cols;
    let next = -1;
    let least = steps[cell]!;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const n = nj * cols + ni;
        // Across a corner only when both sides of it are water.
        if (di && dj && !(open[j * cols + ni] && open[nj * cols + i])) continue;
        if (steps[n]! >= 0 && steps[n]! < least) {
          least = steps[n]!;
          next = n;
        }
      }
    }
    if (next < 0) break;
    cell = next;
    const p = { x: ((cell % cols) + 0.5) * CELL, y: (Math.floor(cell / cols) + 0.5) * CELL };
    first ??= p;
    if (hasClearCourse(from.x, from.y, p.x, p.y, islands)) best = p;
    else if (best) break;
  }
  return best ?? first ?? target;
}
