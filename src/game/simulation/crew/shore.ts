import { clamp, wrapAngle } from '../math';
import { createRng } from '../random';
import { addScore, advanceObjective } from '../scoring';
import { groundHeight, groundKind, landingsOf, solidAt, STEP_UP } from '../terrain';
import type { Ship, World } from '../types';
import { actorOf, joinShip, leaveShip, shipOf, startClimb, tell } from './actors';
import { floorAt, toHull, toDeck, toSea } from './deck';
import type { Actor, Boat, Chest, Crew, Manned, PirateInput } from './types';

/**
 * Going ashore: the anchor, the plank, the canoe, and the chests that make the trip worth it. A
 * pirate off the ship lives on the sea chart (ship 0), where islands are ground to walk on.
 */

/* ------------------------------------------------------------------ the anchor */

/** Drops or weighs the anchor of a deck. */
export function turnCapstan(world: World, deck: Manned, a: Actor) {
  deck.anchored = !deck.anchored;
  tell(world, a, deck.anchored ? 'anchor' : 'weigh');
}

/* ------------------------------------------------------------------ the plank */

export interface Plank {
  /** On the rail, on the sea chart. */
  top: { x: number; y: number; height: number };
  foot: { x: number; y: number; height: number };
  /** Its foot is on ground; otherwise it ends over the water, a board to dive from. */
  lands: boolean;
  long: number;
}

/** Where the plank of a post lies right now: out from the rail to the first ground in reach. */
export function plankOf(world: World, deck: Manned, ship: Ship, index: number): Plank | null {
  const post = deck.plan.posts[index];
  if (!post || post.kind !== 'plank') return null;
  const c = world.config.crew.shore;
  const at = toSea(ship, post.x, post.z);
  const way = ship.heading + (post.z >= 0 ? Math.PI / 2 : -Math.PI / 2);
  const [dx, dy] = [Math.cos(way), Math.sin(way)];
  const height = floorAt(deck.plan, post.standX, post.standZ) + deck.plan.rail * 0.45;
  const top = { x: at.x, y: at.y, height };
  for (let s = 8; s <= c.plankReach; s += 2) {
    const [x, y] = [at.x + dx * s, at.y + dy * s];
    const ground = groundHeight(world, x, y);
    if (ground > -world.config.crew.wade + 1) return { top, foot: { x, y, height: Math.max(ground, 0.4) }, lands: true, long: s };
  }
  return { top, foot: { x: at.x + dx * c.plankBoard, y: at.y + dy * c.plankBoard, height: height - 0.5 }, lands: false, long: c.plankBoard };
}

/** Steps onto a plank, from the deck or from its foot. */
export function startCross(world: World, a: Actor, deck: Manned, ship: Ship, index: number, up: boolean) {
  const plank = plankOf(world, deck, ship, index);
  if (!plank) return;
  if (a.ship) leaveShip(a, ship);
  a.mode = 'cross';
  a.cross = { kind: 'plank', ship: ship.id, post: index, up };
  a.task = null;
  a.busy = a.busyFor = 0.5 + plank.long / world.config.crew.shore.plankPace;
  a.vx = a.vz = a.vy = 0;
  tell(world, a, 'plank');
}

/** One step along a plank: from the stand on deck over the rail, then down the board (or the other way). */
export function stepCross(world: World, crew: Crew, a: Actor, dt: number) {
  const cross = a.cross;
  const deck = cross ? crew.decks.find((d) => d.shipId === cross.ship) : null;
  const ship = cross ? shipOf(world, cross.ship) : null;
  const plank = cross && deck && ship?.alive ? plankOf(world, deck, ship, cross.post) : null;
  if (!cross || !deck || !ship || !plank) {
    a.mode = 'air';
    a.cross = null;
    a.busy = 0;
    return;
  }
  a.busy = Math.max(0, a.busy - dt);
  const t = 1 - a.busy / a.busyFor;
  const u = cross.up ? 1 - t : t;
  const post = deck.plan.posts[cross.post]!;
  const stand = toSea(ship, post.standX, post.standZ);
  const floor = floorAt(deck.plan, post.standX, post.standZ);
  const EDGE = 0.18;
  if (u < EDGE) {
    const k = u / EDGE;
    a.x = stand.x + (plank.top.x - stand.x) * k;
    a.z = stand.y + (plank.top.y - stand.y) * k;
    a.y = floor + (plank.top.height - floor) * k;
  } else {
    const k = (u - EDGE) / (1 - EDGE);
    a.x = plank.top.x + (plank.foot.x - plank.top.x) * k;
    a.z = plank.top.y + (plank.foot.y - plank.top.y) * k;
    // A board that long gives under a pirate.
    a.y = plank.top.height + (plank.foot.height - plank.top.height) * k - Math.sin(k * Math.PI) * Math.min(2.2, plank.long * 0.05);
  }
  const way = Math.atan2(plank.foot.y - plank.top.y, plank.foot.x - plank.top.x);
  a.face = cross.up ? wrapAngle(way + Math.PI) : way;
  if (a.busy > 0) return;
  a.cross = null;
  if (cross.up) {
    joinShip(a, ship);
    a.x = a.prevX = post.standX;
    a.z = a.prevZ = post.standZ;
    a.y = floor;
    a.mode = 'walk';
    tell(world, a, 'aboard');
  } else if (plank.lands) {
    a.mode = 'walk';
    a.y = plank.foot.height;
    tell(world, a, 'ashore');
  } else {
    // The end of the board: a hop, and the sea.
    a.mode = 'air';
    a.vy = world.config.crew.jump * 0.55;
    a.vx = Math.cos(way) * 9;
    a.vz = Math.sin(way) * 9;
    tell(world, a, 'dive');
  }
}

/** The plank of an anchored ship whose foot is in reach of a pirate on the ground, as [deck, post]. */
export function plankFootNear(world: World, crew: Crew, a: Actor): { deck: Manned; post: number } | null {
  for (const deck of crew.decks) {
    const ship = shipOf(world, deck.shipId);
    if (!deck.anchored || !ship?.alive) continue;
    for (let i = 0; i < deck.plan.posts.length; i++) {
      const plank = plankOf(world, deck, ship, i);
      if (plank?.lands && Math.hypot(plank.foot.x - a.x, plank.foot.y - a.z) < world.config.crew.reach * 1.2) return { deck, post: i };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ the canoe */

export const newBoat = (id: number): Boat => ({ id, x: 0, y: 0, heading: 0, prevX: 0, prevY: 0, prevHeading: 0, speed: 0, afloat: false, rower: 0, stroke: 0, beached: false });

function seat(a: Actor, boat: Boat) {
  a.x = boat.x;
  a.z = boat.y;
  a.y = 0.6;
  a.face = boat.heading;
  a.vx = a.vz = a.vy = 0;
}

/** Down the side by a ladder, and into the canoe at its foot. */
export function launchBoat(world: World, crew: Crew, a: Actor, deck: Manned, ship: Ship, index: number) {
  const post = deck.plan.posts[index]!;
  const { boat } = crew;
  const side = post.z >= 0 ? 1 : -1;
  const at = toSea(ship, post.x, post.z + side * 5);
  boat.x = boat.prevX = at.x;
  boat.y = boat.prevY = at.y;
  boat.heading = boat.prevHeading = ship.heading;
  boat.speed = Math.max(0, ship.speed * 0.5);
  boat.afloat = true;
  boat.beached = false;
  boat.stroke = 0;
  leaveShip(a, ship);
  embark(world, crew, a);
  a.prevX = a.x;
  a.prevZ = a.z;
  a.prevY = a.y;
  a.prevFace = a.face;
  tell(world, a, 'launch');
}

/** Takes the oars of the canoe. */
export function embark(world: World, crew: Crew, a: Actor) {
  const { boat } = crew;
  boat.rower = a.id;
  a.mode = 'row';
  a.task = null;
  a.adrift = 0;
  seat(a, boat);
  tell(world, a, 'embark');
}

/** Out of the canoe, over its bow: onto the sand when it is beached, into the water otherwise. */
export function disembark(world: World, crew: Crew, a: Actor) {
  const { boat } = crew;
  const c = world.config.crew;
  if (boat.rower !== a.id) return;
  boat.rower = 0;
  boat.speed = 0;
  let [x, y] = [boat.x, boat.y];
  for (const s of [9, 13, 6]) {
    const [bx, by] = [boat.x + Math.cos(boat.heading) * s, boat.y + Math.sin(boat.heading) * s];
    if (groundHeight(world, bx, by) > -c.wade) {
      [x, y] = [bx, by];
      break;
    }
  }
  const ground = groundHeight(world, x, y);
  if (ground > -c.wade) {
    a.x = x;
    a.z = y;
    a.y = Math.max(ground, a.y);
    a.mode = 'air';
    a.vy = c.jump * 0.45;
    tell(world, a, 'ashore');
  } else {
    a.x = boat.x - Math.sin(boat.heading) * 5;
    a.z = boat.y + Math.cos(boat.heading) * 5;
    a.y = 0;
    a.mode = 'swim';
    a.soaked = c.soakedSec;
    tell(world, a, 'splash');
  }
}

/** Back at the ship: up the ladder, and the canoe is hoisted to her side. */
export function stowBoat(world: World, crew: Crew, a: Actor, post: number, ship: Ship) {
  const { boat } = crew;
  boat.rower = 0;
  boat.afloat = false;
  boat.speed = 0;
  a.mode = 'swim';
  startClimb(world, a, post, ship);
}

/** The canoe answers its oars: a pull and a glide, a bow that turns to where the rower looks. */
export function stepBoat(world: World, crew: Crew, inputs: ReadonlyMap<number, PirateInput>, dt: number) {
  const { boat } = crew;
  const c = world.config.crew.shore;
  boat.prevX = boat.x;
  boat.prevY = boat.y;
  boat.prevHeading = boat.heading;
  if (!boat.afloat) return;
  const rower = actorOf(crew, boat.rower);
  if (boat.rower && (!rower || rower.mode !== 'row')) boat.rower = 0;
  const input = rower ? inputs.get(rower.id) : undefined;
  const pull = input ? Math.min(1, Math.hypot(input.moveX, input.moveY)) : 0;
  if (rower && input && pull > 0.2) {
    const want = Math.atan2(input.moveY, input.moveX);
    boat.heading = wrapAngle(boat.heading + clamp(wrapAngle(want - boat.heading), -c.boatTurn * dt, c.boatTurn * dt));
    const before = boat.stroke;
    boat.stroke += dt * c.strokesPerSec * (input.run ? 1.25 : 1);
    // The blades are in the water for the first part of every stroke.
    const pulling = boat.stroke % 1 < 0.45;
    if (pulling) boat.speed = Math.min(c.boatSpeed * (input.run ? 1.2 : 1), boat.speed + c.boatAccel * pull * dt);
    if (Math.floor(boat.stroke) !== Math.floor(before)) tell(world, rower, 'stroke');
  }
  boat.speed = Math.max(0, boat.speed - c.boatDrag * dt * (0.4 + boat.speed / c.boatSpeed));
  let x = boat.x + Math.cos(boat.heading) * boat.speed * dt;
  let y = boat.y + Math.sin(boat.heading) * boat.speed * dt;
  // Sand under the keel stops it; hulls push it aside.
  const bow = (px: number, py: number) => groundHeight(world, px + Math.cos(boat.heading) * 5, py + Math.sin(boat.heading) * 5);
  if (bow(x, y) > -c.boatDraft) {
    if (!boat.beached && rower) tell(world, rower, 'beached');
    boat.beached = true;
    boat.speed = 0;
    x = boat.x;
    y = boat.y;
  } else boat.beached = false;
  for (const deck of crew.decks) {
    const ship = shipOf(world, deck.shipId);
    if (!ship?.alive) continue;
    const l = toDeck(ship, x, y);
    const d = toHull(deck.plan, l.x, l.z);
    if (d >= 4) continue;
    const side = l.z >= 0 ? 1 : -1;
    x += -Math.sin(ship.heading) * side * (4 - d);
    y += Math.cos(ship.heading) * side * (4 - d);
  }
  const { arena } = world.config;
  boat.x = clamp(x, arena.margin + 6, arena.width - arena.margin - 6);
  boat.y = clamp(y, arena.margin + 6, arena.height - arena.margin - 6);
  if (rower) seat(rower, boat);
  // Left behind by a ship that has sailed on, an empty canoe is hauled home.
  const home = shipOf(world, crew.decks[0]!.shipId);
  if (!boat.rower && home && Math.hypot(home.x - boat.x, home.y - boat.y) > c.boatLost) boat.afloat = false;
}

/** The ladder of a live ship in reach of the canoe, as [deck, post]. */
export function ladderNearBoat(world: World, crew: Crew): { deck: Manned; post: number } | null {
  const { boat } = crew;
  for (const deck of crew.decks) {
    const ship = shipOf(world, deck.shipId);
    if (!ship?.alive) continue;
    for (let i = 0; i < deck.plan.posts.length; i++) {
      const post = deck.plan.posts[i]!;
      if (post.kind !== 'ladder') continue;
      const at = toSea(ship, post.x, post.z);
      if (Math.hypot(at.x - boat.x, at.y - boat.y) < world.config.crew.reach * 2.2) return { deck, post: i };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ treasure */

/** One chest under the sand of every island that has a beach to land on and ground behind it. */
export function buryLoot(world: World): Chest[] {
  if (!world.config.crew.shore.enabled) return [];
  const rng = createRng((world.seed ^ 0x7ea5c3e5) >>> 0);
  const loot: Chest[] = [];
  for (const land of world.land) {
    const landings = landingsOf(land);
    if (!landings.length) continue;
    let best: { x: number; y: number; far: number; beach: Chest['beach'] } | null = null;
    for (let i = 0; i < 40; i++) {
      const from = landings[Math.floor(rng() * landings.length)]!;
      const turn = from.inland + (rng() - 0.5) * 1.6;
      const far = 30 + rng() * 80;
      // Walked from the beach in a straight line: the spot must be one a pirate reaches on foot.
      let height = 0;
      let ok = true;
      let [x, y] = [from.x, from.y];
      for (let s = 4; s <= far && ok; s += 4) {
        [x, y] = [from.x + Math.cos(turn) * s, from.y + Math.sin(turn) * s];
        const next = groundHeight(world, x, y);
        ok = next > 0.5 && Math.abs(next - height) <= STEP_UP * 0.8 && !solidAt(world, x, y, 5);
        height = next;
      }
      const kind = ok ? groundKind(world, x, y) : 'blocked';
      if (!ok || (kind !== 'ground' && kind !== 'beach') || solidAt(world, x, y, 9)) continue;
      if (!best || far > best.far) best = { x, y, far, beach: { x: from.x, y: from.y, inland: from.inland } };
    }
    if (best) loot.push({ id: world.nextId++, x: best.x, y: best.y, height: groundHeight(world, best.x, best.y), state: 'buried', by: 0, dug: 0, island: land.island, beach: best.beach });
  }
  return loot;
}

export const chestOf = (crew: Crew, id: number): Chest | null => (id ? (crew.loot.find((c) => c.id === id) ?? null) : null);

/** What the context button does about treasure for a pirate on its feet: dig, lift, drop, or stow in the hold. */
export function lootUse(world: World, crew: Crew, a: Actor): { what: 'dig' | 'lift' | 'drop' | 'stow'; chest: number } | null {
  const c = world.config.crew;
  if (a.haul) {
    const deck = crew.decks.find((d) => d.shipId === a.ship && d.shipId === world.player.id);
    const [hx, hz] = c.hull.hatch;
    if (deck && Math.hypot(a.x - hx, a.z - hz) < c.shore.hatchReach && Math.abs(a.y - deck.plan.base) < 2) return { what: 'stow', chest: a.haul };
    return { what: 'drop', chest: a.haul };
  }
  if (a.ship || a.carry) return null;
  let best: Chest | null = null;
  let near = c.reach * 1.1;
  for (const chest of crew.loot) {
    if (chest.state !== 'buried' && chest.state !== 'ground') continue;
    const d = Math.hypot(chest.x - a.x, chest.y - a.z);
    if (d >= near || Math.abs(chest.height - a.y) > 6) continue;
    near = d;
    best = chest;
  }
  return best ? { what: best.state === 'buried' ? 'dig' : 'lift', chest: best.id } : null;
}

/** Sets a chest down where its carrier stands. */
export function dropChest(world: World, crew: Crew, a: Actor, quiet = false) {
  const chest = chestOf(crew, a.haul);
  a.haul = 0;
  if (!chest) return;
  const ship = a.ship ? shipOf(world, a.ship) : null;
  const at = ship ? toSea(ship, a.x, a.z) : { x: a.x, y: a.z };
  chest.by = 0;
  // Dropped on a deck or in the water, it goes back to where it was found: nothing is lost for good.
  const ground = groundHeight(world, at.x, at.y);
  chest.state = 'ground';
  if (!ship && ground > 0.3) {
    const [x, y] = [at.x + Math.cos(a.face) * 4, at.y + Math.sin(a.face) * 4];
    const there = groundHeight(world, x, y);
    [chest.x, chest.y, chest.height] = there > 0.3 && Math.abs(there - ground) < 4 ? [x, y, there] : [at.x, at.y, ground];
  }
  if (!quiet) tell(world, a, 'drop');
}

/** Into the hold: the reward of the trip. */
export function stowChest(world: World, crew: Crew, a: Actor) {
  const chest = chestOf(crew, a.haul);
  a.haul = 0;
  if (!chest) return;
  chest.state = 'stowed';
  chest.by = 0;
  crew.stowed += 1;
  const at = shipOf(world, a.ship) ?? world.player;
  addScore(world, world.config.crew.shore.chestScore, 'chest', at.x, at.y, false);
  world.tally.chests += 1;
  world.progress.owed.push('chest');
  advanceObjective(world, 'chest');
  // The whole crew has something to shout about.
  for (const mate of crew.actors) if (mate.mind && mate.team === 0) mate.mind.cheer = 1.2 + (mate.id % 3) * 0.25;
  tell(world, a, 'stowed');
}

/** Digging and lifting take time and both hands. Returns true while the pirate is rooted to the spot. */
export function stepLootTask(world: World, crew: Crew, a: Actor, input: PirateInput, dt: number): boolean {
  const { task } = a;
  if (!task || (task.what !== 'dig' && task.what !== 'lift')) return false;
  const c = world.config.crew.shore;
  const chest = chestOf(crew, task.chest);
  if (!chest || a.mode !== 'walk' || a.busy > 0 || Math.hypot(input.moveX, input.moveY) > 0.3 || input.jump) {
    a.task = null;
    return false;
  }
  const before = task.t;
  task.t += dt;
  if (task.what === 'dig') {
    if (chest.state !== 'buried') {
      a.task = null;
      return false;
    }
    chest.dug = Math.min(1, chest.dug + dt / c.digSec);
    if (Math.floor(task.t / c.digEvery) !== Math.floor(before / c.digEvery)) tell(world, a, 'dig');
    if (chest.dug >= 1) {
      chest.state = 'ground';
      a.task = null;
      tell(world, a, 'found');
    }
    return true;
  }
  if (chest.state !== 'ground') {
    a.task = null;
    return false;
  }
  if (task.t < c.liftSec) return true;
  chest.state = 'hauled';
  chest.by = a.id;
  a.haul = chest.id;
  a.task = null;
  tell(world, a, 'lift');
  return false;
}

/** How near the sea chart's nearest dry land, boat or ship is: nobody is fished out with one of them at hand. */
export function nearHelp(world: World, crew: Crew, x: number, y: number): number {
  let near = Infinity;
  for (const land of world.land) near = Math.min(near, Math.hypot(land.lie.cx - x, land.lie.cy - y) - land.lie.reach);
  if (crew.boat.afloat) near = Math.min(near, Math.hypot(crew.boat.x - x, crew.boat.y - y));
  return near;
}
