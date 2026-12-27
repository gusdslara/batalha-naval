import type { ShipHullConfig } from '../../config/gameplay';
import type { World } from '../types';
import { deckOfShip, shipOf, tell } from './actors';
import { floorAt, toRail, toSea } from './deck';
import type { Actor, Crew, Hole, Manned, PirateInput } from './types';

/**
 * Holes and water. Hits strain the planks of a ship with a crew; every so much damage one of them
 * gives way. Open holes let the sea in, a full hull is a lost ship, and on the way there she gets
 * heavy. A hole is closed by hammering a plank over it; water leaves in buckets, over the rail.
 */

const floorOfMain = (deck: Manned) => floorAt(deck.plan, deck.plan.posts.find((p) => p.kind === 'barrel')?.standX ?? 0, 0);

export const openHoles = (deck: Manned) => deck.holes.reduce((n, h) => n + (h.open ? 1 : 0), 0);

/** The player's ship was hit for `amount`: enough of that opens a hole. */
export function strainHull(world: World, amount: number) {
  const { crew } = world;
  const deck = crew ? deckOfShip(crew, world.player.id) : null;
  if (!crew || !deck) return;
  const c = world.config.crew.hull;
  deck.strain += amount;
  while (deck.strain >= c.holeEvery) {
    deck.strain -= c.holeEvery;
    if (openHoles(deck) >= c.maxHoles) continue;
    // The next free place in the order the planks give way.
    let slot = -1;
    for (let i = 0; i < c.slots.length && slot < 0; i++) {
      const at = c.slots[(deck.holed + i) % c.slots.length]!;
      if (!deck.holes.some((h) => h.open && h.x === at[0] && h.z === at[1])) slot = (deck.holed + i) % c.slots.length;
    }
    if (slot < 0) continue;
    const [x, z] = c.slots[slot]!;
    deck.holed = slot + 1;
    deck.holes = deck.holes.filter((h) => h.x !== x || h.z !== z);
    const hole: Hole = { id: world.nextId++, x, z, open: true, work: 0, age: 0 };
    deck.holes.push(hole);
    const at = toSea(world.player, x, z);
    world.events.push({ type: 'pirate', what: 'hole', actor: 0, kind: 'captain', x: at.x, y: at.y, height: floorOfMain(deck), mine: true });
  }
}

/** A hull that carries water: slower, and slower to turn. */
export function weighed(hull: ShipHullConfig, world: World): ShipHullConfig {
  const { crew } = world;
  const deck = crew ? deckOfShip(crew, world.player.id) : null;
  // At anchor she lies where she is.
  if (deck?.anchored || (crew && crew.links.length > 0)) return { ...hull, maxSpeed: 1e-3, acceleration: 0, drag: hull.drag * 2.5, turnRate: 0, turnAtRest: 0 };
  const water = deck?.water ?? 0;
  if (water <= 0) return hull;
  const c = world.config.crew.hull;
  return { ...hull, maxSpeed: hull.maxSpeed * (1 - c.drag * water), turnRate: hull.turnRate * (1 - c.turnDrag * water) };
}

/** Share of its pace a pirate keeps on this deck right now. */
export function wading(world: World, deck: Manned | null, a: Actor): number {
  if (!deck || deck.water <= 0 || a.y > floorOfMain(deck) + 1) return 1;
  return 1 - world.config.crew.hull.wade * Math.min(1, deck.water / world.config.crew.hull.awash);
}

/** What the context button would do about the hull, for a pirate on its feet on `deck`. */
export function hullUse(world: World, crew: Crew, deck: Manned, a: Actor): { what: 'patch' | 'scoop' | 'throw'; post: number } | null {
  if (a.task) return null;
  if (a.carry) return { what: 'throw', post: -1 };
  const c = world.config.crew;
  const main = floorOfMain(deck);
  if (Math.abs(a.y - main) > 1.5) return null;
  let best: Hole | null = null;
  let near = c.reach * 0.8;
  for (const hole of deck.holes) {
    const d = Math.hypot(hole.x - a.x, hole.z - a.z);
    // One hammer to a hole.
    if (!hole.open || d >= near || crew.actors.some((o) => o !== a && o.task?.what === 'patch' && o.task.hole === hole.id)) continue;
    near = d;
    best = hole;
  }
  if (best) return { what: 'patch', post: best.id };
  const [hx, hz] = c.hull.hatch;
  if (deck.water >= c.hull.minScoop && (deck.water >= c.hull.awash || Math.hypot(hx - a.x, hz - a.z) < c.reach)) return { what: 'scoop', post: -1 };
  return null;
}

/** The context button went down on one of those. */
export function startTask(world: World, crew: Crew, a: Actor, what: 'patch' | 'scoop' | 'throw', id: number) {
  const deck = deckOfShip(crew, a.ship);
  if (!deck) return;
  a.vx = a.vz = 0;
  if (what === 'patch') {
    const hole = deck.holes.find((h) => h.id === id);
    if (!hole) return;
    a.face = Math.atan2(hole.z - a.z, hole.x - a.x);
    a.task = { what, hole: id, t: 0 };
  } else if (what === 'scoop') {
    a.task = { what, t: 0 };
    tell(world, a, 'scoop');
  } else {
    a.task = { what, t: 0 };
    empty(world, crew, deck, a);
  }
}

/** A full bucket leaves the hands: over the rail, into somebody's face, or back onto the planks. */
function empty(world: World, crew: Crew, deck: Manned, a: Actor) {
  const c = world.config.crew;
  a.carry = false;
  const [fx, fz] = [Math.cos(a.face), Math.sin(a.face)];
  let hit: Actor | null = null;
  let near = c.hull.soakReach;
  for (const other of crew.actors) {
    if (other === a || other.ship !== a.ship || other.mode === 'away') continue;
    const [dx, dz] = [other.x - a.x, other.z - a.z];
    const d = Math.hypot(dx, dz);
    if (d >= near || d < 0.01 || (dx * fx + dz * fz) / d < 0.6 || Math.abs(other.y - a.y) > 6) continue;
    near = d;
    hit = other;
  }
  if (hit) {
    // A joke that is also an order: whoever gets it stops dawdling.
    hit.soaked = c.soakedSec;
    if (hit.mind) {
      hit.mind.pep = c.hull.pepSec;
      hit.mind.wait = 0;
      hit.mind.shy = 0;
      if (hit.mind.goal && hit.mind.goal.post < 0) hit.mind.goal = null;
    }
    deck.water = Math.min(1, deck.water + c.hull.bucket * c.hull.spill * 0.5);
    tell(world, a, 'throw');
    tell(world, hit, 'soaked');
    return;
  }
  // Over the side when the rail is near and the swing goes outwards.
  const ahead = toRail(deck.plan, a.x + fx * 4, a.z + fz * 4);
  const here = toRail(deck.plan, a.x, a.z);
  if (here > -c.hull.railReach && ahead > here) {
    tell(world, a, 'throw');
    return;
  }
  deck.water = Math.min(1, deck.water + c.hull.bucket * c.hull.spill);
  tell(world, a, 'pour');
}

/**
 * Hands at work. Returns true while the pirate is rooted to the spot. Walking away lets go of a
 * patch (what is nailed on stays); a bucket is filled or emptied in one go.
 */
export function stepTask(world: World, crew: Crew, a: Actor, input: PirateInput, dt: number): boolean {
  const { task } = a;
  if (!task || task.what === 'dig' || task.what === 'lift') return false;
  const c = world.config.crew.hull;
  const deck = deckOfShip(crew, a.ship);
  if (!deck || a.mode !== 'walk' || a.busy > 0) {
    a.task = null;
    return false;
  }
  const before = task.t;
  task.t += dt;
  if (task.what === 'patch') {
    const hole = deck.holes.find((h) => h.id === task.hole);
    if (!hole?.open || Math.hypot(input.moveX, input.moveY) > 0.3 || input.jump) {
      a.task = null;
      return false;
    }
    hole.work = Math.min(1, hole.work + dt / c.patchSec);
    if (Math.floor(task.t / c.hammerEvery) !== Math.floor(before / c.hammerEvery)) tell(world, a, 'hammer');
    if (hole.work >= 1) {
      hole.open = false;
      a.task = null;
      tell(world, a, 'patched');
    }
    return true;
  }
  if (task.what === 'scoop') {
    if (task.t < c.scoopSec) return true;
    const take = Math.min(deck.water, c.bucket);
    deck.water -= take;
    a.carry = take > 0;
    a.task = null;
    return false;
  }
  if (task.t >= c.throwSec) a.task = null;
  return a.task !== null;
}

/** The sea comes in through every open hole; a full hull takes the ship down. */
export function stepHull(world: World, crew: Crew, dt: number): boolean {
  const deck = deckOfShip(crew, world.player.id);
  const ship = deck ? shipOf(world, deck.shipId) : null;
  if (!deck || !ship?.alive) return false;
  for (const hole of deck.holes) if (hole.open) hole.age += dt;
  deck.water = Math.min(1, deck.water + openHoles(deck) * world.config.crew.hull.leak * dt);
  return deck.water >= 1;
}
