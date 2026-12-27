import { angleTo, clamp, wrapAngle } from '../math';
import { steerTowards } from '../ships';
import { clearShot } from '../terrain';
import { EMPTY_INPUT, type InputState, type Ship, type World } from '../types';
import { actorOf, placeOf, shipOf } from './actors';
import { floorAt, toRail, toSea, type DeckPlan } from './deck';
import { gunAt, muzzleOf, usable } from './posts';
import { IDLE_INPUT, type Actor, type Crew, type Manned, type Mind, type PirateInput } from './types';

/**
 * The heads of the pirates nobody plays. A mate gives itself the same input a player would: where to
 * walk, when to press the context button, where to point a gun. It has no other way to act.
 */

export const newMind = (role: Mind['role']): Mind => ({ role, goal: null, wait: 0, shy: 0, stuck: 0, best: Infinity, pep: 0, cheer: 0 });

/** Goals that are not a post of the plan: the hatch with an empty bucket, the rail with a full one. A hole is its own id. */
const SCOOP = -2;
const THROW = -3;

/** What the hull needs from a pair of free hands: a spot to walk to, or null. */
function hullWork(world: World, crew: Crew, deck: Manned, a: Actor, mind: Mind): Mind['goal'] {
  const c = world.config.crew.hull;
  if (a.carry) {
    // The nearer rail, where the deck is wide.
    const x = clamp(a.x, -12, 18);
    const side = a.z >= 0 ? 1 : -1;
    let z = side * 4;
    while (toRail(deck.plan, x, z + side) < -(c.railReach - 2.5)) z += side;
    return { x, z, post: THROW };
  }
  let best: Mind['goal'] = null;
  let near = Infinity;
  for (const hole of deck.holes) {
    // The carpenter's job, once the hole has been there for a while; anybody's who has just had a bucket in the face.
    if (!hole.open || (mind.role !== 'hand' && mind.pep <= 0) || hole.age < c.mateAfter) continue;
    if (crew.actors.some((o) => o !== a && o.task?.what === 'patch' && o.task.hole === hole.id)) continue;
    const d = Math.hypot(hole.x - a.x, hole.z - a.z);
    if (d >= near) continue;
    near = d;
    best = { x: hole.x, z: hole.z - Math.sign(hole.z) * 3, post: hole.id };
  }
  if (best) return best;
  if (deck.water > c.bailFrom) return { x: c.hatch[0] - 3, z: c.hatch[1] + (a.z >= 0 ? 3 : -3), post: SCOOP };
  return null;
}

/** The nearest enemy afloat within `reach` of a ship, or null. */
function nearestEnemy(world: World, ship: Ship, reach: number): Ship | null {
  let best: Ship | null = null;
  let near = reach * reach;
  for (const e of world.enemies) {
    // (Nobody fires into a ship that is lashed to ours, with our own people on her deck.)
    if (!e.alive || e.held) continue;
    const d2 = (e.x - ship.x) ** 2 + (e.y - ship.y) ** 2;
    if (d2 < near) {
      near = d2;
      best = e;
    }
  }
  return best;
}

/** True when the player's own pirate is not on this ship: nobody sails away from a captain in the water. */
function captainMissing(crew: Crew, deck: Manned): boolean {
  const seat = actorOf(crew, crew.seat);
  return !seat || seat.ship !== deck.shipId || seat.mode === 'climb' || seat.mode === 'away';
}

/**
 * What a mate at the wheel orders: it keeps the nearest enemy on the beam, at broadside range, and
 * fires what bears. With no enemy about, or the captain overboard, it lets the ship lose her way.
 */
export function sail(world: World, crew: Crew, deck: Manned, ship: Ship): InputState {
  const { mates } = world.config.crew;
  const { front, broadside } = world.config.player;
  const target = nearestEnemy(world, ship, mates.alarm);
  if (!target || deck.anchored || captainMissing(crew, deck)) {
    deck.orbit = 0;
    return EMPTY_INPUT;
  }
  const far = Math.hypot(target.x - ship.x, target.y - ship.y);
  const bearing = angleTo(ship.x, ship.y, target.x, target.y);
  const off = wrapAngle(bearing - ship.heading);
  // The side is chosen once and kept: a mate that changed its mind with every wave would weave.
  if (deck.orbit === 0 || (Math.sign(off) === -deck.orbit && Math.abs(off) > 0.7 && Math.abs(off) < 2.4)) deck.orbit = off >= 0 ? 1 : -1;
  // Closing in on a slant, then round it; too close, the bow swings away. One course that changes little by little with the distance.
  const k = far / mates.orbit;
  const slant = k >= 1.25 ? 0.55 : k >= 1 ? Math.PI / 2 + ((0.55 - Math.PI / 2) * (k - 1)) / 0.25 : k >= 0.6 ? 2.1 + ((Math.PI / 2 - 2.1) * (k - 0.6)) / 0.4 : 2.1;
  const want = bearing - deck.orbit * slant;
  // Well clear of the islands, and a steady hand: small errors are left alone.
  const steer = steerTowards(world, ship, want, 1.7);
  const turn = Math.abs(steer) < 0.08 ? 0 : steer;
  const clear = (reach: number) => far < reach && clearShot(world, ship.x, ship.y, target.x, target.y, reach);
  const sideReach = broadside.projectileSpeed * broadside.projectileLifetime * 0.95;
  return {
    ...EMPTY_INPUT,
    steer: { heading: ship.heading + turn * 0.125, thrust: mates.thrust },
    fireFront: Math.abs(off) < 0.12 && clear(front.projectileSpeed * front.projectileLifetime * 0.95),
    fireRight: Math.abs(off - Math.PI / 2) < 0.22 && clear(sideReach),
    fireLeft: Math.abs(off + Math.PI / 2) < 0.22 && clear(sideReach),
  };
}

/** The next spot to walk to on the way to (gx, gz): the goal itself, or an end of the stairs that lead to its floor. */
export function route(plan: DeckPlan, a: Actor, gx: number, gz: number, step: number): { x: number; z: number } {
  const there = floorAt(plan, gx, gz);
  if (Math.abs(there - a.y) <= step) return { x: gx, z: gz };
  const up = there > a.y;
  let best: { x: number; z: number } | null = null;
  let least = Infinity;
  for (const f of plan.floors) {
    if (f.to === undefined) continue;
    const z = (Math.max(f.z0, -plan.beam + 4) + Math.min(f.z1, plan.beam - 4)) / 2;
    const [low, high] = f.y < f.to ? [f.x0, f.x1] : [f.x1, f.x0];
    const [entry, exit] = up ? [low, high] : [high, low];
    const away = Math.sign(exit - entry);
    const on = a.x >= f.x0 && a.x <= f.x1 && a.z >= f.z0 && a.z <= f.z1;
    const before = { x: entry - away * 2.5, z };
    const cost = on ? 0 : Math.hypot(a.x - before.x, a.z - z) + Math.hypot(gx - exit, gz - z);
    if (cost >= least) continue;
    least = cost;
    best = on || Math.hypot(a.x - before.x, a.z - z) < 2 ? { x: exit + away * 3, z } : before;
  }
  return best ?? { x: gx, z: gz };
}

/** A gun of this deck that bears on a point of the sea, the nearest free one to the mate; -1 when none does. */
function gunFor(a: Actor, deck: Manned, ship: Ship, target: Ship): number {
  let best = -1;
  let near = Infinity;
  deck.plan.posts.forEach((post, index) => {
    const gun = post.kind === 'gun' ? gunAt(deck, index) : null;
    if (!gun || (gun.actor !== 0 && gun.actor !== a.id)) return;
    const at = toSea(ship, post.x, post.z);
    const off = wrapAngle(angleTo(at.x, at.y, target.x, target.y) - ship.heading - post.face);
    if (Math.abs(off) > (post.arc ?? 1) - 0.12) return;
    const d = Math.hypot(post.standX - a.x, post.standZ - a.z);
    if (d < near) {
      near = d;
      best = index;
    }
  });
  return best;
}

/** One step of thought. Returns what the mate's hands and feet are told. */
export function think(world: World, crew: Crew, a: Actor, dt: number): PirateInput {
  const mind = a.mind!;
  const { crew: c } = world.config;
  const { mates, swivel } = c;
  mind.shy = Math.max(0, mind.shy - dt);
  mind.wait = Math.max(0, mind.wait - dt);
  const deck = crew.decks[0]!;
  const ship = shipOf(world, deck.shipId);
  const here = placeOf(world, a);
  const out: PirateInput = { ...IDLE_INPUT, aim: here.face };
  if (!ship?.alive) return out;
  // A button acts when it goes down: a mate presses it on every other step until it has worked.
  const press = () => {
    out.use = !a.held.use;
  };

  if (a.mode === 'swim') {
    // Back to the nearest ladder.
    let near = Infinity;
    for (const post of deck.plan.posts) {
      if (post.kind !== 'ladder') continue;
      const at = toSea(ship, post.x, post.z);
      const d = Math.hypot(at.x - here.x, at.y - here.y);
      if (d >= near) continue;
      near = d;
      out.moveX = (at.x - here.x) / (d || 1);
      out.moveY = (at.y - here.y) / (d || 1);
    }
    if (usable(world, crew, a)?.what === 'ladder') press();
    return out;
  }
  if (a.ship !== deck.shipId || (a.mode !== 'walk' && a.mode !== 'post')) return out;

  const enemy = nearestEnemy(world, ship, mates.alarm);
  const reach = swivel.projectileSpeed * swivel.projectileLifetime;

  if (a.mode === 'post') {
    const post = deck.plan.posts[a.post]!;
    if (post.kind === 'wheel') {
      // Stays while there is something to steer for; the player takes the wheel by asking for it.
      if (enemy || captainMissing(crew, deck) || ship.speed > 12) mind.wait = mates.lingerSec;
      else if (mind.wait <= 0) press();
      return out;
    }
    const gun = gunAt(deck, a.post)!;
    const bears = enemy ? gunFor(a, deck, ship, enemy) : -1;
    if (!enemy || bears !== a.post) {
      if (enemy && bears >= 0) mind.wait = 0;
      else if (enemy) mind.wait = Math.max(mind.wait, 0.5);
      if (mind.wait <= 0) press();
      return out;
    }
    mind.wait = mates.lingerSec;
    const from = muzzleOf(ship, post, gun);
    const far = Math.hypot(enemy.x - from.x, enemy.y - from.y);
    // Aimed at where the target will be when the ball gets there.
    const lead = far / swivel.projectileSpeed;
    const tx = enemy.x + Math.cos(enemy.heading) * enemy.speed * lead;
    const ty = enemy.y + Math.sin(enemy.heading) * enemy.speed * lead;
    out.aim = angleTo(from.x, from.y, tx, ty);
    out.act = far < reach * 0.92 && Math.abs(wrapAngle(out.aim - from.angle)) < 0.06 && clearShot(world, from.x, from.y, tx, ty, reach);
    return out;
  }

  /* ---- on foot: pick something to do */
  if (mind.shy <= 0 && a.busy <= 0) {
    const wheel = deck.plan.posts.findIndex((p) => p.kind === 'wheel');
    const needed = enemy !== null || ship.speed > 30 || captainMissing(crew, deck);
    if (mind.role === 'mate' && wheel >= 0 && deck.helm === 0 && deck.helmFree >= mates.helmAfter && needed) {
      const post = deck.plan.posts[wheel]!;
      mind.goal = { x: post.standX, z: post.standZ, post: wheel };
    } else if (mind.role === 'gunner' && enemy && Math.hypot(enemy.x - ship.x, enemy.y - ship.y) < reach + 160) {
      const index = gunFor(a, deck, ship, enemy);
      if (index >= 0 && mind.goal?.post !== index) {
        const post = deck.plan.posts[index]!;
        mind.goal = { x: post.standX, z: post.standZ, post: index };
      } else if (index < 0 && mind.goal && mind.goal.post >= 0) {
        mind.goal = null;
      }
    } else if (mind.goal && mind.goal.post >= 0 && deck.plan.posts[mind.goal.post]?.kind === 'gun' && !enemy) {
      mind.goal = null;
    }
    // Nothing at the wheel or the guns to do: the hull comes next, before any stroll.
    const posted = mind.goal !== null && mind.goal.post >= 0 && mind.goal.post < deck.plan.posts.length;
    if (!posted) {
      const work = hullWork(world, crew, deck, a, mind);
      if (work && mind.goal?.post !== work.post) {
        mind.goal = work;
        mind.stuck = 0;
      } else if (!work && mind.goal && mind.goal.post !== -1) mind.goal = null;
    }
  }
  mind.pep = Math.max(0, mind.pep - dt);
  if (mind.cheer > 0) {
    // A chest has come aboard: a jump for joy, each in its own time.
    mind.cheer -= dt;
    out.jump = mind.cheer <= 0;
    return out;
  }
  if (a.task) return out;
  if (!mind.goal) {
    if (mind.wait > 0) return out;
    // A stroll to another berth, a little beside it.
    const berth = deck.plan.berths[Math.floor(world.rng() * deck.plan.berths.length)]!;
    const x = berth.x + (world.rng() - 0.5) * 8;
    const z = berth.z + (world.rng() - 0.5) * 8;
    if (toRail(deck.plan, x, z) > -c.radius - 1) return out;
    mind.goal = { x, z, post: -1 };
    mind.stuck = 0;
  }
  const { goal } = mind;
  const far = Math.hypot(goal.x - a.x, goal.z - a.z);
  const level = Math.abs(floorAt(deck.plan, goal.x, goal.z) - a.y) <= c.stepDeck;
  if (far < (goal.post >= 0 ? 2.2 : 1.5) && level) {
    if (goal.post === SCOOP || goal.post === THROW) {
      if (usable(world, crew, a)?.what === (goal.post === SCOOP ? 'scoop' : 'throw')) press();
      else mind.goal = null;
    } else if (goal.post >= 0) {
      const use = usable(world, crew, a);
      if (use && use.post === goal.post && use.what !== 'leave') press();
      else if (!use || use.post !== goal.post) mind.goal = null; // somebody else got there first
    } else {
      mind.goal = null;
      mind.wait = mates.idleSec[0] + world.rng() * (mates.idleSec[1] - mates.idleSec[0]);
    }
    return out;
  }
  const next = route(deck.plan, a, goal.x, goal.z, c.stepDeck);
  let dx = next.x - a.x;
  let dz = next.z - a.z;
  const long = Math.hypot(dx, dz) || 1;
  dx /= long;
  dz /= long;
  // Round a mast instead of into it.
  for (const p of deck.plan.pillars) {
    const [px, pz] = [p.x - a.x, p.z - a.z];
    const d = Math.hypot(px, pz);
    if (d > p.r + c.radius + 3 || px * dx + pz * dz <= 0) continue;
    // Dead ahead it always goes round the same side, or it would dither in front of it.
    const side = (px * dz - pz * dx) / d > -0.25 ? 1 : -1;
    dx += (-pz / d) * side * 1.1;
    dz += (px / d) * side * 1.1;
  }
  const cos = Math.cos(ship.heading);
  const sin = Math.sin(ship.heading);
  out.moveX = dx * cos - dz * sin;
  out.moveY = dx * sin + dz * cos;
  out.run = (goal.post >= 0 && far > 12) || (goal.post < -1 && far > 6) || mind.pep > 0;
  // No headway for a while: the goal is given up, and the next one may be easier to reach.
  // (Two pirates who meet on a stair shove each other without getting anywhere: speed alone would not tell.)
  if (mind.stuck === 0) mind.best = far + 1;
  if (far < mind.best - 0.5) {
    mind.best = far;
    mind.stuck = dt;
  } else mind.stuck += dt;
  if (mind.stuck > 1.6) {
    mind.goal = null;
    mind.stuck = 0;
    // Not both at once, or they would meet again at the same step.
    mind.wait = 0.4 + (a.id % 4) * 0.7;
    out.moveX = -out.moveX;
    out.moveY = -out.moveY;
  }
  return out;
}
