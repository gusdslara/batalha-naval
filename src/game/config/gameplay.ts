import type { ArenaPlan } from './arena';
import type { IslandKind } from './islandKinds';
import type { PirateKind } from '../simulation/crew/types';
import type { GameSettings } from './settings';

/**
 * Every gameplay number lives here. Systems read this object; balancing never requires code changes.
 * Units: world units (1 unit = 1 px of the classic 1280×720 arena), seconds, radians.
 */

/** Bumped whenever scores stop being comparable with older matches. 1: one point per enemy. 2: points, combo, powers. 3: fewer and heavier ships, islands with heights that shots pass over or break. */
export const RULES_VERSION = 3;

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
  /** Circle that shots and other hulls meet. */
  radius: number;
  /** From the middle to both ends: the part that must stay off the beach. Without them the hull is its circle. */
  bow?: number;
  stern?: number;
}

export interface IslandConfig {
  id: string;
  /** The box it was drawn in, by the corner that box has before it is turned. Its outline is somewhere inside. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** What it is (see islandKinds.ts). Default 'mesa': a bare table of rock that fills its box. */
  kind?: IslandKind;
  /** Together with kind and size, all there is to know about its shape and what stands on it. */
  seed?: number;
  /** Radians about its centre; outline, heights and picture turn together. Default 0. */
  rotation?: number;
  /** Only for a mesa: how round its corners are. */
  cornerRadius?: number;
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

/** Everything about pirates on foot. Lengths are the units of the sea: a pirate is about ten of them tall. */
export interface CrewConfig {
  /** Mates besides the captain. */
  mates: {
    count: number;
    /** Seconds the wheel must be free before the mate takes it, and seconds a mate keeps off a post a player took from it. */
    helmAfter: number;
    shySec: number;
    /** Seconds a mate stays at a post with nothing left to do there, and between two strolls. */
    lingerSec: number;
    idleSec: readonly [number, number];
    /** Enemies inside this distance are the crew's business. */
    alarm: number;
    /** A mate at the wheel sails this share of full sail, round the enemy at this distance. */
    thrust: number;
    orbit: number;
  };
  radius: number;
  /** Units per second on a floor, and in the water. */
  walk: number;
  run: number;
  swim: number;
  /** Units/s² towards the wanted speed: on a floor, in the air, in the water. */
  accel: number;
  airAccel: number;
  swimAccel: number;
  /** Radians per second the body turns towards where it goes. */
  turn: number;
  /** Speed upwards at the start of a jump, and what pulls it down again. */
  jump: number;
  gravity: number;
  /** The highest step taken on board without a jump. */
  stepDeck: number;
  /** Feet above this share of the rail's height clear it. */
  vault: number;
  /** Water shallower than this is waded through. */
  wade: number;
  /** Landing faster than this knocks a pirate flat for thudSec. */
  hardFall: number;
  thudSec: number;
  /** How near a wheel, a gun or a ladder must be for the context button. */
  reach: number;
  climbSec: number;
  soakedSec: number;
  /** A swimmer farther than this from the ship for rescueSec is fished out, and is back on deck respawnSec later. */
  rescueFar: number;
  rescueSec: number;
  respawnSec: number;
  /** Speed upwards of somebody who comes back out of the barrel. */
  popUp: number;
  /** The small guns on the rail. `slew`: radians per second they can be swung. */
  swivel: WeaponConfig & { slew: number };
  /** How each of the cast moves, as shares of the numbers above. */
  kinds: Record<PirateKind, { pace: number; jump: number }>;
  /** How fast the rudder of the player's ship goes from amidships to hard over, per second. */
  rudderRate: number;
  /** Going ashore: the plank, the canoe and the chests of the islands. */
  shore: {
    /** Off until the planks, the canoe and the chests have their puppets and their pictures: the rules are there and tested, nobody can reach them yet. */
    enabled: boolean;
    /** How far a plank reaches to find ground, the length of one that finds none, and the pace of a pirate on it. */
    plankReach: number;
    plankBoard: number;
    plankPace: number;
    /** The canoe: top speed, what a pull adds and the water takes per second, how fast its bow turns, the water it needs. */
    boatSpeed: number;
    boatAccel: number;
    boatDrag: number;
    boatTurn: number;
    boatDraft: number;
    /** Farther than this from the ship, an empty canoe is hauled home. */
    boatLost: number;
    strokesPerSec: number;
    /** Seconds to dig a chest out, between two handfuls of sand, and to get it on the back. */
    digSec: number;
    digEvery: number;
    liftSec: number;
    /** Share of pace and jump left under a chest. */
    haulPace: number;
    haulJump: number;
    /** How near the hatch a chest is stowed, and what it pays. */
    hatchReach: number;
    chestScore: number;
    /** Within this of a beach or the canoe, a swimmer is left alone. */
    landNear: number;
  };
  /** Cutlass, pistol and the feet that get out of their way. */
  fight: {
    /** Health of one of ours; it mends by `regen` a second once nothing has hurt it for `regenAfter`. */
    hp: number;
    regen: number;
    regenAfter: number;
    /** How far a cut reaches and how wide (radians to each side); within `assist` the blade turns to the nearest enemy. */
    reach: number;
    arc: number;
    assist: number;
    /** The three cuts of a sequence: how long each takes, when it lands, what it does; and how long the next may wait. */
    swingSec: readonly [number, number, number];
    hitAt: readonly [number, number, number];
    damage: readonly [number, number, number];
    chainSec: number;
    /** Speeds: the step into a cut, what a cut does to whoever it hits, and the third one. */
    lunge: number;
    knock: number;
    finisherKnock: number;
    finisherStun: number;
    /** A blade that is up covers this much to each side; a cut in its first `parrySec` is parried and stuns whoever made it. */
    guardArc: number;
    parrySec: number;
    parryStun: number;
    blockPush: number;
    breakStun: number;
    /** Share of the walking pace behind a raised blade. */
    guardPace: number;
    shoveReach: number;
    shovePush: number;
    shoveStun: number;
    shoveCool: number;
    /** Share of a jump a shove lifts somebody by. */
    shoveHop: number;
    dodgeSec: number;
    dodgeSpeed: number;
    dodgeCool: number;
    /** Everybody who is not ours is this much slower with a blade: time to see it coming. */
    foeSlow: number;
    pistol: { drawSec: number; reloadSec: number; range: number; cone: number; damage: number; recoil: number; knock: number };
    /** Whoever stands by a buried chest: how many, their health, from how far they come and how far they follow, what one is worth, and how they fight. */
    guards: { perChest: number; hp: number; alert: number; leash: number; score: number; pause: readonly [number, number]; guardShare: number };
    /** Mates fight whoever of the other side comes this near on their own deck. */
    mates: { alert: number };
  };
  /** Grapnels, lines and what happens on the other deck. */
  board: {
    /** From how far a captain can throw the grapnels (between the middles of the hulls). */
    reach: number;
    /** A chaser that reaches us on a voyage throws its own lines instead of blowing itself up: not before `calmSec` of the voyage, nor within `againSec` of the last boarding. */
    enemyBoards: boolean;
    calmSec: number;
    againSec: number;
    /** Where on our deck the lines are made fast (x of the plan), the water left between the hulls, and how fast she is hauled in and turned. */
    ropes: readonly number[];
    gap: number;
    pull: number;
    swing: number;
    /** How hard the lines brake our own ship. */
    brake: number;
    ropePace: number;
    /** A swing: seconds out, how high the rope lifts off the deck, and the height of a masthead. */
    swingSec: number;
    swingLift: number;
    mastHigh: number;
    /** Her crew: how many, their health, after how long one of them comes over, and how many at a time. */
    boarders: number;
    boarderHp: number;
    boardAfter: number;
    boardParty: number;
    plunderScore: number;
  };
  /** Holes and water. */
  hull: {
    /** Damage that opens one more hole, and how many can be open at once. */
    holeEvery: number;
    maxHoles: number;
    /** Places on the main deck where the planks give way, in the order they go. */
    slots: ReadonlyArray<readonly [number, number]>;
    /** Share of the hull one open hole lets in per second. */
    leak: number;
    /** At a full hull: share of the top speed and of the turn rate that is lost. */
    drag: number;
    turnDrag: number;
    /** Share of the walking pace lost on a flooded deck. */
    wade: number;
    /** Seconds of hammering for one patch, of filling a bucket, and of the swing that empties it. */
    patchSec: number;
    scoopSec: number;
    throwSec: number;
    hammerEvery: number;
    /** Share of the hull one bucket holds, the least water worth scooping, and from which level it stands on deck everywhere. */
    bucket: number;
    minScoop: number;
    awash: number;
    /** Where the bucket goes down into the hold. */
    hatch: readonly [number, number];
    /** How near the rail a bucket goes overboard; thrown anywhere else, this share runs back into the hold. */
    railReach: number;
    spill: number;
    /** How far the water flies at somebody, and how long a mate hurries after it. */
    soakReach: number;
    pepSec: number;
    /** Mates start bailing above this level, and the ship's carpenter (the 'hand') goes for a hole that has been open this long. */
    bailFrom: number;
    mateAfter: number;
  };
}

export interface GameplayConfig {
  /**
   * 'battle': the quick battle, where the player is the ship and the clock runs out.
   * 'adventure': a voyage with a crew on deck and no clock; it ends when the ship is lost or the captain retires.
   */
  mode: 'battle' | 'adventure';
  crew: CrewConfig;
  /** Voyages only: seconds until the first galleon, and from one to the next. */
  voyage: { bossFirstSec: number; bossEverySec: number };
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
    /** Most ships afloat at once, by seconds played (the galleon comes on top). A full sea sends the next one an interval after a sinking. */
    afloat: Array<{ fromSec: number; ships: number }>;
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
  land: {
    /** Coins hidden in a hut, a boulder or a tree. */
    coins: number;
    /** Damage of a bomb or a barrel to what stands on the land beside it. */
    blast: number;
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
  /** Fourteen screens of sea, square, so upright and lying screens get the same deal. */
  size: 3600,
  margin: 8,
  /** No shore this close to the start, and none beside the first run north. */
  homeRadius: 250,
  laneLength: 420,
  /** Water between two shores, and between a shore and the limit: two hulls pass each other. */
  channel: 150,
  edge: 130,
  /** Distance of the middle of an island from the start, in units. The near port is the one a beginner finds. */
  port: { near: [640, 860], far: [1050, 1400] },
  fort: [1080, 1480],
  volcano: [1080, 1450],
  /** The islands that do something come first; then one each of these, in a shuffled order, until the sea is full. */
  scenic: ['crescent', 'atoll', 'twins', 'cliffs', 'jungle', 'skull', 'wreck', 'ruins', 'arches'],
  /** How many of them a sea gets, and how many sandbanks fill the gaps. */
  scenicCount: 7,
  cays: 3,
  /** One of the scenic islands lies this close to the start, so the first minute has something to look at. */
  firstSight: [560, 760],
  barrels: { clusters: 7, perCluster: [2, 4], apart: 34, fromStart: 340, shore: 64, betweenClusters: 420 },
  chests: { count: 3, fromStart: 820, shore: 80, apart: 700 },
  /** Water between a port's beach and the middle of its harbour. */
  harbourOffshore: 78,
} as const;

/** Everything except the two player-controlled options. */
export type BaseGameplayConfig = Omit<GameplayConfig, 'sessionTimeSec' | 'spawn'> & { spawn: Omit<GameplayConfig['spawn'], 'intervalSec'> };

export const DEFAULT_GAMEPLAY: BaseGameplayConfig = {
  mode: 'battle',
  crew: {
    mates: { count: 3, helmAfter: 2.5, shySec: 6, lingerSec: 4, idleSec: [2.5, 7], alarm: 760, thrust: 0.55, orbit: 230 },
    radius: 2.4,
    walk: 12.5,
    run: 25,
    swim: 11,
    accel: 190,
    airAccel: 55,
    swimAccel: 40,
    turn: 11,
    jump: 41,
    gravity: 118,
    stepDeck: 4.5,
    vault: 0.62,
    wade: 3.6,
    hardFall: 58,
    thudSec: 0.55,
    reach: 7.5,
    climbSec: 1.3,
    soakedSec: 6,
    rescueFar: 330,
    rescueSec: 3,
    respawnSec: 3,
    popUp: 30,
    swivel: { damage: 14, projectileSpeed: 540, projectileLifetime: 0.8, cooldown: 2.4, slew: 2.6 },
    kinds: {
      captain: { pace: 1, jump: 1 },
      brute: { pace: 0.82, jump: 0.8 },
      beanpole: { pace: 1.08, jump: 1.05 },
      oldsalt: { pace: 0.74, jump: 0.72 },
      cook: { pace: 0.9, jump: 0.85 },
      gunner: { pace: 0.95, jump: 0.95 },
      kid: { pace: 1.15, jump: 1.18 },
      skeleton: { pace: 1, jump: 1.1 },
    },
    rudderRate: 3.4,
    shore: {
      enabled: true,
      plankReach: 64,
      plankBoard: 20,
      plankPace: 15,
      boatSpeed: 36,
      boatAccel: 85,
      boatDrag: 16,
      boatTurn: 2.3,
      boatDraft: 1.4,
      boatLost: 900,
      strokesPerSec: 0.95,
      digSec: 1.8,
      digEvery: 0.3,
      liftSec: 0.6,
      haulPace: 0.62,
      haulJump: 0.7,
      hatchReach: 9,
      chestScore: 400,
      landNear: 160,
    },
    fight: {
      hp: 100,
      regen: 7,
      regenAfter: 4,
      reach: 8.5,
      arc: 1.15,
      assist: 1.7,
      swingSec: [0.34, 0.34, 0.52],
      hitAt: [0.13, 0.13, 0.25],
      damage: [16, 16, 30],
      chainSec: 0.45,
      lunge: 20,
      knock: 34,
      finisherKnock: 62,
      finisherStun: 0.7,
      guardArc: 1.35,
      parrySec: 0.24,
      parryStun: 1.2,
      blockPush: 18,
      breakStun: 0.6,
      guardPace: 0.45,
      shoveReach: 7.5,
      shovePush: 82,
      shoveStun: 0.9,
      shoveCool: 0.9,
      shoveHop: 0.5,
      dodgeSec: 0.26,
      dodgeSpeed: 62,
      dodgeCool: 0.8,
      foeSlow: 2.3,
      pistol: { drawSec: 0.38, reloadSec: 4.2, range: 150, cone: 0.2, damage: 60, recoil: 38, knock: 55 },
      guards: { perChest: 2, hp: 70, alert: 75, leash: 120, score: 60, pause: [0.7, 1.5], guardShare: 0.28 },
      mates: { alert: 45 },
    },
    board: {
      reach: 130, enemyBoards: true, calmSec: 45, againSec: 60,
      ropes: [-12, 22], gap: 8, pull: 30, swing: 0.8, brake: 2.5, ropePace: 13,
      swingSec: 1.5, swingLift: 13, mastHigh: 80,
      boarders: 2, boarderHp: 80, boardAfter: 5, boardParty: 1, plunderScore: 250,
    },
    hull: {
      holeEvery: 22,
      maxHoles: 5,
      slots: [[-10, 8], [6, -8], [18, 7], [-2, -8], [24, -6], [12, 8], [-14, -7], [0, 7]],
      leak: 0.011,
      drag: 0.5,
      turnDrag: 0.35,
      wade: 0.3,
      patchSec: 2.4,
      scoopSec: 0.6,
      throwSec: 0.5,
      hammerEvery: 0.4,
      bucket: 0.035,
      minScoop: 0.03,
      awash: 0.3,
      hatch: [8, 0],
      railReach: 6,
      spill: 0.7,
      soakReach: 10,
      pepSec: 8,
      bailFrom: 0.15,
      mateAfter: 6,
    },
  },
  voyage: { bossFirstSec: 300, bossEverySec: 420 },
  arena: {
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    margin: 8,
    islands: [
      { id: 'north-west', kind: 'cliffs', seed: 10, x: 150, y: 96, width: 236, height: 208 },
      { id: 'south-east', kind: 'crescent', seed: 10, x: 868, y: 418, width: 236, height: 208 },
      { id: 'east-cay', kind: 'cay', seed: 8, x: 980, y: 118, width: 150, height: 128 },
      { id: 'south-west-cay', kind: 'cay', seed: 14, x: 210, y: 500, width: 150, height: 128 },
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
    bow: 56,
    stern: 48,
    spawn: { x: 640, y: 380, heading: -Math.PI / 2 },
    front: { damage: 20, projectileSpeed: 560, projectileLifetime: 0.85, cooldown: 0.45 },
    broadside: { damage: 15, projectileSpeed: 480, projectileLifetime: 0.65, cooldown: 1.4, count: 3, spacing: 16 },
    dash: { speedFactor: 2.2, duration: 0.5, cooldown: 5, turnFactor: 0.5, ramDamage: 60, brake: 420 },
    pickupRadius: 90,
    aimAssist: { bowCone: 0.2, bowNudge: 0.1, sideCone: 0.3, sideNudge: 0.12 },
  },
  chaser: {
    maxHp: 60,
    maxSpeed: 118,
    acceleration: 110,
    drag: 80,
    turnRate: 2.0,
    turnAtRest: 0.5,
    radius: 20,
    bow: 56,
    stern: 48,
    collisionDamage: 28,
    charge: { range: 190, speedFactor: 1.3, turnFactor: 0.5, duration: 1.4, rest: 1.3, restSpeedFactor: 0.45, blastRadius: 70, blastDamage: 30 },
  },
  shooter: {
    maxHp: 100,
    maxSpeed: 92,
    acceleration: 80,
    drag: 70,
    turnRate: 1.7,
    turnAtRest: 0.5,
    radius: 22,
    bow: 56,
    stern: 48,
    weapon: { damage: 14, projectileSpeed: 360, projectileLifetime: 1.1, cooldown: 2.1 },
    attackRange: 360,
    preferredRange: 250,
    aimTolerance: 0.3,
  },
  sloop: {
    maxHp: 80,
    maxSpeed: 132,
    acceleration: 120,
    drag: 80,
    turnRate: 2.1,
    turnAtRest: 0.5,
    radius: 20,
    bow: 46,
    stern: 40,
    weapon: { damage: 9, projectileSpeed: 380, projectileLifetime: 0.8, cooldown: 2.6, count: 3, spacing: 16 },
    attackRange: 280,
    orbitRange: 210,
    aimTolerance: 0.3,
    windup: 0.5,
  },
  mortar: {
    maxHp: 90,
    maxSpeed: 80,
    acceleration: 70,
    drag: 70,
    turnRate: 1.5,
    turnAtRest: 0.5,
    radius: 22,
    bow: 46,
    stern: 44,
    shell: { damage: 20, flightSec: 1.5, radius: 64 },
    cooldown: 4.6,
    minRange: 190,
    maxRange: 560,
    preferredRange: 430,
    lead: 0.6,
  },
  galleon: {
    maxHp: 540,
    maxSpeed: 78,
    acceleration: 60,
    drag: 60,
    turnRate: 1.2,
    turnAtRest: 0.5,
    radius: 34,
    bow: 80,
    stern: 74,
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
  elite: { hp: 1.8, radius: 1.18, damage: 1.25, score: 3, coins: 10 },
  fort: {
    maxHp: 160,
    weapon: { damage: 12, projectileSpeed: 320, projectileLifetime: 1.5, cooldown: 2.8 },
    range: 440,
    windup: 0.8,
  },
  port: { radius: 130, repairPerSec: 10, stock: 60, maxSpeedRatio: 0.5 },
  volcano: { period: 16, first: 9, warningSec: 1.5, bombs: 5, aimed: 2, range: 520, shell: { damage: 16, flightSec: 1.8, radius: 70 } },
  barrel: { radius: 14, blastRadius: 90, damage: 60, playerDamage: 15, chainDelay: 0.15, armDelay: 0.5, trailLife: 12, maxTrail: 6 },
  pickups: {
    coinTtl: 14,
    crateTtl: 18,
    chestTtl: 40,
    pullSpeed: 300,
    crateChance: 0.2,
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
    values: { chaser: 3, shooter: 5, sloop: 5, mortar: 6, galleon: 22 },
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
    values: { chaser: 15, shooter: 25, sloop: 35, mortar: 35, galleon: 220 },
    fort: 100,
    chest: 40,
    objective: 100,
    combo: { min: 10, max: 18, perInterval: 3, perStep: 1, maxMultiplier: 5 },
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
    afloat: [
      { fromSec: 0, ships: 2 },
      { fromSec: 25, ships: 3 },
      { fromSec: 75, ships: 4 },
    ],
    initialDelay: 1.5,
    leash: 1500,
    leashSec: 6,
  },
  director: {
    cycle: [1, 0, 1, 0, 1, 2, 0, 0],
    escalateSec: 90,
    lateCycle: [1, 0, 1, 2, 0, 1, 2, 0],
    eliteFromSec: 40,
    eliteWarningSec: 2,
    bossAt: 0.6,
    bossWarningSec: 4,
    stagger: 0.5,
    mercy: 3,
    mercyRatio: 0.35,
    mercyEverySec: 18,
  },
  land: { coins: 4, blast: 45 },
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

/** What a voyage changes: no clock, fewer ships and more time between them, so there is room to walk the deck. */
export const VOYAGE = {
  /** Only scales the orders of the day; a voyage has no clock. */
  nominalSec: 600,
  spawnIntervalSec: 9,
  initialDelay: 14,
  afloat: [
    { fromSec: 0, ships: 1 },
    { fromSec: 90, ships: 2 },
    { fromSec: 300, ships: 3 },
  ],
} as const;

/** The frozen config of a voyage (see createMatchConfig for a quick battle). */
export function createVoyageConfig(overrides: { playerMaxHp?: number; arena?: ArenaPlan; mates?: number } = {}): GameplayConfig {
  const base = createMatchConfig({ sessionTimeSec: VOYAGE.nominalSec, spawnIntervalSec: VOYAGE.spawnIntervalSec }, overrides);
  return Object.freeze({
    ...base,
    mode: 'adventure',
    crew: overrides.mates === undefined ? base.crew : { ...base.crew, mates: { ...base.crew.mates, count: overrides.mates } },
    spawn: { ...base.spawn, initialDelay: VOYAGE.initialDelay, afloat: VOYAGE.afloat.map((step) => ({ ...step })) },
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
