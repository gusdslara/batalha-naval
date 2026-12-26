import { describe, expect, test } from 'bun:test';
import { planArena, type ArenaPlan } from '../../config/arena';
import { createMatchConfig } from '../../config/gameplay';
import { circleOverlapsIslands, segmentShoreDistance, shoreDistance } from '../collision';
import { hasClearCourse, nextWaypoint } from '../navigation';
import { clearShot } from '../terrain';
import { mostAfloat } from '../director';
import { EMPTY_INPUT, type EnemyKind, type Ship, type World } from '../types';
import { createWorld, drainEvents, SHOOTER_WINDUP_SEC, STEP_SEC, stepWorld } from '../world';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const plan = (width: number, height: number, touch: boolean) => planArena({ width, height, touch, insets: NO_INSETS });
/** One screen per arena template and extreme. */
const ARENAS: Array<[string, ArenaPlan]> = [
  ['desktop 16:9', plan(1280, 720, false)],
  ['ultrawide 32:9', plan(5120, 1440, false)],
  ['desktop square', plan(900, 900, false)],
  ['desktop tall', plan(1080, 1920, false)],
  ['phone portrait', plan(390, 844, true)],
  ['small phone portrait', plan(320, 568, true)],
  ['phone landscape', plan(844, 390, true)],
  ['tablet portrait', plan(820, 1180, true)],
];

const matchOn = (arena: ArenaPlan, spawnIntervalSec = 3) => createMatchConfig({ sessionTimeSec: 120, spawnIntervalSec }, { arena });

function addEnemy(world: World, kind: EnemyKind, x: number, y: number): Ship {
  const hull = world.config[kind];
  const heading = Math.atan2(world.player.y - y, world.player.x - x);
  const ship: Ship = {
    id: world.nextId++, kind, x, y, prevX: x, prevY: y, heading, prevHeading: heading, speed: 0,
    hp: hull.maxHp, maxHp: hull.maxHp, radius: hull.radius, alive: true, sinkingFor: -1, cooldowns: { front: 0, left: 0, right: 0 },
  };
  world.enemies.push(ship);
  return ship;
}

/** Points of a cols x rows grid over the arena where a ship of that radius fits. */
function openWater(arena: ArenaPlan, cols: number, rows: number, radius: number) {
  const pad = arena.margin + 24;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = pad + ((arena.width - 2 * pad) * i) / (cols - 1);
      const y = pad + ((arena.height - 2 * pad) * j) / (rows - 1);
      if (!circleOverlapsIslands(x, y, radius, arena.islands)) points.push({ x, y });
    }
  }
  return points;
}

/** True when the enemy rams or shoots the parked player within 40 s. */
function engages(arena: ArenaPlan, kind: EnemyKind, player: { x: number; y: number }, from: { x: number; y: number }) {
  const world = createWorld(matchOn(arena), 1);
  world.nextSpawnTick = Infinity;
  world.director.boss = 'done';
  Object.assign(world.player, player, { hp: 1e6, maxHp: 1e6 });
  addEnemy(world, kind, from.x, from.y);
  for (let i = 0; i < 40 / STEP_SEC; i++) {
    stepWorld(world, EMPTY_INPUT);
    if (drainEvents(world).some((e) => e.type === 'chaserRammed' || (e.type === 'fired' && e.kind === 'shooter'))) return true;
  }
  return false;
}

describe('no safe spots behind islands', () => {
  test.each(ARENAS)('%s: every enemy reaches a parked player', (_name, arena) => {
    const stuck: string[] = [];
    for (const player of openWater(arena, 7, 7, 22)) {
      for (const from of openWater(arena, 4, 3, 44)) {
        if (Math.hypot(from.x - player.x, from.y - player.y) < 380) continue;
        for (const kind of ['chaser', 'shooter'] as const) {
          if (!engages(arena, kind, player, from)) stuck.push(`${kind} ${JSON.stringify(from)} -> ${JSON.stringify(player)}`);
        }
      }
    }
    expect(stuck).toEqual([]);
  }, 60_000);

  test('the spot that used to be safe from shooters is not', () => {
    const arena = ARENAS[0]![1];
    for (const from of [{ x: 521, y: 46 }, { x: 521, y: 203 }, { x: 521, y: 360 }]) expect(engages(arena, 'shooter', { x: 108, y: 196 }, from)).toBe(true);
  });
});

describe('course around islands', () => {
  test('distance from a course to a shore, along the sides, at the corners and through the island', () => {
    const island = { id: 'i', x: 100, y: 100, width: 200, height: 100, cornerRadius: 30 };
    expect(segmentShoreDistance(50, 0, 50, 300, island)).toBeCloseTo(50);
    expect(segmentShoreDistance(0, 60, 400, 60, island)).toBeCloseTo(40);
    expect(segmentShoreDistance(0, 150, 400, 150, island)).toBeLessThan(0);
    expect(segmentShoreDistance(80, 80, 80, 80, island)).toBeCloseTo(shoreDistance(80, 80, island));
  });

  test.each(ARENAS)('%s: every leg of the course is clear and the course ends at the target', (_name, arena) => {
    for (const from of openWater(arena, 5, 5, 44)) {
      for (const target of openWater(arena, 5, 5, 24)) {
        let at: { x: number; y: number } = from;
        for (let legs = 0; at !== target; legs++) {
          expect(legs).toBeLessThan(8);
          const next = nextWaypoint(arena, at, target);
          expect(hasClearCourse(at.x, at.y, next.x, next.y, arena.islands)).toBe(true);
          at = next;
        }
      }
    }
  });
});

describe('shooter warning', () => {
  test('every shot, the first one included, comes after a full uninterrupted windup', () => {
    let first = 0;
    let later = 0;
    for (const [, arena] of ARENAS) {
      for (let seed = 1; seed <= 3; seed++) {
        const world = createWorld(matchOn(arena), seed);
        world.player.hp = world.player.maxHp = 1e6;
        const warned = new Map<number, number>();
        const shots = new Set<number>();
        for (let i = 0; i < 60 / STEP_SEC; i++) {
          stepWorld(world, { ...EMPTY_INPUT, choose: 0, forward: i % 240 < 120, turnLeft: i % 400 < 40 });
          for (const e of drainEvents(world)) {
            if (e.type !== 'fired' || e.kind !== 'shooter') continue;
            // The step of the shot itself is the last one of the windup.
            expect(((warned.get(e.shipId) ?? 0) + 1) * STEP_SEC).toBeGreaterThanOrEqual(SHOOTER_WINDUP_SEC - 1e-9);
            if (shots.has(e.shipId)) later++;
            else first++;
            shots.add(e.shipId);
            warned.delete(e.shipId);
          }
          for (const e of world.enemies) {
            if (e.kind !== 'shooter') continue;
            const { player, config } = world;
            const canSee = Math.hypot(e.x - player.x, e.y - player.y) <= config.shooter.attackRange + 4 && clearShot(world, e.x, e.y, player.x, player.y, config.shooter.weapon.projectileSpeed * config.shooter.weapon.projectileLifetime);
            const aiming = canSee && e.cooldowns.front <= SHOOTER_WINDUP_SEC;
            warned.set(e.id, aiming ? (warned.get(e.id) ?? 0) + 1 : 0);
          }
        }
      }
    }
    expect(first).toBeGreaterThan(50);
    expect(later).toBeGreaterThan(50);
  }, 60_000);

  test('the aim starts again when an island comes between', () => {
    const world = createWorld(matchOn(ARENAS[0]![1]), 1);
    world.nextSpawnTick = Infinity;
    const shooter = addEnemy(world, 'shooter', 640, 130);
    shooter.cooldowns.front = 1;
    for (let i = 0; i < 45; i++) stepWorld(world, EMPTY_INPUT);
    expect(shooter.cooldowns.front).toBeLessThan(SHOOTER_WINDUP_SEC - 0.2);
    const island = world.config.arena.islands[0]!;
    Object.assign(world.player, { x: island.x + island.width / 2, y: island.y + island.height + 30 });
    Object.assign(shooter, { x: island.x + island.width / 2, y: island.y - 30 });
    stepWorld(world, EMPTY_INPUT);
    expect(shooter.cooldowns.front).toBeGreaterThan(SHOOTER_WINDUP_SEC);
  });
});

test('a ship sunk at the enemy cap is replaced only after a whole spawn interval', () => {
  const world = createWorld(matchOn(ARENAS[0]![1], 2), 3);
  world.player.hp = world.player.maxHp = 1e9;
  // Late enough for the sea to hold as many as it ever will.
  world.tick = 80 / STEP_SEC;
  world.nextSpawnTick = world.tick;
  world.director.boss = 'done';
  const maxAlive = mostAfloat(world.config, 80);
  const alive = () => world.enemies.filter((e) => e.alive);
  while (alive().length < maxAlive) stepWorld(world, EMPTY_INPUT);
  for (const e of alive()) e.speed = 0;
  world.config.chaser.collisionDamage = 0;
  // Keep the sea full for longer than an interval, then sink one.
  for (let i = 0; i < 300; i++) {
    stepWorld(world, EMPTY_INPUT);
    while (alive().length < maxAlive) stepWorld(world, EMPTY_INPUT);
  }
  drainEvents(world);
  alive()[0]!.alive = false;
  let waited = 0;
  while (!drainEvents(world).some((e) => e.type === 'spawned')) {
    stepWorld(world, EMPTY_INPUT);
    waited++;
  }
  expect(waited).toBeGreaterThanOrEqual(2 / STEP_SEC - 1);
});
