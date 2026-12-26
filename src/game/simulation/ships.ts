import type { ShipHullConfig } from '../config/gameplay';
import { clampToArena, nearIsland, resolveCircleVsIslands, roundedRectSdf } from './collision';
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

/**
 * Moves a ship along its heading and keeps it out of islands and inside the arena. Returns the share
 * of the step's run that the contact took away: 0 in open water or when sliding along a shore, 1 when
 * running straight aground.
 */
export function integrate(world: World, ship: Ship, dt: number): number {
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
  if (!hitIsland && !hitEdge) return 0;
  const lost = run > 0 ? clamp(1 - ((ship.x - fromX) * aheadX + (ship.y - fromY) * aheadY) / run, 0, 1) : 0;
  // Only the player gets relief when sailing along a shore; enemies always brake hard, so islands stay useful as cover.
  ship.speed *= 1 - 0.08 * Math.sqrt(ship.kind === 'player' ? lost : 1);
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
      const { d, nx, ny } = roundedRectSdf(probeX, probeY, island);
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
