import type { ArenaPlan } from './arena';
import type { GameSettings } from './settings';

/**
 * Every gameplay number lives here. Systems read this object; balancing never requires code changes.
 * Units: world units (1 unit = 1 px of the classic 1280×720 arena), seconds, radians.
 */
export interface WeaponConfig {
  damage: number;
  projectileSpeed: number;
  /** Projectile lifetime in seconds (range = speed × lifetime). */
  projectileLifetime: number;
  cooldown: number;
}

export interface BroadsideConfig extends WeaponConfig {
  /** Number of parallel projectiles per broadside. */
  count: number;
  /** Distance between parallel projectiles along the hull. */
  spacing: number;
}

export interface ShipHullConfig {
  maxHp: number;
  maxSpeed: number;
  /** Units/s² towards the target speed. */
  acceleration: number;
  /** Units/s² when coasting (no thrust). */
  drag: number;
  /** Radians per second at full speed. */
  turnRate: number;
  /** Fraction of turnRate available when stopped (ships turn slowly without way on). */
  turnAtRest: number;
  radius: number;
}

export interface IslandConfig {
  id: string;
  /** Collider: rounded rectangle in world units. */
  x: number;
  y: number;
  width: number;
  height: number;
  cornerRadius: number;
  look: 'grass' | 'sand';
}

export interface GameplayConfig {
  sessionTimeSec: number;
  arena: { width: number; height: number; margin: number; islands: IslandConfig[] };
  player: ShipHullConfig & {
    spawn: { x: number; y: number; heading: number };
    front: WeaponConfig;
    broadside: BroadsideConfig;
  };
  chaser: ShipHullConfig & { collisionDamage: number };
  shooter: ShipHullConfig & {
    weapon: WeaponConfig;
    /** Starts firing inside this distance (with line of sight and bow roughly on target). */
    attackRange: number;
    /** Tries to hold this distance from the player. */
    preferredRange: number;
    /** Max bow-to-target angle (radians) to open fire. */
    aimTolerance: number;
  };
  spawn: {
    intervalSec: number;
    /** Weighted distribution of enemy types. */
    weights: { chaser: number; shooter: number };
    /** The first spawns follow this order so both types appear early in every match. */
    openingSequence: Array<'chaser' | 'shooter'>;
    minDistanceFromPlayer: number;
    maxAlive: number;
    /** First spawn happens after this delay (seconds). */
    initialDelay: number;
  };
  /** Seconds a sinking wreck stays visible before removal (no collisions meanwhile). */
  wreckLifetime: number;
  /** Health ratio under which the low-health warning is raised. */
  lowHealthRatio: number;
  /** Remaining seconds that trigger the time warning. */
  timeWarningSec: number;
}

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;

/** Everything except the two player-controlled options. */
export type BaseGameplayConfig = Omit<GameplayConfig, 'sessionTimeSec' | 'spawn'> & { spawn: Omit<GameplayConfig['spawn'], 'intervalSec'> };

export const DEFAULT_GAMEPLAY: BaseGameplayConfig = {
  arena: {
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    margin: 8,
    islands: [
      { id: 'north-west', x: 150, y: 96, width: 236, height: 208, cornerRadius: 56, look: 'grass' },
      { id: 'south-east', x: 868, y: 418, width: 236, height: 208, cornerRadius: 56, look: 'grass' },
      { id: 'east-cay', x: 980, y: 118, width: 150, height: 128, cornerRadius: 44, look: 'sand' },
      { id: 'south-west-cay', x: 210, y: 500, width: 150, height: 128, cornerRadius: 44, look: 'sand' },
    ],
  },
  player: {
    maxHp: 100,
    maxSpeed: 150,
    acceleration: 140,
    drag: 90,
    turnRate: 2.4,
    turnAtRest: 0.45,
    radius: 22,
    spawn: { x: 640, y: 380, heading: -Math.PI / 2 },
    front: { damage: 20, projectileSpeed: 560, projectileLifetime: 0.85, cooldown: 0.45 },
    broadside: { damage: 15, projectileSpeed: 480, projectileLifetime: 0.65, cooldown: 1.4, count: 3, spacing: 16 },
  },
  chaser: {
    maxHp: 40,
    maxSpeed: 118,
    acceleration: 110,
    drag: 80,
    turnRate: 2.0,
    turnAtRest: 0.5,
    radius: 20,
    collisionDamage: 20,
  },
  shooter: {
    maxHp: 60,
    maxSpeed: 92,
    acceleration: 80,
    drag: 70,
    turnRate: 1.7,
    turnAtRest: 0.5,
    radius: 22,
    weapon: { damage: 8, projectileSpeed: 360, projectileLifetime: 1.1, cooldown: 2.1 },
    attackRange: 360,
    preferredRange: 250,
    aimTolerance: 0.3,
  },
  spawn: {
    weights: { chaser: 0.55, shooter: 0.45 },
    openingSequence: ['chaser', 'shooter'],
    minDistanceFromPlayer: 380,
    maxAlive: 8,
    initialDelay: 1.5,
  },
  wreckLifetime: 1.6,
  lowHealthRatio: 0.3,
  timeWarningSec: 10,
};

/**
 * Freezes a full config for one match from the player's options (the "snapshot"). `arena` is the plan
 * for the player's screen (see planArena); it never changes during a match.
 */
export function createMatchConfig(settings: GameSettings, overrides: { playerMaxHp?: number; arena?: ArenaPlan } = {}): GameplayConfig {
  const base = structuredClone(DEFAULT_GAMEPLAY);
  if (overrides.playerMaxHp) base.player.maxHp = overrides.playerMaxHp;
  if (overrides.arena) {
    const { width, height, margin, islands, playerSpawn } = overrides.arena;
    base.arena = { width, height, margin, islands: structuredClone(islands) };
    base.player.spawn = { ...playerSpawn };
  }
  return Object.freeze({
    ...base,
    sessionTimeSec: settings.sessionTimeSec,
    spawn: { ...base.spawn, intervalSec: settings.spawnIntervalSec },
  }) as GameplayConfig;
}
