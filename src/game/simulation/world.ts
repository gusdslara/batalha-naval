import { PICKUP_KINDS, type GameplayConfig } from '../config/gameplay';
import { stepsIn, STEP_MS, STEP_SEC } from './clock';
import { strikeLand } from './breakage';
import { segmentHitsCircle } from './collision';
import { blast, damageEnemy, damagePlayer, destroyEnemy, spawnProjectile } from './combat';
import { abandon, boardsInstead, createCrew, stepCrewBodies, stepCrewMinds, weighed } from './crew';
import { updateDirector } from './director';
import { updateEnemy } from './enemies';
import { approach, clamp, dist2, wrapAngle, angleTo } from './math';
import { spawnPickup, updateEffects, updatePickups } from './pickups';
import { buildOf, healPlayer, noUpgrades, openChoiceIfOwed, stepChoice, xpForLevel } from './progress';
import { createRng } from './random';
import { advanceObjective, pickObjectives, updateCombo } from './scoring';
import { isOpenWater } from './navigation';
import { integrate, makeShip, separate, steer } from './ships';
import { createSites, makeBarrel, updateBarrels, updateShells, updateSites } from './sites';
import { createLand, shotMeetsLand } from './terrain';
import { EMPTY_INPUT } from './types';
import type { DamageCause, EndCause, EnemyKind, GameEvent, InputState, Ship, WeaponSlot, World } from './types';

export { STEP_MS, STEP_SEC } from './clock';
export { SHOOTER_WINDUP_SEC } from './enemies';

/** A charging chaser that loses more than this share of a step's run to a shore has crashed, not brushed past. */
const CRASH_IMPACT = 0.3;
/** Seconds between two bites of a fire on board. */
const BURN_TICK_SEC = 0.5;
/** Longest row of muzzles along a hull: more balls in a broadside stand closer together. */
const BATTERY_LENGTH = 56;

const noKills = (): Record<EnemyKind, number> => ({ chaser: 0, shooter: 0, sloop: 0, mortar: 0, galleon: 0 });

export function createWorld(config: GameplayConfig, seed: number): World {
  const { spawn } = config.player;
  const rng = createRng(seed);
  const upgrades = noUpgrades();
  const build = buildOf(config, upgrades);
  const world: World = {
    config,
    seed,
    rng,
    tick: 0,
    phase: 'running',
    endReason: null,
    score: 0,
    kills: noKills(),
    player: makeShip(1, 'player', config.player, spawn.x, spawn.y, spawn.heading),
    enemies: [],
    projectiles: [],
    shells: [],
    barrels: [],
    pickups: [],
    sites: createSites(config),
    crew: null,
    land: createLand(config.arena),
    nextId: 2,
    nextSpawnTick: stepsIn(config.spawn.initialDelay),
    spawnCount: 0,
    spawnedByKind: noKills(),
    director: { beat: 0, phase: 'build', pending: [], boss: 'waiting', bossTick: stepsIn(config.voyage.bossFirstSec), mercyLeft: config.director.mercy, mercyTick: 0 },
    ability: { cooldown: 0, left: 0, rammed: [], barrelsLeft: 0, barrelIn: 0 },
    effects: { rapid: 0, shield: 0, shieldHp: 0, magnet: 0 },
    progress: { level: 0, xp: 0, toNext: xpForLevel(config, 0), owed: [] },
    choice: null,
    upgrades,
    build,
    combo: { count: 0, multiplier: 1, left: 0 },
    objectives: pickObjectives(config, rng),
    tally: {
      elites: 0,
      forts: 0,
      broken: 0,
      plunder: 0,
      chests: 0,
      coins: 0,
      bestCombo: 0,
      bestMultiplier: 1,
      damageTaken: 0,
      healed: 0,
      dashes: 0,
      sunkBy: {},
      pickups: Object.fromEntries(PICKUP_KINDS.map((kind) => [kind, 0])) as World['tally']['pickups'],
      cards: [],
      objectives: 0,
      boss: false,
      firstCardSec: -1,
    },
    lastHurtTick: 0,
    regenCarry: 0,
    rudder: 0,
    warnings: { lowHealth: false, time: false },
    events: [],
  };
  for (const prop of config.arena.props ?? []) {
    if (prop.kind === 'barrel') world.barrels.push(makeBarrel(world, prop.x, prop.y, false));
    else spawnPickup(world, 'chest', prop.x, prop.y).ttl = Infinity; // the chests of the map wait for ever
  }
  if (config.mode === 'adventure') world.crew = createCrew(world);
  world.events = []; // the things of the map were not "spawned": they have always been there
  // The chart of this sea is drawn now, while the match loads, and not in the middle of the first chase.
  isOpenWater(config.arena, spawn.x, spawn.y);
  return world;
}

export const elapsedMs = (world: World) => world.tick * STEP_MS;
/** Infinity on a voyage: it has no clock. */
export const remainingMs = (world: World) => (world.config.mode === 'adventure' ? Infinity : Math.max(0, world.config.sessionTimeSec * 1000 - elapsedMs(world)));

export function drainEvents(world: World): GameEvent[] {
  const events = world.events;
  world.events = [];
  return events;
}

/* ------------------------------------------------------------------ the player's ship */

/**
 * With the thumbs' help on, a shot leaves turned a little towards the enemy that is nearest to its
 * line. It never turns the ship and never reaches further than `nudge`: a miss by a hull's width stays a miss.
 */
function assisted(world: World, x: number, y: number, angle: number, cone: number, nudge: number, range: number): number {
  let best = 0;
  let bestOff = cone;
  for (const ship of world.enemies) {
    if (!ship.alive || dist2(x, y, ship.x, ship.y) > range * range) continue;
    const off = wrapAngle(angleTo(x, y, ship.x, ship.y) - angle);
    if (Math.abs(off) < bestOff) {
      bestOff = Math.abs(off);
      best = off;
    }
  }
  return angle + clamp(best, -nudge, nudge);
}

function firePlayerWeapons(world: World, input: InputState) {
  const p = world.player;
  const { build } = world;
  const { front, broadside, aimAssist } = world.config.player;
  const { twinBow } = world.config.upgrades;
  const alongX = Math.cos(p.heading);
  const alongY = Math.sin(p.heading);
  if (input.fireFront && p.cooldowns.front <= 0) {
    p.cooldowns.front = build.frontCooldown;
    const x = p.x + alongX * (p.radius + 6);
    const y = p.y + alongY * (p.radius + 6);
    const range = front.projectileSpeed * front.projectileLifetime;
    const aim = input.assist ? assisted(world, x, y, p.heading, aimAssist.bowCone, aimAssist.bowNudge, range) : p.heading;
    const half = (build.frontShots - 1) / 2;
    for (let i = 0; i < build.frontShots; i++) {
      // Two balls fly side by side; the third opens a narrow fan.
      const k = i - half;
      const fan = build.frontShots > 2 ? k * twinBow.fan : 0;
      const off = build.frontShots === 2 ? k * twinBow.spacing : 0;
      spawnProjectile(world, 'player', 'front', p.id, x - alongY * off, y + alongX * off, aim + fan, front.projectileSpeed, front.projectileLifetime, build.frontDamage, build.burnDps);
    }
    world.events.push({ type: 'fired', shipId: p.id, kind: 'player', weapon: 'front', x, y, angle: aim });
  }
  // Called twice a step for ever: no list of sides is built for it.
  const fireSide = (slot: WeaponSlot, pressed: boolean, offset: number) => {
    if (!pressed || p.cooldowns[slot] > 0) return;
    p.cooldowns[slot] = build.sideCooldown;
    const beam = p.heading + offset;
    const sideX = Math.cos(beam) * (p.radius * 0.7);
    const sideY = Math.sin(beam) * (p.radius * 0.7);
    const range = broadside.projectileSpeed * broadside.projectileLifetime;
    const angle = input.assist ? assisted(world, p.x + sideX, p.y + sideY, beam, aimAssist.sideCone, aimAssist.sideNudge, range) : beam;
    const spacing = Math.min(broadside.spacing, BATTERY_LENGTH / Math.max(1, build.sideShots - 1));
    const half = (build.sideShots - 1) / 2;
    for (let i = 0; i < build.sideShots; i++) {
      const k = (i - half) * spacing;
      // Parallel shots: same direction, offset along the hull.
      spawnProjectile(world, 'player', slot, p.id, p.x + sideX + alongX * k, p.y + sideY + alongY * k, angle, broadside.projectileSpeed, broadside.projectileLifetime, broadside.damage, build.burnDps);
    }
    world.events.push({ type: 'fired', shipId: p.id, kind: 'player', weapon: slot, x: p.x + sideX, y: p.y + sideY, angle });
  };
  fireSide('left', input.fireLeft, -Math.PI / 2);
  fireSide('right', input.fireRight, Math.PI / 2);
}

function dropTrailBarrel(world: World) {
  const p = world.player;
  const { barrel } = world.config;
  const trail = world.barrels.filter((b) => b.trail);
  if (trail.length >= barrel.maxTrail) trail[0]!.ttl = 0; // the oldest makes room
  const back = p.radius + barrel.radius + 8;
  const made = makeBarrel(world, p.x - Math.cos(p.heading) * back, p.y - Math.sin(p.heading) * back, true);
  world.barrels = world.barrels.filter((b) => b.ttl > 0);
  world.barrels.push(made);
  world.events.push({ type: 'barrelDropped', barrelId: made.id, x: made.x, y: made.y });
}

/** The dash: a short burst straight ahead. Held, it goes off again as soon as it is ready, like a cannon. */
function updateDash(world: World, input: InputState, dt: number): boolean {
  const { ability, build } = world;
  const { dash } = world.config.player;
  if (ability.cooldown > 0) {
    ability.cooldown = Math.max(0, ability.cooldown - dt);
    if (ability.cooldown === 0) world.events.push({ type: 'dashReady' });
  }
  if (input.ability && ability.cooldown <= 0 && ability.left <= 0) {
    const p = world.player;
    ability.left = dash.duration;
    ability.cooldown = build.dashCooldown;
    ability.rammed = [];
    ability.barrelsLeft = build.trailBarrels;
    ability.barrelIn = 0;
    world.tally.dashes += 1;
    world.events.push({ type: 'dashed', x: p.x, y: p.y, angle: p.heading });
  }
  if (ability.left <= 0) return false;
  ability.left = Math.max(0, ability.left - dt);
  if (ability.barrelsLeft > 0) {
    ability.barrelIn -= dt;
    if (ability.barrelIn <= 0) {
      // Spread over the burst, so they lie a blast apart and go off one after another.
      ability.barrelIn = dash.duration / build.trailBarrels;
      ability.barrelsLeft -= 1;
      dropTrailBarrel(world);
    }
  }
  return true;
}

/** Moves the player: helm order (direction stick) or tank steering, where a held turn key wins. */
function steerPlayer(world: World, input: InputState, dt: number) {
  const p = world.player;
  // Water in the hold makes her slow and stiff.
  const hull = weighed(world.build.hull, world);
  const { dash } = world.config.player;
  const order = input.steer ?? null;
  let turn = (input.turnRight ? 1 : 0) - (input.turnLeft ? 1 : 0);
  if (order && !input.turnLeft && !input.turnRight) {
    // Turns the short way round, easing off at the end so the bow settles instead of shaking.
    turn = clamp(wrapAngle(order.heading - p.heading) * 8, -1, 1);
  }
  if (world.crew) {
    // A voyage is sailed from her own deck, where a rudder that jumps from side to side would throw the whole picture about.
    const rate = world.config.crew.rudderRate * dt;
    world.rudder += clamp(turn - world.rudder, -rate, rate);
    turn = world.rudder;
  }
  if (updateDash(world, input, dt)) {
    p.speed = hull.maxSpeed * dash.speedFactor;
    steer(p, hull, turn, dash.speedFactor, dt, 1, dash.turnFactor);
    return;
  }
  // What is left of a burst is braked off quickly: the dash is a jump, not a second top speed.
  if (p.speed > hull.maxSpeed) p.speed = Math.max(hull.maxSpeed, p.speed - dash.brake * dt);
  steer(p, hull, turn, input.forward ? 1 : clamp(order?.thrust ?? 0, 0, 1), dt);
}

/** The carpenter mends a hull that has not been hit for a while. */
function regenerate(world: World, dt: number) {
  const { regenPerSec } = world.build;
  const p = world.player;
  if (regenPerSec <= 0 || !p.alive || p.hp >= p.maxHp) return;
  if ((world.tick - world.lastHurtTick) * STEP_SEC < world.config.upgrades.carpenter.quietSec) return;
  world.regenCarry += regenPerSec * dt;
  if (world.regenCarry < 1) return;
  world.regenCarry -= 1;
  healPlayer(world, 1, 'quiet');
}

/* ------------------------------------------------------------------ contacts and shots */

function crash(world: World, chaser: Ship) {
  const { blastRadius, blastDamage } = world.config.chaser.charge;
  world.events.push({ type: 'explosion', x: chaser.x, y: chaser.y, radius: blastRadius, source: 'chaser', byPlayer: true, chain: 0 });
  // Dodged into a shore or another hull: that is the player's doing, and so is what the blast sinks.
  destroyEnemy(world, chaser, true, 'crash');
  blast(world, chaser.x, chaser.y, blastRadius, blastDamage, 0, true, 'crash', 0, chaser.id);
}

function resolveShipContacts(world: World) {
  const p = world.player;
  const dashing = world.ability.left > 0;
  // Sinking a ship here never takes it out of the list (wrecks stay until they are under), so it is safe to walk it.
  const live = world.enemies;
  for (const enemy of live) {
    if (!enemy.alive || !p.alive || enemy.held) continue;
    const minDist = enemy.radius + p.radius;
    const d2 = dist2(enemy.x, enemy.y, p.x, p.y);
    if (d2 >= minDist * minDist) continue;
    if (dashing) {
      // The bow of a dashing ship is a weapon: once per ship and burst, and no chaser goes off on it.
      if (!world.ability.rammed.includes(enemy.id)) {
        world.ability.rammed.push(enemy.id);
        world.events.push({ type: 'rammed', shipId: enemy.id, kind: enemy.kind as EnemyKind, x: enemy.x, y: enemy.y, damage: world.build.ramDamage });
        damageEnemy(world, enemy, world.build.ramDamage, enemy.x, enemy.y, 'ram', true);
      }
      if (enemy.alive) {
        separate(enemy, p, Math.sqrt(d2), minDist, 1);
        if (enemy.kind === 'chaser') enemy.charge = { phase: 'rest', left: world.config.chaser.charge.rest };
      }
    } else if (enemy.kind === 'chaser') {
      if (world.crew && boardsInstead(world, world.crew, enemy)) continue;
      // Self-destruct: damages the player, never scores.
      const damage = Math.round(world.config.chaser.collisionDamage * (enemy.elite ? world.config.elite.damage : 1));
      world.events.push({ type: 'chaserRammed', shipId: enemy.id, x: enemy.x, y: enemy.y, damage });
      destroyEnemy(world, enemy, false, 'collision');
      damagePlayer(world, damage, enemy.x, enemy.y, 'collision');
    } else {
      separate(enemy, p, Math.sqrt(d2), minDist, 1);
    }
  }
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]!;
      const b = live[j]!;
      if (!a.alive || !b.alive) continue;
      const minDist = a.radius + b.radius;
      const d2 = dist2(a.x, a.y, b.x, b.y);
      if (d2 >= minDist * minDist) continue;
      // A chaser on its run that meets another hull instead of the player goes off there.
      const runner = a.charge?.phase === 'run' ? a : b.charge?.phase === 'run' ? b : null;
      if (runner) crash(world, runner);
      else separate(a, b, Math.sqrt(d2), minDist, 0.5);
    }
  }
}

function updateProjectiles(world: World, dt: number) {
  const { arena, barrel } = world.config;
  const { hotShot } = world.config.upgrades;
  let spent = false;
  for (const shot of world.projectiles) {
    if (!shot.alive) continue;
    shot.prevX = shot.x;
    shot.prevY = shot.y;
    const nx = shot.x + shot.vx * dt;
    const ny = shot.y + shot.vy * dt;
    const mine = shot.owner === 'player';

    // Earliest contact along the swept segment wins: ship, barrel, island, or nothing.
    let bestT = Infinity;
    let target: Ship | null = null;
    let keg = -1;
    // Enemy shots hit whatever hull is in their way, their own side included: only the ship that fired is spared.
    for (const ship of world.enemies) {
      if (!ship.alive || ship.id === shot.ownerId) continue;
      const t = segmentHitsCircle(shot.x, shot.y, nx, ny, ship.x, ship.y, ship.radius);
      if (t !== null && t < bestT) {
        bestT = t;
        target = ship;
      }
    }
    if (!mine && world.player.alive) {
      const p = world.player;
      const t = segmentHitsCircle(shot.x, shot.y, nx, ny, p.x, p.y, p.radius);
      if (t !== null && t < bestT) {
        bestT = t;
        target = p;
      }
    }
    for (let i = 0; i < world.barrels.length; i++) {
      const b = world.barrels[i]!;
      if (b.fuse >= 0 || b.ttl <= 0) continue;
      const t = segmentHitsCircle(shot.x, shot.y, nx, ny, b.x, b.y, barrel.radius);
      if (t !== null && t < bestT) {
        bestT = t;
        target = null;
        keg = i;
      }
    }
    // Low land passes under the ball, tall things stop it. A fort fires from its tower, over its own walls.
    let ground = shotMeetsLand(world.land, shot.x, shot.y, nx, ny, shot.from, shot.flown, shot.reach, shot.ownerId < 0 ? -shot.ownerId - 1 : -1);
    if (ground && ground.t < bestT) {
      bestT = ground.t;
      target = null;
      keg = -1;
    } else {
      ground = null;
    }

    if (bestT !== Infinity) {
      const hx = shot.x + (nx - shot.x) * bestT;
      const hy = shot.y + (ny - shot.y) * bestT;
      shot.x = hx;
      shot.y = hy;
      shot.alive = false; // damage is applied exactly once, then the projectile is removed
      spent = true;
      if (target) {
        if (target.kind === 'player') {
          damagePlayer(world, shot.damage, hx, hy, shot.ownerId < 0 ? 'fort' : 'enemy');
        } else {
          const cause: DamageCause = !mine ? (shot.ownerId < 0 ? 'fort' : 'enemy') : shot.weapon === 'front' ? 'cannon' : shot.weapon === 'swivel' ? 'swivel' : 'broadside';
          damageEnemy(world, target, shot.damage, hx, hy, cause, mine);
          if (shot.burn && target.alive) target.burn = { left: hotShot.seconds, dps: Math.max(shot.burn, target.burn?.dps ?? 0), next: target.burn?.next ?? BURN_TICK_SEC };
        }
      } else if (keg >= 0) {
        const hit = world.barrels[keg]!;
        hit.fuse = 0;
        hit.byPlayer = mine || hit.trail;
      } else if (ground) {
        strikeLand(world, ground, hx, hy, shot.damage, Math.atan2(shot.vy, shot.vx), mine);
      }
      continue;
    }

    shot.flown += Math.sqrt((nx - shot.x) ** 2 + (ny - shot.y) ** 2);
    shot.x = nx;
    shot.y = ny;
    shot.ttl -= dt;
    if (shot.ttl <= 0) {
      shot.alive = false;
      spent = true;
      world.events.push({ type: 'splash', x: shot.x, y: shot.y });
    } else if (shot.x < 0 || shot.y < 0 || shot.x > arena.width || shot.y > arena.height) {
      shot.alive = false; // left the arena
      spent = true;
    }
  }
  if (spent) world.projectiles = world.projectiles.filter((s) => s.alive);
}

/** Fires on board bite twice a second: few events, and numbers large enough to read. */
function updateBurns(world: World, dt: number) {
  for (const ship of world.enemies) {
    const burn = ship.burn;
    if (!burn || !ship.alive) continue;
    burn.left -= dt;
    burn.next -= dt;
    if (burn.next <= 0) {
      burn.next += BURN_TICK_SEC;
      damageEnemy(world, ship, Math.round(burn.dps * BURN_TICK_SEC), ship.x, ship.y, 'burn', true);
    }
    if (burn.left <= 0 || !ship.alive) ship.burn = undefined;
  }
}

/* ------------------------------------------------------------------ step */

/** The pose a living ship is drawn from when the next step is only partly done. Wrecks: see stepWrecks. */
function holdPose(ship: Ship) {
  if (!ship.alive) return;
  ship.prevX = ship.x;
  ship.prevY = ship.y;
  ship.prevHeading = ship.heading;
}

/**
 * Advances sinking ships only. The rules stop when a match ends, but the last wrecks (the player's
 * own ship among them) still have to go under: call this once per step after the end.
 */
export function stepWrecks(world: World, dt = STEP_SEC): void {
  let gone = false;
  const sink = (ship: Ship) => {
    if (ship.alive) return;
    ship.prevX = ship.x;
    ship.prevY = ship.y;
    ship.prevHeading = ship.heading;
    ship.sinkingFor += dt;
    ship.speed = approach(ship.speed, 0, (world.crew && ship !== world.player ? 360 : 60) * dt);
    ship.x += Math.cos(ship.heading) * ship.speed * dt;
    ship.y += Math.sin(ship.heading) * ship.speed * dt;
    if (ship.sinkingFor >= world.config.wreckLifetime) gone = true;
  };
  sink(world.player);
  for (const ship of world.enemies) sink(ship);
  if (gone) world.enemies = world.enemies.filter((e) => e.alive || e.sinkingFor < world.config.wreckLifetime);
}

/** One step after the end: wrecks go under, and a crew whose ship is gone ends up in the water. */
export function stepAftermath(world: World, dt = STEP_SEC): void {
  stepWrecks(world, dt);
  if (!world.crew) return;
  stepCrewMinds(world, world.crew, EMPTY_INPUT, dt);
  stepCrewBodies(world, world.crew, dt);
}

/**
 * Advances the world by exactly one fixed step. Pure TypeScript: no DOM, no renderer.
 * While cards are on the table (phase 'choosing') a step only reads `input.choose`: nothing moves and
 * the match clock stands still, so the time a player takes to read never costs play time.
 */
export function stepWorld(world: World, input: InputState): void {
  if (world.phase === 'ended') return;
  if (world.phase === 'choosing') {
    stepChoice(world, input);
    return;
  }
  const dt = STEP_SEC;
  const p = world.player;

  holdPose(p);
  for (const ship of world.enemies) holdPose(ship);
  // On a voyage the ship obeys whoever holds her wheel: this player, a mate, or nobody.
  const helm = world.crew ? stepCrewMinds(world, world.crew, input, dt) : input;

  // Player. Dry powder (the 'rapid' crate) makes the reload run faster, not the shots stronger.
  const reload = world.effects.rapid > 0 ? dt / world.config.pickups.rapid.cooldownFactor : dt;
  p.cooldowns.front = Math.max(0, p.cooldowns.front - reload);
  p.cooldowns.left = Math.max(0, p.cooldowns.left - reload);
  p.cooldowns.right = Math.max(0, p.cooldowns.right - reload);
  steerPlayer(world, helm, dt);
  integrate(world, p, dt);
  firePlayerWeapons(world, helm);

  // Enemies
  for (const enemy of world.enemies) {
    // (One that is grappled to us goes where the lines take her.)
    if (!enemy.alive || enemy.held) continue;
    updateEnemy(world, enemy, dt);
    const impact = integrate(world, enemy, dt);
    if (impact > CRASH_IMPACT && enemy.charge?.phase === 'run') crash(world, enemy);
  }
  stepWrecks(world, dt);

  resolveShipContacts(world);
  if (world.crew && stepCrewBodies(world, world.crew, dt) && p.alive) {
    // The hold is full: she goes down, whatever is left of her planks.
    p.hp = 0;
    p.alive = false;
    p.sinkingFor = 0;
    world.events.push({ type: 'destroyed', shipId: p.id, kind: 'player', x: p.x, y: p.y, byPlayer: false, cause: 'flood', elite: false });
  }
  updateSites(world, dt);
  updateProjectiles(world, dt);
  updateShells(world, dt);
  updateBarrels(world, dt);
  updateBurns(world, dt);
  updatePickups(world, dt);
  updateEffects(world, dt);
  regenerate(world, dt);
  updateCombo(world, dt);
  updateDirector(world, dt);

  world.tick += 1;
  if (world.tick % 60 === 0) advanceObjective(world, 'untouched', Math.floor((world.tick - world.lastHurtTick) * STEP_SEC), true);

  if (!world.warnings.time && remainingMs(world) <= world.config.timeWarningSec * 1000) {
    world.warnings.time = true;
    world.events.push({ type: 'timeWarning' });
  }
  if (!p.alive) endMatch(world, 'destroyed');
  else if (input.retire && world.crew) endMatch(world, 'retired');
  else if (remainingMs(world) <= 0) endMatch(world, 'time_up');
  else openChoiceIfOwed(world);
}

function endMatch(world: World, reason: EndCause) {
  world.phase = 'ended';
  world.endReason = reason;
  // Ships that are still afloat stop here. Their last step must not stay open, or every later frame
  // would draw them somewhere else between its two ends.
  holdPose(world.player);
  for (const ship of world.enemies) holdPose(ship);
  // Everything in flight stops: no more movement, damage, spawns or score.
  world.projectiles = [];
  world.shells = [];
  world.choice = null;
  if (world.crew && reason === 'destroyed') abandon(world, world.crew);
  world.events.push({ type: 'ended', reason });
}
