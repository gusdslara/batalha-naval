import type { BroadsiderConfig, ShellConfig, ShipHullConfig } from '../config/gameplay';
import { inEveryFairView, isOpenSea } from '../config/arena';
import { STEP_SEC } from './clock';
import { spawnProjectile } from './combat';
import { angleTo, clamp, dist2, wrapAngle } from './math';
import { hasClearCourse, nextWaypoint } from './navigation';
import { steer, steerTowards } from './ships';
import { clearShot } from './terrain';
import type { Shell, Ship, World } from './types';

/**
 * Seconds a shooter must hold its aim before every shot, the first one included. The last
 * SHOOTER_WINDUP_SEC of `cooldowns.front` is that aim: it only runs with the player in range and in
 * sight, so "cooldown at or below the windup" is exactly when the warning thread must show.
 */
export const SHOOTER_WINDUP_SEC = 0.6;
/** Loaded, but without a target to aim at: one step above the windup. */
export const loadedAt = (windup: number) => windup + STEP_SEC;

/** An enemy that moves less than this (units) for the time below, without a shot, is stuck. */
const HEADWAY = 40;
/** A chaser this close (units) with a clear way ignores shores and edges; the avoidance fades in up to twice as far. */
const RAM_RUN = 90;
const STUCK_TICKS = 300;
/** Moving, but still nothing to show for it: some courses swing back and forth beside an island. */
const LOST_TICKS = 900;
/** Steps between two looks at the chart. Ships take turns, by id, so the work never comes all at once. */
const REPLAN_TICKS = 12;
/** A chaser only starts its run with the bow this close (radians) to the target. */
const CHARGE_CONE = 0.5;
/** A gun must be this far inside the picture before it may aim, so its warning is seen whole. */
const IN_SIGHT_MARGIN = 20;

/**
 * True when whatever is at (x, y) may aim at the player: in a sea that the camera follows, only from
 * where every screen shows it. Bombs are not held to this: their mark lies where the ship is.
 */
export function inPlayersSight(world: World, x: number, y: number): boolean {
  const { arena } = world.config;
  return !isOpenSea(arena) || inEveryFairView(arena, world.player, x, y, IN_SIGHT_MARGIN);
}

/**
 * Where to steer for: the player when the way is clear, otherwise the next point of the way around
 * the islands. The chart is only read every few steps; in between the ship holds its point.
 */
function courseOf(world: World, ship: Ship): { x: number; y: number; clear: boolean } {
  const player = world.player;
  const known = ship.course;
  if (known && world.tick < known.until) {
    // With a clear way the point is the player itself, wherever it has sailed since.
    if (known.clear) {
      known.x = player.x;
      known.y = player.y;
    }
    return known;
  }
  const { arena } = world.config;
  const clear = hasClearCourse(ship.x, ship.y, player.x, player.y, arena.islands);
  const point = clear ? player : nextWaypoint(arena, ship, player);
  ship.course = { x: point.x, y: point.y, clear, until: world.tick + REPLAN_TICKS + (ship.id % 5) };
  return ship.course;
}

/** True once a ship has made no headway for a while: it then drops the avoidance that holds it off. */
function isStuck(world: World, ship: Ship): boolean {
  const progress = (ship.progress ??= { x: ship.x, y: ship.y, tick: world.tick, since: world.tick, detour: false });
  if (world.tick - progress.since >= LOST_TICKS) progress.detour = true;
  if (dist2(ship.x, ship.y, progress.x, progress.y) >= HEADWAY ** 2) {
    progress.x = ship.x;
    progress.y = ship.y;
    progress.tick = world.tick;
  } else if (world.tick - progress.tick >= STUCK_TICKS) {
    progress.detour = true;
  }
  return progress.detour;
}

/**
 * The reload of a gun that warns before it fires: the last `windup` seconds are the aim and only run
 * while `canAim`. Returns 'aim' on the step the aim starts and 'fire' when the shot is due.
 */
function reload(ship: Ship, slot: 'front' | 'left', windup: number, canAim: boolean, dt: number): 'aim' | 'fire' | null {
  const before = ship.cooldowns[slot];
  const after = before - dt;
  ship.cooldowns[slot] = canAim ? Math.max(0, after) : Math.max(loadedAt(windup), after);
  if (canAim && ship.cooldowns[slot] <= 0) return 'fire';
  return canAim && before > windup && after <= windup ? 'aim' : null;
}

const strength = (world: World, ship: Ship) => (ship.elite ? world.config.elite.damage : 1);

/* ------------------------------------------------------------------ chaser */

/** Water, not land, over the bow for as far as the run goes: a ram may miss, but it does not start against a shore. */
const openAhead = (world: World, ship: Ship, distance: number) =>
  hasClearCourse(ship.x, ship.y, ship.x + Math.cos(ship.heading) * distance * 0.7, ship.y + Math.sin(ship.heading) * distance * 0.7, world.config.arena.islands);

function updateChaser(world: World, ship: Ship, dt: number) {
  const cfg = world.config.chaser;
  const { charge } = cfg;
  const player = world.player;
  const target = angleTo(ship.x, ship.y, player.x, player.y);
  if (ship.charge?.phase === 'run') {
    // Committed: fast, little rudder and no fear of shores. Missing means sailing on, into whatever is there.
    steer(ship, cfg, clamp(wrapAngle(target - ship.heading) * 3, -1, 1), 1, dt, charge.speedFactor, charge.turnFactor);
    ship.charge.left -= dt;
    if (ship.charge.left <= 0) {
      ship.charge = { phase: 'rest', left: charge.rest };
      world.events.push({ type: 'chaserTired', shipId: ship.id, x: ship.x, y: ship.y });
    }
    return;
  }
  const course = courseOf(world, ship);
  const heading = angleTo(ship.x, ship.y, course.x, course.y);
  if (ship.charge) {
    // The breather after a miss: the moment to sink it.
    steer(ship, cfg, steerTowards(world, ship, heading), charge.restSpeedFactor, dt);
    ship.charge.left -= dt;
    if (ship.charge.left <= 0) ship.charge = undefined;
    return;
  }
  const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
  const onFinalRun = distance <= RAM_RUN * 2.5 && hasClearCourse(ship.x, ship.y, player.x, player.y, world.config.arena.islands);
  if (onFinalRun && player.alive && distance <= charge.range && Math.abs(wrapAngle(target - ship.heading)) <= CHARGE_CONE && openAhead(world, ship, distance)) {
    ship.charge = { phase: 'run', left: charge.duration };
    ship.progress = undefined;
    world.events.push({ type: 'chaserCharge', shipId: ship.id, x: ship.x, y: ship.y });
    return;
  }
  // Without this, a player hugging the edge is never rammed: the chaser turns away and circles forever.
  const stuck = isStuck(world, ship);
  const caution = onFinalRun ? clamp(distance / RAM_RUN - 1, 0, 1) : stuck && course.clear ? 0 : 1;
  steer(ship, cfg, steerTowards(world, ship, onFinalRun ? target : heading, caution), 1, dt);
}

/* ------------------------------------------------------------------ shooter */

function updateShooter(world: World, ship: Ship, dt: number) {
  const player = world.player;
  const cfg = world.config.shooter;
  const reach = cfg.weapon.projectileSpeed * cfg.weapon.projectileLifetime;
  const target = angleTo(ship.x, ship.y, player.x, player.y);
  const course = courseOf(world, ship);
  const stuck = isStuck(world, ship);
  const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
  const inSight = distance <= cfg.attackRange * 1.5 && clearShot(world, ship.x, ship.y, player.x, player.y, Math.max(reach, distance));
  const holding = distance > cfg.preferredRange * 0.7 ? 0.25 : 0;
  if (stuck && inSight && distance <= cfg.preferredRange) {
    // Came to rest beside a shore: point the bow at the player, the avoidance would hold it off target.
    steer(ship, cfg, clamp(wrapAngle(target - ship.heading) * 3, -1, 1), holding, dt);
  } else {
    // An island in the way of the shot: keep sailing around it, however close the player is.
    const sailing = !course.clear || !inSight || stuck || distance > cfg.preferredRange;
    steer(ship, cfg, steerTowards(world, ship, angleTo(ship.x, ship.y, course.x, course.y)), sailing ? 1 : holding, dt);
  }

  const x = ship.x + Math.cos(ship.heading) * (ship.radius + 6);
  const y = ship.y + Math.sin(ship.heading) * (ship.radius + 6);
  const canAim = inSight && distance <= cfg.attackRange && player.alive && inPlayersSight(world, x, y) && clearShot(world, x, y, player.x, player.y, reach);
  const due = reload(ship, 'front', SHOOTER_WINDUP_SEC, canAim, dt);
  if (due === 'aim') world.events.push({ type: 'aiming', shipId: ship.id, kind: 'shooter', x, y, angle: ship.heading, sec: SHOOTER_WINDUP_SEC });
  const aimed = Math.abs(wrapAngle(target - ship.heading)) <= cfg.aimTolerance;
  if (due !== 'fire' || !aimed) return;
  ship.cooldowns.front = cfg.weapon.cooldown;
  ship.progress = undefined;
  spawnProjectile(world, 'enemy', 'enemy', ship.id, x, y, ship.heading, cfg.weapon.projectileSpeed, cfg.weapon.projectileLifetime, Math.round(cfg.weapon.damage * strength(world, ship)));
  world.events.push({ type: 'fired', shipId: ship.id, kind: 'shooter', weapon: 'enemy', x, y, angle: ship.heading, range: distance });
}

/* ------------------------------------------------------------------ sloop and galleon */

/** Sails round the player and fires from the side that faces it, after a visible aim. */
function updateBroadsider(world: World, ship: Ship, cfg: ShipHullConfig & BroadsiderConfig, dt: number): number {
  const player = world.player;
  const reach = cfg.weapon.projectileSpeed * cfg.weapon.projectileLifetime;
  const bearing = angleTo(ship.x, ship.y, player.x, player.y);
  const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
  const course = courseOf(world, ship);
  const stuck = isStuck(world, ship);
  ship.orbit ??= ship.id % 2 === 0 ? 1 : -1;
  let desired: number;
  if (!course.clear || distance > cfg.orbitRange * 1.7) {
    desired = angleTo(ship.x, ship.y, course.x, course.y);
  } else {
    // Beam to the target, turned in or out a little to hold the range: a circle that closes by itself.
    const off = clamp((distance - cfg.orbitRange) / cfg.orbitRange, -1, 1);
    desired = bearing - ship.orbit * (Math.PI / 2 - off * 0.9);
  }
  // Held against a shore: go round the other way instead of grinding along it.
  if (stuck) {
    ship.orbit = ship.orbit === 1 ? -1 : 1;
    ship.progress = undefined;
  }
  steer(ship, cfg, steerTowards(world, ship, desired), 1, dt);

  // Starboard is +90 degrees, as on the player's ship.
  const side = Math.sin(bearing - ship.heading) >= 0 ? 1 : -1;
  const beam = ship.heading + (side * Math.PI) / 2;
  const aiming = ship.cooldowns.front <= cfg.windup && ship.aimSide === side;
  const off = Math.abs(wrapAngle(bearing - beam));
  const inSight = distance <= cfg.attackRange && clearShot(world, ship.x, ship.y, player.x, player.y, reach);
  // Once the aim has started it tolerates more, or a ship that is turning would never finish it.
  const canAim = inSight && player.alive && off <= cfg.aimTolerance * (aiming ? 2 : 1) && inPlayersSight(world, ship.x, ship.y);
  const due = reload(ship, 'front', cfg.windup, canAim, dt);
  ship.aimSide = canAim && ship.cooldowns.front <= cfg.windup ? side : 0;
  const sideX = Math.cos(beam) * (ship.radius * 0.7);
  const sideY = Math.sin(beam) * (ship.radius * 0.7);
  if (due === 'aim') world.events.push({ type: 'aiming', shipId: ship.id, kind: ship.kind as 'sloop' | 'galleon', x: ship.x + sideX, y: ship.y + sideY, angle: beam, sec: cfg.windup });
  if (due !== 'fire') return distance;
  const { weapon } = cfg;
  ship.cooldowns.front = weapon.cooldown;
  ship.aimSide = 0;
  ship.progress = undefined;
  const half = (weapon.count - 1) / 2;
  for (let i = 0; i < weapon.count; i++) {
    const k = (i - half) * weapon.spacing;
    const x = ship.x + sideX + Math.cos(ship.heading) * k;
    const y = ship.y + sideY + Math.sin(ship.heading) * k;
    spawnProjectile(world, 'enemy', 'enemy', ship.id, x, y, beam, weapon.projectileSpeed, weapon.projectileLifetime, Math.round(weapon.damage * strength(world, ship)));
  }
  world.events.push({ type: 'fired', shipId: ship.id, kind: ship.kind, weapon: 'enemy', x: ship.x + sideX, y: ship.y + sideY, angle: beam, range: distance });
  return distance;
}

/* ------------------------------------------------------------------ mortar */

/** Throws a bomb that comes down at (x, y) after its flight. Everybody under it is warned by the 'lobbed' event. */
export function lob(world: World, source: Shell['source'], ownerId: number, fromX: number, fromY: number, x: number, y: number, shell: ShellConfig, scale = 1) {
  const { arena } = world.config;
  const at = { x: clamp(x, arena.margin, arena.width - arena.margin), y: clamp(y, arena.margin, arena.height - arena.margin) };
  const made: Shell = { id: world.nextId++, source, ownerId, fromX, fromY, x: at.x, y: at.y, radius: shell.radius, damage: Math.round(shell.damage * scale), flightSec: shell.flightSec, left: shell.flightSec };
  world.shells.push(made);
  world.events.push({ type: 'lobbed', shellId: made.id, source, fromX, fromY, x: at.x, y: at.y, radius: shell.radius, flightSec: shell.flightSec });
}

/** Where the player will be when a bomb lands, as far as the gunner allows for it. */
function predicted(world: World, flightSec: number, lead: number) {
  const p = world.player;
  const run = p.speed * flightSec * lead;
  return { x: p.x + Math.cos(p.heading) * run, y: p.y + Math.sin(p.heading) * run };
}

function updateMortar(world: World, ship: Ship, dt: number) {
  const player = world.player;
  const cfg = world.config.mortar;
  const course = courseOf(world, ship);
  isStuck(world, ship);
  const distance = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
  // It needs no line of sight, only the range: an island between is exactly where it likes to be.
  const closing = distance > cfg.preferredRange;
  steer(ship, cfg, steerTowards(world, ship, angleTo(ship.x, ship.y, course.x, course.y)), closing ? 1 : 0.15, dt);
  ship.cooldowns.front = Math.max(0, ship.cooldowns.front - dt);
  if (ship.cooldowns.front > 0 || !player.alive || distance < cfg.minRange || distance > cfg.maxRange) return;
  ship.cooldowns.front = cfg.cooldown;
  ship.progress = undefined;
  const at = predicted(world, cfg.shell.flightSec, cfg.lead);
  lob(world, 'mortar', ship.id, ship.x, ship.y, at.x, at.y, cfg.shell, strength(world, ship));
}

function updateGalleon(world: World, ship: Ship, dt: number) {
  const cfg = world.config.galleon;
  const distance = updateBroadsider(world, ship, cfg, dt);
  ship.cooldowns.left = Math.max(0, ship.cooldowns.left - dt);
  if (ship.cooldowns.left > 0 || !world.player.alive || distance > cfg.volleyRange) return;
  ship.cooldowns.left = cfg.volleyCooldown;
  // One bomb where the player is heading, the others around it: standing still and sailing straight are both wrong.
  const at = predicted(world, cfg.shell.flightSec, 0.8);
  const turn = world.rng() * Math.PI * 2;
  for (let i = 0; i < cfg.volley; i++) {
    const angle = turn + (i * Math.PI * 2) / Math.max(1, cfg.volley - 1);
    const far = i === 0 ? 0 : cfg.volleySpread;
    lob(world, 'galleon', ship.id, ship.x, ship.y, at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far, cfg.shell);
  }
}

export function updateEnemy(world: World, ship: Ship, dt: number) {
  switch (ship.kind) {
    case 'chaser':
      return updateChaser(world, ship, dt);
    case 'shooter':
      return updateShooter(world, ship, dt);
    case 'sloop':
      updateBroadsider(world, ship, world.config.sloop, dt);
      return;
    case 'mortar':
      return updateMortar(world, ship, dt);
    case 'galleon':
      return updateGalleon(world, ship, dt);
    default:
      return;
  }
}

/** Guns loaded but not aimed, so the first shot of every enemy comes after its full warning. */
export function armEnemy(world: World, ship: Ship) {
  const { config } = world;
  if (ship.kind === 'shooter') ship.cooldowns.front = loadedAt(SHOOTER_WINDUP_SEC);
  if (ship.kind === 'sloop') ship.cooldowns.front = loadedAt(config.sloop.windup);
  if (ship.kind === 'mortar') ship.cooldowns.front = 1.5;
  if (ship.kind === 'galleon') {
    ship.cooldowns.front = loadedAt(config.galleon.windup);
    ship.cooldowns.left = config.galleon.volleyCooldown / 2;
  }
}
