import type { GameplayConfig, ShipHullConfig } from '../config/gameplay';
import { clampToArena, circleOverlapsIslands, resolveCircleVsIslands, roundedRectSdf, segmentHitsCircle, segmentHitsIsland } from './collision';
import { angleTo, approach, clamp, dist2, wrapAngle } from './math';
import { hasClearCourse, nextWaypoint } from './navigation';
import { createRng } from './random';
import type { EnemyKind, GameEvent, InputState, Projectile, Ship, ShipKind, WeaponSlot, World } from './types';

/** The simulation advances in fixed steps; results are identical on 60/120/144 Hz displays. */
export const STEP_SEC = 1 / 60;
export const STEP_MS = 1000 / 60;

/**
 * Seconds a shooter must hold its aim before every shot, the first one included. The last
 * SHOOTER_WINDUP_SEC of `cooldowns.front` is that aim: it only runs with the player in range and in
 * sight, so "cooldown at or below the windup" is exactly when the warning thread must show.
 */
export const SHOOTER_WINDUP_SEC = 0.6;
/** Loaded, but without a target to aim at: one step above the windup. */
const SHOOTER_LOADED = SHOOTER_WINDUP_SEC + STEP_SEC;

function makeShip(id: number, kind: ShipKind, hull: ShipHullConfig, x: number, y: number, heading: number): Ship {
  return {
    id,
    kind,
    x,
    y,
    prevX: x,
    prevY: y,
    heading,
    prevHeading: heading,
    speed: 0,
    hp: hull.maxHp,
    maxHp: hull.maxHp,
    radius: hull.radius,
    alive: true,
    sinkingFor: -1,
    cooldowns: { front: 0, left: 0, right: 0 },
  };
}

export function createWorld(config: GameplayConfig, seed: number): World {
  const { spawn } = config.player;
  return {
    config,
    seed,
    rng: createRng(seed),
    tick: 0,
    phase: 'running',
    endReason: null,
    score: 0,
    kills: { chaser: 0, shooter: 0 },
    player: makeShip(1, 'player', config.player, spawn.x, spawn.y, spawn.heading),
    enemies: [],
    projectiles: [],
    nextId: 2,
    nextSpawnTick: Math.round(config.spawn.initialDelay / STEP_SEC),
    spawnCount: 0,
    spawnedByKind: { chaser: 0, shooter: 0 },
    warnings: { lowHealth: false, time: false },
    events: [],
  };
}

export const elapsedMs = (world: World) => world.tick * STEP_MS;
export const remainingMs = (world: World) => Math.max(0, world.config.sessionTimeSec * 1000 - elapsedMs(world));

export function drainEvents(world: World): GameEvent[] {
  const events = world.events;
  world.events = [];
  return events;
}

const hullOf = (world: World, kind: ShipKind): ShipHullConfig =>
  kind === 'player' ? world.config.player : kind === 'chaser' ? world.config.chaser : world.config.shooter;

/* ------------------------------------------------------------------ movement */

function steer(ship: Ship, hull: ShipHullConfig, turn: number, thrust: number, dt: number) {
  const targetSpeed = hull.maxSpeed * thrust;
  const rate = targetSpeed > ship.speed ? hull.acceleration : hull.drag;
  ship.speed = approach(ship.speed, targetSpeed, rate * dt);
  const way = ship.speed / hull.maxSpeed;
  ship.heading = wrapAngle(ship.heading + turn * hull.turnRate * (hull.turnAtRest + (1 - hull.turnAtRest) * way) * dt);
}

function integrate(world: World, ship: Ship, dt: number) {
  const { arena } = world.config;
  const fromX = ship.x;
  const fromY = ship.y;
  const aheadX = Math.cos(ship.heading);
  const aheadY = Math.sin(ship.heading);
  const run = ship.speed * dt;
  ship.x += aheadX * run;
  ship.y += aheadY * run;
  // Pushing out along the island normal keeps the tangential motion: the ship slides along the shore.
  const hitIsland = resolveCircleVsIslands(ship, ship.radius, arena.islands);
  const hitEdge = clampToArena(ship, ship.radius, arena.width, arena.height, arena.margin);
  if (!hitIsland && !hitEdge) return;
  // Share of the course left after the contact: 0 when running aground, close to 1 when sailing along the shore.
  // Only the player gets that relief; enemies always brake hard, so islands stay useful as cover.
  const headway = ship.kind === 'player' && run > 0 ? ((ship.x - fromX) * aheadX + (ship.y - fromY) * aheadY) / run : 0;
  ship.speed *= 1 - 0.08 * Math.sqrt(clamp(1 - headway, 0, 1));
}

/**
 * Turn command in [-1, 1] that steers `ship` towards `desired`, avoiding islands and arena edges ahead.
 * `caution` (0 to 1) scales the avoidance: a ram must not shy away from the shore its target hugs.
 */
function steerTowards(world: World, ship: Ship, desired: number, caution = 1): number {
  const { arena } = world.config;
  const look = ship.radius + 70;
  const probeX = ship.x + Math.cos(ship.heading) * look;
  const probeY = ship.y + Math.sin(ship.heading) * look;
  let ax = Math.cos(desired);
  let ay = Math.sin(desired);
  for (const island of arena.islands) {
    const { d, nx, ny } = roundedRectSdf(probeX, probeY, island);
    if (d < ship.radius + 24) {
      const weight = 2.2 * caution * (1 - Math.max(0, d) / (ship.radius + 24));
      ax += nx * weight;
      ay += ny * weight;
    }
  }
  const edge = ship.radius + 40;
  const push = 1.5 * caution;
  if (probeX < edge) ax += push;
  if (probeX > arena.width - edge) ax -= push;
  if (probeY < edge) ay += push;
  if (probeY > arena.height - edge) ay -= push;
  const diff = wrapAngle(Math.atan2(ay, ax) - ship.heading);
  return Math.max(-1, Math.min(1, diff * 3));
}

/* ------------------------------------------------------------------ weapons */

function spawnProjectile(world: World, owner: Projectile['owner'], weapon: Projectile['weapon'], x: number, y: number, angle: number, speed: number, lifetime: number, damage: number) {
  world.projectiles.push({
    id: world.nextId++,
    owner,
    weapon,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    ttl: lifetime,
    alive: true,
  });
}

function firePlayerWeapons(world: World, input: InputState) {
  const p = world.player;
  const { front, broadside } = world.config.player;
  if (input.fireFront && p.cooldowns.front <= 0) {
    p.cooldowns.front = front.cooldown;
    const x = p.x + Math.cos(p.heading) * (p.radius + 6);
    const y = p.y + Math.sin(p.heading) * (p.radius + 6);
    spawnProjectile(world, 'player', 'front', x, y, p.heading, front.projectileSpeed, front.projectileLifetime, front.damage);
    world.events.push({ type: 'fired', shipId: p.id, kind: 'player', weapon: 'front', x, y, angle: p.heading });
  }
  const sides: Array<[WeaponSlot, boolean, number]> = [
    ['left', input.fireLeft, -Math.PI / 2],
    ['right', input.fireRight, Math.PI / 2],
  ];
  for (const [slot, pressed, offset] of sides) {
    if (!pressed || p.cooldowns[slot] > 0) continue;
    p.cooldowns[slot] = broadside.cooldown;
    const angle = p.heading + offset;
    const sideX = Math.cos(angle) * (p.radius * 0.7);
    const sideY = Math.sin(angle) * (p.radius * 0.7);
    const alongX = Math.cos(p.heading);
    const alongY = Math.sin(p.heading);
    const half = (broadside.count - 1) / 2;
    for (let i = 0; i < broadside.count; i++) {
      const k = (i - half) * broadside.spacing;
      // Parallel shots: same direction, offset along the hull.
      spawnProjectile(world, 'player', slot, p.x + sideX + alongX * k, p.y + sideY + alongY * k, angle, broadside.projectileSpeed, broadside.projectileLifetime, broadside.damage);
    }
    world.events.push({ type: 'fired', shipId: p.id, kind: 'player', weapon: slot, x: p.x + sideX, y: p.y + sideY, angle });
  }
}

/* ------------------------------------------------------------------ enemies */

/** An enemy that moves less than this (units) for the time below, without a shot, is stuck. */
const HEADWAY = 40;
/** A chaser this close (units) with a clear way ignores shores and edges; the avoidance fades in up to twice as far. */
const RAM_RUN = 90;
const STUCK_TICKS = { chaser: 240, shooter: 360 } as const;
/** Moving, but still nothing to show for it: some courses swing back and forth beside an island. */
const LOST_TICKS = 900;

/** Local steering can come to rest behind an island. Returns true while the ship must sail around it instead. */
function updateDetour(world: World, ship: Ship): boolean {
  const progress = (ship.progress ??= { x: ship.x, y: ship.y, tick: world.tick, since: world.tick, detour: false });
  if (world.tick - progress.since >= LOST_TICKS) progress.detour = true;
  if (dist2(ship.x, ship.y, progress.x, progress.y) >= HEADWAY ** 2) {
    progress.x = ship.x;
    progress.y = ship.y;
    progress.tick = world.tick;
  } else if (world.tick - progress.tick >= STUCK_TICKS[ship.kind as EnemyKind]) {
    progress.detour = true;
  }
  const { islands } = world.config.arena;
  if (progress.detour && ship.kind === 'chaser' && hasClearCourse(ship.x, ship.y, world.player.x, world.player.y, islands)) {
    ship.progress = undefined;
    return false;
  }
  return progress.detour;
}

function updateEnemy(world: World, ship: Ship, dt: number) {
  const player = world.player;
  const target = angleTo(ship.x, ship.y, player.x, player.y);
  const detour = updateDetour(world, ship);
  const waypoint = detour ? nextWaypoint(world.config.arena, ship, player) : player;
  const course = angleTo(ship.x, ship.y, waypoint.x, waypoint.y);
  if (ship.kind === 'chaser') {
    // Without this, a player hugging the edge is never rammed: the chaser turns away and circles forever.
    const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
    const onFinalRun = hasClearCourse(ship.x, ship.y, player.x, player.y, world.config.arena.islands);
    const caution = onFinalRun ? clamp(distance / RAM_RUN - 1, 0, 1) : 1;
    steer(ship, world.config.chaser, steerTowards(world, ship, course, caution), 1, dt);
    return;
  }
  const cfg = world.config.shooter;
  const { islands } = world.config.arena;
  const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
  const inSight = segmentHitsIsland(ship.x, ship.y, player.x, player.y, islands) === null;
  const holding = distance > cfg.preferredRange * 0.7 ? 0.25 : 0;
  if (detour && inSight && distance <= cfg.preferredRange) {
    // Came to rest beside a shore: point the bow at the player, the avoidance would hold it off target.
    steer(ship, cfg, clamp(wrapAngle(target - ship.heading) * 3, -1, 1), holding, dt);
  } else {
    // An island in the way of the shot: keep sailing around it, however close the player is.
    steer(ship, cfg, steerTowards(world, ship, course), detour || distance > cfg.preferredRange ? 1 : holding, dt);
  }

  const x = ship.x + Math.cos(ship.heading) * (ship.radius + 6);
  const y = ship.y + Math.sin(ship.heading) * (ship.radius + 6);
  const reloaded = ship.cooldowns.front - dt;
  const canAim = inSight && distance <= cfg.attackRange && player.alive && segmentHitsIsland(x, y, player.x, player.y, islands) === null;
  ship.cooldowns.front = canAim ? Math.max(0, reloaded) : Math.max(SHOOTER_LOADED, reloaded);
  const aimed = Math.abs(wrapAngle(target - ship.heading)) <= cfg.aimTolerance;
  if (ship.cooldowns.front > 0 || !aimed) return;
  ship.cooldowns.front = cfg.weapon.cooldown;
  ship.progress = undefined;
  spawnProjectile(world, 'enemy', 'enemy', x, y, ship.heading, cfg.weapon.projectileSpeed, cfg.weapon.projectileLifetime, cfg.weapon.damage);
  world.events.push({ type: 'fired', shipId: ship.id, kind: 'shooter', weapon: 'enemy', x, y, angle: ship.heading, range: distance });
}

function pickSpawnKind(world: World): EnemyKind {
  const { openingSequence, weights } = world.config.spawn;
  const scripted = openingSequence[world.spawnCount];
  if (scripted) return scripted;
  return world.rng() * (weights.chaser + weights.shooter) < weights.chaser ? 'chaser' : 'shooter';
}

/** Picks a free water position far enough from the player. Returns null when none fits this step. */
function findSpawnPoint(world: World, radius: number): { x: number; y: number } | null {
  const { arena, spawn } = world.config;
  const min2 = spawn.minDistanceFromPlayer ** 2;
  const pad = radius + 24;
  for (let attempt = 0; attempt < 40; attempt++) {
    // Bias towards the arena rim so enemies sail in from the open sea.
    const edge = Math.floor(world.rng() * 4);
    const t = world.rng();
    const inset = pad + world.rng() * 80;
    const x = edge === 0 ? inset : edge === 1 ? arena.width - inset : pad + t * (arena.width - pad * 2);
    const y = edge === 2 ? inset : edge === 3 ? arena.height - inset : pad + t * (arena.height - pad * 2);
    if (dist2(x, y, world.player.x, world.player.y) < min2) continue;
    if (circleOverlapsIslands(x, y, pad, arena.islands)) continue;
    if (world.enemies.some((e) => e.sinkingFor < 0 && dist2(x, y, e.x, e.y) < (e.radius + radius + 30) ** 2)) continue;
    return { x, y };
  }
  return null;
}

function updateSpawner(world: World) {
  const interval = Math.round(world.config.spawn.intervalSec / STEP_SEC);
  const alive = world.enemies.filter((e) => e.alive).length;
  if (alive >= world.config.spawn.maxAlive) {
    // Full sea: the wait starts again, so sinking a ship always buys one whole interval.
    world.nextSpawnTick = world.tick + interval;
    return;
  }
  if (world.tick < world.nextSpawnTick) return;
  const kind = pickSpawnKind(world);
  const hull = hullOf(world, kind);
  const point = findSpawnPoint(world, hull.radius);
  if (!point) return; // try again next step
  const heading = angleTo(point.x, point.y, world.player.x, world.player.y);
  const ship = makeShip(world.nextId++, kind, hull, point.x, point.y, heading);
  if (kind === 'shooter') ship.cooldowns.front = SHOOTER_LOADED;
  world.enemies.push(ship);
  world.spawnCount += 1;
  world.spawnedByKind[kind] += 1;
  world.nextSpawnTick = world.tick + interval;
  world.events.push({ type: 'spawned', shipId: ship.id, kind, x: ship.x, y: ship.y });
}

/* ------------------------------------------------------------------ damage */

function damagePlayer(world: World, amount: number, x: number, y: number) {
  const p = world.player;
  if (!p.alive) return;
  p.hp = Math.max(0, p.hp - amount);
  world.events.push({ type: 'shipHit', shipId: p.id, kind: 'player', x, y, damage: amount, hp: p.hp });
  if (!world.warnings.lowHealth && p.hp > 0 && p.hp <= p.maxHp * world.config.lowHealthRatio) {
    world.warnings.lowHealth = true;
    world.events.push({ type: 'lowHealth' });
  }
  if (p.hp > 0) return;
  p.alive = false;
  p.sinkingFor = 0;
  world.events.push({ type: 'destroyed', shipId: p.id, kind: 'player', x: p.x, y: p.y, byPlayer: false });
}

function destroyEnemy(world: World, ship: Ship, byPlayer: boolean) {
  if (!ship.alive) return;
  ship.alive = false;
  ship.sinkingFor = 0;
  ship.speed *= 0.3;
  const kind = ship.kind as EnemyKind;
  world.events.push({ type: 'destroyed', shipId: ship.id, kind, x: ship.x, y: ship.y, byPlayer });
  if (byPlayer) {
    world.score += 1;
    world.kills[kind] += 1;
    world.events.push({ type: 'scored', score: world.score });
  }
}

function damageEnemy(world: World, ship: Ship, amount: number, x: number, y: number) {
  if (!ship.alive) return;
  ship.hp = Math.max(0, ship.hp - amount);
  world.events.push({ type: 'shipHit', shipId: ship.id, kind: ship.kind, x, y, damage: amount, hp: ship.hp });
  if (ship.hp <= 0) destroyEnemy(world, ship, true);
}

function updateProjectiles(world: World, dt: number) {
  const { arena } = world.config;
  for (const shot of world.projectiles) {
    if (!shot.alive) continue;
    shot.prevX = shot.x;
    shot.prevY = shot.y;
    const nx = shot.x + shot.vx * dt;
    const ny = shot.y + shot.vy * dt;

    // Earliest contact along the swept segment wins: ship, island, or nothing.
    let bestT = Infinity;
    let target: Ship | null = null;
    const candidates = shot.owner === 'player' ? world.enemies : [world.player];
    for (const ship of candidates) {
      if (!ship.alive) continue;
      const t = segmentHitsCircle(shot.x, shot.y, nx, ny, ship.x, ship.y, ship.radius);
      if (t !== null && t < bestT) {
        bestT = t;
        target = ship;
      }
    }
    const islandT = segmentHitsIsland(shot.x, shot.y, nx, ny, arena.islands);
    if (islandT !== null && islandT < bestT) {
      bestT = islandT;
      target = null;
    }

    if (bestT !== Infinity) {
      const hx = shot.x + (nx - shot.x) * bestT;
      const hy = shot.y + (ny - shot.y) * bestT;
      shot.x = hx;
      shot.y = hy;
      shot.alive = false; // damage is applied exactly once, then the projectile is removed
      if (target) {
        if (target.kind === 'player') damagePlayer(world, shot.damage, hx, hy);
        else damageEnemy(world, target, shot.damage, hx, hy);
      } else {
        world.events.push({ type: 'islandImpact', x: hx, y: hy });
      }
      continue;
    }

    shot.x = nx;
    shot.y = ny;
    shot.ttl -= dt;
    if (shot.ttl <= 0) {
      shot.alive = false;
      world.events.push({ type: 'splash', x: shot.x, y: shot.y });
    } else if (shot.x < 0 || shot.y < 0 || shot.x > arena.width || shot.y > arena.height) {
      shot.alive = false; // left the arena
    }
  }
  world.projectiles = world.projectiles.filter((s) => s.alive);
}

function resolveShipContacts(world: World) {
  const p = world.player;
  const live = world.enemies.filter((e) => e.alive);
  for (const enemy of live) {
    const minDist = enemy.radius + p.radius;
    const d2 = dist2(enemy.x, enemy.y, p.x, p.y);
    if (d2 >= minDist * minDist || !p.alive) continue;
    if (enemy.kind === 'chaser') {
      // Self-destruct: damages the player, never scores.
      const damage = world.config.chaser.collisionDamage;
      world.events.push({ type: 'chaserRammed', shipId: enemy.id, x: enemy.x, y: enemy.y, damage });
      destroyEnemy(world, enemy, false);
      damagePlayer(world, damage, enemy.x, enemy.y);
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
      if (d2 < minDist * minDist) separate(a, b, Math.sqrt(d2), minDist, 0.5);
    }
  }
}

/** Pushes `a` (and `b` by the remaining share) apart so they no longer overlap. */
function separate(a: Ship, b: Ship, d: number, minDist: number, shareA: number) {
  const overlap = minDist - d;
  const nx = d > 0 ? (a.x - b.x) / d : 1;
  const ny = d > 0 ? (a.y - b.y) / d : 0;
  a.x += nx * overlap * shareA;
  a.y += ny * overlap * shareA;
  b.x -= nx * overlap * (1 - shareA);
  b.y -= ny * overlap * (1 - shareA);
}

/* ------------------------------------------------------------------ step */

/** Moves the player: helm order (direction stick) or tank steering, where a held turn key wins. */
function steerPlayer(world: World, input: InputState, dt: number) {
  const p = world.player;
  const hull = world.config.player;
  const order = input.steer ?? null;
  let turn = (input.turnRight ? 1 : 0) - (input.turnLeft ? 1 : 0);
  if (order && !input.turnLeft && !input.turnRight) {
    // Turns the short way round, easing off at the end so the bow settles instead of shaking.
    turn = clamp(wrapAngle(order.heading - p.heading) * 8, -1, 1);
  }
  steer(p, hull, turn, input.forward ? 1 : clamp(order?.thrust ?? 0, 0, 1), dt);
}

/**
 * Advances sinking ships only. The rules stop when a match ends, but the last wrecks (the player's
 * own ship among them) still have to go under: call this once per step after the end.
 */
export function stepWrecks(world: World, dt = STEP_SEC): void {
  for (const ship of [world.player, ...world.enemies]) {
    if (ship.alive) continue;
    ship.prevX = ship.x;
    ship.prevY = ship.y;
    ship.prevHeading = ship.heading;
    ship.sinkingFor += dt;
    ship.speed = approach(ship.speed, 0, 60 * dt);
    ship.x += Math.cos(ship.heading) * ship.speed * dt;
    ship.y += Math.sin(ship.heading) * ship.speed * dt;
  }
  world.enemies = world.enemies.filter((e) => e.alive || e.sinkingFor < world.config.wreckLifetime);
}

/** Advances the world by exactly one fixed step. Pure TypeScript: no DOM, no renderer. */
export function stepWorld(world: World, input: InputState): void {
  if (world.phase !== 'running') return;
  const dt = STEP_SEC;
  const p = world.player;

  for (const ship of [p, ...world.enemies]) {
    if (!ship.alive) continue; // wrecks: see stepWrecks
    ship.prevX = ship.x;
    ship.prevY = ship.y;
    ship.prevHeading = ship.heading;
  }

  // Player
  p.cooldowns.front = Math.max(0, p.cooldowns.front - dt);
  p.cooldowns.left = Math.max(0, p.cooldowns.left - dt);
  p.cooldowns.right = Math.max(0, p.cooldowns.right - dt);
  steerPlayer(world, input, dt);
  integrate(world, p, dt);
  firePlayerWeapons(world, input);

  // Enemies
  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    updateEnemy(world, enemy, dt);
    integrate(world, enemy, dt);
  }
  stepWrecks(world, dt);

  resolveShipContacts(world);
  updateProjectiles(world, dt);
  updateSpawner(world);

  world.tick += 1;

  if (!world.warnings.time && remainingMs(world) <= world.config.timeWarningSec * 1000) {
    world.warnings.time = true;
    world.events.push({ type: 'timeWarning' });
  }
  if (!p.alive) endMatch(world, 'destroyed');
  else if (remainingMs(world) <= 0) endMatch(world, 'time_up');
}

function endMatch(world: World, reason: 'destroyed' | 'time_up') {
  world.phase = 'ended';
  world.endReason = reason;
  // Ships that are still afloat stop here. Their last step must not stay open, or every later frame
  // would draw them somewhere else between its two ends.
  for (const ship of [world.player, ...world.enemies]) {
    if (!ship.alive) continue;
    ship.prevX = ship.x;
    ship.prevY = ship.y;
    ship.prevHeading = ship.heading;
  }
  // Everything in flight stops: no more movement, damage, spawns or score.
  world.projectiles = [];
  world.events.push({ type: 'ended', reason });
}
