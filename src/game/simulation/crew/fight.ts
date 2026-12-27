import { clamp, wrapAngle } from '../math';
import { addScore } from '../scoring';
import { groundHeight } from '../terrain';
import type { World } from '../types';
import { placeOf, shipOf, tell } from './actors';
import { boarderGoal } from './board';
import { leavePost } from './posts';
import { dropChest } from './shore';
import { IDLE_INPUT, type Actor, type Crew, type PirateInput } from './types';

/**
 * Cutlass and pistol. A cut is one of a sequence of three, the third the heavy one; a blade held up
 * stops cuts from the front, parries the one that lands just after it went up, and is opened by the
 * third cut, a shove or a ball. Nobody dies: one of ours is carried off and comes back out of the
 * barrel, anybody else is beaten and stays away.
 */

export const maxHpOf = (world: World, a: Actor) => (a.team === 0 ? world.config.crew.fight.hp : world.config.crew.fight.guards.hp);

/** Somebody who can be hit, or fight. */
const up = (a: Actor) => a.mode !== 'away' && a.mode !== 'climb' && a.mode !== 'row';

/** Whoever of the other side is nearest to a spot of the sea chart, within `reach`. */
export function nearestFoe(world: World, crew: Crew, a: Actor, reach: number): { foe: Actor; far: number; way: number } | null {
  const here = placeOf(world, a);
  let best: { foe: Actor; far: number; way: number } | null = null;
  for (const o of crew.actors) {
    if ((o.team === 0) === (a.team === 0) || !up(o) || o.mode === 'swim') continue;
    const at = placeOf(world, o);
    const far = Math.hypot(at.x - here.x, at.y - here.y);
    if (far >= (best?.far ?? reach) || Math.abs(at.height - here.height) > 7) continue;
    best = { foe: o, far, way: Math.atan2(at.y - here.y, at.x - here.x) };
  }
  return best;
}

/** A push along the sea chart, into the frame the pirate stands in. */
function push(world: World, a: Actor, way: number, speed: number) {
  const ship = a.ship ? shipOf(world, a.ship) : null;
  const local = way - (ship?.heading ?? 0);
  a.vx = Math.cos(local) * speed;
  a.vz = Math.sin(local) * speed;
}

/** Turns the body to a direction of the sea chart. */
function turnTo(world: World, a: Actor, way: number, rate: number) {
  const ship = a.ship ? shipOf(world, a.ship) : null;
  a.face = wrapAngle(a.face + clamp(wrapAngle(way - (ship?.heading ?? 0) - a.face), -rate, rate));
}

/** Takes somebody out of the fight. */
export function beat(world: World, crew: Crew, a: Actor) {
  const c = world.config.crew;
  if (a.haul) dropChest(world, crew, a, true);
  if (a.mode === 'post') leavePost(world, crew, a);
  const at = placeOf(world, a);
  a.swing = a.guardT = a.draw = a.stun = 0;
  a.task = null;
  a.cross = null;
  a.vx = a.vz = a.vy = 0;
  a.mode = 'away';
  if (a.team === 0) {
    tell(world, a, 'down');
    a.busy = a.busyFor = c.respawnSec;
    a.hp = c.fight.hp;
    return;
  }
  tell(world, a, 'beaten');
  a.busy = a.busyFor = Infinity;
  addScore(world, c.fight.guards.score, 'bounty', at.x, at.y, false);
}

/** Damage that got through. */
function hurt(world: World, crew: Crew, t: Actor, amount: number, way: number, knock: number, stun: number) {
  t.hp -= amount;
  t.calm = 0;
  t.swing = 0;
  t.draw = 0;
  t.queued = false;
  t.stun = Math.max(t.stun, stun);
  if (t.mode === 'walk' || t.mode === 'air') push(world, t, way, knock);
  if (t.mode === 'post') leavePost(world, crew, t);
  tell(world, t, 'hit');
  if (t.hp <= 0) beat(world, crew, t);
}

/** A cut arrives. */
function cut(world: World, crew: Crew, a: Actor, n: number) {
  const f = world.config.crew.fight;
  const here = placeOf(world, a);
  for (const t of crew.actors) {
    if ((t.team === 0) === (a.team === 0) || !up(t)) continue;
    const at = placeOf(world, t);
    const far = Math.hypot(at.x - here.x, at.y - here.y);
    if (far > f.reach || Math.abs(at.height - here.height) > 7) continue;
    const way = Math.atan2(at.y - here.y, at.x - here.x);
    if (far > 2 && Math.abs(wrapAngle(way - here.face)) > f.arc) continue;
    if (t.dodge > 0) {
      tell(world, t, 'miss');
      continue;
    }
    const fronts = Math.abs(wrapAngle(at.face - (way + Math.PI))) < f.guardArc;
    if (t.guardT > 0 && fronts) {
      if (t.guardT <= f.parrySec) {
        // Caught on the blade the moment it came up: the one who cut is wide open.
        a.stun = f.parryStun;
        a.swing = 0;
        a.queued = false;
        a.combo = 0;
        push(world, a, way + Math.PI, f.blockPush);
        tell(world, t, 'parry');
        return;
      }
      if (n < 3) {
        push(world, t, way, f.blockPush);
        tell(world, t, 'block');
        continue;
      }
      // The heavy cut beats the blade down.
      t.guardT = 0;
      t.stun = Math.max(t.stun, f.breakStun);
      push(world, t, way, f.knock);
      tell(world, t, 'break');
      continue;
    }
    hurt(world, crew, t, f.damage[n - 1]!, way, n === 3 ? f.finisherKnock : f.knock, n === 3 ? f.finisherStun : 0);
  }
}

/** Both hands into somebody's chest: no damage, but it opens a guard and can send them over the rail. */
function shove(world: World, crew: Crew, a: Actor) {
  const f = world.config.crew.fight;
  const c = world.config.crew;
  a.shoveCool = f.shoveCool;
  tell(world, a, 'shove');
  const here = placeOf(world, a);
  for (const t of crew.actors) {
    if ((t.team === 0) === (a.team === 0) || !up(t) || t.dodge > 0) continue;
    const at = placeOf(world, t);
    const far = Math.hypot(at.x - here.x, at.y - here.y);
    const way = Math.atan2(at.y - here.y, at.x - here.x);
    if (far > f.shoveReach || Math.abs(at.height - here.height) > 7 || (far > 2 && Math.abs(wrapAngle(way - here.face)) > f.arc)) continue;
    t.guardT = 0;
    t.swing = 0;
    t.draw = 0;
    t.stun = Math.max(t.stun, f.shoveStun);
    t.calm = 0;
    if (t.mode === 'post') leavePost(world, crew, t);
    if (t.mode === 'walk') {
      // Off its feet: over a rail, if one is near.
      t.mode = 'air';
      t.vy = c.jump * f.shoveHop;
    }
    push(world, t, way, f.shovePush);
    tell(world, t, 'break');
  }
}

/** The one ball of the pistol. */
function fire(world: World, crew: Crew, a: Actor, aim: number) {
  const f = world.config.crew.fight;
  const p = f.pistol;
  a.loaded = false;
  a.reload = p.reloadSec;
  a.draw = 0;
  tell(world, a, 'shot');
  const here = placeOf(world, a);
  let best: Actor | null = null;
  let off = p.cone;
  for (const t of crew.actors) {
    if ((t.team === 0) === (a.team === 0) || !up(t) || t.dodge > 0) continue;
    const at = placeOf(world, t);
    const far = Math.hypot(at.x - here.x, at.y - here.y);
    if (far > p.range || far < 0.5) continue;
    // A wider cone close by: nobody misses a skeleton at arm's length.
    const miss = Math.abs(wrapAngle(Math.atan2(at.y - here.y, at.x - here.x) - aim)) - Math.atan2(world.config.crew.radius, far);
    if (miss >= off) continue;
    off = miss;
    best = t;
  }
  // It kicks.
  if (a.mode === 'walk') push(world, a, aim + Math.PI, p.recoil);
  if (!best) return void tell(world, a, 'miss');
  const at = placeOf(world, best);
  best.guardT = 0;
  hurt(world, crew, best, p.damage, Math.atan2(at.y - here.y, at.x - here.x), p.knock, f.finisherStun);
}

/**
 * One step of a pirate's fighting, before its legs move. Returns what the legs are still told: a stunned
 * pirate stands, one that cuts or guards shuffles.
 */
export function stepFight(world: World, crew: Crew, a: Actor, told: PirateInput, dt: number): PirateInput {
  const c = world.config.crew;
  const f = c.fight;
  if (a.mode === 'away') return told;
  a.calm += dt;
  if (a.calm > f.regenAfter && a.hp < maxHpOf(world, a)) a.hp = Math.min(maxHpOf(world, a), a.hp + f.regen * dt);
  a.dodgeCool = Math.max(0, a.dodgeCool - dt);
  a.shoveCool = Math.max(0, a.shoveCool - dt);
  const slow = a.team === 0 ? 1 : f.foeSlow;
  if (!a.loaded && a.swing === 0 && a.stun <= 0 && a.mode !== 'swim') {
    a.reload -= dt;
    if (a.reload <= 0) {
      a.loaded = true;
      tell(world, a, 'loaded');
    }
  }
  const still = { ...told, moveX: 0, moveY: 0, jump: false, run: false };
  if (a.stun > 0) {
    a.stun = Math.max(0, a.stun - dt);
    a.swing = a.guardT = a.draw = 0;
    return still;
  }
  if (a.dodge > 0) {
    a.dodge = Math.max(0, a.dodge - dt);
    if (a.mode === 'walk') {
      a.vx = a.dodgeX * f.dodgeSpeed;
      a.vz = a.dodgeZ * f.dodgeSpeed;
    }
    return { ...still, moveX: told.moveX, moveY: told.moveY };
  }
  const free = a.mode === 'walk' && a.busy <= 0 && !a.task && !a.haul && !a.carry;
  if (!free) {
    a.swing = a.guardT = a.draw = 0;
    a.queued = false;
    return told;
  }
  if (a.swing === 0) {
    a.chain = Math.max(0, a.chain - dt);
    if (a.chain <= 0) a.combo = 0;
  }
  const pull = Math.hypot(told.moveX, told.moveY);
  if (told.dodge && !a.held.dodge && a.dodgeCool <= 0 && a.swing === 0) {
    // Where the stick points; straight back with none.
    const ship = a.ship ? shipOf(world, a.ship) : null;
    const way = pull > 0.2 ? Math.atan2(told.moveY, told.moveX) - (ship?.heading ?? 0) : a.face + Math.PI;
    a.dodgeX = Math.cos(way);
    a.dodgeZ = Math.sin(way);
    a.dodge = f.dodgeSec;
    a.dodgeCool = f.dodgeCool;
    a.guardT = a.draw = 0;
    tell(world, a, 'dodge');
    return still;
  }
  // The pistol: levelled first, and that takes its time.
  if (told.shoot && !a.held.shoot && a.loaded && a.swing === 0 && a.draw === 0) {
    a.draw = 1e-6;
    a.guardT = 0;
    tell(world, a, 'aim');
  }
  if (a.draw > 0) {
    a.draw += dt;
    // Levelled at whoever stands more or less in front; with nobody there, where the eyes point.
    const near = nearestFoe(world, crew, a, f.pistol.range);
    const aim = near && Math.abs(wrapAngle(near.way - placeOf(world, a).face)) < f.assist ? near.way : told.aim;
    turnTo(world, a, aim, c.turn * dt);
    if (a.draw >= f.pistol.drawSec) fire(world, crew, a, aim);
    return { ...still, moveX: told.moveX * 0.3, moveY: told.moveY * 0.3 };
  }
  const guarding = !!told.guard && a.swing === 0;
  a.guardT = guarding ? a.guardT + dt : 0;
  const press = told.act && !a.held.act;
  if (press && guarding) {
    if (a.shoveCool <= 0) shove(world, crew, a);
  } else if (press && a.swing === 0) begin(world, crew, a, a.chain > 0 && a.combo < 3 ? a.combo + 1 : 1);
  else if (press && a.swing < 3) a.queued = true;
  if (a.swing > 0) {
    const n = a.swing;
    a.swingT += dt;
    if (!a.swingHit && a.swingT >= f.hitAt[n - 1]! * slow) {
      a.swingHit = true;
      cut(world, crew, a, n);
    }
    if (a.swing > 0 && a.swingT >= f.swingSec[n - 1]! * slow) {
      a.combo = n;
      a.swing = 0;
      if (a.queued && n < 3) begin(world, crew, a, n + 1);
      else a.chain = n < 3 ? f.chainSec : 0;
      if (n === 3) a.combo = 0;
    }
    return { ...still, moveX: told.moveX * 0.3, moveY: told.moveY * 0.3 };
  }
  if (guarding) return { ...told, moveX: told.moveX * f.guardPace, moveY: told.moveY * f.guardPace, run: false, jump: false };
  return told;
}

function begin(world: World, crew: Crew, a: Actor, n: number) {
  const f = world.config.crew.fight;
  a.swing = n;
  a.swingT = 0;
  a.swingHit = false;
  a.queued = false;
  a.guardT = 0;
  // The blade finds whoever is nearly in front: thumbs do not aim to the degree.
  const near = nearestFoe(world, crew, a, f.reach * 1.7);
  const here = placeOf(world, a);
  const way = near && Math.abs(wrapAngle(near.way - here.face)) < f.assist ? near.way : here.face;
  turnTo(world, a, way, 9);
  push(world, a, way, f.lunge * (n === 3 ? 1.5 : 1));
  tell(world, a, 'slash');
}

/** The next throw of a fighter's own dice, 0 to 1: the same fight from the same seed. */
function roll(a: Actor): number {
  const mind = a.mind!;
  mind.dice = (Math.imul(mind.dice ?? a.id * 7919, 1664525) + 1013904223) >>> 0;
  return mind.dice / 4294967296;
}

/**
 * What a pirate with a mind of its own does about an enemy: a guard by its chest and a boarder always,
 * a mate when somebody of the other side is on its deck. Null: nothing to fight, think of something else.
 */
export function fightThink(world: World, crew: Crew, a: Actor, dt: number): PirateInput | null {
  const mind = a.mind;
  if (!mind) return null;
  const f = world.config.crew.fight;
  const fighter = mind.role === 'guard' || mind.role === 'boarder';
  if (!fighter && (a.mode !== 'walk' || a.ship === 0)) return null;
  const here = placeOf(world, a);
  const out: PirateInput = { ...IDLE_INPUT, aim: here.face };
  if (a.mode !== 'walk') return fighter ? out : null;
  const { home } = mind;
  const near = nearestFoe(world, crew, a, fighter ? f.guards.alert : f.mates.alert);
  const foe = near && (!home || Math.hypot(here.x + Math.cos(near.way) * near.far - home.x, here.y + Math.sin(near.way) * near.far - home.y) < f.guards.leash) && (mind.role === 'guard' || near.foe.ship === a.ship) ? near : null;
  if (!foe) {
    mind.foe = 0;
    if (!fighter) return null;
    const over = mind.role === 'boarder' ? boarderGoal(world, crew, a) : null;
    if (over) {
      const far = Math.hypot(over.x - here.x, over.y - here.y);
      if (far < 4.5) over.go();
      else {
        out.moveX = (over.x - here.x) / far;
        out.moveY = (over.y - here.y) / far;
      }
    }
    if (home) {
      const far = Math.hypot(home.x - here.x, home.y - here.y);
      if (far > 5) {
        out.moveX = ((home.x - here.x) / far) * 0.8;
        out.moveY = ((home.y - here.y) / far) * 0.8;
      }
    }
    return out;
  }
  if (mind.foe !== foe.foe.id) {
    mind.foe = foe.foe.id;
    mind.wait = 0.5 + roll(a) * 0.5;
    mind.hits = 0;
    mind.block = 0;
    if (fighter) tell(world, a, 'alert');
  }
  out.aim = foe.way;
  mind.block = Math.max(0, (mind.block ?? 0) - dt);
  if (foe.far > f.reach * 0.75) {
    // Closes in; a guard stops where the water begins.
    const wet = a.ship === 0 && groundHeight(world, here.x + Math.cos(foe.way) * 5, here.y + Math.sin(foe.way) * 5) < 0.6;
    if (!wet) {
      out.moveX = Math.cos(foe.way);
      out.moveY = Math.sin(foe.way);
      out.run = foe.far > 22;
    }
    return out;
  }
  // Toe to toe: it turns to its enemy, and its dice say when it cuts and when it hides behind its blade.
  turnTo(world, a, foe.way, world.config.crew.turn * dt);
  if (mind.block > 0) {
    out.guard = true;
    return out;
  }
  if (a.swing > 0) {
    if ((mind.hits ?? 0) > 0 && !a.queued && a.swingHit) {
      out.act = !a.held.act;
      if (out.act) mind.hits = (mind.hits ?? 1) - 1;
    }
    return out;
  }
  if (mind.wait > 0) {
    mind.wait -= dt;
    return out;
  }
  const r = roll(a);
  const [low, high] = f.guards.pause;
  mind.wait = low + roll(a) * (high - low);
  if (r < f.guards.guardShare) {
    mind.block = 0.7 + r * 2;
    out.guard = true;
    return out;
  }
  mind.hits = r > 0.85 ? 2 : r > 0.6 ? 1 : 0;
  out.act = !a.held.act;
  if (!out.act) mind.wait = 0;
  return out;
}
