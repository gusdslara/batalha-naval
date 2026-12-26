import { describe, expect, test } from 'bun:test';
import { planWorld } from '../../config/arena';
import { createMatchConfig, type IslandConfig } from '../../config/gameplay';
import { ISLAND_KINDS, KINDS, specOf, type IslandKind } from '../../config/islandKinds';
import { DEFAULT_SETTINGS } from '../../config/settings';
import { nearestShore, shoreDistance } from '../collision';
import { spawnProjectile } from '../combat';
import { SHALLOWS } from '../landform';
import { hasClearCourse, measureSea } from '../navigation';
import { clearShot, dig, groundAt, groundHeight, groundKind, GUN_HEIGHT, isRubble, landingsOf, shotHeight, solidAt, STEP_UP, thingTop, toThing, type Land, type Thing } from '../terrain';
import type { World } from '../types';
import { createWorld } from '../world';
import { addDummy, island, ofType, quietWorld, run, sea } from './helpers';

const WILD = ISLAND_KINDS.filter((kind) => kind !== 'mesa');
/** An island of a kind in the middle of a wide sea, with the ship far to the south of it. */
function sight(kind: IslandKind, seed = 7, patch: Partial<IslandConfig> = {}): { world: World; land: Land; place: IslandConfig } {
  const { width, height } = KINDS[kind];
  const place: IslandConfig = { id: kind, kind, seed, x: 1200 - width[1] / 2, y: 1200 - height[1] / 2, width: width[1], height: height[1], ...patch };
  const world = quietWorld({ ...sea([place]), playerSpawn: { x: 1200, y: 2200, heading: -Math.PI / 2 } });
  world.sites = [];
  return { world, land: world.land[0]!, place };
}
/** Fires one ball along a line and steps until it is gone. Returns the events. */
function shoot(world: World, x: number, y: number, angle: number, owner: 'player' | 'enemy' = 'player', damage = 20, range = 420) {
  spawnProjectile(world, owner, owner === 'player' ? 'front' : 'enemy', owner === 'player' ? world.player.id : 99, x, y, angle, 420, range / 420, damage);
  return run(world, Math.ceil((range / 420) * 60) + 2);
}
/** Clear water beside a thing from which a ball reaches it without meeting anything else, or null. */
function gunFor(world: World, thing: Thing, range = 420) {
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    for (let far = thing.radius + 30; far < range * 0.75; far += 10) {
      const [x, y] = [thing.x + Math.cos(angle) * far, thing.y + Math.sin(angle) * far];
      if (nearestShore(x, y, world.config.arena.islands) < 24) continue;
      const edge = thing.radius + thing.long + 6;
      if (clearShot(world, x, y, thing.x + Math.cos(angle) * edge, thing.y + Math.sin(angle) * edge, range)) return { x, y, angle: angle + Math.PI };
      break;
    }
  }
  return null;
}

describe('the outline', () => {
  test.each(WILD)('%s: a hull touches the shore it sees, from every side, and the bays are open water', (kind) => {
    const { world, place } = sight(kind);
    const p = world.player;
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      Object.assign(p, { x: 1200 + Math.cos(angle) * 620, y: 1200 + Math.sin(angle) * 620, heading: angle + Math.PI, speed: 0 });
      let least = Infinity;
      for (let k = 0; k < 60 * 7; k++) {
        run(world, 1, { forward: true });
        least = Math.min(least, shoreDistance(p.x, p.y, place));
      }
      // Never over the land, and never held off by something that is not there.
      expect(least).toBeGreaterThanOrEqual(p.radius - 2);
      expect(least).toBeLessThan(p.radius + 45);
    }
  }, 20_000);

  test('a bay is part of the sea: a ship sails between the horns of a crescent and an atoll, inside their box', () => {
    for (const kind of ['crescent', 'atoll'] as const) {
      const { world, place } = sight(kind);
      const p = world.player;
      Object.assign(p, { x: 1200 + 480, y: 1200, heading: Math.PI });
      run(world, 60 * 3, { forward: true });
      expect(p.x).toBeLessThan(place.x + place.width * 0.72);
      expect(shoreDistance(p.x, p.y, place)).toBeGreaterThan(p.radius);
      expect(hasClearCourse(1200 + 480, 1200, 1200 + 20, 1200, [place])).toBe(true);
    }
  });

  test('running ashore slows the ship, is told once, and a turn of the wheel gets it off again', () => {
    for (const kind of WILD) {
      const { world, place } = sight(kind);
      const p = world.player;
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        Object.assign(p, { x: 1200 + Math.cos(angle) * 560, y: 1200 + Math.sin(angle) * 560, heading: angle + Math.PI, speed: 150 });
        run(world, 60 * 6, { forward: true });
        // Hard over: whatever nook it is in, it must come out. Some bays need the other way round.
        const out = [{ turnLeft: true }, { turnRight: true }].some((helm) => {
          const before = { x: p.x, y: p.y, heading: p.heading, speed: p.speed };
          let free = false;
          for (let k = 0; k < 60 * 5 && !free; k++) {
            run(world, 1, { forward: true, ...(k < 180 ? helm : {}) });
            free = Math.hypot(p.x - before.x, p.y - before.y) > 90 && p.speed > 100;
          }
          if (!free) Object.assign(p, before);
          return free;
        });
        expect([kind, i, out]).toEqual([kind, i, true]);
        expect(shoreDistance(p.x, p.y, place)).toBeGreaterThanOrEqual(p.radius - 2);
      }
    }
    const { world } = sight('cliffs');
    Object.assign(world.player, { x: 1200, y: 1200 - 480, heading: Math.PI / 2, speed: 150 });
    const events = run(world, 60 * 3, { forward: true });
    const [first] = ofType(events, 'aground');
    expect(first).toMatchObject({ kind: 'player' });
    expect(world.player.speed).toBeLessThan(world.config.player.maxSpeed * 0.75);
  }, 60_000);
});

describe('shots over land', () => {
  test('a ball leaves at deck height, stays nearly level and drops at the end; one from a tower comes down on the way', () => {
    expect(shotHeight(GUN_HEIGHT, 0, 400)).toBe(GUN_HEIGHT);
    expect(shotHeight(GUN_HEIGHT, 200, 400)).toBeGreaterThan(17);
    expect(shotHeight(GUN_HEIGHT, 400, 400)).toBeLessThan(3);
    expect(shotHeight(78, 0, 480)).toBe(78);
    expect(shotHeight(78, 230, 480)).toBeLessThan(GUN_HEIGHT);
  });

  test.each(['player', 'enemy'] as const)('a ball of the %s flies over a sandbank and is stopped by a hill', (owner) => {
    // A cay without anything on it: all beach.
    const low = sight('cay', 7, { rotation: 0 });
    low.land.things = [];
    expect(groundHeight(low.world, 1200, 1200)).toBeGreaterThan(5);
    const over = shoot(low.world, 1200, 1200 - 190, Math.PI / 2, owner, 20, 440);
    expect(ofType(over, 'islandImpact')).toHaveLength(0);
    expect(ofType(over, 'splash')).toHaveLength(1);

    const high = quietWorld(sea([island('rock', 1200, 700)]));
    const stopped = shoot(high, 1200, 560, Math.PI / 2, owner, 20, 440);
    const [impact] = ofType(stopped, 'islandImpact');
    expect(impact).toMatchObject({ clay: 'rock', island: 0, thing: null });
    // On the face of the cliff, not at the edge of a box, and at the height the ball had.
    expect(shoreDistance(impact!.x, impact!.y, high.config.arena.islands[0]!)).toBeLessThan(0);
    expect(shoreDistance(impact!.x, impact!.y, high.config.arena.islands[0]!)).toBeGreaterThan(-12);
    expect(ofType(stopped, 'splash')).toHaveLength(0);
  });

  test('a ship behind a sandbank is hit across it; behind a hill it is not', () => {
    const across = (kind: 'cay' | 'mesa') => {
      const { world, land } = sight(kind, 7, { x: 1100, y: 1130, width: 200, height: 140 });
      land.things = [];
      const target = addDummy(world, 'shooter', 1200, 1200 + 125);
      shoot(world, 1200, 1200 - 120, Math.PI / 2);
      return target.hp < target.maxHp;
    };
    expect(across('cay')).toBe(true);
    expect(across('mesa')).toBe(false);
  });

  test('enemies hold their fire behind a hill and use the gap over a beach', () => {
    const aims = (kind: 'cay' | 'mesa') => {
      const { world, land } = sight(kind, 7, { x: 1100, y: 1130, width: 200, height: 140 });
      land.things = [];
      Object.assign(world.player, { x: 1200, y: 1200 + 130, hp: 1e6, maxHp: 1e6 });
      const shooter = addDummy(world, 'shooter', 1200, 1200 - 130);
      shooter.cooldowns.front = 1;
      shooter.heading = Math.PI / 2;
      (world.config.shooter as { maxSpeed: number }).maxSpeed = 0.001;
      let fired = 0;
      for (let i = 0; i < 60 * 3; i++) {
        shooter.heading = Math.PI / 2;
        fired += ofType(run(world, 1), 'fired').length;
      }
      return fired > 0;
    };
    expect(aims('cay')).toBe(true);
    expect(aims('mesa')).toBe(false);
  });

  test('a palm on the beach stops the ball that meets its trunk', () => {
    const { world, land } = sight('cay');
    const palm = land.things.find((t) => t.type === 'palm')!;
    const gun = gunFor(world, palm)!;
    const [impact] = ofType(shoot(world, gun.x, gun.y, gun.angle, 'enemy', 5), 'islandImpact');
    expect(impact).toMatchObject({ thing: 'palm', clay: 'leaf' });
    expect(Math.hypot(impact!.x - palm.x, impact!.y - palm.y)).toBeLessThan(palm.radius + 1);
  });
});

describe('what shots do to an island', () => {
  test('enough shots at one place open a gap in a hill, and the shore stays where it was', () => {
    const world = quietWorld(sea([island('rock', 1200, 700)]));
    const shores = () => Array.from({ length: 60 }, (_, i) => nearestShore(1000 + i * 7, 560 + (i % 9) * 30, world.config.arena.islands));
    const before = shores();
    const chart = measureSea(world.config.arena, { x: 1200, y: 1200 });
    expect(clearShot(world, 1200, 560, 1200, 840, 440)).toBe(false);
    let shots = 0;
    while (!clearShot(world, 1200, 560, 1200, 840, 440) && shots < 80) {
      shoot(world, 1200, 560, Math.PI / 2, 'player', 20, 440);
      shots++;
    }
    // Real work, but no siege.
    expect(shots).toBeGreaterThan(6);
    expect(shots).toBeLessThan(60);
    const through = shoot(world, 1200, 560, Math.PI / 2, 'enemy', 20, 440);
    expect(ofType(through, 'islandImpact')).toHaveLength(0);
    // Beside the gap the hill still stands.
    expect(clearShot(world, 1260, 560, 1260, 840, 440)).toBe(false);
    expect(shores()).toEqual(before);
    expect(measureSea(world.config.arena, { x: 1200, y: 1200 })).toEqual(chart);
    expect(groundHeight(world, 1200, 700)).toBeGreaterThan(0);
  });

  test('no amount of shooting takes land away: holes end above the water, at walking height', () => {
    for (const kind of WILD) {
      const { world, land, place } = sight(kind);
      const kinds = new Map<string, string>();
      for (let x = place.x; x < place.x + place.width; x += 40) for (let y = place.y; y < place.y + place.height; y += 40) kinds.set(x + ' ' + y, groundKind(world, x, y));
      for (let round = 0; round < 6; round++) for (let x = place.x; x < place.x + place.width; x += 17) for (let y = place.y; y < place.y + place.height; y += 17) if (shoreDistance(x, y, place) < 0) dig(land, x, y, 2);
      for (const [key, before] of kinds) {
        const [x, y] = key.split(' ').map(Number) as [number, number];
        if (before === 'shallows' || before === 'deep') continue;
        expect(groundHeight(world, x, y)).toBeGreaterThan(0);
        expect(groundKind(world, x, y)).toBe(before as ReturnType<typeof groundKind>);
      }
    }
  });

  test('things crack by stages and end as rubble that no longer stops anybody', () => {
    let broken = 0;
    for (const kind of WILD) {
      const { world, land } = sight(kind);
      for (const thing of land.things) {
        if (thing.radius === 0 || thing.maxHp === 0 || thing.stage > 0) continue;
        const gun = gunFor(world, thing);
        if (!gun) continue;
        const stages: number[] = [];
        const before = thingTop(thing);
        for (let i = 0; i < 30 && !isRubble(thing); i++) for (const e of ofType(shoot(world, gun.x, gun.y, gun.angle), 'thingBroken')) if (e.thing === thing.id) stages.push(e.stage);
        expect([kind, thing.type, isRubble(thing)]).toEqual([kind, thing.type, true]);
        expect(stages.at(-1)).toBe(specOf(thing.type).heights.length - 1);
        expect([...stages].sort((a, b) => a - b)).toEqual(stages);
        expect(thingTop(thing)).toBeLessThan(before);
        expect(solidAt(world, thing.x, thing.y)?.id).not.toBe(thing.id);
        broken++;
        if (broken % 5 === 0) break; // a few of every island are enough
      }
    }
    expect(broken).toBeGreaterThan(25);
  }, 60_000);

  test('what was hidden falls out where a ship can take it, once', () => {
    const { world, land } = sight('wreck');
    const hulk = land.things.find((t) => t.type === 'hulk')!;
    expect(hulk.loot).toBe('chest');
    const gun = gunFor(world, hulk)!;
    const events: ReturnType<typeof run> = [];
    for (let i = 0; i < 20 && !isRubble(hulk); i++) events.push(...shoot(world, gun.x, gun.y, gun.angle));
    const chests = ofType(events, 'pickupSpawned').filter((e) => e.kind === 'chest');
    expect(chests).toHaveLength(1);
    expect(nearestShore(chests[0]!.x, chests[0]!.y, world.config.arena.islands)).toBeGreaterThan(world.player.radius);
    expect(world.tally.plunder).toBeGreaterThanOrEqual(1);
    expect(hulk.loot).toBeNull();
  });

  test('an enemy that shoots a hut down earns the player nothing on the tally, but the loot is there', () => {
    const { world, land } = sight('port');
    const thing = land.things.find((t) => t.loot && gunFor(world, t))!;
    const gun = gunFor(world, thing)!;
    const kind = thing.loot;
    const events: ReturnType<typeof run> = [];
    for (let i = 0; i < 20 && !isRubble(thing); i++) events.push(...shoot(world, gun.x, gun.y, gun.angle, 'enemy'));
    expect(isRubble(thing)).toBe(true);
    expect(world.tally.broken).toBe(0);
    expect(ofType(events, 'pickupSpawned').some((e) => (kind === 'coins' ? e.kind === 'coin' : e.kind !== 'coin'))).toBe(true);
  });

  test('a keg on land goes up and takes its neighbours along', () => {
    const { world, land } = sight('wreck');
    const keg = land.things.find((t) => t.type === 'powder')!;
    const near = land.things.filter((t) => t.radius > 0 && t !== keg && toThing(t, keg.x, keg.y) < 50);
    expect(near.length).toBeGreaterThan(0);
    const gun = gunFor(world, keg)!;
    const events = shoot(world, gun.x, gun.y, gun.angle);
    expect(ofType(events, 'explosion')[0]).toMatchObject({ source: 'barrel', byPlayer: true, radius: specOf('powder').powder });
    expect(near.some((t) => t.stage > 0 || t.hp < t.maxHp)).toBe(true);
    expect(land.craters.length).toBeGreaterThan(0);
  });
});

describe('the ground for whoever walks on it', () => {
  test('every spot has a kind that fits its height, and asking changes nothing', () => {
    const { world, place, land } = sight('jungle');
    const seen = new Set<string>();
    const things = JSON.stringify(land.things);
    for (let x = place.x - 120; x < place.x + place.width + 120; x += 9) {
      for (let y = place.y - 120; y < place.y + place.height + 120; y += 9) {
        const at = groundAt(world, x, y);
        expect(groundAt(world, x, y)).toEqual(at);
        seen.add(at.kind);
        const d = shoreDistance(x, y, place);
        if (at.kind === 'deep') expect(d).toBeGreaterThanOrEqual(SHALLOWS - 1);
        else if (at.kind === 'shallows') expect(Math.abs(d - SHALLOWS / 2)).toBeLessThanOrEqual(SHALLOWS / 2 + 1);
        else expect(d).toBeLessThan(1);
        expect(at.kind === 'blocked').toBe(solidAt(world, x, y) !== null);
        if (d < -10) expect(at.height).toBeGreaterThan(4);
        if (d > 3) expect(at.height).toBeLessThan(0);
        expect(at.island).toBe(at.kind === 'deep' ? -1 : 0);
      }
    }
    expect([...seen].sort()).toEqual(['beach', 'blocked', 'deep', 'ground', 'shallows']);
    expect(JSON.stringify(land.things)).toBe(things);
    expect(land.version).toBe(0);
    const cliffs = sight('arches');
    expect(groundKind(cliffs.world, 1200, 1200)).toBe('rock');
  });

  test('every island of a match but a rare one has a beach to land on, with a way inland', () => {
    let islands = 0;
    let without = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const world = createWorld(createMatchConfig(DEFAULT_SETTINGS, { arena: planWorld(seed) }), seed);
      for (const land of world.land) {
        islands++;
        const landings = landingsOf(land);
        if (landings.length === 0) without++;
        for (const { x, y, inland } of landings) {
          const [c, s] = [Math.cos(inland), Math.sin(inland)];
          expect(groundKind(world, x + c * 6, y + s * 6)).toBe('beach');
          expect(['shallows', 'deep']).toContain(groundKind(world, x - c * 12, y - s * 12));
          expect(groundKind(world, x - c * 50, y - s * 50)).toBe('deep');
          for (let far = 12; far <= 54; far += 6) {
            const step = groundHeight(world, x + c * far, y + s * far) - groundHeight(world, x + c * (far - 6), y + s * (far - 6));
            expect(Math.abs(step)).toBeLessThanOrEqual(STEP_UP);
          }
        }
      }
    }
    expect(without / islands).toBeLessThan(0.1);
  });

  test('reading the ground is cheap enough for a crowd: far below a tenth of a millisecond', () => {
    const world = createWorld(createMatchConfig(DEFAULT_SETTINGS, { arena: planWorld(3) }), 3);
    let sum = 0;
    const from = performance.now();
    for (let i = 0; i < 20000; i++) sum += groundAt(world, (i * 97) % 3600, (i * 61) % 3600).height;
    expect(sum).toBeLessThan(0);
    expect((performance.now() - from) / 20000).toBeLessThan(0.02);
  });
});
