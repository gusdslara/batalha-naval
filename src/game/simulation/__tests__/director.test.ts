import { describe, expect, test } from 'bun:test';
import { inAnyFairView, planWorld } from '../../config/arena';
import { createMatchConfig } from '../../config/gameplay';
import { nearestShore } from '../collision';
import { mostAfloat } from '../director';
import { isOpenWater } from '../navigation';
import { EMPTY_INPUT, type GameEvent, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { createBot, SKILLED } from './bots';
import { addDummy, ofType, quietWorld, run, runUntil, sea } from './helpers';

const STEPS = 60;
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const match = (seed: number, sessionTimeSec = 120, spawnIntervalSec = 3) => createWorld(createMatchConfig({ sessionTimeSec, spawnIntervalSec }, { arena: planWorld(seed) }), seed);

/** Plays a match in which every ship that arrives is taken away at once: what is left is the director's plan. */
function plan(world: World, seconds: number): Array<{ sec: number; event: GameEvent }> {
  Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
  const log: Array<{ sec: number; event: GameEvent }> = [];
  for (let i = 0; i < seconds * STEPS && world.phase !== 'ended'; i++) {
    stepWorld(world, EMPTY_INPUT);
    for (const event of drainEvents(world)) log.push({ sec: world.tick / STEPS, event });
    world.enemies = [];
    world.sites = [];
  }
  return log;
}
const spawns = (log: ReturnType<typeof plan>) => log.filter((l) => l.event.type === 'spawned') as Array<{ sec: number; event: Extract<GameEvent, { type: 'spawned' }> }>;

describe('where enemies appear', () => {
  test('in the generated sea, never where any usual screen can see them', () => {
    let seen = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const world = match(seed, 120, 1);
      Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
      const bot = createBot(SKILLED, seed);
      const { arena, spawn } = world.config;
      while (world.phase !== 'ended') {
        stepWorld(world, bot(world));
        for (const e of drainEvents(world)) {
          if (e.type !== 'spawned') continue;
          seen++;
          // The director works at the end of the step: the player is still where it was when the place was picked.
          expect(inAnyFairView(arena, world.player, e.x, e.y, 40)).toBe(false);
          expect(far(e, world.player)).toBeGreaterThanOrEqual(spawn.minDistanceFromPlayer);
          expect(isOpenWater(arena, e.x, e.y) || nearestShore(e.x, e.y, arena.islands) > 40).toBe(true);
        }
      }
    }
    expect(seen).toBeGreaterThan(150);
  }, 30000);

  test('also with the ship in a corner of the sea, where most of the ring is outside', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const world = match(seed, 60, 1);
      Object.assign(world.player, { hp: 1e6, maxHp: 1e6, x: 60, y: world.config.arena.height - 60 });
      const log = plan(world, 40);
      expect(spawns(log).length).toBeGreaterThan(20);
      for (const { event } of spawns(log)) expect(inAnyFairView(world.config.arena, world.player, event.x, event.y, 40)).toBe(false);
    }
  });

  test('ships that arrive come for the player, across the islands', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const world = match(seed, 120, 5);
      Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
      world.director.boss = 'done';
      runUntil(world, 'spawned');
      world.nextSpawnTick = Infinity;
      const chaser = world.enemies[0]!;
      const start = far(chaser, world.player);
      let reached = false;
      for (let i = 0; i < 60 * 25 && !reached; i++) {
        run(world, 1);
        reached = !chaser.alive || far(chaser, world.player) < 200;
      }
      expect(start).toBeGreaterThan(800);
      expect(reached).toBe(true);
    }
  });
});

describe('the rhythm of a match', () => {
  test('the first ships are always the same two, and the harder kinds come later', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const world = quietWorld(sea(), seed, { sessionTimeSec: 120, spawnIntervalSec: 2 });
      world.nextSpawnTick = Math.round(world.config.spawn.initialDelay * STEPS);
      const log = spawns(plan(world, 70));
      expect(log[0]!.sec).toBeCloseTo(world.config.spawn.initialDelay, 1);
      expect(log.slice(0, 2).map((l) => l.event.kind)).toEqual(['chaser', 'shooter']);
      for (const { sec, event } of log) {
        if (event.kind === 'sloop') expect(sec).toBeGreaterThanOrEqual(20);
        if (event.kind === 'mortar') expect(sec).toBeGreaterThanOrEqual(50);
        if (event.elite) expect(sec).toBeGreaterThanOrEqual(world.config.director.eliteFromSec);
      }
    }
  });

  test('every kind does come, in about the shares of the config', () => {
    const counts: Record<string, number> = {};
    for (let seed = 1; seed <= 30; seed++) {
      const world = quietWorld(sea(), seed, { sessionTimeSec: 180, spawnIntervalSec: 1 });
      world.nextSpawnTick = 0;
      for (const { sec, event } of spawns(plan(world, 170))) if (sec > 55) counts[event.kind] = (counts[event.kind] ?? 0) + 1;
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const weights = quietWorld().config.spawn.tiers.at(-1)!.weights;
    for (const kind of ['chaser', 'shooter', 'sloop', 'mortar'] as const) expect(counts[kind]! / total).toBeCloseTo(weights[kind]!, 1);
  });

  test('beats build up to a peak and are followed by a breather', () => {
    const world = quietWorld(sea(), 3, { sessionTimeSec: 180, spawnIntervalSec: 3 });
    world.nextSpawnTick = 0;
    const log = plan(world, 3 * 8 * 2 - 1);
    const { cycle } = world.config.director;
    const perBeat = Array.from({ length: 16 }, (_, beat) => spawns(log).filter((l) => l.sec > beat * 3 && l.sec <= beat * 3 + 2.9).length);
    expect(perBeat).toEqual([...cycle, ...cycle]);
    const phases = log.filter((l) => l.event.type === 'wave').map((l) => (l.event as Extract<GameEvent, { type: 'wave' }>).phase);
    expect(phases).toEqual(['peak', 'relief', 'build', 'peak', 'relief']);
    // The ships of a peak come one after another, not on top of each other.
    const peak = spawns(log).filter((l) => l.sec > 15 && l.sec < 18);
    expect(peak[1]!.sec - peak[0]!.sec).toBeCloseTo(world.config.director.stagger, 1);
  });

  test('late in a long match the peaks come more often', () => {
    const world = quietWorld(sea(), 3, { sessionTimeSec: 180, spawnIntervalSec: 3 });
    world.nextSpawnTick = 0;
    const log = spawns(plan(world, 170));
    const { escalateSec } = world.config.director;
    const rate = (from: number, to: number) => log.filter((l) => l.sec >= from && l.sec < to).length / (to - from);
    expect(rate(escalateSec + 6, escalateSec + 78)).toBeGreaterThan(rate(0, 72) * 1.2);
  });

  test('the spawn interval the player picked is still the beat', () => {
    const count = (spawnIntervalSec: number) => {
      const world = quietWorld(sea(), 4, { sessionTimeSec: 60, spawnIntervalSec });
      world.nextSpawnTick = 0;
      return spawns(plan(world, 59)).length;
    };
    const [one, three, five] = [count(1), count(3), count(5)];
    expect(one).toBeGreaterThan(three * 2.5);
    expect(three).toBeGreaterThan(five * 1.4);
    // Few ships on purpose, but never an empty minute.
    expect(five).toBeGreaterThanOrEqual(7);
    expect(five).toBeLessThanOrEqual(10);
  });

  test('the sea never holds more than its cap, and sinking a ship buys a whole interval', () => {
    const world = quietWorld(sea(), 2, { sessionTimeSec: 180, spawnIntervalSec: 1 });
    world.nextSpawnTick = 0;
    Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
    for (const kind of ['chaser', 'shooter', 'sloop', 'mortar'] as const) (world.config[kind] as { acceleration: number }).acceleration = 0;
    let most = 0;
    for (let i = 0; i < 60 * 40; i++) {
      run(world, 1);
      most = Math.max(most, world.enemies.filter((e) => e.alive).length);
    }
    expect(most).toBe(mostAfloat(world.config, 40));
    world.enemies.find((e) => e.alive)!.alive = false;
    world.enemies = world.enemies.filter((e) => e.alive);
    const { steps } = runUntil(world, 'spawned');
    expect(steps).toBeGreaterThanOrEqual(STEPS - 1);
    expect(steps).toBeLessThanOrEqual(STEPS + 31);
  });
});

describe('elites and the galleon', () => {
  test('an elite is announced where it will appear, two seconds before', () => {
    const world = quietWorld(sea(), 5, { sessionTimeSec: 180, spawnIntervalSec: 2 });
    world.nextSpawnTick = 0;
    const log = plan(world, 110);
    // One announced in the last seconds has no time left to come.
    const warnings = log.filter((l) => l.event.type === 'warning' && l.sec < 107) as Array<{ sec: number; event: Extract<GameEvent, { type: 'warning' }> }>;
    const elites = spawns(log).filter((l) => l.event.elite);
    expect(warnings.length).toBeGreaterThanOrEqual(2);
    expect(elites).toHaveLength(warnings.length);
    warnings.forEach((warning, i) => {
      expect(warning.event).toMatchObject({ what: 'elite', sec: world.config.director.eliteWarningSec, kind: elites[i]!.event.kind });
      expect(warning.sec).toBeGreaterThanOrEqual(world.config.director.eliteFromSec);
      expect(elites[i]!.sec - warning.sec).toBeCloseTo(world.config.director.eliteWarningSec, 1);
      expect({ x: elites[i]!.event.x, y: elites[i]!.event.y }).toEqual({ x: warning.event.x, y: warning.event.y });
    });
    // One per peak at most: the first ship of it.
    for (let i = 1; i < elites.length; i++) expect(elites[i]!.sec - elites[i - 1]!.sec).toBeGreaterThan(5);
  });

  test('the galleon comes once, at the same share of every match length, after a long warning', () => {
    for (const sessionTimeSec of [60, 120, 180]) {
      const world = quietWorld(sea(), 6, { sessionTimeSec, spawnIntervalSec: 3 });
      world.director.boss = 'waiting';
      const { bossAt, bossWarningSec } = world.config.director;
      const log: Array<{ sec: number; event: GameEvent }> = [];
      Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
      while (world.phase !== 'ended') {
        stepWorld(world, { ...EMPTY_INPUT, choose: 0 });
        for (const event of drainEvents(world)) log.push({ sec: world.tick / STEPS, event });
      }
      const warning = log.filter((l) => l.event.type === 'warning');
      const arrived = spawns(log).filter((l) => l.event.kind === 'galleon');
      expect(warning).toHaveLength(1);
      expect(warning[0]!.event).toMatchObject({ what: 'boss', kind: 'galleon', sec: bossWarningSec });
      expect(warning[0]!.sec).toBeCloseTo(sessionTimeSec * bossAt - bossWarningSec, 1);
      expect(arrived).toHaveLength(1);
      expect(arrived[0]!.sec).toBeCloseTo(sessionTimeSec * bossAt, 1);
    }
  });

  test('while the galleon is afloat it is the peak: the beats around it bring one ship', () => {
    const world = quietWorld(sea(), 7, { sessionTimeSec: 180, spawnIntervalSec: 2 });
    world.nextSpawnTick = 0;
    world.director.boss = 'afloat';
    Object.assign(world.player, { hp: 1e6, maxHp: 1e6 });
    const log: Array<{ sec: number; event: GameEvent }> = [];
    for (let i = 0; i < 60 * 64; i++) {
      stepWorld(world, EMPTY_INPUT);
      for (const event of drainEvents(world)) log.push({ sec: world.tick / STEPS, event });
      world.enemies = [];
    }
    const perBeat = Array.from({ length: 32 }, (_, beat) => spawns(log).filter((l) => l.sec > beat * 2 && l.sec <= beat * 2 + 1.9).length);
    expect(Math.max(...perBeat)).toBe(1);
    const { cycle } = world.config.director;
    expect(perBeat.filter((n) => n === 0).length).toBe((32 / cycle.length) * cycle.filter((n) => n === 0).length);
  });
});

describe('fairness nets', () => {
  test('an enemy left far astern gives up, without a wreck and without points', () => {
    const world = quietWorld();
    const { leash, leashSec } = world.config.spawn;
    const lost = addDummy(world, 'shooter', 1200 + leash + 50 - 1200 + 1200, 1200);
    lost.x = Math.min(world.config.arena.width - 30, 1200 + leash + 50);
    world.player.x = lost.x - leash - 50;
    const near = addDummy(world, 'shooter', world.player.x + 400, 1200);
    near.cooldowns.front = 1e9;
    const events = run(world, leashSec * STEPS + 2);
    expect(ofType(events, 'left')).toEqual([{ type: 'left', shipId: lost.id, kind: 'shooter' }]);
    expect(world.enemies).toEqual([near]);
    expect(ofType(events, 'destroyed')).toHaveLength(0);
    expect(world.score).toBe(0);
  });

  test('the galleon never gives up', () => {
    const world = quietWorld();
    const galleon = addDummy(world, 'galleon', 2350, 1200);
    galleon.cooldowns.left = 1e9;
    world.player.x = 100;
    run(world, 60 * 10);
    expect(world.enemies).toContain(galleon);
  });

  test('a hull in trouble finds a repair crate nearby, a few times per match', () => {
    const world = quietWorld(sea(), 8, { sessionTimeSec: 180, spawnIntervalSec: 2 });
    world.nextSpawnTick = 0;
    const { mercy, mercyRatio, mercyEverySec } = world.config.director;
    world.player.hp = world.player.maxHp * mercyRatio + 1;
    for (let i = 0; i < 600; i++) {
      stepWorld(world, EMPTY_INPUT);
      expect(ofType(drainEvents(world), 'pickupSpawned')).toHaveLength(0);
      world.enemies = [];
    }
    world.player.hp = world.player.maxHp * mercyRatio;
    const log: Array<{ sec: number; event: Extract<GameEvent, { type: 'pickupSpawned' }> }> = [];
    for (let i = 0; i < 60 * 150; i++) {
      stepWorld(world, EMPTY_INPUT);
      for (const event of drainEvents(world)) if (event.type === 'pickupSpawned') log.push({ sec: world.tick / STEPS, event });
      world.enemies = [];
      world.pickups = [];
    }
    expect(log).toHaveLength(mercy);
    for (const { event } of log) {
      expect(event.kind).toBe('repair');
      expect(far(event, world.player)).toBeLessThanOrEqual(260);
      expect(far(event, world.player)).toBeGreaterThanOrEqual(120);
    }
    for (let i = 1; i < log.length; i++) expect(log[i]!.sec - log[i - 1]!.sec).toBeGreaterThanOrEqual(mercyEverySec - 0.1);
  });

  test('never a second crate while the first still floats', () => {
    const world = quietWorld(sea(), 8, { sessionTimeSec: 180, spawnIntervalSec: 1 });
    world.nextSpawnTick = 0;
    world.player.hp = 20;
    let crates = 0;
    for (let i = 0; i < 60 * 17; i++) {
      stepWorld(world, EMPTY_INPUT);
      crates += ofType(drainEvents(world), 'pickupSpawned').length;
      world.enemies = [];
    }
    expect(crates).toBe(1);
  });
});
