import { describe, expect, test } from 'bun:test';
import { createMatchConfig } from '../../config/gameplay';
import { shoreDistance } from '../collision';
import { createWorld, drainEvents, remainingMs, stepWorld, stepWrecks } from '../world';
import { EMPTY_INPUT, type InputState, type Ship } from '../types';

const config = (sessionTimeSec = 120, spawnIntervalSec = 3) => createMatchConfig({ sessionTimeSec, spawnIntervalSec });
const input = (partial: Partial<InputState>): InputState => ({ ...EMPTY_INPUT, ...partial });
const run = (world: ReturnType<typeof createWorld>, steps: number, held: Partial<InputState> = {}) => {
  for (let i = 0; i < steps; i++) stepWorld(world, input(held));
};
const quietWorld = (seed = 1) => {
  // No spawns, no galleon: isolates player-only behaviour.
  const world = createWorld(config(), seed);
  world.nextSpawnTick = Infinity;
  world.director.boss = 'done';
  return world;
};
const addEnemy = (world: ReturnType<typeof createWorld>, kind: 'chaser' | 'shooter', x: number, y: number): Ship => {
  const hull = kind === 'chaser' ? world.config.chaser : world.config.shooter;
  const ship: Ship = {
    id: world.nextId++, kind, x, y, prevX: x, prevY: y, heading: Math.PI, prevHeading: Math.PI, speed: 0,
    hp: hull.maxHp, maxHp: hull.maxHp, radius: hull.radius, alive: true, sinkingFor: -1, cooldowns: { front: 0, left: 0, right: 0 },
  };
  world.enemies.push(ship);
  return ship;
};

describe('determinism', () => {
  test('same seed and inputs produce identical worlds', () => {
    const a = createWorld(config(60, 1), 42);
    const b = createWorld(config(60, 1), 42);
    for (let i = 0; i < 1200; i++) {
      const held = input({ forward: i % 200 < 150, turnLeft: i % 90 < 30, fireFront: i % 7 === 0, fireLeft: i % 50 === 0, ability: i % 400 === 0, choose: i % 3 });
      stepWorld(a, held);
      stepWorld(b, held);
    }
    const strip = (w: typeof a) => JSON.stringify({ ...w, rng: undefined, events: undefined });
    expect(strip(a)).toBe(strip(b));
  });
});

describe('direction stick', () => {
  const heading = (from: number, to: number, steps: number, thrust = 1) => {
    const world = quietWorld();
    world.player.heading = from;
    run(world, steps, { steer: { heading: to, thrust } });
    return world.player;
  };

  test('turns the short way round to any direction, then holds it', () => {
    for (const from of [-Math.PI / 2, 0, 3]) {
      for (const to of [0, Math.PI / 2, -3, -1]) {
        const ship = heading(from, to, 180);
        expect(Math.cos(ship.heading - to)).toBeGreaterThan(0.999);
      }
    }
    // From 3 rad to -3 rad the short way crosses PI: the heading must never pass through 0.
    expect(Math.cos(heading(3, -3, 5).heading)).toBeLessThan(-0.98);
  });

  test('pointing straight back turns the ship around and sails', () => {
    const ship = heading(-Math.PI / 2, Math.PI / 2, 150);
    expect(ship.y).toBeGreaterThan(400);
    expect(ship.speed).toBeGreaterThan(100);
  });

  test('without thrust the ship only turns; a held turn key wins over the stick', () => {
    const still = heading(-Math.PI / 2, 0, 180, 0);
    expect(still.speed).toBe(0);
    expect(still.heading).toBeCloseTo(0, 1);
    const world = quietWorld();
    run(world, 20, { steer: { heading: 0, thrust: 0 }, turnLeft: true });
    expect(world.player.heading).toBeLessThan(-Math.PI / 2);
  });
});

describe('movement and collisions', () => {
  test('forward moves along the heading and rotation turns the bow', () => {
    const world = quietWorld();
    const start = { ...world.player };
    run(world, 60, { forward: true });
    expect(world.player.y).toBeLessThan(start.y - 40); // initial heading is north (-y)
    const heading = world.player.heading;
    run(world, 30, { turnRight: true });
    expect(world.player.heading).toBeGreaterThan(heading);
  });

  test('the player never enters an island and slides along its shore', () => {
    const world = quietWorld();
    const island = world.config.arena.islands[0]!;
    world.player.x = island.x + island.width + 60;
    world.player.y = island.y + island.height / 2;
    world.player.heading = Math.PI; // sail west, straight at the island
    for (let i = 0; i < 400; i++) {
      stepWorld(world, input({ forward: true, turnLeft: i > 200 }));
      expect(shoreDistance(world.player.x, world.player.y, island)).toBeGreaterThanOrEqual(world.player.radius - 0.01);
    }
  });

  test('brushing along the arena edge keeps the way on; running straight into it stops the ship', () => {
    const speedAfter = (heading: number) => {
      const world = quietWorld();
      Object.assign(world.player, { x: 200, y: 30, heading });
      run(world, 180, { forward: true });
      return world.player.speed;
    };
    expect(speedAfter(-0.05)).toBeGreaterThan(130);
    expect(speedAfter(-Math.PI / 2)).toBeLessThan(40);
  });

  test('the player stays inside the arena', () => {
    const world = quietWorld();
    world.player.heading = -Math.PI / 2;
    world.player.x = 640;
    world.player.y = 100;
    run(world, 600, { forward: true });
    expect(world.player.y).toBeGreaterThanOrEqual(world.player.radius);
  });
});

describe('weapons', () => {
  test('front cannon fires one projectile and respects its cooldown', () => {
    const world = quietWorld();
    stepWorld(world, input({ fireFront: true }));
    expect(world.projectiles).toHaveLength(1);
    run(world, 5, { fireFront: true });
    expect(world.projectiles).toHaveLength(1);
    run(world, Math.ceil(world.config.player.front.cooldown * 60), { fireFront: true });
    expect(drainEvents(world).filter((e) => e.type === 'fired')).toHaveLength(2);
  });

  test('broadsides fire three parallel projectiles to each side', () => {
    const world = quietWorld();
    stepWorld(world, input({ fireLeft: true }));
    expect(world.projectiles).toHaveLength(3);
    const [a, b, c] = world.projectiles;
    expect(a!.vx).toBeCloseTo(b!.vx);
    expect(b!.vy).toBeCloseTo(c!.vy);
    // Heading north → port side is west.
    expect(a!.vx).toBeLessThan(0);
    stepWorld(world, input({ fireRight: true }));
    expect(world.projectiles.filter((p) => p.vx > 0)).toHaveLength(3);
  });

  test('a projectile damages exactly once and is removed; a kill is paid exactly once', () => {
    const world = quietWorld();
    const enemy = addEnemy(world, 'shooter', 640, 230);
    enemy.cooldowns.front = 999;
    const damage = world.config.player.front.damage;
    stepWorld(world, input({ fireFront: true }));
    run(world, 30);
    expect(enemy.hp).toBe(enemy.maxHp - damage);
    expect(world.projectiles).toHaveLength(0);
    for (let i = 0; i < 10 && enemy.alive; i++) run(world, 30, { fireFront: true });
    expect(enemy.alive).toBe(false);
    run(world, 120, { fireFront: true });
    expect(world.score).toBe(world.config.score.values.shooter);
    expect(world.kills.shooter).toBe(1);
  });
});

describe('enemies', () => {
  test('a chaser rams the player, explodes, damages it and does not score', () => {
    const world = quietWorld();
    const chaser = addEnemy(world, 'chaser', 640, 160);
    run(world, 240);
    expect(chaser.alive).toBe(false);
    expect(world.player.hp).toBe(world.player.maxHp - world.config.chaser.collisionDamage);
    expect(world.score).toBe(0);
  });

  test('a shooter approaches and fires only within range', () => {
    const world = quietWorld();
    const shooter = addEnemy(world, 'shooter', 1180, 380);
    const startDistance = Math.hypot(shooter.x - world.player.x, shooter.y - world.player.y);
    expect(startDistance).toBeGreaterThan(world.config.shooter.attackRange);
    stepWorld(world, input({}));
    expect(world.projectiles).toHaveLength(0);
    run(world, 360);
    expect(Math.hypot(shooter.x - world.player.x, shooter.y - world.player.y)).toBeLessThan(startDistance);
    expect(world.player.hp).toBeLessThan(world.player.maxHp);
  });

  test('spawns follow the interval, keep their distance and include both types', () => {
    const world = createWorld(config(120, 2), 7);
    const spawns: Array<{ tick: number; kind: string; x: number; y: number }> = [];
    for (let i = 0; i < 60 * 8; i++) {
      stepWorld(world, input({}));
      for (const e of drainEvents(world)) if (e.type === 'spawned') spawns.push({ tick: world.tick, kind: e.kind, x: e.x, y: e.y });
      if (world.phase === 'ended') break;
    }
    expect(spawns.slice(0, 2).map((s) => s.kind)).toEqual(['chaser', 'shooter']);
    // The second beat of the cycle is a quiet one.
    expect(spawns[1]!.tick - spawns[0]!.tick).toBe(240);
    for (const s of spawns.slice(0, 1)) {
      expect(Math.hypot(s.x - world.config.player.spawn.x, s.y - world.config.player.spawn.y)).toBeGreaterThanOrEqual(world.config.spawn.minDistanceFromPlayer);
    }
  });
});

describe('match rules', () => {
  test('the match ends when time is up and then freezes', () => {
    const world = quietWorld();
    run(world, 120 * 60);
    expect(world.phase).toBe('ended');
    expect(world.endReason).toBe('time_up');
    expect(remainingMs(world)).toBe(0);
    const frozen = JSON.stringify(world.player);
    run(world, 60, { forward: true, fireFront: true });
    expect(JSON.stringify(world.player)).toBe(frozen);
  });

  test('the player ship explodes and goes under after the end, while the rules stay frozen', () => {
    const world = quietWorld();
    world.player.hp = 10;
    addEnemy(world, 'chaser', 640, 200);
    const other = addEnemy(world, 'chaser', 100, 400);
    while (world.phase === 'running') stepWorld(world, input({}));
    const events = drainEvents(world);
    expect(events.filter((e) => e.type === 'destroyed' && e.kind === 'player')).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: 'ended', reason: 'destroyed' });
    expect(world.player.sinkingFor).toBeGreaterThanOrEqual(0);
    const frozen = { ...other };
    const { tick } = world;
    for (let i = 0; i < 120; i++) stepWrecks(world);
    expect(world.player.sinkingFor).toBeCloseTo(2, 1);
    expect(world.enemies).toEqual([frozen]); // the rammer's wreck is gone, the living ship did not move
    expect(world.tick).toBe(tick);
    expect(drainEvents(world)).toEqual([]);
  });

  test('the match ends when the player is destroyed', () => {
    const world = quietWorld();
    world.player.hp = 10;
    addEnemy(world, 'chaser', 640, 200);
    run(world, 300);
    expect(world.endReason).toBe('destroyed');
    expect(world.score).toBe(0);
  });
});
