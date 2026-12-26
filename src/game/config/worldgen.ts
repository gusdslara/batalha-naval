import { islandCircle, nearestShore, shoreDistance } from '../simulation/collision';
import { isOpenWater, measureSea, segmentShoreDistance } from '../simulation/navigation';
import { createRng, type Rng } from '../simulation/random';
import type { ArenaPlan } from './arena';
import { DEFAULT_GAMEPLAY, WORLD_GEN, type BaseGameplayConfig, type IslandConfig, type IslandKind, type IslandLook, type PropConfig } from './gameplay';

/**
 * The sea of one match, made from its seed alone: the same for every screen, so only the framing
 * differs between a phone and a desk. Islands are convex and keep a channel between each other and to
 * the limit, which is why the water can never close into a basin or a dead end; the chart check below
 * proves it for every sea that leaves this file.
 */

type Range = readonly [number, number];
interface Shape {
  look: IslandLook;
  width: Range;
  height: Range;
  corner: number;
}
interface Point {
  x: number;
  y: number;
}

/** Half of the free lane north of the start: hull radius, clearance and a little spare (as in planArena). */
const LANE = 56;
/** Seas tried for one seed before giving up on islands altogether. Hundreds of seeds never get past the second. */
const ATTEMPTS = 12;

const between = (rng: Rng, [from, to]: Range) => from + rng() * (to - from);

function makeIsland(rng: Rng, shape: Shape, kind: IslandKind, cx: number, cy: number, n: number): IslandConfig {
  const width = Math.round(between(rng, shape.width));
  const height = Math.round(kind === 'volcano' ? width : between(rng, shape.height));
  const round = shape.corner >= 0.5;
  return {
    id: (kind === 'plain' ? shape.look : kind) + '-' + n,
    x: Math.round(cx - width / 2),
    y: Math.round(cy - height / 2),
    width,
    height,
    cornerRadius: Math.floor(Math.min(width, height) * shape.corner),
    look: shape.look,
    // A round island looks the same from every side: no turn to carry around.
    ...(round && width === height ? {} : { rotation: Math.round(rng() * Math.PI * 100) / 100 }),
    ...(kind === 'plain' ? {} : { kind }),
  };
}

/** Points along the shore of an island, close enough together to measure the water to a neighbour. */
function shorePoints(island: IslandConfig): Point[] {
  const r = island.cornerRadius;
  const hw = island.width / 2 - r;
  const hh = island.height / 2 - r;
  const local: Point[] = [];
  const steps = (length: number) => Math.max(1, Math.ceil(length / 28));
  for (let i = 0, n = steps(hw * 2); i <= n; i++) {
    const x = -hw + (2 * hw * i) / n;
    local.push({ x, y: -hh - r }, { x, y: hh + r });
  }
  for (let i = 0, n = steps(hh * 2); i <= n; i++) {
    const y = -hh + (2 * hh * i) / n;
    local.push({ x: -hw - r, y }, { x: hw + r, y });
  }
  for (let corner = 0; corner < 4; corner++) {
    const sx = corner % 2 ? 1 : -1;
    const sy = corner < 2 ? 1 : -1;
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      local.push({ x: sx * (hw + Math.cos(a) * r), y: sy * (hh + Math.sin(a) * r) });
    }
  }
  const turn = island.rotation ?? 0;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const cx = island.x + island.width / 2;
  const cy = island.y + island.height / 2;
  return local.map((p) => ({ x: cx + p.x * cos - p.y * sin, y: cy + p.x * sin + p.y * cos }));
}

/** Water between two shores, to within a couple of units. */
function waterBetween(a: IslandConfig, b: IslandConfig): number {
  const ca = islandCircle(a);
  const cb = islandCircle(b);
  // Far apart: the circles around them say enough, no need to walk the shores.
  const apart = Math.hypot(ca.x - cb.x, ca.y - cb.y) - ca.radius - cb.radius;
  if (apart >= 400) return apart;
  let least = Infinity;
  for (const p of shorePoints(a)) least = Math.min(least, shoreDistance(p.x, p.y, b));
  for (const p of shorePoints(b)) least = Math.min(least, shoreDistance(p.x, p.y, a));
  return least;
}

/** One try at a whole sea; null when a landmark found no room or the water did not come out as one. */
function attempt(rng: Rng, gen: typeof WORLD_GEN, rules: BaseGameplayConfig): ArenaPlan | null {
  const { size, margin, channel, edge } = gen;
  const start = { x: size / 2, y: size / 2 };
  const islands: IslandConfig[] = [];

  const fits = (island: IslandConfig, harbours: readonly Point[]): boolean => {
    const { x, y, radius } = islandCircle(island);
    if (x - radius < edge || y - radius < edge || x + radius > size - edge || y + radius > size - edge) return false;
    if (shoreDistance(start.x, start.y, island) < gen.homeRadius) return false;
    // The first press of "forward" must find open water.
    if (segmentShoreDistance(start.x, start.y, start.x, start.y - gen.laneLength, island) < LANE) return false;
    if (harbours.some((h) => shoreDistance(h.x, h.y, island) < rules.port.radius * 0.7)) return false;
    return islands.every((other) => waterBetween(island, other) >= channel);
  };

  /* ---- the islands that do something: five sectors around the start, so they are spread and never side by side */
  const order: IslandKind[] = ['port', 'fort', 'volcano', 'port', 'fort'];
  const first = Math.floor(rng() * order.length);
  const base = rng() * Math.PI * 2;
  const mirror = rng() < 0.5 ? 1 : -1;
  const harbours: Point[] = [];
  let ports = 0;
  for (let i = 0; i < order.length; i++) {
    const kind = order[(first + i) % order.length]!;
    const distance: Range = kind === 'port' ? (ports === 0 ? gen.port.near : gen.port.far) : kind === 'fort' ? gen.fort : gen.volcano;
    let placed: IslandConfig | null = null;
    for (let tries = 0; tries < 24 && !placed; tries++) {
      const angle = base + mirror * (i + 0.5 + (rng() - 0.5) * 0.6) * ((Math.PI * 2) / order.length);
      const far = between(rng, distance);
      const shape = gen.landmarks[kind as 'fort' | 'port' | 'volcano'];
      const reach = Math.hypot(shape.width[1], shape.height[1]) / 2;
      const cx = Math.min(size - edge - reach, Math.max(edge + reach, start.x + Math.cos(angle) * far));
      const cy = Math.min(size - edge - reach, Math.max(edge + reach, start.y + Math.sin(angle) * far));
      const island = makeIsland(rng, shape, kind, cx, cy, islands.length);
      if (fits(island, harbours)) placed = island;
    }
    if (!placed) return null;
    if (placed.kind === 'port') {
      ports += 1;
      // The harbour lies off the beach that faces the start: the way home is the way to the port.
      const c = islandCircle(placed);
      const toStart = Math.atan2(start.y - c.y, start.x - c.x);
      let out = 0;
      while (shoreDistance(c.x + Math.cos(toStart) * out, c.y + Math.sin(toStart) * out, placed) < gen.harbourOffshore) out += 4;
      placed.harbour = { x: Math.round(c.x + Math.cos(toStart) * out), y: Math.round(c.y + Math.sin(toStart) * out) };
      harbours.push(placed.harbour);
    }
    islands.push(placed);
  }
  // A harbour under a fort's guns or a volcano's bombs would be a trap, not a refuge.
  for (const island of islands) {
    const c = islandCircle(island);
    const reach = island.kind === 'fort' ? rules.fort.range : island.kind === 'volcano' ? rules.volcano.range + rules.volcano.shell.radius : 0;
    if (reach > 0 && harbours.some((h) => Math.hypot(h.x - c.x, h.y - c.y) < reach + rules.port.radius)) return null;
    if (island.kind === 'port' && nearestShore(island.harbour!.x, island.harbour!.y, islands) < gen.harbourOffshore - 4) return null;
  }

  /* ---- ordinary islands: one at most per cell of a jittered grid, in a shuffled order */
  const cells: Point[] = [];
  const per = Math.floor(size / gen.cell);
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) cells.push({ x: i * gen.cell, y: j * gen.cell });
  for (let i = cells.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [cells[i], cells[k]] = [cells[k]!, cells[i]!];
  }
  const weights = gen.shapes.reduce((sum, s) => sum + s.weight, 0);
  for (const cell of cells) {
    if (rng() >= gen.fill) continue;
    for (let tries = 0; tries < 5; tries++) {
      let roll = rng() * weights;
      const shape = gen.shapes.find((s) => (roll -= s.weight) < 0) ?? gen.shapes[0];
      const island = makeIsland(rng, shape, 'plain', cell.x + (0.15 + rng() * 0.7) * gen.cell, cell.y + (0.15 + rng() * 0.7) * gen.cell, islands.length);
      if (!fits(island, harbours)) continue;
      islands.push(island);
      break;
    }
  }

  /* ---- proof that the water is one sea and the start is in it */
  const arena = { width: size, height: size, margin, islands };
  const sea = measureSea(arena, start);
  if (!isOpenWater(arena, start.x, start.y) || sea.reached !== sea.open) return null;

  /* ---- things afloat */
  const props: PropConfig[] = [];
  const freeWater = (room: number, fromStart: number): Point | null => {
    for (let tries = 0; tries < 60; tries++) {
      const p = { x: 160 + rng() * (size - 320), y: 160 + rng() * (size - 320) };
      if (Math.hypot(p.x - start.x, p.y - start.y) < fromStart || nearestShore(p.x, p.y, islands) < room) continue;
      if (harbours.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < rules.port.radius + rules.barrel.blastRadius)) continue;
      return p;
    }
    return null;
  };
  const clusters: Point[] = [];
  const { barrels, chests } = gen;
  for (let c = 0; c < barrels.clusters; c++) {
    const at = freeWater(barrels.shore + barrels.apart, barrels.fromStart);
    if (!at || clusters.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < barrels.betweenClusters)) continue;
    clusters.push(at);
    const count = barrels.perCluster[0] + Math.floor(rng() * (barrels.perCluster[1] - barrels.perCluster[0] + 1));
    const turn = rng() * Math.PI * 2;
    props.push({ kind: 'barrel', x: Math.round(at.x), y: Math.round(at.y) });
    // The others stand around the first, a blast apart: one shot sets off the lot, one after another.
    for (let i = 1; i < count; i++) {
      const angle = turn + (i * Math.PI * 2) / (count - 1);
      props.push({ kind: 'barrel', x: Math.round(at.x + Math.cos(angle) * barrels.apart), y: Math.round(at.y + Math.sin(angle) * barrels.apart) });
    }
  }
  const found: Point[] = [];
  for (let tries = 0; tries < 40 && found.length < chests.count; tries++) {
    const at = freeWater(chests.shore, chests.fromStart);
    if (!at || found.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < chests.apart)) continue;
    if (clusters.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < rules.barrel.blastRadius * 2)) continue;
    found.push(at);
    props.push({ kind: 'chest', x: Math.round(at.x), y: Math.round(at.y) });
  }
  if (found.length < chests.count) return null;

  return { width: size, height: size, margin, islands, props, playerSpawn: { x: start.x, y: start.y, heading: -Math.PI / 2 } };
}

/** The sea for a seed. Pure and repeatable: the same seed always gives the same islands, barrels and chests. */
export function generateWorld(seed: number, gen: typeof WORLD_GEN = WORLD_GEN, rules: BaseGameplayConfig = DEFAULT_GAMEPLAY): ArenaPlan {
  for (let n = 0; n < ATTEMPTS; n++) {
    // Each try has its own stream, so a failed one cannot shift the numbers of the next.
    const plan = attempt(createRng((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0), gen, rules);
    if (plan) return plan;
  }
  // Never reached in the tested seeds; an empty sea is still a fair one.
  const { size, margin } = gen;
  return { width: size, height: size, margin, islands: [], props: [], playerSpawn: { x: size / 2, y: size / 2, heading: -Math.PI / 2 } };
}
