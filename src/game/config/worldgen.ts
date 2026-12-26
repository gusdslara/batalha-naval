import { islandCircle, lieOf, nearestShore, segmentShoreDistance, shoreDistance, worldX, worldY } from '../simulation/collision';
import { isOpenWater, measureSea } from '../simulation/navigation';
import { createRng, type Rng } from '../simulation/random';
import type { ArenaPlan } from './arena';
import { DEFAULT_GAMEPLAY, WORLD_GEN, type BaseGameplayConfig, type IslandConfig, type PropConfig } from './gameplay';
import { KINDS, type IslandKind } from './islandKinds';

/**
 * The sea of one match, made from its seed alone: the same for every screen, so only the framing
 * differs between a phone and a desk. Few islands, large ones, and no two of a kind apart from forts,
 * ports and sandbanks. They keep a channel between each other and to the limit; bays and lagoons are
 * wide enough to sail into, and the chart check below proves for every sea that leaves this file that
 * no water is closed off.
 */

type Range = readonly [number, number];
interface Point {
  x: number;
  y: number;
}

/** Half of the free lane north of the start: hull radius, clearance and a little spare (as in planArena). */
const LANE = 56;
/** Seas tried for one seed before giving up on islands altogether. Hundreds of seeds never get past the third. */
const ATTEMPTS = 16;

const between = (rng: Rng, [from, to]: Range) => from + rng() * (to - from);

/** An island of a kind, still without a place: it is moved about until it fits. */
function makeIsland(rng: Rng, kind: IslandKind, n: number): IslandConfig {
  const { width, height } = KINDS[kind];
  return {
    id: kind + '-' + n,
    x: 0,
    y: 0,
    width: Math.round(between(rng, width)),
    height: Math.round(between(rng, height)),
    kind,
    seed: Math.floor(rng() * 1e6),
    rotation: 0,
  };
}

/** Measured once, however many places are tried: only the lie changes, not the shape. */
function lay(rng: Rng, island: IslandConfig, cx: number, cy: number): IslandConfig {
  return { ...island, x: Math.round(cx - island.width / 2), y: Math.round(cy - island.height / 2), rotation: Math.round(rng() * Math.PI * 200) / 100 };
}

/** Water between two shores, to within a couple of units. */
function waterBetween(a: IslandConfig, b: IslandConfig, enough: number): number {
  const [la, lb] = [lieOf(a), lieOf(b)];
  // Far apart: the circles around them say enough, no need to walk the shores.
  const apart = Math.hypot(la.cx - lb.cx, la.cy - lb.cy) - la.reach - lb.reach;
  if (apart >= enough) return apart;
  let least = Infinity;
  for (const [from, to] of [[la, b], [lb, a]] as const) {
    const { rim } = from.form;
    for (let i = 0; i < rim.length; i += 4) least = Math.min(least, shoreDistance(worldX(from, rim[i]!, rim[i + 1]!), worldY(from, rim[i]!, rim[i + 1]!), to));
    if (least < enough) break;
  }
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
    return islands.every((other) => waterBetween(island, other, channel) >= channel);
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
    const plan = makeIsland(rng, kind, islands.length);
    const { radius } = islandCircle(plan);
    for (let tries = 0; tries < 30 && !placed; tries++) {
      const angle = base + mirror * (i + 0.5 + (rng() - 0.5) * 0.6) * ((Math.PI * 2) / order.length);
      const far = between(rng, distance);
      const inside = (v: number) => Math.min(size - edge - radius, Math.max(edge + radius, v));
      const island = lay(rng, plan, inside(start.x + Math.cos(angle) * far), inside(start.y + Math.sin(angle) * far));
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

  /* ---- the islands to look at, to hide behind and to break open: one of each kind at most */
  const kinds: IslandKind[] = [...gen.scenic];
  for (let i = kinds.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[k]] = [kinds[k]!, kinds[i]!];
  }
  const settle = (kind: IslandKind, tries: number, near: Range | null): boolean => {
    const plan = makeIsland(rng, kind, islands.length);
    const { radius } = islandCircle(plan);
    const room = size - (edge + radius) * 2;
    for (let n = 0; n < tries; n++) {
      const angle = rng() * Math.PI * 2;
      const far = near ? between(rng, near) : 0;
      const at = near ? { x: start.x + Math.cos(angle) * far, y: start.y + Math.sin(angle) * far } : { x: edge + radius + rng() * room, y: edge + radius + rng() * room };
      const island = lay(rng, plan, at.x, at.y);
      if (!fits(island, harbours)) continue;
      islands.push(island);
      return true;
    }
    return false;
  };
  let scenic = 0;
  for (const kind of kinds) {
    if (scenic >= gen.scenicCount) break;
    if (settle(kind, 60, scenic === 0 ? gen.firstSight : null) || (scenic === 0 && settle(kind, 60, null))) scenic++;
  }
  // A sea with too few of them would be an empty one.
  if (scenic < gen.scenicCount - 2) return null;
  for (let i = 0; i < gen.cays; i++) settle('cay', 40, null);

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
