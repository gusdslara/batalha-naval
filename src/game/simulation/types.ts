import type { EndReason } from '../../api/contracts';
import type { GameplayConfig } from '../config/gameplay';
import type { Rng } from './random';

export type EnemyKind = 'chaser' | 'shooter';
export type ShipKind = 'player' | EnemyKind;
export type WeaponSlot = 'front' | 'left' | 'right';

export interface Ship {
  id: number;
  kind: ShipKind;
  x: number;
  y: number;
  /** Previous-step pose, used by the renderer to interpolate between fixed steps. */
  prevX: number;
  prevY: number;
  heading: number;
  prevHeading: number;
  speed: number;
  hp: number;
  maxHp: number;
  radius: number;
  /** False once destroyed: no more damage, firing or collisions. */
  alive: boolean;
  /** Seconds since destruction (wreck animation); -1 while alive. */
  sinkingFor: number;
  /** Seconds until each weapon is ready again. */
  cooldowns: Record<WeaponSlot, number>;
  /** Enemies only: where and when the ship last made headway, since when it hunts, and whether it now sails around an island. */
  progress?: { x: number; y: number; tick: number; since: number; detour: boolean };
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  weapon: WeaponSlot | 'enemy';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  /** Remaining lifetime in seconds. */
  ttl: number;
  alive: boolean;
}

/** Order to turn towards a heading and sail: what a direction stick means. Angles are in field space. */
export interface HelmOrder {
  /** Radians, same convention as `Ship.heading`. */
  heading: number;
  /** 0 (turn only) to 1 (full sail). */
  thrust: number;
}

/** Held controls for one fixed step. Combined from keyboard and touch by the input layer. */
export interface InputState {
  /** From the touch stick (added by GameSession); keyboard and gamepad use forward/turnLeft/turnRight. */
  steer?: HelmOrder | null;
  forward: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  fireFront: boolean;
  fireLeft: boolean;
  fireRight: boolean;
}

export const EMPTY_INPUT: Readonly<InputState> = Object.freeze({
  forward: false,
  turnLeft: false,
  turnRight: false,
  fireFront: false,
  fireLeft: false,
  fireRight: false,
});

export type GameEvent =
  | { type: 'fired'; shipId: number; kind: ShipKind; weapon: WeaponSlot | 'enemy'; x: number; y: number; angle: number; /** Enemy shots: distance to the player when fired. */ range?: number }
  | { type: 'shipHit'; shipId: number; kind: ShipKind; x: number; y: number; damage: number; hp: number }
  | { type: 'splash'; x: number; y: number }
  | { type: 'islandImpact'; x: number; y: number }
  | { type: 'destroyed'; shipId: number; kind: ShipKind; x: number; y: number; byPlayer: boolean }
  | { type: 'chaserRammed'; shipId: number; x: number; y: number; damage: number }
  | { type: 'spawned'; shipId: number; kind: EnemyKind; x: number; y: number }
  | { type: 'scored'; score: number }
  | { type: 'lowHealth' }
  | { type: 'timeWarning' }
  | { type: 'ended'; reason: EndReason };

export interface World {
  readonly config: GameplayConfig;
  readonly seed: number;
  rng: Rng;
  /** Fixed steps simulated so far (active play only). */
  tick: number;
  phase: 'running' | 'ended';
  endReason: EndReason | null;
  score: number;
  kills: Record<EnemyKind, number>;
  player: Ship;
  enemies: Ship[];
  projectiles: Projectile[];
  nextId: number;
  /** Step at which the next spawn is attempted (integer steps: no float drift). */
  nextSpawnTick: number;
  spawnCount: number;
  spawnedByKind: Record<EnemyKind, number>;
  warnings: { lowHealth: boolean; time: boolean };
  /** Events produced since the last drain (consumed by renderer, audio and UI). */
  events: GameEvent[];
}
