import type { ShipHullConfig } from '../config/gameplay';
import { clampToArena, nearestShore, nearIsland, resolveCircleVsIslands, shoreNormal } from './collision';
import { SHALLOWS } from './landform';
import { approach, clamp, wrapAngle } from './math';
import type { EnemyKind, Ship, ShipKind, World } from './types';

export function makeShip(id: number, kind: ShipKind, hull: ShipHullConfig, x: number, y: number, heading: number): Ship {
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

/** The player's hull is the one its upgrades made; enemies sail the hull of their kind. */
export const hullOf = (world: World, kind: ShipKind): ShipHullConfig => (kind === 'player' ? world.build.hull : world.config[kind]);

/** An enemy of a kind, elite or not, with nothing but its hull decided. */
export function makeEnemy(world: World, kind: EnemyKind, x: number, y: number, heading: number, elite = false): Ship {
  const ship = makeShip(world.nextId++, kind, world.config[kind], x, y, heading);
  if (elite) {
    const { hp, radius } = world.config.elite;
    ship.elite = true;
    ship.hp = ship.maxHp = Math.round(ship.maxHp * hp);
    ship.radius = Math.round(ship.radius * radius);
  }
  return ship;
}

/** `pace` scales the top speed and `rudder` the turn rate: a ram runs faster and turns worse. */
export function steer(ship: Ship, hull: ShipHullConfig, turn: number, thrust: number, dt: number, pace = 1, rudder = 1) {
  const targetSpeed = hull.maxSpeed * thrust * pace;
  const rate = targetSpeed > ship.speed ? hull.acceleration * pace : hull.drag;
  ship.speed = approach(ship.speed, targetSpeed, rate * dt);
  const way = Math.min(1, ship.speed / hull.maxSpeed);
  ship.heading = wrapAngle(ship.heading + turn * hull.turnRate * rudder * (hull.turnAtRest + (1 - hull.turnAtRest) * way) * dt);
}

/** Half the width of a hull at its ends. */
const TIP = 9;
/** Share of the top speed left to a hull whose keel is on the sand, and how hard the sand brakes (units/s²). */
const SHOAL_PACE = 0.5;
const SHOAL_BRAKE = 420;
/** A run that loses more than this share of a step against a shore is felt as running aground. */
const AGROUND = 0.35;
const AGROUND_PAUSE_TICKS = 40;

/**
 * Keeps bow and stern off the land too, so a hull lies along a shore instead of over it: what one end
 * is pushed is half moved and half turned, and the ship comes about by itself when it scrapes along.
 */
function fendOff(ship: Ship, hull: ShipHullConfig, islands: World['config']['arena']['islands']): boolean {
  let touched = false;
  for (const reach of [(hull.bow ?? 0) - TIP, TIP - (hull.stern ?? 0)]) {
    if (Math.abs(reach) <= ship.radius) continue;
    const c = Math.cos(ship.heading);
    const s = Math.sin(ship.heading);
    const x = ship.x + c * reach;
    const y = ship.y + s * reach;
    for (const island of islands) {
      if (!nearIsland(island, x, y, TIP)) continue;
      const { d, nx, ny } = shoreNormal(x, y, island);
      if (d >= TIP) continue;
      const push = Math.min(TIP - d, 6);
      ship.x += nx * push * 0.6;
      ship.y += ny * push * 0.6;
      ship.heading = wrapAngle(ship.heading + ((c * ny - s * nx) * push * 0.6) / reach);
      touched = true;
    }
  }
  return touched;
}

/** How deep the keel is in the shallows: 0 in open water, 1 with an end on the beach. */
function shoaling(ship: Ship, hull: ShipHullConfig, islands: World['config']['arena']['islands']): number {
  const ahead = Math.max(0, (hull.bow ?? 0) - TIP);
  const bow = nearestShore(ship.x + Math.cos(ship.heading) * ahead, ship.y + Math.sin(ship.heading) * ahead, islands) - TIP;
  const middle = nearestShore(ship.x, ship.y, islands) - ship.radius;
  return clamp(1 - Math.min(bow, middle) / (SHALLOWS - TIP), 0, 1);
}

/**
 * Moves a ship along its heading and keeps it out of islands and inside the arena. The shallows brake
 * it, the shore stops it and turns it along. Returns the share of the step's run that the contact took
 * away: 0 in open water or when sliding along a shore, 1 when running straight aground.
 */
export function integrate(world: World, ship: Ship, dt: number): number {
  const { arena } = world.config;
  const hull = hullOf(world, ship.kind);
  ship.shoal = shoaling(ship, hull, arena.islands);
  // A ram on its run has too much way on to feel the sand, until it meets the shore itself.
  if (ship.shoal > 0 && ship.charge?.phase !== 'run') {
    const pace = hull.maxSpeed * (1 - (1 - SHOAL_PACE) * ship.shoal);
    if (ship.speed > pace) ship.speed = approach(ship.speed, pace, SHOAL_BRAKE * dt);
  }
  const fromX = ship.x;
  const fromY = ship.y;
  const aheadX = Math.cos(ship.heading);
  const aheadY = Math.sin(ship.heading);
  const run = ship.speed * dt;
  ship.x += aheadX * run;
  ship.y += aheadY * run;
  // Pushing out along the island normal keeps the tangential motion: the ship slides along the shore.
  // A ram on its run is not turned away: it either gets past or goes off with its bow in the sand.
  if (ship.shoal > 0 && ship.charge?.phase === 'run') {
    const tip = (hull.bow ?? 0) - TIP;
    if (nearestShore(ship.x + aheadX * tip, ship.y + aheadY * tip, arena.islands) < 0) return 1;
  }
  let hitIsland = ship.shoal > 0 && ship.charge?.phase !== 'run' && fendOff(ship, hull, arena.islands);
  hitIsland = resolveCircleVsIslands(ship, ship.radius, arena.islands) || hitIsland;
  const hitEdge = clampToArena(ship, ship.radius, arena.width, arena.height, arena.margin);
  if (!hitIsland && !hitEdge) return 0;
  const lost = run > 0 ? clamp(1 - ((ship.x - fromX) * aheadX + (ship.y - fromY) * aheadY) / run, 0, 1) : 0;
  // Only the player gets relief when sailing along a shore; enemies always brake hard, so islands stay useful as cover.
  ship.speed *= 1 - 0.08 * Math.sqrt(ship.kind === 'player' ? lost : 1);
  if (hitIsland && lost > AGROUND && ship.speed > 35 && world.tick >= (ship.agroundTick ?? 0)) {
    ship.agroundTick = world.tick + AGROUND_PAUSE_TICKS;
    const tip = hull.bow ?? ship.radius;
    world.events.push({ type: 'aground', shipId: ship.id, kind: ship.kind, x: ship.x + Math.cos(ship.heading) * tip, y: ship.y + Math.sin(ship.heading) * tip, speed: ship.speed });
  }
  return lost;
}

/**
 * Turn command in [-1, 1] that steers `ship` towards `desired`, avoiding islands and arena edges ahead.
 * `caution` (0 to 1) scales the avoidance: a ram must not shy away from the shore its target hugs.
 */
export function steerTowards(world: World, ship: Ship, desired: number, caution = 1): number {
  const { arena } = world.config;
  const look = ship.radius + 70;
  const probeX = ship.x + Math.cos(ship.heading) * look;
  const probeY = ship.y + Math.sin(ship.heading) * look;
  let ax = Math.cos(desired);
  let ay = Math.sin(desired);
  const room = ship.radius + 24;
  if (caution > 0) {
    for (const island of arena.islands) {
      if (!nearIsland(island, probeX, probeY, room)) continue;
      const { d, nx, ny } = shoreNormal(probeX, probeY, island);
      if (d < room) {
        const weight = 2.2 * caution * (1 - Math.max(0, d) / room);
        ax += nx * weight;
        ay += ny * weight;
      }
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

/** Pushes `a` (and `b` by the remaining share) apart so they no longer overlap. */
export function separate(a: Ship, b: Ship, d: number, minDist: number, shareA: number) {
  const overlap = minDist - d;
  const nx = d > 0 ? (a.x - b.x) / d : 1;
  const ny = d > 0 ? (a.y - b.y) / d : 0;
  a.x += nx * overlap * shareA;
  a.y += ny * overlap * shareA;
  b.x -= nx * overlap * (1 - shareA);
  b.y -= ny * overlap * (1 - shareA);
}
