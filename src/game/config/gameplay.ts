import type { ArenaPlan } from './arena';
import type { GameSettings } from './settings';

/**
 * Every gameplay number lives here. Systems read this object; balancing never requires code changes.
 * Units: world units (1 unit = 1 px of the classic 1280×720 arena), seconds, radians.
 */

/** Bumped whenever scores stop being comparable with older matches. 1: one point per enemy. 2: points, combo, powers. */
export const RULES_VERSION = 2;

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

/** A bomb thrown in a high arc: it only matters where and when it comes down, so islands give no cover. */
export interface ShellConfig {
  damage: number;
  /** Seconds in the air: the whole warning the target gets. */
  flightSec: number;
  /** Everything afloat inside this circle is hit. */
  radius: number;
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

export type IslandLook = 'grass' | 'sand' | 'rock';
/** What an island does. 'plain' is cover only. */
export type IslandKind = 'plain' | 'fort' | 'port' | 'volcano';

export interface IslandConfig {
  id: string;
  /** Collider: rounded rectangle in world units, given by the corner it has before it is turned. */
  x: number;
  y: number;
  width: number;
  height: number;
  cornerRadius: number;
  look: IslandLook;
  /** Radians about its centre; collider and model turn together. Default 0. */
  rotation?: number;
  /** Default 'plain'. */
  kind?: IslandKind;
  /** Ports only: the middle of the harbour water, where a ship is repaired. */
  harbour?: { x: number; y: number };
}

/** Things afloat when the match starts. */
export interface PropConfig {
  kind: 'barrel' | 'chest';
  x: number;
  y: number;
}

export const ENEMY_KINDS = ['chaser', 'shooter', 'sloop', 'mortar', 'galleon'] as const;
export type EnemyKind = (typeof ENEMY_KINDS)[number];
/** Enemies of the ordinary waves; the galleon comes once, announced. */
export type WaveKind = Exclude<EnemyKind, 'galleon'>;

export const UPGRADE_IDS = ['twinBow', 'hotShot', 'fastReload', 'fullBattery', 'hull', 'sails', 'ram', 'trailBarrel', 'magnet', 'carpenter'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];
/** What a card can be: an upgrade, or one of the two fillers offered once the upgrades run out. */
export type ChoiceId = UpgradeId | 'patchUp' | 'bounty';

export const PICKUP_KINDS = ['coin', 'repair', 'rapid', 'shield', 'magnet', 'chest'] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];
/** Crates that enemies drop. */
export type CrateKind = Exclude<PickupKind, 'coin' | 'chest'>;

export const OBJECTIVE_IDS = ['sink', 'broadside', 'level', 'fort', 'chest', 'barrel', 'combo', 'ram', 'untouched', 'boss'] as const;
export type ObjectiveId = (typeof OBJECTIVE_IDS)[number];

/** Per level of an upgrade; index 0 is "not taken". */
type PerLevel = readonly [number, number, number, number];

/** A ship that sails round its target and fires from the side that faces it. */
export interface BroadsiderConfig {
  weapon: BroadsideConfig;
  /** Fires inside this distance, with line of sight and the target abeam. */
  attackRange: number;
  /** Radius of the circle it sails around the target. */
  orbitRange: number;
  /** Max angle (radians) between its beam and the target to open fire. */
  aimTolerance: number;
  /** Seconds of visible aiming before every broadside. */
  windup: number;
}

export interface GameplayConfig {
  sessionTimeSec: number;
  arena: { width: number; height: number; margin: number; islands: IslandConfig[]; props?: PropConfig[] };
  player: ShipHullConfig & {
    spawn: { x: number; y: number; heading: number };
    front: WeaponConfig;
    broadside: BroadsideConfig;
    /** The one extra action: a burst of speed that also rams. */
    dash: {
      /** Speed during the burst, as a multiple of the top speed. */
      speedFactor: number;
      duration: number;
      cooldown: number;
      /** Share of the rudder left while the burst lasts. */
      turnFactor: number;
      /** Damage to every hull the bow meets during one burst (once per ship). */
      ramDamage: number;
      /** Units/s² that take the extra speed off afterwards. */
      brake: number;
    };
    /** Coins closer than this drift to the ship. */
    pickupRadius: number;
    /** Light help for thumbs: a shot leaves turned towards a target that is nearly in line. */
    aimAssist: { bowCone: number; bowNudge: number; sideCone: number; sideNudge: number };
  };
  chaser: ShipHullConfig & {
    collisionDamage: number;
    /** The ram: a straight, fast run with little rudder, then a breather. A run that ends on a shore ends the chaser. */
    charge: {
      /** Starts inside this distance, with a clear way to the player. */
      range: number;
      speedFactor: number;
      turnFactor: number;
      duration: number;
      /** Seconds of slow sailing after a run that missed. */
      rest: number;
      restSpeedFactor: number;
      /** A chaser that blows up on a shore or another hull hurts enemy ships this close, this much. */
      blastRadius: number;
      blastDamage: number;
    };
  };
  shooter: ShipHullConfig & {
    weapon: WeaponConfig;
    /** Starts firing inside this distance (with line of sight and bow roughly on target). */
    attackRange: number;
    /** Tries to hold this distance from the player. */
    preferredRange: number;
    /** Max bow-to-target angle (radians) to open fire. */
    aimTolerance: number;
  };
  sloop: ShipHullConfig & BroadsiderConfig;
  mortar: ShipHullConfig & {
    shell: ShellConfig;
    cooldown: number;
    /** Too close to be hit: sailing in is the answer to a mortar. */
    minRange: number;
    maxRange: number;
    preferredRange: number;
    /** Share of the target's run during the flight that the gunner allows for (0 aims at where it is). */
    lead: number;
  };
  galleon: ShipHullConfig &
    BroadsiderConfig & {
      shell: ShellConfig;
      /** Shells per volley, spread around the target. */
      volley: number;
      volleySpread: number;
      volleyCooldown: number;
      volleyRange: number;
    };
  /** An ordinary enemy made tougher; it is announced and always leaves a crate. */
  elite: { hp: number; radius: number; damage: number; score: number; coins: number };
  fort: {
    maxHp: number;
    weapon: WeaponConfig;
    range: number;
    windup: number;
  };
  port: {
    /** Radius of the harbour water around IslandConfig.harbour. */
    radius: number;
    repairPerSec: number;
    /** Hull points one port can give in a match. */
    stock: number;
    /** Repairs only run below this share of the top speed: stopping is the price. */
    maxSpeedRatio: number;
  };
  volcano: {
    /** Seconds between eruptions, and before the first one. */
    period: number;
    first: number;
    warningSec: number;
    bombs: number;
    /** Of those, at most this many are thrown at ships in range. */
    aimed: number;
    range: number;
    shell: ShellConfig;
  };
  barrel: {
    radius: number;
    blastRadius: number;
    damage: number;
    /** Less than to enemies, and only from the first barrel of a chain: a barrel is a tool, not a trap for the player. */
    playerDamage: number;
    /** Seconds before a barrel caught in a blast goes off too. */
    chainDelay: number;
    /** A barrel dropped by the player is harmless to hulls for this long, and sinks after trailLife. */
    armDelay: number;
    trailLife: number;
    maxTrail: number;
  };
  pickups: {
    /** Seconds afloat. Chests of the map never sink. */
    coinTtl: number;
    crateTtl: number;
    chestTtl: number;
    /** Units per second of a coin drawn to the ship. */
    pullSpeed: number;
    /** Chance of a crate from an enemy sunk by the player. */
    crateChance: number;
    crateWeights: Record<CrateKind, number>;
    /** The repair crate is this much likelier below half health. */
    repairBias: number;
    repair: number;
    rapid: { duration: number; cooldownFactor: number };
    shield: { duration: number; absorb: number };
    magnet: { duration: number; radius: number };
    /** More coins than this afloat are poured together, oldest first. */
    maxAfloat: number;
  };
  xp: {
    /** Coins for level n+1: base + perLevel × n. */
    base: number;
    perLevel: number;
    values: Record<EnemyKind, number>;
    /** Hull points mended with every level: the crew cheers and patches. */
    healOnLevel: number;
    /** Steps during which a card cannot be confirmed yet, so a held cannon key never picks one. */
    choiceLockSteps: number;
  };
  upgrades: {
    maxLevel: number;
    twinBow: { shots: PerLevel; damage: PerLevel; spacing: number; fan: number };
    hotShot: { dps: PerLevel; seconds: number };
    fastReload: { cooldown: PerLevel };
    fullBattery: { extra: PerLevel };
    hull: { maxHp: PerLevel; heal: number };
    sails: { speed: PerLevel; turn: PerLevel };
    ram: { cooldown: PerLevel; damage: PerLevel };
    trailBarrel: { barrels: PerLevel; blast: PerLevel };
    magnet: { radius: PerLevel };
    carpenter: { perSec: PerLevel; quietSec: number };
    patchUp: { heal: number };
    bounty: { score: number };
  };
  score: {
    values: Record<EnemyKind, number>;
    fort: number;
    chest: number;
    objective: number;
    combo: {
      /** Seconds to the next sinking before the chain breaks: perInterval × spawn interval, inside [min, max]. */
      min: number;
      max: number;
      perInterval: number;
      /** Sinkings per step of the multiplier, and its ceiling. */
      perStep: number;
      maxMultiplier: number;
    };
  };
  spawn: {
    intervalSec: number;
    /** Weighted distribution of enemy types, by seconds played. */
    tiers: Array<{ fromSec: number; weights: Partial<Record<WaveKind, number>> }>;
    /** The first spawns follow this order so both basic types appear early in every match. */
    openingSequence: WaveKind[];
    minDistanceFromPlayer: number;
    /** Where enemies appear when the sea is large enough: beyond the corner of every allowed view. */
    ring: { min: number; max: number };
    maxAlive: number;
    /** First spawn happens after this delay (seconds). */
    initialDelay: number;
    /** An enemy left this far behind for leashSec sails away; another one takes its place. */
    leash: number;
    leashSec: number;
  };
  /** Rhythm on top of the spawn interval: how many ships each beat brings. A beat is one spawn interval. */
  director: {
    /** Ships per beat, repeated. 0 is the breather after a peak. */
    cycle: number[];
    /** From this second on the beats follow lateCycle: the same pattern with more and larger peaks. */
    escalateSec: number;
    lateCycle: number[];
    /** From this second on, the first ship of a peak is an elite. */
    eliteFromSec: number;
    eliteWarningSec: number;
    /** The galleon arrives at this share of the session. */
    bossAt: number;
    bossWarningSec: number;
    /** Seconds between two ships of the same beat. */
    stagger: number;
    /** Repair crates sent near a hull below mercyRatio: at most this many, and mercyEverySec apart. */
    mercy: number;
    mercyRatio: number;
    mercyEverySec: number;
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

/** The generated sea (see worldgen.ts). The same for every screen: only the framing differs. */
export const WORLD_GEN = {
  /** Nine screens of sea: 2880² = 9 × 1280 × 720. Square, so upright and lying screens get the same deal. */
  size: 2880,
  margin: 8,
  /** No shore this close to the start, and none beside the first run north. */
  homeRadius: 300,
  laneLength: 420,
  /** Water between two shores, and between a shore and the limit: two hulls pass each other. */
  channel: 132,
  edge: 120,
  /** One island at most per cell of this size, in this share of the cells. */
  cell: 480,
  fill: 0.66,
  /** Distance from the start, in units. The near port is the one a beginner finds. */
  port: { near: [560, 760], far: [820, 1040] },
  fort: [980, 1240],
  volcano: [920, 1200],
  barrels: { clusters: 7, perCluster: [2, 4], apart: 34, fromStart: 340, shore: 64, betweenClusters: 380 },
  chests: { count: 3, fromStart: 820, shore: 80, apart: 700 },
  /** Ordinary islands: how often each shape comes, and its sizes (width, height, corner as a share of the short side). */
  shapes: [
    { look: 'rock', weight: 0.3, width: [72, 118], height: [72, 118], corner: 0.5 },
    { look: 'sand', weight: 0.28, width: [140, 190], height: [110, 150], corner: 0.36 },
    { look: 'grass', weight: 0.26, width: [210, 300], height: [170, 240], corner: 0.28 },
    { look: 'sand', weight: 0.08, width: [330, 440], height: [120, 160], corner: 0.42 },
    { look: 'grass', weight: 0.08, width: [330, 440], height: [130, 170], corner: 0.4 },
  ],
  /** The islands that do something are sculpted for it. */
  landmarks: {
    fort: { look: 'sand', width: [190, 230], height: [170, 200], corner: 0.32 },
    port: { look: 'grass', width: [250, 300], height: [200, 240], corner: 0.27 },
    volcano: { look: 'rock', width: [250, 290], height: [250, 290], corner: 0.5 },
  },
  /** Water between a port's beach and the middle of its harbour. */
  harbourOffshore: 78,
} as const;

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
    dash: { speedFactor: 2.2, duration: 0.5, cooldown: 5, turnFactor: 0.5, ramDamage: 45, brake: 420 },
    pickupRadius: 90,
    aimAssist: { bowCone: 0.2, bowNudge: 0.1, sideCone: 0.3, sideNudge: 0.12 },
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
    charge: { range: 190, speedFactor: 1.3, turnFactor: 0.5, duration: 1.4, rest: 1.3, restSpeedFactor: 0.45, blastRadius: 70, blastDamage: 30 },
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
  sloop: {
    maxHp: 50,
    maxSpeed: 132,
    acceleration: 120,
    drag: 80,
    turnRate: 2.1,
    turnAtRest: 0.5,
    radius: 20,
    weapon: { damage: 7, projectileSpeed: 380, projectileLifetime: 0.8, cooldown: 2.8, count: 2, spacing: 16 },
    attackRange: 280,
    orbitRange: 210,
    aimTolerance: 0.3,
    windup: 0.5,
  },
  mortar: {
    maxHp: 55,
    maxSpeed: 80,
    acceleration: 70,
    drag: 70,
    turnRate: 1.5,
    turnAtRest: 0.5,
    radius: 22,
    shell: { damage: 15, flightSec: 1.5, radius: 64 },
    cooldown: 4.6,
    minRange: 190,
    maxRange: 560,
    preferredRange: 430,
    lead: 0.6,
  },
  galleon: {
    maxHp: 380,
    maxSpeed: 78,
    acceleration: 60,
    drag: 60,
    turnRate: 1.2,
    turnAtRest: 0.5,
    radius: 34,
    weapon: { damage: 7, projectileSpeed: 360, projectileLifetime: 1.0, cooldown: 3.4, count: 4, spacing: 15 },
    attackRange: 340,
    orbitRange: 250,
    aimTolerance: 0.3,
    windup: 0.8,
    shell: { damage: 15, flightSec: 1.6, radius: 60 },
    volley: 3,
    volleySpread: 110,
    volleyCooldown: 8,
    volleyRange: 620,
  },
  elite: { hp: 2, radius: 1.18, damage: 1.25, score: 3, coins: 6 },
  fort: {
    maxHp: 160,
    weapon: { damage: 12, projectileSpeed: 320, projectileLifetime: 1.5, cooldown: 2.8 },
    range: 440,
    windup: 0.8,
  },
  port: { radius: 130, repairPerSec: 10, stock: 60, maxSpeedRatio: 0.5 },
  volcano: { period: 16, first: 9, warningSec: 1.5, bombs: 5, aimed: 2, range: 520, shell: { damage: 16, flightSec: 1.8, radius: 70 } },
  barrel: { radius: 14, blastRadius: 90, damage: 40, playerDamage: 15, chainDelay: 0.15, armDelay: 0.5, trailLife: 12, maxTrail: 6 },
  pickups: {
    coinTtl: 14,
    crateTtl: 18,
    chestTtl: 40,
    pullSpeed: 300,
    crateChance: 0.12,
    crateWeights: { repair: 3, rapid: 3, shield: 2, magnet: 2 },
    repairBias: 3,
    repair: 25,
    rapid: { duration: 8, cooldownFactor: 0.5 },
    shield: { duration: 12, absorb: 40 },
    magnet: { duration: 6, radius: 900 },
    maxAfloat: 60,
  },
  xp: {
    base: 4,
    perLevel: 3,
    values: { chaser: 2, shooter: 3, sloop: 3, mortar: 4, galleon: 20 },
    healOnLevel: 10,
    choiceLockSteps: 24,
  },
  upgrades: {
    maxLevel: 3,
    twinBow: { shots: [1, 2, 3, 3], damage: [1, 0.7, 0.6, 0.75], spacing: 12, fan: 0.07 },
    hotShot: { dps: [0, 4, 7, 10], seconds: 3 },
    fastReload: { cooldown: [1, 0.88, 0.77, 0.68] },
    fullBattery: { extra: [0, 1, 2, 3] },
    hull: { maxHp: [0, 25, 50, 75], heal: 25 },
    sails: { speed: [1, 1.08, 1.16, 1.24], turn: [1, 1.08, 1.16, 1.24] },
    ram: { cooldown: [1, 0.82, 0.67, 0.55], damage: [0, 20, 40, 60] },
    trailBarrel: { barrels: [0, 1, 2, 3], blast: [1, 1, 1, 1.2] },
    magnet: { radius: [1, 1.6, 2.3, 3.2] },
    carpenter: { perSec: [0, 0.5, 1, 1.5], quietSec: 4 },
    patchUp: { heal: 30 },
    bounty: { score: 50 },
  },
  score: {
    values: { chaser: 10, shooter: 15, sloop: 20, mortar: 20, galleon: 150 },
    fort: 60,
    chest: 25,
    objective: 100,
    combo: { min: 4, max: 9, perInterval: 1.5, perStep: 2, maxMultiplier: 5 },
  },
  spawn: {
    tiers: [
      { fromSec: 0, weights: { chaser: 0.55, shooter: 0.45 } },
      { fromSec: 20, weights: { chaser: 0.4, shooter: 0.35, sloop: 0.25 } },
      { fromSec: 50, weights: { chaser: 0.32, shooter: 0.28, sloop: 0.22, mortar: 0.18 } },
    ],
    openingSequence: ['chaser', 'shooter'],
    minDistanceFromPlayer: 380,
    ring: { min: 860, max: 1020 },
    maxAlive: 8,
    initialDelay: 1.5,
    leash: 1500,
    leashSec: 6,
  },
  director: {
    cycle: [1, 1, 1, 1, 1, 2, 0, 1],
    escalateSec: 90,
    lateCycle: [1, 2, 1, 1, 2, 2, 0, 1],
    eliteFromSec: 70,
    eliteWarningSec: 2,
    bossAt: 0.6,
    bossWarningSec: 4,
    stagger: 0.5,
    mercy: 3,
    mercyRatio: 0.35,
    mercyEverySec: 18,
  },
  wreckLifetime: 1.6,
  lowHealthRatio: 0.3,
  timeWarningSec: 10,
};

/**
 * Freezes a full config for one match from the player's options (the "snapshot"). `arena` is the sea of
 * that match: planWorld(seed) for a real one, planArena(view) for the small one behind the menu.
 */
export function createMatchConfig(settings: GameSettings, overrides: { playerMaxHp?: number; arena?: ArenaPlan } = {}): GameplayConfig {
  const base = structuredClone(DEFAULT_GAMEPLAY);
  if (overrides.playerMaxHp) base.player.maxHp = overrides.playerMaxHp;
  if (overrides.arena) {
    const { width, height, margin, islands, playerSpawn, props } = overrides.arena;
    base.arena = { width, height, margin, islands: structuredClone(islands), ...(props ? { props: structuredClone(props) } : {}) };
    base.player.spawn = { ...playerSpawn };
  }
  return Object.freeze({
    ...base,
    sessionTimeSec: settings.sessionTimeSec,
    spawn: { ...base.spawn, intervalSec: settings.spawnIntervalSec },
  }) as GameplayConfig;
}

/**
 * No honest match can score more than this. Loose on purpose: it only has to stop absurd records.
 * Every beat brings at most cycle max + 1 ships, each worth at most an elite of the dearest kind at the top multiplier.
 */
export function scoreCeiling(settings: GameSettings, config: BaseGameplayConfig = DEFAULT_GAMEPLAY): number {
  const { score, director, elite, upgrades } = config;
  const beats = Math.ceil(settings.sessionTimeSec / settings.spawnIntervalSec) + 1;
  const perBeat = Math.max(...director.cycle, ...director.lateCycle);
  const dearest = Math.max(score.values.chaser, score.values.shooter, score.values.sloop, score.values.mortar) * elite.score;
  const top = score.combo.maxMultiplier;
  const fleet = beats * perBeat * dearest * top;
  const once = (score.values.galleon + 4 * score.fort) * top + OBJECTIVE_IDS.length * score.objective;
  // Chests and filler cards: one per sinking would already be far more than any sea gives.
  const extras = beats * perBeat * Math.max(score.chest, upgrades.bounty.score);
  return fleet + once + extras;
}
