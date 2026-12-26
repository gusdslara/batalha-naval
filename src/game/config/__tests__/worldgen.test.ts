import { describe, expect, test } from 'bun:test';
import { islandCircle, nearestShore, shoreDistance } from '../../simulation/collision';
import { hasClearCourse, isOpenWater, measureSea, nextWaypoint } from '../../simulation/navigation';
import { createRng } from '../../simulation/random';
import { EMPTY_INPUT } from '../../simulation/types';
import { createWorld, stepWorld } from '../../simulation/world';
import { CAMERA, FAIR_VIEWS, frameCamera, inAnyFairView, LANE_CLEARANCE, planView, planWorld, VIEW_AREA, VIEW_ASPECT_MAX, VIEW_ASPECT_MIN, VIEW_REACH, type ArenaPlan } from '../arena';
import { createMatchConfig, DEFAULT_GAMEPLAY, WORLD_GEN, type IslandConfig } from '../gameplay';
import { DEFAULT_SETTINGS } from '../settings';
import { VIEWPORTS } from './viewports';

/** Hundreds of seeds, spread over the whole range, with the awkward ones first. */
const SEEDS = [0, 1, 2, 0x7fffffff, 0xffffffff, ...Array.from({ length: 395 }, (_, i) => (i + 3) * 2654435761 >>> 0)];
const plans = new Map<number, ArenaPlan>();
const plan = (seed: number) => plans.get(seed) ?? plans.set(seed, planWorld(seed)).get(seed)!;
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const HULL = 22;
/** Middle of the sea, and a ship's place 30 units before its far limit. */
const MID = WORLD_GEN.size / 2;
const FAR = WORLD_GEN.size - 30;

/** Points on the shore of an island, found from its middle outwards: independent of how the generator measures. */
function shore(island: IslandConfig, points = 72): Array<{ x: number; y: number }> {
  const c = islandCircle(island);
  return Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * Math.PI * 2;
    let inside = 0;
    let outside = c.radius + 2;
    for (let k = 0; k < 24; k++) {
      const mid = (inside + outside) / 2;
      if (shoreDistance(c.x + Math.cos(angle) * mid, c.y + Math.sin(angle) * mid, island) < 0) inside = mid;
      else outside = mid;
    }
    return { x: c.x + Math.cos(angle) * outside, y: c.y + Math.sin(angle) * outside };
  });
}

describe('the generated sea', () => {
  test('the same seed gives the same sea, and different seeds different ones', () => {
    for (const seed of SEEDS.slice(0, 40)) expect(planWorld(seed)).toEqual(plan(seed));
    expect(new Set(SEEDS.map((seed) => JSON.stringify(plan(seed)))).size).toBe(SEEDS.length);
  }, 120_000);

  test('one size for everybody, the start in the middle, bow to the north', () => {
    for (const seed of SEEDS) {
      const { width, height, margin, playerSpawn } = plan(seed);
      expect([width, height, margin]).toEqual([WORLD_GEN.size, WORLD_GEN.size, WORLD_GEN.margin]);
      expect(playerSpawn).toEqual({ x: WORLD_GEN.size / 2, y: WORLD_GEN.size / 2, heading: -Math.PI / 2 });
    }
  });

  test('enough islands of every kind, never the empty fallback', () => {
    const counts = SEEDS.map((seed) => plan(seed).islands.length);
    // Few and large: the sea used to have 12 to 34 of them, most no wider than three ships.
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...counts)).toBeLessThanOrEqual(15);
    for (const seed of SEEDS) {
      const { islands } = plan(seed);
      const kinds = (kind: string) => islands.filter((i) => i.kind === kind).length;
      expect([kinds('fort'), kinds('port'), kinds('volcano')]).toEqual([2, 2, 1]);
      expect(new Set(islands.map((i) => i.id)).size).toBe(islands.length);
      // No scenic kind twice, and at least five of them: every sea has its own set of places.
      const scenic = WORLD_GEN.scenic.map(kinds);
      expect(Math.max(...scenic)).toBe(1);
      expect(scenic.filter((n) => n > 0).length).toBeGreaterThanOrEqual(WORLD_GEN.scenicCount - 2);
      for (const island of islands) if (island.kind !== 'cay') expect(Math.max(island.width, island.height)).toBeGreaterThanOrEqual(380);
    }
  });

  test('the start is open water, with nothing beside the first run north', () => {
    for (const seed of SEEDS) {
      const { islands, playerSpawn: start } = plan(seed);
      expect(nearestShore(start.x, start.y, islands)).toBeGreaterThanOrEqual(WORLD_GEN.homeRadius - 1);
      for (let run = 0; run <= WORLD_GEN.laneLength; run += 12) expect(nearestShore(start.x, start.y - run, islands)).toBeGreaterThanOrEqual(HULL + LANE_CLEARANCE);
    }
  });

  test('two hulls pass between any two shores and between a shore and the limit', () => {
    for (const seed of SEEDS) {
      const { islands, width, height } = plan(seed);
      const shores = islands.map((i) => shore(i));
      islands.forEach((_, i) => {
        for (const p of shores[i]!) {
          expect(Math.min(p.x, p.y, width - p.x, height - p.y)).toBeGreaterThanOrEqual(WORLD_GEN.edge - 2);
          for (let j = 0; j < islands.length; j++) {
            // Far from an island shoreDistance only promises "at least": then the shores are measured point by point.
            if (j === i || shoreDistance(p.x, p.y, islands[j]!) >= WORLD_GEN.channel - 8) continue;
            expect(Math.min(...shores[j]!.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))).toBeGreaterThanOrEqual(WORLD_GEN.channel - 8);
          }
        }
      });
    }
  });

  test('all the water is one sea: no basin, and every chest and harbour can be sailed to', () => {
    for (const seed of SEEDS) {
      const arena = plan(seed);
      const { open, reached } = measureSea(arena, arena.playerSpawn);
      expect(reached).toBe(open);
      // Most of the map is water: islands are places to go round, not a maze.
      expect(open / ((arena.width / 24) * (arena.height / 24))).toBeGreaterThan(0.62);
      for (const prop of arena.props ?? []) if (prop.kind === 'chest') expect(isOpenWater(arena, prop.x, prop.y)).toBe(true);
      for (const island of arena.islands) if (island.kind === 'port') expect(isOpenWater(arena, island.harbour!.x, island.harbour!.y)).toBe(true);
    }
  });

  test('forts and the volcano cannot reach the start or a harbour; one port is near', () => {
    const { fort, volcano, port } = DEFAULT_GAMEPLAY;
    for (const seed of SEEDS) {
      const { islands, playerSpawn: start } = plan(seed);
      const harbours = islands.filter((i) => i.kind === 'port').map((i) => i.harbour!);
      expect(Math.min(...harbours.map((h) => far(h, start)))).toBeLessThan(WORLD_GEN.port.near[1]);
      for (const island of islands) {
        const c = islandCircle(island);
        const reach = island.kind === 'fort' ? fort.range : island.kind === 'volcano' ? volcano.range + volcano.shell.radius : 0;
        if (reach === 0) continue;
        expect(far(c, start)).toBeGreaterThan(reach + 250);
        for (const h of harbours) expect(far(c, h)).toBeGreaterThanOrEqual(reach + port.radius);
      }
      for (const h of harbours) expect(nearestShore(h.x, h.y, islands)).toBeGreaterThanOrEqual(WORLD_GEN.harbourOffshore - 6);
    }
  });

  test('barrels and chests float in free water, away from the start', () => {
    const { barrels, chests } = WORLD_GEN;
    for (const seed of SEEDS) {
      const { islands, props = [], playerSpawn: start } = plan(seed);
      const kegs = props.filter((p) => p.kind === 'barrel');
      const found = props.filter((p) => p.kind === 'chest');
      expect(found).toHaveLength(chests.count);
      expect(kegs.length).toBeGreaterThanOrEqual(6);
      expect(kegs.length).toBeLessThanOrEqual(barrels.clusters * barrels.perCluster[1]);
      for (const keg of kegs) {
        expect(far(keg, start)).toBeGreaterThanOrEqual(barrels.fromStart - barrels.apart - 1);
        expect(nearestShore(keg.x, keg.y, islands)).toBeGreaterThanOrEqual(barrels.shore - 2);
        // Never alone: one shot must be able to set off a neighbour.
        expect(kegs.some((other) => other !== keg && far(other, keg) <= DEFAULT_GAMEPLAY.barrel.blastRadius)).toBe(true);
      }
      found.forEach((chest, i) => {
        expect(far(chest, start)).toBeGreaterThanOrEqual(chests.fromStart - 1);
        expect(nearestShore(chest.x, chest.y, islands)).toBeGreaterThanOrEqual(chests.shore - 1);
        for (const other of found.slice(i + 1)) expect(far(chest, other)).toBeGreaterThanOrEqual(chests.apart - 2);
      });
    }
  });

  test('sailing straight ahead from the start touches nothing', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      const world = createWorld(createMatchConfig(DEFAULT_SETTINGS, { arena: plan(seed) }), seed);
      world.nextSpawnTick = Infinity;
      for (let i = 0; i < 60 * 3; i++) stepWorld(world, { ...EMPTY_INPUT, forward: true });
      expect(world.player.x).toBeCloseTo(world.config.player.spawn.x, 6);
      expect(world.config.player.spawn.y - world.player.y).toBeGreaterThan(300);
    }
  });

  test('a course exists between any two points of open water, in clear legs', () => {
    for (const seed of SEEDS.slice(0, 24)) {
      const arena = plan(seed);
      const rng = createRng(seed);
      const point = () => {
        for (;;) {
          const p = { x: rng() * arena.width, y: rng() * arena.height };
          if (isOpenWater(arena, p.x, p.y)) return p;
        }
      };
      for (let pair = 0; pair < 12; pair++) {
        const target = point();
        let at = point();
        for (let legs = 0; at !== target; legs++) {
          expect(legs).toBeLessThan(40);
          const next = nextWaypoint(arena, at, target);
          expect(hasClearCourse(at.x, at.y, next.x, next.y, arena.islands)).toBe(true);
          at = next;
        }
      }
    }
  });
});

describe('the view', () => {
  test.each(VIEWPORTS)('%s shows the same amount of sea in its own shape', (_name, screen) => {
    const view = planView(screen);
    const aspect = screen.width / screen.height;
    expect(view.width / view.height).toBeCloseTo(aspect, 6);
    expect(view.scale).toBeCloseTo(screen.width / view.width, 9);
    if (aspect >= VIEW_ASPECT_MIN && aspect <= VIEW_ASPECT_MAX) expect(view.width * view.height).toBeCloseTo(VIEW_AREA, 3);
    else expect(Math.min(view.width, view.height)).toBeCloseTo(Math.sqrt(VIEW_AREA / VIEW_ASPECT_MAX), 6); // the short side stays fair, the long one sees more
    // Nothing that can hurt from a distance outranges the short side of a usual phone by much: see the report for the numbers.
    expect(Math.min(view.width, view.height)).toBeGreaterThan(600);
  });

  test('enemies appear beyond the corner of every usual view', () => {
    const { ring } = DEFAULT_GAMEPLAY.spawn;
    expect(ring.min).toBeGreaterThan(VIEW_REACH);
    for (const view of FAIR_VIEWS) expect(view.width * view.height).toBeCloseTo(VIEW_AREA, 3);
  });

  test('the camera runs a little ahead of the bow and stops near the limit of the sea', () => {
    const arena = { width: WORLD_GEN.size, height: WORLD_GEN.size };
    const view = planView({ width: 1280, height: 720 });
    const still = frameCamera(arena, view, { x: MID, y: MID, heading: 0, speed: 0 });
    expect(still).toEqual({ x: MID, y: MID });
    const sailing = frameCamera(arena, view, { x: MID, y: MID, heading: 0, speed: 150 });
    expect(sailing.x - MID).toBeCloseTo(Math.min(CAMERA.leadMax, 150 * CAMERA.leadSec), 6);
    expect(frameCamera(arena, view, { x: MID, y: MID, heading: 0, speed: 900 }).x - MID).toBe(CAMERA.leadMax);
    for (const ship of [{ x: 30, y: 30 }, { x: FAR, y: 30 }, { x: 30, y: FAR }, { x: FAR, y: FAR }]) {
      const centre = frameCamera(arena, view, { ...ship, heading: 1, speed: 150 });
      // At most "peek" of sea beyond the limit, and the ship itself is always in the picture.
      expect(centre.x - view.width / 2).toBeGreaterThanOrEqual(-CAMERA.peek);
      expect(centre.x + view.width / 2).toBeLessThanOrEqual(arena.width + CAMERA.peek);
      expect(centre.y - view.height / 2).toBeGreaterThanOrEqual(-CAMERA.peek);
      expect(centre.y + view.height / 2).toBeLessThanOrEqual(arena.height + CAMERA.peek);
      expect(Math.abs(ship.x - centre.x)).toBeLessThan(view.width / 2 - 60);
      expect(Math.abs(ship.y - centre.y)).toBeLessThan(view.height / 2 - 60);
    }
  });

  test('a sea smaller than the view, like the one behind the menu, is centred', () => {
    expect(frameCamera({ width: 1280, height: 720 }, { width: 1500, height: 950 }, { x: 100, y: 100, heading: 0, speed: 150 })).toEqual({ x: 640, y: 360 });
  });

  test('"in view" follows the camera: more shows on the open side when the ship is at the limit', () => {
    const arena = { width: WORLD_GEN.size, height: WORLD_GEN.size };
    const middle = { x: MID, y: MID, heading: 0, speed: 0 };
    expect(inAnyFairView(arena, middle, MID + 700, MID, 0)).toBe(true);
    expect(inAnyFairView(arena, middle, MID + 760, MID, 0)).toBe(false);
    expect(inAnyFairView(arena, middle, MID, MID + 760, 0)).toBe(false);
    const atRim = { x: 30, y: MID, heading: 0, speed: 0 };
    expect(inAnyFairView(arena, atRim, 30 + 1000, MID, 0)).toBe(true);
  });
});
