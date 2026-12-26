import { describe, expect, test } from 'bun:test';
import { planWorld } from '../../config/arena';
import { createMatchConfig, OBJECTIVE_IDS, RULES_VERSION, scoreCeiling } from '../../config/gameplay';
import { damagePlayer, destroyEnemy } from '../combat';
import { spawnPickup } from '../pickups';
import { createRng } from '../random';
import { advanceObjective, comboWindow, pickObjectives } from '../scoring';
import { summarize } from '../summary';
import type { EnemyKind, World } from '../types';
import { createWorld, drainEvents } from '../world';
import { addDummy, addEnemy, ofType, quietWorld, run, sea } from './helpers';

const sink = (world: World, kind: EnemyKind = 'chaser', elite = false) => {
  const ship = addEnemy(world, kind, 300, 300, elite);
  destroyEnemy(world, ship, true, 'cannon');
  return ship;
};

describe('points', () => {
  test('each kind has its price', () => {
    const world = quietWorld();
    world.combo.left = 0;
    const { values } = world.config.score;
    expect(values.chaser).toBeLessThan(values.shooter);
    expect(values.shooter).toBeLessThan(values.sloop);
    expect(values.galleon).toBeGreaterThan(values.mortar * 5);
    sink(world, 'shooter');
    expect(world.score).toBe(values.shooter);
    expect(ofType(drainEvents(world), 'scored')[0]).toMatchObject({ points: values.shooter, multiplier: 1, reason: 'shooter', score: values.shooter, x: 300, y: 300 });
  });

  test('sinkings in a row raise the multiplier, one step for each after the first, up to five', () => {
    const world = quietWorld();
    world.objectives = [];
    const paid: number[] = [];
    for (let i = 0; i < 12; i++) {
      const before = world.score;
      sink(world);
      paid.push((world.score - before) / world.config.score.values.chaser);
    }
    expect(paid).toEqual([1, 2, 3, 4, 5, 5, 5, 5, 5, 5, 5, 5]);
    expect(ofType(drainEvents(world), 'combo').map((e) => e.multiplier)).toEqual([2, 3, 4, 5]);
    expect(world.tally).toMatchObject({ bestCombo: 12, bestMultiplier: 5 });
  });

  test('the chain lasts long enough to sail to the next of the few ships, within limits', () => {
    const window = (spawnIntervalSec: number) => comboWindow(createMatchConfig({ sessionTimeSec: 120, spawnIntervalSec }));
    expect([1, 2, 3, 4, 5].map(window)).toEqual([10, 10, 10, 12, 15]);
  });

  test('without a sinking in time the chain is gone', () => {
    const world = quietWorld();
    sink(world);
    sink(world);
    drainEvents(world);
    const steps = comboWindow(world.config) * 60;
    expect(ofType(run(world, steps - 2), 'comboLost')).toHaveLength(0);
    expect(world.combo.multiplier).toBe(2);
    expect(ofType(run(world, 3), 'comboLost')).toEqual([{ type: 'comboLost', multiplier: 2, why: 'time' }]);
    expect(world.combo).toMatchObject({ count: 0, multiplier: 1 });
  });

  test('a hit on the hull costs half of the chain, not all of it', () => {
    const world = quietWorld();
    for (let i = 0; i < 4; i++) sink(world);
    expect(world.combo).toMatchObject({ count: 4, multiplier: 4 });
    drainEvents(world);
    damagePlayer(world, 5, 0, 0, 'enemy');
    expect(world.combo).toMatchObject({ count: 2, multiplier: 2 });
    expect(ofType(drainEvents(world), 'comboLost')).toEqual([{ type: 'comboLost', multiplier: 4, why: 'hit' }]);
  });

  test('an elite is worth three, drops more coins and always a crate', () => {
    const world = quietWorld();
    const ship = sink(world, 'sloop', true);
    expect(ship.maxHp).toBe(Math.round(world.config.sloop.maxHp * world.config.elite.hp));
    expect(world.score).toBe(world.config.score.values.sloop * 3);
    const afloat = world.pickups.map((p) => p.kind);
    expect(afloat.filter((kind) => kind === 'coin')).toHaveLength(3);
    expect(world.pickups.filter((p) => p.kind === 'coin').reduce((sum, p) => sum + p.value, 0)).toBe(world.config.xp.values.sloop + world.config.elite.coins);
    expect(afloat.filter((kind) => kind !== 'coin')).toHaveLength(1);
    expect(world.tally.elites).toBe(1);
  });

  test('a chaser that reaches the hull pays nothing: no points, no coins, no chain', () => {
    const world = quietWorld();
    addDummy(world, 'chaser', 1200, 1200 - 30);
    const events = run(world, 2);
    expect(ofType(events, 'chaserRammed')[0]).toMatchObject({ damage: world.config.chaser.collisionDamage });
    expect(world.player.hp).toBe(100 - world.config.chaser.collisionDamage);
    expect(world.score).toBe(0);
    expect(world.pickups).toHaveLength(0);
    expect(world.combo.count).toBe(0);
    expect(world.kills.chaser).toBe(0);
  });

  test('a wreck the player did not make gives coins but no points', () => {
    const world = quietWorld();
    const ship = addEnemy(world, 'shooter', 300, 300);
    destroyEnemy(world, ship, false, 'lava');
    expect(world.score).toBe(0);
    expect(world.kills.shooter).toBe(0);
    expect(world.pickups.every((p) => p.kind === 'coin')).toBe(true);
    expect(world.pickups.reduce((sum, p) => sum + p.value, 0)).toBe(world.config.xp.values.shooter);
  });

  test('crates fall from about one wreck in five', () => {
    const world = quietWorld(undefined, 3);
    let crates = 0;
    for (let i = 0; i < 1000; i++) {
      sink(world);
      crates += world.pickups.filter((p) => p.kind !== 'coin').length;
      world.pickups = [];
    }
    expect(crates / 1000).toBeGreaterThan(world.config.pickups.crateChance - 0.04);
    expect(crates / 1000).toBeLessThan(world.config.pickups.crateChance + 0.04);
  });

  test('coins afloat are capped and none of their worth is lost', () => {
    const world = quietWorld();
    for (let i = 0; i < 40; i++) sink(world, 'shooter');
    const coins = world.pickups.filter((p) => p.kind === 'coin' && p.ttl > 0);
    expect(coins.length).toBeLessThanOrEqual(world.config.pickups.maxAfloat);
    expect(coins.reduce((sum, p) => sum + p.value, 0)).toBe(40 * world.config.xp.values.shooter);
  });
});

describe('orders of the day', () => {
  test('three per match in a generated sea, one of each kind, the same for the same seed', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const config = createMatchConfig({ sessionTimeSec: 120, spawnIntervalSec: 3 }, { arena: planWorld(seed) });
      const orders = pickObjectives(config, createRng(seed));
      expect(orders).toEqual(pickObjectives(config, createRng(seed)));
      expect(orders).toHaveLength(3);
      expect(['sink', 'broadside', 'level']).toContain(orders[0]!.id);
      expect(['fort', 'chest', 'barrel']).toContain(orders[1]!.id);
      expect(['combo', 'ram', 'untouched', 'boss']).toContain(orders[2]!.id);
      for (const order of orders) {
        expect(order).toMatchObject({ progress: 0, done: false });
        expect(order.target).toBeGreaterThanOrEqual(1);
        seen.add(order.id);
      }
      expect(createWorld(config, seed).objectives).toEqual(orders);
    }
    expect([...seen].sort()).toEqual([...OBJECTIVE_IDS].sort());
  }, 30_000);

  test('a sea without forts, chests or barrels never asks for them', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const orders = quietWorld(sea(), seed).objectives;
      expect(orders).toHaveLength(2);
      for (const order of orders) expect(['fort', 'chest', 'barrel']).not.toContain(order.id);
    }
  });

  test('targets follow the options: more ships to sink when more ships come', () => {
    const target = (sessionTimeSec: number, spawnIntervalSec: number) => {
      const world = quietWorld(sea(), 1, { sessionTimeSec, spawnIntervalSec });
      world.objectives = [{ id: 'sink', target: 0, progress: 0, done: false }];
      const config = world.config;
      for (let seed = 1; seed < 200; seed++) {
        const sinkOrder = pickObjectives(config, createRng(seed)).find((o) => o.id === 'sink');
        if (sinkOrder) return sinkOrder.target;
      }
      throw new Error('no "sink" order in 200 seeds');
    };
    expect(target(60, 5)).toBe(3);
    expect(target(120, 3)).toBe(11);
    expect(target(180, 1)).toBe(16);
  });

  test('an order fulfilled pays once, flat, whatever the multiplier', () => {
    const world = quietWorld();
    world.objectives = [{ id: 'sink', target: 2, progress: 0, done: false }];
    world.combo = { count: 8, multiplier: 5, left: 9 };
    sink(world);
    expect(world.objectives[0]).toMatchObject({ progress: 1, done: false });
    const before = world.score;
    drainEvents(world);
    sink(world);
    const events = drainEvents(world);
    expect(ofType(events, 'objectiveDone')).toEqual([{ type: 'objectiveDone', index: 0, id: 'sink', bonus: world.config.score.objective }]);
    expect(world.score - before).toBe(world.config.score.values.chaser * 5 + world.config.score.objective);
    sink(world);
    expect(ofType(drainEvents(world), 'objectiveDone')).toHaveLength(0);
    expect(world.tally.objectives).toBe(1);
  });

  test('each order counts what it names', () => {
    const world = quietWorld();
    const order = (id: (typeof OBJECTIVE_IDS)[number], target: number) => {
      world.objectives = [{ id, target, progress: 0, done: false }];
      return world.objectives[0]!;
    };
    const broadside = order('broadside', 2);
    destroyEnemy(world, addEnemy(world, 'chaser', 300, 300), true, 'cannon');
    expect(broadside.progress).toBe(0);
    destroyEnemy(world, addEnemy(world, 'chaser', 300, 300), true, 'broadside');
    expect(broadside.progress).toBe(1);

    const ram = order('ram', 1);
    destroyEnemy(world, addEnemy(world, 'chaser', 300, 300), true, 'ram');
    expect(ram.done).toBe(true);

    const barrel = order('barrel', 1);
    destroyEnemy(world, addEnemy(world, 'chaser', 300, 300), true, 'barrel');
    expect(barrel.done).toBe(true);

    const boss = order('boss', 1);
    destroyEnemy(world, addEnemy(world, 'galleon', 300, 300), false, 'lava');
    expect(boss.done).toBe(false); // the volcano's galleon is not the player's
    destroyEnemy(world, addEnemy(world, 'galleon', 300, 300), true, 'cannon');
    expect(boss.done).toBe(true);

    const combo = order('combo', 3);
    world.combo = { count: 0, multiplier: 1, left: 0 };
    for (let i = 0; i < 4; i++) sink(world);
    expect(combo.done).toBe(true);

    const chest = order('chest', 1);
    spawnPickup(world, 'chest', world.player.x, world.player.y);
    run(world, 1);
    expect(chest.done).toBe(true);

    const level = order('level', 3);
    advanceObjective(world, 'level', 2, true);
    advanceObjective(world, 'level', 1, true);
    expect(level.progress).toBe(2); // the best value reached, never less
  });

  test('"untouched" asks for a stretch of seconds without a hit on the hull', () => {
    const world = quietWorld();
    world.objectives = [{ id: 'untouched', target: 5, progress: 0, done: false }];
    run(world, 180);
    damagePlayer(world, 1, 0, 0, 'enemy');
    run(world, 240);
    expect(world.objectives[0]).toMatchObject({ progress: 4, done: false });
    run(world, 120);
    expect(world.objectives[0]!.done).toBe(true);
  });
});

describe('what a match was', () => {
  test('the summary carries what the result screen, the log and the ranking need', () => {
    const world = quietWorld(sea(), 9, { sessionTimeSec: 60, spawnIntervalSec: 2 });
    sink(world, 'sloop');
    destroyEnemy(world, addEnemy(world, 'chaser', 300, 300), true, 'ram');
    run(world, 60 * 60);
    const facts = summarize(world);
    expect(facts).toMatchObject({ rulesVersion: RULES_VERSION, seed: 9, score: world.score, durationMs: 60000, endReason: 'time_up', sessionTimeSec: 60, spawnIntervalSec: 2, boss: false, level: world.progress.level });
    expect(facts.kills).toMatchObject({ sloop: 1, chaser: 1 });
    expect(facts.sunkBy).toEqual({ cannon: 1, ram: 1 });
    expect(JSON.parse(JSON.stringify(facts))).toEqual(facts);
    // A copy: later changes of the world do not reach a summary already made.
    world.kills.sloop = 99;
    expect(facts.kills.sloop).toBe(1);
  });

  test('the ceiling of the ranking grows with the time and with the ships', () => {
    const ceiling = (sessionTimeSec: number, spawnIntervalSec: number) => scoreCeiling({ sessionTimeSec, spawnIntervalSec });
    expect(ceiling(120, 3)).toBeGreaterThan(ceiling(60, 3));
    expect(ceiling(120, 1)).toBeGreaterThan(ceiling(120, 3));
    expect(ceiling(60, 5)).toBeGreaterThan(1500);
    expect(ceiling(180, 1)).toBeLessThan(250000);
  });
});
