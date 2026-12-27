import type { EndReason } from '../../api/contracts';
import type { ChoiceId, CrateKind, EnemyKind, GameplayConfig, ObjectiveId, PickupKind, ShipHullConfig, UpgradeId } from '../config/gameplay';
import type { Clay, ThingType } from '../config/islandKinds';
import type { Crew, PirateEvent, PirateInput, PirateKind } from './crew/types';
import type { Rng } from './random';
import type { Land } from './terrain';

export type { ChoiceId, CrateKind, EnemyKind, ObjectiveId, PickupKind, UpgradeId };
export type ShipKind = 'player' | EnemyKind;
export type WeaponSlot = 'front' | 'left' | 'right';

/** What sank or hurt a ship. Only some of them count for the player (see `byPlayer`). */
export type DamageCause = 'cannon' | 'broadside' | 'swivel' | 'ram' | 'burn' | 'barrel' | 'crash' | 'enemy' | 'fort' | 'shell' | 'lava' | 'collision' | 'flood';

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
  /**
   * Seconds until each weapon is ready again. Enemies use `front` for their gun, broadside or mortar;
   * the galleon also uses `left` for its volley of shells.
   */
  cooldowns: Record<WeaponSlot, number>;
  /** Enemies only: tougher, announced, worth more. */
  elite?: boolean;
  /** Enemies only: where and when the ship last made headway, since when it hunts, and whether it now sails around an island. */
  progress?: { x: number; y: number; tick: number; since: number; detour: boolean };
  /** Enemies only: the point it steers for and the step at which it looks for a new one. */
  course?: { x: number; y: number; clear: boolean; until: number };
  /** Chasers only: the ram ('run') and the breather after a miss ('rest'), with the seconds left. */
  charge?: { phase: 'run' | 'rest'; left: number };
  /** Sloops and the galleon: which way round they circle (1 clockwise on screen) and the side that is aiming, if any. */
  orbit?: 1 | -1;
  aimSide?: -1 | 0 | 1;
  /** On fire (hot shot): seconds left, damage per second and seconds to the next bite. */
  burn?: { left: number; dps: number; next: number };
  /** Seconds spent too far behind the player (see spawn.leash). */
  astern?: number;
  /** How far the keel is in the shallows, 0 to 1, and the step from which running aground is told again. */
  shoal?: number;
  agroundTick?: number;
  /** Enemies only: grappled to the player's ship. She neither sails nor fires; the lines move her. */
  held?: boolean;
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  /** 'swivel': one of the small guns on the rail, fired by whoever stands at it. */
  weapon: WeaponSlot | 'enemy' | 'swivel';
  /** Who fired it: a ship id, or -(island index + 1) for a fort. A shot never hits its own ship. */
  ownerId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  /** Hot shot: damage per second of the fire it starts. */
  burn?: number;
  /** Height of the muzzle, the way flown so far and the way it can fly: together the height of the ball (shotHeight). */
  from: number;
  flown: number;
  reach: number;
  /** Remaining lifetime in seconds. */
  ttl: number;
  alive: boolean;
}

/** A bomb in the air. It is harmless until it lands at (x, y). */
export interface Shell {
  id: number;
  source: 'mortar' | 'galleon' | 'volcano';
  ownerId: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  flightSec: number;
  /** Seconds until it lands. */
  left: number;
}

export interface Barrel {
  id: number;
  x: number;
  y: number;
  /** Dropped by the player's ship: it never hurts the player and always counts for the player. */
  trail: boolean;
  /** Seconds until hulls set it off (trail barrels). */
  armIn: number;
  /** Seconds until it goes off by itself (caught in a blast), or -1. */
  fuse: number;
  /** Seconds afloat left; Infinity for the barrels of the map. */
  ttl: number;
  /** Whether what it sinks counts for the player, decided by what lit the fuse. */
  byPlayer: boolean;
  /** Place in a chain reaction: 0 for the barrel that was hit, 1 for those its blast set off… */
  chain: number;
}

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  /** Coins: experience they are worth. */
  value: number;
  /** Seconds afloat left; Infinity for the chests of the map. */
  ttl: number;
}

/** The living part of a fort, a port or a volcano. `island` is its index in config.arena.islands. */
export interface Site {
  island: number;
  kind: 'fort' | 'port' | 'volcano';
  x: number;
  y: number;
  /** Forts: hull points left; a fort at 0 is a ruin. */
  hp: number;
  maxHp: number;
  /** Forts: seconds to the next shot (the last fort.windup of them aiming). Volcanoes: seconds to the next eruption. */
  cooldown: number;
  /** Ports: hull points it can still give. */
  stock: number;
  /** Ports: the player is being repaired right now. Forts: aiming. Volcanoes: about to erupt. */
  active: boolean;
  /** Ports: fraction of a hull point carried over to the next step. */
  carry: number;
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
  /** The one extra action: the dash. */
  ability: boolean;
  /** Card picked while the world waits for a choice (index into World.choice.options), else null. */
  choose?: number | null;
  /** Thumbs get a little help with the aim (see player.aimAssist). */
  assist?: boolean;
  /* ---- a voyage with a crew (config.mode 'adventure'). The fields above only reach the ship while this player's pirate holds her wheel. */
  /** What the player's own pirate is told in this step. */
  pirate?: PirateInput | null;
  /** Let go of this pirate and take the next of the crew. True for one step. */
  swap?: boolean;
  /** The captain ends the voyage. */
  retire?: boolean;
  /** Whoever holds the wheel throws the grapnels at the ship alongside, or lets her go. True for one step. */
  grapple?: boolean;
}

export const EMPTY_INPUT: Readonly<InputState> = Object.freeze({
  forward: false,
  turnLeft: false,
  turnRight: false,
  fireFront: false,
  fireLeft: false,
  fireRight: false,
  ability: false,
  choose: null,
});

/** How a match ended. 'retired': the captain of a voyage called it a day. */
export type EndCause = EndReason | 'retired';

export type ScoreReason = EnemyKind | 'fort' | 'chest' | 'objective' | 'bounty';
export type TimedEffect = 'rapid' | 'shield' | 'magnet';
export type DirectorPhase = 'build' | 'peak' | 'relief';

export type GameEvent =
  | { type: 'fired'; shipId: number; kind: ShipKind | 'fort'; weapon: WeaponSlot | 'enemy' | 'swivel'; x: number; y: number; angle: number; /** Enemy shots: distance to the player when fired. */ range?: number; /** Swivel guns: who pulled the cord. */ gunner?: number }
  | { type: 'shipHit'; shipId: number; kind: ShipKind; x: number; y: number; damage: number; hp: number; cause: DamageCause }
  | { type: 'splash'; x: number; y: number }
  | { type: 'islandImpact'; x: number; y: number; /** Over the water. */ height: number; clay: Clay; island: number; thing: ThingType | null; /** Its number among the things of the island, or -1. */ thingId: number }
  /** Something on an island goes to its next stage; `last` is rubble. `angle`: the way the blow went. */
  | { type: 'thingBroken'; island: number; thing: number; kind: ThingType; x: number; y: number; height: number; clay: Clay; stage: number; last: boolean; angle: number }
  /** Something hidden in a thing was washed out to (x, y). */
  | { type: 'plundered'; loot: 'coins' | 'crate' | 'chest'; x: number; y: number }
  | { type: 'aground'; shipId: number; kind: ShipKind; x: number; y: number; speed: number }
  | { type: 'destroyed'; shipId: number; kind: ShipKind; x: number; y: number; byPlayer: boolean; cause: DamageCause; elite: boolean }
  | { type: 'chaserRammed'; shipId: number; x: number; y: number; damage: number }
  | { type: 'spawned'; shipId: number; kind: EnemyKind; x: number; y: number; elite: boolean }
  | { type: 'scored'; score: number; points: number; multiplier: number; reason: ScoreReason; x: number; y: number }
  | { type: 'lowHealth' }
  | { type: 'timeWarning' }
  | { type: 'ended'; reason: EndCause }
  /* ---- the crew */
  /** Something a pirate did. `mine`: it is the one the player moves. */
  | { type: 'pirate'; what: PirateEvent; actor: number; kind: PirateKind; x: number; y: number; height: number; mine: boolean }
  /** The wheel of a ship changed hands; actor 0: nobody holds it. */
  | { type: 'helm'; ship: number; actor: number; mine: boolean }
  /* ---- the dash */
  | { type: 'dashed'; x: number; y: number; angle: number }
  | { type: 'dashReady' }
  | { type: 'rammed'; shipId: number; kind: EnemyKind; x: number; y: number; damage: number }
  /* ---- enemies */
  | { type: 'chaserCharge'; shipId: number; x: number; y: number }
  | { type: 'chaserTired'; shipId: number; x: number; y: number }
  | { type: 'aiming'; shipId: number; kind: EnemyKind | 'fort'; x: number; y: number; angle: number; sec: number }
  | { type: 'warning'; what: 'elite' | 'boss'; kind: EnemyKind; x: number; y: number; sec: number }
  | { type: 'bossDefeated'; x: number; y: number }
  | { type: 'left'; shipId: number; kind: EnemyKind }
  | { type: 'wave'; phase: DirectorPhase; beat: number }
  /* ---- bombs and barrels */
  | { type: 'lobbed'; shellId: number; source: Shell['source']; fromX: number; fromY: number; x: number; y: number; radius: number; flightSec: number }
  | { type: 'shellLanded'; shellId: number; source: Shell['source']; x: number; y: number; radius: number; hits: number }
  | { type: 'barrelDropped'; barrelId: number; x: number; y: number }
  | { type: 'explosion'; x: number; y: number; radius: number; source: 'barrel' | 'chaser'; byPlayer: boolean; /** Barrels: 0 for the first of a chain, then 1, 2… */ chain: number }
  /* ---- islands */
  | { type: 'siteHit'; island: number; x: number; y: number; damage: number; hp: number }
  | { type: 'fortDestroyed'; island: number; x: number; y: number }
  | { type: 'repairing'; island: number; on: boolean; /** Why it stopped: the hull is whole, the port has nothing left, or the ship sailed on. */ why?: 'whole' | 'empty' | 'away' }
  | { type: 'eruptionWarning'; island: number; x: number; y: number; sec: number }
  | { type: 'erupted'; island: number; x: number; y: number; bombs: number }
  /* ---- powers */
  | { type: 'pickupSpawned'; pickupId: number; kind: PickupKind; x: number; y: number; fromX: number; fromY: number }
  | { type: 'pickupTaken'; pickupId: number; kind: PickupKind; x: number; y: number; value: number }
  | { type: 'healed'; amount: number; hp: number; source: 'crate' | 'card' | 'port' }
  | { type: 'effectStarted'; effect: TimedEffect; sec: number }
  | { type: 'effectEnded'; effect: TimedEffect }
  | { type: 'shieldHit'; x: number; y: number; absorbed: number; left: number }
  | { type: 'levelUp'; level: number }
  | { type: 'choiceOpened'; reason: 'level' | 'chest'; options: ChoiceId[] }
  | { type: 'upgradeChosen'; id: ChoiceId; level: number }
  | { type: 'combo'; count: number; multiplier: number }
  | { type: 'comboLost'; multiplier: number; why: 'time' | 'hit' }
  | { type: 'objectiveDone'; index: number; id: ObjectiveId; bonus: number };

export interface Objective {
  id: ObjectiveId;
  target: number;
  progress: number;
  done: boolean;
}

/** The player's ship as its upgrades have made it. Worked out again only when a card is taken. */
export interface Build {
  hull: ShipHullConfig;
  frontShots: number;
  frontDamage: number;
  frontCooldown: number;
  sideShots: number;
  sideCooldown: number;
  /** Damage per second of the fire a shot starts, 0 without hot shot. */
  burnDps: number;
  dashCooldown: number;
  ramDamage: number;
  trailBarrels: number;
  blastScale: number;
  pickupRadius: number;
  regenPerSec: number;
}

/** What the match adds up for the result screen, the log and the server's checks. */
export interface Tally {
  elites: number;
  forts: number;
  /** Things on islands the player has broken, and prizes that were hidden in them. */
  broken: number;
  plunder: number;
  chests: number;
  coins: number;
  bestCombo: number;
  bestMultiplier: number;
  damageTaken: number;
  healed: number;
  dashes: number;
  /** Sinkings by the player, by what did it. */
  sunkBy: Partial<Record<DamageCause, number>>;
  pickups: Record<PickupKind, number>;
  /** Cards in the order they were taken. */
  cards: ChoiceId[];
  objectives: number;
  boss: boolean;
  /** Second of the first card, or -1. */
  firstCardSec: number;
}

export interface World {
  readonly config: GameplayConfig;
  readonly seed: number;
  rng: Rng;
  /** Fixed steps simulated so far (active play only: the clock stands still while a card is chosen). */
  tick: number;
  /** 'choosing': the rules wait for InputState.choose; nothing moves and no time passes. */
  phase: 'running' | 'choosing' | 'ended';
  endReason: EndCause | null;
  score: number;
  kills: Record<EnemyKind, number>;
  player: Ship;
  enemies: Ship[];
  projectiles: Projectile[];
  shells: Shell[];
  barrels: Barrel[];
  pickups: Pickup[];
  sites: Site[];
  /** The pirates of a voyage and the decks they walk on; null in a quick battle, where the player is the ship. */
  crew: Crew | null;
  /** The islands as they are now, damage included; same order as config.arena.islands. See terrain.ts. */
  land: Land[];
  nextId: number;
  /** Step at which the next spawn is attempted (integer steps: no float drift). */
  nextSpawnTick: number;
  spawnCount: number;
  spawnedByKind: Record<EnemyKind, number>;
  director: {
    /** Beats played (a beat is one spawn interval). */
    beat: number;
    phase: DirectorPhase;
    /** Ships that are on their way: announced or the rest of a group. */
    pending: Array<{ kind: EnemyKind; elite: boolean; tick: number; x: number; y: number; warned: boolean }>;
    boss: 'waiting' | 'warned' | 'afloat' | 'done';
    /** Voyages only: the step from which the next galleon may be announced. */
    bossTick: number;
    mercyLeft: number;
    /** Step from which the next repair crate may be sent. */
    mercyTick: number;
  };
  /** The dash: seconds until it is ready, seconds of burst left, and the ships already rammed in this burst. */
  ability: { cooldown: number; left: number; rammed: number[]; barrelsLeft: number; barrelIn: number };
  /** Seconds left of each crate power, and the hull points the shield still takes. */
  effects: { rapid: number; shield: number; shieldHp: number; magnet: number };
  progress: {
    level: number;
    xp: number;
    /** Coins the next level costs. */
    toNext: number;
    /** Cards owed (levels gained and chests opened) that have not been offered yet. */
    owed: Array<'level' | 'chest'>;
  };
  /** The cards on the table while phase is 'choosing'. */
  choice: { reason: 'level' | 'chest'; options: ChoiceId[]; lock: number } | null;
  upgrades: Record<UpgradeId, number>;
  build: Build;
  combo: { count: number; multiplier: number; left: number };
  objectives: Objective[];
  tally: Tally;
  /** Step of the last damage to the player's hull (carpenter, "untouched"). */
  lastHurtTick: number;
  /** Fraction of a hull point the carpenter carries over. */
  regenCarry: number;
  /** Where the rudder of the player's ship stands, -1 to 1. On a voyage it follows the wheel with a delay: she is heavy. */
  rudder: number;
  warnings: { lowHealth: boolean; time: boolean };
  /** Events produced since the last drain (consumed by renderer, audio and UI). */
  events: GameEvent[];
}
