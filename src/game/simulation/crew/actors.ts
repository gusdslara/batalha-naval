import { clampToArena } from '../collision';
import { clamp, wrapAngle } from '../math';
import { groundHeight, solidsNear, STEP_UP, toThing } from '../terrain';
import type { Ship, World } from '../types';
import { floorAt, outward, toDeck, toHull, toRail, toSea } from './deck';
import { wading } from './hull';
import { stepCross } from './shore';
import { stepBoarding } from './board';
import type { Actor, Crew, Manned, PirateEvent, PirateInput } from './types';

/** A ship by its number: the player's, an enemy, or null when it is gone. */
export function shipOf(world: World, id: number): Ship | null {
  if (id === world.player.id) return world.player;
  for (const ship of world.enemies) if (ship.id === id) return ship;
  return null;
}

export const deckOfShip = (crew: Crew, shipId: number): Manned | null => crew.decks.find((d) => d.shipId === shipId) ?? null;
export const actorOf = (crew: Crew, id: number): Actor | null => (id ? (crew.actors.find((a) => a.id === id) ?? null) : null);

/** Where a pirate is on the sea chart, how high, and the way it looks there. */
export function placeOf(world: World, a: Actor): { x: number; y: number; height: number; face: number } {
  const ship = a.ship ? shipOf(world, a.ship) : null;
  if (!ship) return { x: a.x, y: a.z, height: a.y, face: a.face };
  const at = toSea(ship, a.x, a.z);
  return { x: at.x, y: at.y, height: a.y, face: wrapAngle(a.face + ship.heading) };
}

export function tell(world: World, a: Actor, what: PirateEvent) {
  const at = placeOf(world, a);
  world.events.push({ type: 'pirate', what, actor: a.id, kind: a.kind, x: at.x, y: at.y, height: at.height, mine: a.id === world.crew?.seat });
}

/** The pose a pirate is drawn from when the next step is only partly done. */
export function holdActor(a: Actor) {
  a.prevX = a.x;
  a.prevZ = a.z;
  a.prevY = a.y;
  a.prevFace = a.face;
}

const before = (ship: Ship) => ({ x: ship.prevX, y: ship.prevY, heading: ship.prevHeading });

/** From the deck of a ship to the sea chart, with the way the ship had on. The pose of the step before moves with it. */
export function leaveShip(a: Actor, ship: Ship) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const at = toSea(ship, a.x, a.z);
  const was = toSea(before(ship), a.prevX, a.prevZ);
  const [vx, vz] = [a.vx, a.vz];
  a.vx = c * vx - s * vz + c * ship.speed;
  a.vz = s * vx + c * vz + s * ship.speed;
  a.x = at.x;
  a.z = at.y;
  a.prevX = was.x;
  a.prevZ = was.y;
  a.face = wrapAngle(a.face + ship.heading);
  a.prevFace = wrapAngle(a.prevFace + ship.prevHeading);
  a.ship = 0;
  a.post = -1;
}

/** And back: from the sea chart into the frame of a ship. */
export function joinShip(a: Actor, ship: Ship) {
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const at = toDeck(ship, a.x, a.z);
  const was = toDeck(before(ship), a.prevX, a.prevZ);
  const [vx, vz] = [a.vx - c * ship.speed, a.vz - s * ship.speed];
  a.vx = vx * c + vz * s;
  a.vz = vz * c - vx * s;
  a.x = at.x;
  a.z = at.z;
  a.prevX = was.x;
  a.prevZ = was.z;
  a.face = wrapAngle(a.face - ship.heading);
  a.prevFace = wrapAngle(a.prevFace - ship.prevHeading);
  a.ship = ship.id;
}

function land(world: World, a: Actor, floor: number) {
  const impact = -a.vy;
  const { hardFall, thudSec } = world.config.crew;
  a.y = floor;
  a.vy = 0;
  a.mode = 'walk';
  if (impact > hardFall) {
    a.busy = a.busyFor = thudSec;
    a.vx *= 0.2;
    a.vz *= 0.2;
    tell(world, a, 'thud');
  } else {
    tell(world, a, 'land');
  }
}

function plunge(world: World, a: Actor) {
  a.mode = 'swim';
  a.y = 0;
  a.vy = 0;
  a.vx *= 0.35;
  a.vz *= 0.35;
  a.adrift = 0;
  a.soaked = world.config.crew.soakedSec;
  tell(world, a, 'splash');
}

/** One step on the planks of a ship: floors, stairs, masts and the rail. */
function moveAboard(world: World, a: Actor, deck: Manned, ship: Ship, dt: number) {
  const { crew: c } = world.config;
  const { plan } = deck;
  const r = c.radius;
  const lift = a.mode === 'walk' ? c.stepDeck : 0.6;
  let nx = a.x + a.vx * dt;
  let nz = a.z + a.vz * dt;
  // A floor too high to step on is a wall: one axis at a time, so a pirate slides along it.
  if (floorAt(plan, nx + Math.sign(a.vx) * r * 0.6, a.z) > a.y + lift) {
    nx = a.x;
    a.vx = 0;
  }
  if (floorAt(plan, nx, nz + Math.sign(a.vz) * r * 0.6) > a.y + lift) {
    nz = a.z;
    a.vz = 0;
  }
  for (const p of plan.pillars) {
    const d = Math.hypot(nx - p.x, nz - p.z);
    if (d >= p.r + r || d === 0 || (p.h !== undefined && a.y > plan.base + p.h)) continue;
    nx = p.x + ((nx - p.x) / d) * (p.r + r);
    nz = p.z + ((nz - p.z) / d) * (p.r + r);
  }
  // The rail stops whoever is not flying over it.
  const edge = toRail(plan, nx, nz);
  if (edge > -r && a.y < floorAt(plan, a.x, a.z) + plan.rail * c.vault) {
    const out = outward(plan, nx, nz);
    nx -= out.nx * (edge + r);
    nz -= out.nz * (edge + r);
    const off = a.vx * out.nx + a.vz * out.nz;
    // A jump against the rail keeps its push: once the feet are high enough it goes over.
    if (off > 0 && a.mode === 'walk') {
      a.vx -= out.nx * off;
      a.vz -= out.nz * off;
    }
  }
  a.x = nx;
  a.z = nz;
  if (toRail(plan, nx, nz) > 0) {
    leaveShip(a, ship);
    a.mode = 'air';
    tell(world, a, 'overboard');
    return;
  }
  const floor = floorAt(plan, nx, nz);
  if (a.mode === 'walk') {
    if (floor < a.y - c.stepDeck) {
      a.mode = 'air';
      a.vy = 0;
    } else {
      a.y = floor;
    }
    return;
  }
  a.vy -= c.gravity * dt;
  a.y += a.vy * dt;
  if (a.y <= floor && a.vy <= 0) land(world, a, floor);
}

/** One step off the ships: in the air, in the water, or on the ground of an island. */
function moveAtSea(world: World, crew: Crew, a: Actor, dt: number) {
  const { crew: c, arena } = world.config;
  const r = c.radius;
  const at = { x: a.x + a.vx * dt, y: a.z + a.vz * dt };
  for (const deck of crew.decks) {
    const ship = shipOf(world, deck.shipId);
    if (!ship?.alive) continue;
    const { plan } = deck;
    if ((at.x - ship.x) ** 2 + (at.y - ship.y) ** 2 > (plan.hullLength + r + 4) ** 2) continue;
    const l = toDeck(ship, at.x, at.y);
    const high = a.y > floorAt(plan, l.x, l.z) + plan.rail * 0.55;
    if (toRail(plan, l.x, l.z) < 0 && high) {
      // Over the rail and above the planks: from here on the ship carries it.
      a.x = at.x;
      a.z = at.y;
      joinShip(a, ship);
      a.mode = 'air';
      tell(world, a, 'aboard');
      return;
    }
    const d = toHull(plan, l.x, l.z);
    if (d >= r || high) continue;
    // The hull is a wall, and a moving one: whoever is in its way is pushed along.
    const e = 0.5;
    const gx = toHull(plan, l.x + e, l.z) - toHull(plan, l.x - e, l.z);
    const gz = toHull(plan, l.x, l.z + e) - toHull(plan, l.x, l.z - e);
    const long = Math.hypot(gx, gz) || 1;
    const [cos, sin] = [Math.cos(ship.heading), Math.sin(ship.heading)];
    const nx = (gx * cos - gz * sin) / long;
    const ny = (gx * sin + gz * cos) / long;
    at.x += nx * (r - d);
    at.y += ny * (r - d);
    const into = a.vx * nx + a.vz * ny;
    if (into < 0) {
      a.vx -= nx * into;
      a.vz -= ny * into;
    }
  }
  let ground = groundHeight(world, at.x, at.y);
  const dry = ground > -c.wade;
  if (a.mode === 'walk' || a.mode === 'air') {
    // Ground too high to step on is a wall.
    if (ground > a.y + (a.mode === 'walk' ? STEP_UP : 0.6)) {
      const alongX = groundHeight(world, at.x, a.z);
      const alongY = groundHeight(world, a.x, at.y);
      const lift = a.mode === 'walk' ? STEP_UP : 0.6;
      if (alongX <= a.y + lift) {
        at.y = a.z;
        a.vz = 0;
      } else if (alongY <= a.y + lift) {
        at.x = a.x;
        a.vx = 0;
      } else {
        at.x = a.x;
        at.y = a.z;
        a.vx = a.vz = 0;
      }
      ground = groundHeight(world, at.x, at.y);
    }
    for (const thing of solidsNear(world, at.x, at.y, r)) {
      const d = toThing(thing, at.x, at.y);
      const e = 0.5;
      const gx = toThing(thing, at.x + e, at.y) - toThing(thing, at.x - e, at.y);
      const gy = toThing(thing, at.x, at.y + e) - toThing(thing, at.x, at.y - e);
      const long = Math.hypot(gx, gy) || 1;
      at.x += (gx / long) * (r - d);
      at.y += (gy / long) * (r - d);
    }
  }
  clampToArena(at, r, arena.width, arena.height, arena.margin);
  a.x = at.x;
  a.z = at.y;
  if (a.mode === 'walk') {
    if (!dry) plunge(world, a);
    else if (ground < a.y - STEP_UP) {
      a.mode = 'air';
      a.vy = 0;
    } else a.y = ground;
  } else if (a.mode === 'air') {
    a.vy -= c.gravity * dt;
    a.y += a.vy * dt;
    if (dry && a.y <= ground && a.vy <= 0) land(world, a, ground);
    else if (!dry && a.y <= 0) plunge(world, a);
  } else if (dry) {
    // Swum onto a beach.
    a.mode = 'walk';
    a.y = ground;
  } else {
    a.y = 0;
    a.soaked = c.soakedSec;
  }
}

/** Climbs a ladder: up the side first, then over the rail to where the ladder ends on deck. */
function climb(world: World, a: Actor, deck: Manned, dt: number) {
  const post = deck.plan.posts[a.post];
  if (!post) {
    a.mode = 'walk';
    a.post = -1;
    return;
  }
  a.busy = Math.max(0, a.busy - dt);
  const t = 1 - a.busy / a.busyFor;
  const floor = floorAt(deck.plan, post.standX, post.standZ);
  const top = floor + deck.plan.rail - 1;
  const UP = 0.68;
  if (t < UP) {
    a.x = post.x;
    a.z = post.z;
    a.y = -2 + (top + 2) * (t / UP);
  } else {
    const k = (t - UP) / (1 - UP);
    a.x = post.x + (post.standX - post.x) * k;
    a.z = post.z + (post.standZ - post.z) * k;
    a.y = top + (floor - top) * k * k + Math.sin(k * Math.PI) * 2.2;
  }
  a.face = post.face;
  a.vx = a.vz = a.vy = 0;
  if (a.busy > 0) return;
  a.mode = 'walk';
  a.post = -1;
  a.y = floor;
  tell(world, a, 'aboard');
}

export function startClimb(world: World, a: Actor, post: number, ship: Ship) {
  if (!a.ship) joinShip(a, ship);
  a.mode = 'climb';
  a.post = post;
  a.busy = a.busyFor = world.config.crew.climbSec;
  tell(world, a, 'climb');
}

/** Advances one pirate by one step, as its input says. Posts are handled before (posts.ts). */
export function moveActor(world: World, crew: Crew, a: Actor, input: PirateInput, dt: number) {
  const { crew: c } = world.config;
  const kind = c.kinds[a.kind];
  if (a.mode === 'away') return;
  let ship = a.ship ? shipOf(world, a.ship) : null;
  let deck = a.ship ? deckOfShip(crew, a.ship) : null;
  if (a.ship && (!ship || !deck || !ship.alive)) {
    // The ship is gone from under its feet.
    if (deck) {
      if (deck.helm === a.id) deck.helm = 0;
      for (const gun of deck.guns) if (gun.actor === a.id) gun.actor = 0;
    }
    if (ship) leaveShip(a, ship);
    else a.ship = 0;
    if (a.mode !== 'air') a.mode = 'air';
    a.post = -1;
    ship = deck = null;
  }
  if (a.mode === 'climb') {
    if (deck) climb(world, a, deck, dt);
    return;
  }
  if (a.mode === 'cross') return a.cross && a.cross.kind !== 'plank' ? stepBoarding(world, crew, a, input.jump && !a.held.jump, dt) : stepCross(world, crew, a, dt);
  if (a.mode === 'post' || a.mode === 'row') return;
  const stunned = a.busy > 0;
  if (stunned) a.busy = Math.max(0, a.busy - dt);
  let mx = stunned ? 0 : input.moveX;
  let mz = stunned ? 0 : input.moveY;
  if (ship) {
    const cos = Math.cos(ship.heading);
    const sin = Math.sin(ship.heading);
    [mx, mz] = [mx * cos + mz * sin, mz * cos - mx * sin];
  }
  const pull = Math.hypot(mx, mz);
  const share = Math.min(1, pull);
  const swims = a.mode === 'swim';
  // Knee-deep on a flooded deck, or with a full bucket, nobody runs at full pace.
  const load = (a.mode === 'walk' ? wading(world, deck, a) * (a.carry ? 0.85 : 1) : 1) * (a.haul ? c.shore.haulPace : 1);
  const top = (swims ? c.swim : input.run && !a.haul ? c.run : c.walk) * kind.pace * share * load;
  const rate = (a.mode === 'walk' ? c.accel : swims ? c.swimAccel : c.airAccel) * dt;
  const wantX = pull > 0 ? (mx / pull) * top : 0;
  const wantZ = pull > 0 ? (mz / pull) * top : 0;
  const off = Math.hypot(wantX - a.vx, wantZ - a.vz);
  if (off <= rate) {
    a.vx = wantX;
    a.vz = wantZ;
  } else {
    a.vx += ((wantX - a.vx) / off) * rate;
    a.vz += ((wantZ - a.vz) / off) * rate;
  }
  if (share > 0.05) a.face = wrapAngle(a.face + clamp(wrapAngle(Math.atan2(mz, mx) - a.face), -c.turn * dt, c.turn * dt));
  if (input.jump && !a.held.jump && a.mode === 'walk' && !stunned) {
    a.vy = c.jump * kind.jump * (a.haul ? c.shore.haulJump : 1);
    a.mode = 'air';
    tell(world, a, 'jump');
  }
  if (ship && deck) moveAboard(world, a, deck, ship, dt);
  else moveAtSea(world, crew, a, dt);
}

/** Pirates do not walk through each other. */
export function keepApart(world: World, crew: Crew) {
  const min = world.config.crew.radius * 2;
  const { actors } = crew;
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i]!;
    if (a.mode !== 'walk') continue;
    for (let j = i + 1; j < actors.length; j++) {
      const b = actors[j]!;
      if (b.ship !== a.ship || (b.mode !== 'walk' && b.mode !== 'post') || Math.abs(a.y - b.y) > 5) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d >= min || d === 0) continue;
      const push = (min - d) / (b.mode === 'post' ? 1 : 2);
      const [nx, nz] = [(a.x - b.x) / d, (a.z - b.z) / d];
      a.x += nx * push;
      a.z += nz * push;
      if (b.mode === 'walk') {
        b.x -= nx * push;
        b.z -= nz * push;
      }
    }
  }
}

/** Speed over its floor, whatever that floor is doing. */
export const paceOf = (a: Actor) => Math.hypot(a.vx, a.vz);
