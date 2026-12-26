import type { ArenaPlan } from '../../config/arena';
import { createMatchConfig, type IslandConfig, type PropConfig } from '../../config/gameplay';
import { armEnemy } from '../enemies';
import { buildOf } from '../progress';
import { makeEnemy } from '../ships';
import { EMPTY_INPUT, type EnemyKind, type GameEvent, type InputState, type Ship, type UpgradeId, type World } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';

export const NORTH = -Math.PI / 2;

/** A square of open sea with the player in the middle, plus whatever the test puts in it. */
export function sea(islands: IslandConfig[] = [], props: PropConfig[] = [], size = 2400): ArenaPlan {
  return { width: size, height: size, margin: 8, islands, props, playerSpawn: { x: size / 2, y: size / 2, heading: NORTH } };
}

export const island = (id: string, cx: number, cy: number, patch: Partial<IslandConfig> = {}): IslandConfig => {
  const width = patch.width ?? 200;
  const height = patch.height ?? 180;
  return { id, x: cx - width / 2, y: cy - height / 2, width, height, cornerRadius: 50, look: 'sand', ...patch };
};

/** A world where nothing arrives by itself: no waves and no galleon. */
export function quietWorld(arena: ArenaPlan = sea(), seed = 1, settings = { sessionTimeSec: 180, spawnIntervalSec: 3 }): World {
  const world = createWorld(createMatchConfig(settings, { arena }), seed);
  world.nextSpawnTick = Infinity;
  world.director.boss = 'done';
  return world;
}

/** Puts an enemy on the sea, bow to the player, guns loaded as after a real spawn. */
export function addEnemy(world: World, kind: EnemyKind, x: number, y: number, elite = false): Ship {
  const ship = makeEnemy(world, kind, x, y, Math.atan2(world.player.y - y, world.player.x - x), elite);
  armEnemy(world, ship);
  world.enemies.push(ship);
  return ship;
}

/** The same, but it neither sails nor fires: a target. */
export function addDummy(world: World, kind: EnemyKind, x: number, y: number): Ship {
  const ship = addEnemy(world, kind, x, y);
  ship.cooldowns.front = ship.cooldowns.left = 1e9;
  // A hull that cannot gather way is the simplest way to keep any kind where the test put it.
  (world.config[kind] as { acceleration: number }).acceleration = 0;
  return ship;
}

export const input = (held: Partial<InputState> = {}): InputState => ({ ...EMPTY_INPUT, ...held });

/** Steps the world and returns every event of those steps. */
export function run(world: World, steps: number, held: Partial<InputState> = {}): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    stepWorld(world, input(held));
    events.push(...drainEvents(world));
  }
  return events;
}

/** Steps until an event of that type happens (returned with all events up to it), or fails after `limit` steps. */
export function runUntil<T extends GameEvent['type']>(world: World, type: T, held: Partial<InputState> = {}, limit = 3600): { hit: Extract<GameEvent, { type: T }>; events: GameEvent[]; steps: number } {
  const events: GameEvent[] = [];
  for (let steps = 1; steps <= limit; steps++) {
    stepWorld(world, input(held));
    const now = drainEvents(world);
    events.push(...now);
    const hit = now.find((e) => e.type === type);
    if (hit) return { hit: hit as Extract<GameEvent, { type: T }>, events, steps };
  }
  throw new Error('no "' + type + '" within ' + limit + ' steps');
}

export const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

/** Gives the ship upgrades as if their cards had been taken. */
export function upgrade(world: World, levels: Partial<Record<UpgradeId, number>>) {
  Object.assign(world.upgrades, levels);
  world.build = buildOf(world.config, world.upgrades);
  world.player.maxHp = world.build.hull.maxHp;
}
