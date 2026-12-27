import { destroyEnemy } from '../combat';
import { clamp, wrapAngle } from '../math';
import { addScore } from '../scoring';
import type { Ship, World } from '../types';
import { joinShip, leaveShip, placeOf, shipOf, tell } from './actors';
import { deckOf, floorAt, toDeck, toRail, toSea } from './deck';
import { newMind } from './mates';
import { IDLE_INPUT, UNHURT, type Actor, type Crew, type Link, type Manned, type PirateKind } from './types';

/**
 * Boarding. Grapnels hold two hulls side by side; pirates cross hand over hand along the lines or swing
 * over on a rope from the other masthead; her crew does the same to us unless their lines are cut. A
 * deck cleared of its crew is plundered at the hatch and scuttled at the wheel.
 */

const BOARDERS: readonly PirateKind[] = ['brute', 'gunner', 'beanpole', 'oldsalt'];

/** Seconds to get hold of a line, and how far past its far end the hands let go (over the planks). */
const ROPE_GRAB = 0.4;
const ROPE_OVER = 8;

/** How far above the rails a grappling line is made fast. */
export const LINE_HIGH = 6;

export const linkOf = (crew: Crew, ship: number): Link | null => crew.links.find((l) => l.ship === ship) ?? null;

/** The deck of an enemy, with her own crew on it, from the moment lines join her to us. */
function man(world: World, crew: Crew, ship: Ship): Manned | null {
  const plan = deckOf(ship.kind);
  if (!plan) return null;
  const known = crew.decks.find((d) => d.shipId === ship.id);
  if (known) return known;
  const deck: Manned = { shipId: ship.id, plan, helm: 0, helmFree: 0, guns: [], holes: [], water: 0, strain: 0, holed: 0, orbit: 0, anchored: false };
  crew.decks.push(deck);
  const b = world.config.crew.board;
  for (let i = 0; i < b.boarders; i++) {
    const berth = plan.berths[(i + 1) % plan.berths.length]!;
    const mind = { ...newMind('boarder'), wait: 1 + i };
    const y = floorAt(plan, berth.x, berth.z);
    crew.actors.push({
      id: world.nextId++, kind: BOARDERS[(ship.id + i) % BOARDERS.length]!, team: ship.id, ship: ship.id, x: berth.x, z: berth.z, y, vx: 0, vz: 0, vy: 0, face: 0, prevX: berth.x, prevZ: berth.z, prevY: y, prevFace: 0,
      mode: 'walk', post: -1, busy: 0, busyFor: 0, soaked: 0, task: null, carry: false, haul: 0, cross: null, adrift: 0, held: { ...IDLE_INPUT }, mind, ownMind: mind, hp: b.boarderHp, ...UNHURT,
    });
  }
  return deck;
}

/** The enemy a captain at the wheel could throw grapnels at right now: alive, walkable, alongside. */
export function grappleTarget(world: World, crew: Crew): Ship | null {
  const p = world.player;
  if (!p.alive || crew.links.length > 0) return null;
  const b = world.config.crew.board;
  let best: Ship | null = null;
  let near = b.reach;
  for (const ship of world.enemies) {
    if (!ship.alive || !deckOf(ship.kind)) continue;
    const far = Math.hypot(ship.x - p.x, ship.y - p.y);
    if (far >= near) continue;
    near = far;
    best = ship;
  }
  return best;
}

/** A chaser has reached us on a voyage: now and then it throws its lines instead of blowing itself up. True when it did. */
export function boardsInstead(world: World, crew: Crew, ship: Ship): boolean {
  const b = world.config.crew.board;
  if (!b.enemyBoards || crew.links.length > 0 || !deckOf(ship.kind) || world.tick < b.calmSec * 60 || world.tick - crew.lastLink < b.againSec * 60) return false;
  grapple(world, crew, ship, 'them', null);
  return linkOf(crew, ship.id) !== null;
}

/** Lines over: from now on the two hulls are one. */
export function grapple(world: World, crew: Crew, ship: Ship, by: Link['by'], who: Actor | null) {
  if (linkOf(crew, ship.id) || !man(world, crew, ship)) return;
  const p = world.player;
  const side = toDeck(p, ship.x, ship.y).z >= 0 ? 1 : -1;
  crew.links.push({ ship: ship.id, by, side, t: 0, taut: false, ropes: world.config.crew.board.ropes.map((x) => ({ x, cut: false })), plundered: false });
  ship.held = true;
  ship.charge = undefined;
  crew.lastLink = world.tick;
  if (who) tell(world, who, by === 'us' ? 'grapple' : 'boarders');
  else world.events.push({ type: 'pirate', what: 'boarders', actor: 0, kind: 'captain', mine: false, x: ship.x, y: ship.y, height: 0 });
}

/** Lets her go: the lines fall slack, and whoever of ours is still on her deck jumps for it. */
export function release(world: World, crew: Crew, link: Link) {
  crew.links = crew.links.filter((l) => l !== link);
  crew.lastLink = world.tick;
  const ship = shipOf(world, link.ship);
  if (ship) ship.held = false;
  for (const a of crew.actors) {
    if (a.cross && a.cross.kind !== 'plank' && a.cross.ship === link.ship) {
      a.cross = null;
      a.busy = 0;
      a.mode = 'air';
      a.vy = 0;
    }
    if (a.team !== 0 || a.ship !== link.ship || !ship || a.mode === 'away') continue;
    // Over her far side while she floats; with her, when she goes down.
    const over = ship.alive ? toSea(ship, a.x, -link.side * (deckOf(ship.kind)!.hullBeam + 6)) : null;
    if (a.mode === 'post') a.post = -1;
    leaveShip(a, ship);
    if (over) {
      a.x = over.x;
      a.z = over.y;
    }
    a.mode = 'air';
    a.task = null;
    a.vy = world.config.crew.jump * 0.6;
    tell(world, a, 'flop');
  }
  world.events.push({ type: 'pirate', what: 'adrift', actor: 0, kind: 'captain', mine: false, x: ship?.x ?? 0, y: ship?.y ?? 0, height: 0 });
}

/** Both ends of a line on the sea chart: on our rail and on hers. */
export function ropeEnds(world: World, crew: Crew, link: Link, index: number): { ours: { x: number; y: number; height: number }; theirs: { x: number; y: number; height: number }; long: number } | null {
  const ship = shipOf(world, link.ship);
  const mine = crew.decks[0]!;
  const p = shipOf(world, mine.shipId);
  const rope = link.ropes[index];
  const plan = ship ? deckOf(ship.kind) : null;
  if (!ship || !p || !rope || !plan) return null;
  const a = toSea(p, rope.x, link.side * (mine.plan.beam + 1));
  // Her nearest rail to that point.
  const l = toDeck(ship, a.x, a.y);
  const hers = toSea(ship, clamp(l.x, -plan.length * 0.6, plan.length * 0.6), Math.sign(l.z || 1) * (plan.beam + 1));
  // (Made fast a man's height above the rails, so that whoever hangs from it clears them.)
  const ours = { ...a, height: floorAt(mine.plan, rope.x, 0) + mine.plan.rail + LINE_HIGH };
  const theirs = { ...hers, height: floorAt(plan, clamp(l.x, -plan.length * 0.6, plan.length * 0.6), 0) + plan.rail + LINE_HIGH };
  return { ours, theirs, long: Math.hypot(theirs.x - ours.x, theirs.y - ours.y) };
}

/** The line whose end a pirate on a deck can reach, and from which side: [link, index]. */
export function ropeNear(world: World, crew: Crew, a: Actor): { link: Link; index: number; toThem: boolean } | null {
  const reach = world.config.crew.reach * 1.15;
  if (!a.ship || a.mode !== 'walk') return null;
  const ship = shipOf(world, a.ship);
  if (!ship) return null;
  for (const link of crew.links) {
    if (!link.taut || (a.ship !== link.ship && a.ship !== world.player.id)) continue;
    for (let i = 0; i < link.ropes.length; i++) {
      if (link.ropes[i]!.cut) continue;
      const ends = ropeEnds(world, crew, link, i);
      if (!ends) continue;
      const end = toDeck(ship, ...((a.ship === link.ship ? [ends.theirs.x, ends.theirs.y] : [ends.ours.x, ends.ours.y]) as [number, number]));
      if (Math.hypot(end.x - a.x, end.z - a.z) < reach) return { link, index: i, toThem: a.ship !== link.ship };
    }
  }
  return null;
}

/** Hand over hand along a line. */
export function startRope(world: World, crew: Crew, a: Actor, link: Link, index: number, toThem: boolean) {
  const ends = ropeEnds(world, crew, link, index);
  const ship = a.ship ? shipOf(world, a.ship) : null;
  if (!ends || !ship) return;
  leaveShip(a, ship);
  a.mode = 'cross';
  // (Off the ship, so on the sea chart.)
  a.cross = { kind: 'rope', ship: link.ship, post: index, up: toThem, from: { x: a.x, y: a.z, height: a.y } };
  a.task = null;
  a.swing = a.guardT = a.draw = 0;
  a.busy = a.busyFor = ROPE_GRAB + (ends.long + ROPE_OVER) / world.config.crew.board.ropePace;
  a.vx = a.vz = a.vy = 0;
  tell(world, a, 'rope');
}

/** Where the masthead of a deck is, on the sea chart. */
function masthead(ship: Ship, plan: NonNullable<ReturnType<typeof deckOf>>, high: number) {
  const mast = plan.pillars.find((p) => p.h === undefined) ?? { x: 0, z: 0 };
  return { ...toSea(ship, mast.x, mast.z), height: high };
}

/** The mast of our ship a swing starts from, when a taut link is there to swing to. */
export function swingNear(world: World, crew: Crew, a: Actor): Link | null {
  if (a.ship !== world.player.id || a.mode !== 'walk' || a.haul || a.carry) return null;
  const link = crew.links.find((l) => l.taut);
  if (!link) return null;
  const mast = crew.decks[0]!.plan.pillars.find((p) => p.h === undefined)!;
  return Math.hypot(mast.x - a.x, mast.z - a.z) < mast.r + world.config.crew.reach * 0.9 ? link : null;
}

/** Up on a rope from her masthead, and out over the gap. */
export function startSwing(world: World, a: Actor, link: Link) {
  const ship = shipOf(world, a.ship);
  if (!ship) return;
  const from = { ...toSea(ship, a.x, a.z), height: a.y };
  leaveShip(a, ship);
  a.mode = 'cross';
  a.cross = { kind: 'swing', ship: link.ship, post: 0, up: true, from, back: false };
  a.task = null;
  a.swing = a.guardT = a.draw = 0;
  a.busy = a.busyFor = world.config.crew.board.swingSec;
  a.vx = a.vz = a.vy = 0;
  tell(world, a, 'swing');
}

/** Where a swing is at a share of its way out: an arc from the deck it left, low over the gap, up over hers. */
export function swingAt(world: World, a: Actor, u: number): { x: number; y: number; height: number; over: boolean } | null {
  const cross = a.cross;
  const ship = cross ? shipOf(world, cross.ship) : null;
  const plan = ship ? deckOf(ship.kind) : null;
  if (!cross?.from || !ship || !plan) return null;
  const b = world.config.crew.board;
  const top = masthead(ship, plan, b.mastHigh);
  // As far beyond the foot of her mast as it started short of it.
  const [dx, dy] = [top.x - cross.from.x, top.y - cross.from.y];
  // A pendulum: slow at both ends, quick through the middle.
  const s = u * u * (3 - 2 * u);
  const k = s * 1.7;
  const x = cross.from.x + dx * k;
  const y = cross.from.y + dy * k;
  const start = cross.from.height + b.swingLift;
  const low = plan.base + plan.rail + 5;
  // Off the planks it left in the first moments (and back onto them in the last), not at once.
  const off = Math.min(1, u / 0.3);
  const height = cross.from.height + (low + (start - low) * (2 * s - 1) ** 2 - cross.from.height) * off * off * (3 - 2 * off);
  const l = toDeck(ship, x, y);
  return { x, y, height, over: toRail(plan, l.x, l.z) < -1.5 };
}

/** One step on a line or a swing. True while it lasts. */
export function stepBoarding(world: World, crew: Crew, a: Actor, jump: boolean, dt: number) {
  const cross = a.cross!;
  const link = linkOf(crew, cross.ship);
  const ship = shipOf(world, cross.ship);
  const fall = () => {
    a.cross = null;
    a.busy = 0;
    a.mode = 'air';
  };
  if (!link || !ship?.alive) return fall();
  a.busy = Math.max(0, a.busy - dt);
  const t = 1 - a.busy / a.busyFor;
  if (cross.kind === 'rope') {
    const ends = ropeEnds(world, crew, link, cross.post);
    if (!ends || link.ropes[cross.post]!.cut) {
      // The line is gone from under the hands.
      tell(world, a, 'flop');
      return fall();
    }
    const [from, to] = cross.up ? [ends.ours, ends.theirs] : [ends.theirs, ends.ours];
    // A moment to get hold of it from where the pirate stood, then along it and a little way in over the far rail.
    const grab = Math.min(1, ((a.busyFor - a.busy) / ROPE_GRAB));
    const s = Math.max(0, (a.busyFor - a.busy - ROPE_GRAB) / (a.busyFor - ROPE_GRAB)) * (1 + ROPE_OVER / ends.long);
    const on = { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s, height: from.height + (to.height - from.height) * Math.min(1, s) - 6.5 - Math.sin(Math.min(1, s) * Math.PI) * 2.5 };
    const ease = grab * grab * (3 - 2 * grab);
    const start = cross.from ?? on;
    a.x = start.x + (on.x - start.x) * ease;
    a.z = start.y + (on.y - start.y) * ease;
    a.y = start.height + (on.height - start.height) * ease;
    a.face = Math.atan2(to.y - from.y, to.x - from.x);
    if (a.busy > 0) return;
    const target = cross.up ? ship : world.player;
    a.cross = null;
    a.prevX = a.x;
    a.prevZ = a.z;
    joinShip(a, target);
    a.mode = 'air';
    a.vy = 6;
    a.vx = a.vz = 0;
    tell(world, a, 'boarded');
    return;
  }
  // A swing: out, and if the hands never let go, back to where it began.
  const u = cross.back ? 1 - t : t;
  const at = swingAt(world, a, u);
  if (!at) return fall();
  const [px, pz, py] = [a.x, a.z, a.y];
  a.x = at.x;
  a.z = at.y;
  a.y = at.height;
  a.face = Math.atan2(at.y - pz, at.x - px) + (cross.back ? Math.PI : 0);
  if (jump && !cross.back) {
    // Let go: over her planks it is a landing, anywhere else it is the sea.
    a.cross = null;
    a.busy = 0;
    a.mode = 'air';
    a.vx = (a.x - px) / dt * 0.45;
    a.vz = (a.z - pz) / dt * 0.45;
    a.vy = Math.max(0, (a.y - py) / dt) * 0.4;
    tell(world, a, at.over ? 'release' : 'flop');
    return;
  }
  if (a.busy > 0) return;
  if (!cross.back) {
    cross.back = true;
    a.busy = a.busyFor;
    return;
  }
  // Home again, on the seat of its trousers.
  a.cross = null;
  a.prevX = a.x;
  a.prevZ = a.z;
  joinShip(a, world.player);
  a.mode = 'air';
  a.vx = a.vz = 0;
  a.vy = -8;
}

/** Nobody of hers is left standing on her deck. */
export const cleared = (crew: Crew, ship: number) => !crew.actors.some((a) => a.team === ship && a.mode !== 'away');

/** The hold of a cleared ship: what it pays, once. */
export function plunder(world: World, a: Actor, link: Link) {
  if (link.plundered) return;
  link.plundered = true;
  const at = placeOf(world, a);
  addScore(world, world.config.crew.board.plunderScore, 'chest', at.x, at.y, false);
  world.progress.owed.push('chest');
  tell(world, a, 'plunder');
}

/** Her seacocks opened: she goes down as ours. */
export function scuttle(world: World, a: Actor, link: Link) {
  const ship = shipOf(world, link.ship);
  if (!ship?.alive) return;
  tell(world, a, 'scuttle');
  destroyEnemy(world, ship, true, 'flood');
}

/** Grapnels: thrown at the word of whoever holds our wheel, or by a chaser that has come alongside; then the lines do their work. */
export function stepLinks(world: World, crew: Crew, order: boolean, dt: number) {
  const b = world.config.crew.board;
  const p = world.player;
  const mine = crew.decks[0]!;
  const holder = crew.actors.find((a) => a.id === mine.helm) ?? null;
  if (order && holder && p.alive) {
    const own = crew.links.find((l) => l.by === 'us');
    if (own) release(world, crew, own);
    else {
      const target = grappleTarget(world, crew);
      if (target) grapple(world, crew, target, 'us', holder);
    }
  }
  // A deck whose ship is under the water is nobody's any more.
  if (crew.decks.length > 1) {
    const gone = crew.decks.filter((d, i) => i > 0 && !shipOf(world, d.shipId));
    if (gone.length > 0) {
      crew.decks = crew.decks.filter((d) => !gone.includes(d));
      crew.actors = crew.actors.filter((a) => !gone.some((d) => d.shipId === a.team));
    }
  }
  for (const link of [...crew.links]) {
    const ship = shipOf(world, link.ship);
    const plan = ship ? deckOf(ship.kind) : null;
    if (!ship?.alive || !plan || !p.alive || link.ropes.every((r) => r.cut)) {
      release(world, crew, link);
      continue;
    }
    link.t += dt;
    // Hauled in until she lies alongside, bow to bow or bow to stern, whichever is nearer.
    const turn = Math.abs(wrapAngle(ship.heading - p.heading)) < Math.PI / 2 ? p.heading : p.heading + Math.PI;
    const gap = mine.plan.hullBeam + plan.hullBeam + b.gap;
    const want = toSea(p, 0, link.side * gap);
    const [dx, dy] = [want.x - ship.x, want.y - ship.y];
    const far = Math.hypot(dx, dy);
    const step = Math.min(far, b.pull * dt);
    if (far > 1e-6) {
      ship.x += (dx / far) * step;
      ship.y += (dy / far) * step;
    }
    ship.heading = wrapAngle(ship.heading + clamp(wrapAngle(turn - ship.heading), -b.swing * dt, b.swing * dt));
    ship.speed = 0;
    p.speed *= Math.max(0, 1 - b.brake * dt);
    const taut = far < 3 && Math.abs(wrapAngle(turn - ship.heading)) < 0.08;
    if (taut && !link.taut) world.events.push({ type: 'pirate', what: 'taut', actor: 0, kind: 'captain', mine: false, x: ship.x, y: ship.y, height: 0 });
    link.taut = taut;
  }
}

/** Where a boarder with nobody to fight goes: the end of a line on its own deck, and over it. */
export function boarderGoal(world: World, crew: Crew, a: Actor): { x: number; y: number; go: () => void } | null {
  const link = linkOf(crew, a.team);
  const b = world.config.crew.board;
  if (!link?.taut || link.t < b.boardAfter || a.ship !== link.ship) return null;
  // One at a time, and somebody stays to mind the ship.
  const crossing = crew.actors.filter((o) => o.team === a.team && o.mode !== 'away' && (o.ship !== link.ship || o.mode === 'cross'));
  const home = crew.actors.filter((o) => o.team === a.team && o.mode !== 'away' && o.ship === link.ship && o.mode !== 'cross');
  if (crossing.length >= b.boardParty || home[0]?.id !== a.id || home.length < 2) return null;
  const index = link.ropes.findIndex((r) => !r.cut);
  const ends = index < 0 ? null : ropeEnds(world, crew, link, index);
  if (!ends) return null;
  return { x: ends.theirs.x, y: ends.theirs.y, go: () => startRope(world, crew, a, link, index, false) };
}
