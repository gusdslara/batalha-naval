import { spawnProjectile } from '../combat';
import { clamp, wrapAngle } from '../math';
import type { Ship, World } from '../types';
import { actorOf, deckOfShip, shipOf, startClimb, tell } from './actors';
import { cleared, linkOf, plunder, ropeNear, scuttle, startRope, startSwing, swingNear } from './board';
import { floorAt, toSea, type Post, type PostKind } from './deck';
import { hullUse, startTask } from './hull';
import { disembark, dropChest, embark, ladderNearBoat, launchBoat, lootUse, plankFootNear, plankOf, startCross, stowBoat, stowChest, turnCapstan } from './shore';
import type { Actor, Crew, GunState, Manned, PirateInput } from './types';

/** What the context button would do for a pirate right now. */
export interface Use {
  what: PostKind | 'leave' | 'patch' | 'scoop' | 'throw' | 'weigh' | 'dive' | 'launch' | 'embark' | 'ashore' | 'dig' | 'lift' | 'drop' | 'stow' | 'rope' | 'cut' | 'swing' | 'plunder' | 'scuttle';
  deck: Manned;
  /** Index of the post in the plan of that ship; for a patch, the id of the hole; for treasure, the id of the chest. */
  post: number;
}

export const gunAt = (deck: Manned, post: number): GunState | null => deck.guns.find((g) => g.post === post) ?? null;

/** Who stands at a post, or 0. */
function holderOf(deck: Manned, index: number, post: Post): number {
  if (post.kind === 'wheel') return deck.helm;
  if (post.kind === 'gun') return gunAt(deck, index)?.actor ?? 0;
  return 0;
}

/**
 * The one thing in reach that the context button would act on: the post a pirate holds (to leave it),
 * the nearest free wheel or gun on its deck, or a ladder beside a swimmer. A post held by a mate is
 * handed over to a player; one held by a player is not for the taking.
 */
export function usable(world: World, crew: Crew, a: Actor): Use | null {
  const { reach } = world.config.crew;
  if (a.mode === 'post') {
    const deck = deckOfShip(crew, a.ship);
    return deck ? { what: 'leave', deck, post: a.post } : null;
  }
  if (a.mode === 'row') {
    const ladder = ladderNearBoat(world, crew);
    return ladder ? { what: 'ladder', ...ladder } : { what: 'ashore', deck: crew.decks[0]!, post: -1 };
  }
  // Treasure first: a chest on the back is set down or stowed, one at the feet is dug out or lifted.
  const ashore = world.config.crew.shore.enabled;
  const loot = ashore && a.mode === 'walk' && a.busy <= 0 && !a.task ? lootUse(world, crew, a) : null;
  if (a.mode === 'walk' && a.busy <= 0 && !a.task) {
    if (loot && loot.what !== 'drop') return { what: loot.what, deck: crew.decks[0]!, post: loot.chest };
    if (!a.ship) {
      const plank = ashore ? plankFootNear(world, crew, a) : null;
      if (plank) return { what: 'plank', ...plank };
      const { boat } = crew;
      if (boat.afloat && !boat.rower && !a.mind && Math.hypot(boat.x - a.x, boat.y - a.z) < reach * 1.6) return { what: 'embark', deck: crew.decks[0]!, post: -1 };
      return loot ? { what: loot.what, deck: crew.decks[0]!, post: loot.chest } : null;
    }
  }
  if (a.mode === 'walk' && a.ship && a.busy <= 0) {
    const deck = deckOfShip(crew, a.ship);
    if (!deck) return null;
    if (a.task) return null;
    if (a.mind === null && !a.haul && !a.carry) {
      // Lines to another ship: cut theirs, cross ours; the mast to swing from; and on her cleared deck, her hold and her seacocks.
      const line = ropeNear(world, crew, a);
      if (line) return { what: line.link.by === 'them' && line.toThem ? 'cut' : 'rope', deck, post: line.index };
      if (swingNear(world, crew, a)) return { what: 'swing', deck, post: -1 };
      const link = linkOf(crew, a.ship);
      if (link && cleared(crew, a.ship)) {
        const [hx, hz] = world.config.crew.hull.hatch;
        // Down her hatch: first what she carries, then her seacocks.
        if (Math.hypot(a.x - hx, a.z - hz) < world.config.crew.shore.hatchReach) return { what: link.plundered ? 'scuttle' : 'plunder', deck, post: -1 };
      }
    }
    // Nothing else on a deck that is not ours is for our hands.
    if (deck.shipId !== crew.decks[0]!.shipId) return null;
    // A hole in the planks or a bucket in the hands comes before everything else.
    const work = hullUse(world, crew, deck, a);
    if (work && work.what !== 'scoop') return { ...work, deck };
    let best: Use | null = work ? { ...work, deck } : null;
    let near = reach;
    const ship = shipOf(world, deck.shipId);
    deck.plan.posts.forEach((post, index) => {
      if (post.kind === 'barrel') return;
      // The capstan, the planks and the canoe are for a player's hands; a chest on the back keeps them off wheel and guns.
      const shore = post.kind === 'capstan' || post.kind === 'plank' || post.kind === 'ladder';
      if (shore ? !ashore || a.mind !== null || (post.kind === 'plank' && !deck.anchored) || (post.kind === 'ladder' && (crew.boat.afloat || a.haul !== 0 || deck.shipId !== crew.decks[0]!.shipId)) : a.haul !== 0) return;
      if (Math.abs(floorAt(deck.plan, post.standX, post.standZ) - a.y) > 3) return;
      const d = Math.min(Math.hypot(post.standX - a.x, post.standZ - a.z), shore ? Infinity : Math.hypot(post.x - a.x, post.z - a.z));
      const holder = actorOf(crew, holderOf(deck, index, post));
      if (d >= (shore ? Math.min(near, reach * 0.75) : near) || (holder && (holder.mind === null || a.mind !== null))) return;
      near = d;
      const what = post.kind === 'capstan' ? (deck.anchored ? 'weigh' : 'capstan') : post.kind === 'ladder' ? 'launch' : post.kind === 'plank' && ship && !plankOf(world, deck, ship, index)?.lands ? 'dive' : post.kind;
      best = { what, deck, post: index };
    });
    return best;
  }
  if (a.mode === 'swim') {
    const { boat } = crew;
    if (boat.afloat && !boat.rower && !a.mind && Math.hypot(boat.x - a.x, boat.y - a.z) < reach * 1.6) return { what: 'embark', deck: crew.decks[0]!, post: -1 };
    let best: Use | null = null;
    let near = reach * 1.5;
    for (const deck of crew.decks) {
      const ship = shipOf(world, deck.shipId);
      if (!ship?.alive) continue;
      deck.plan.posts.forEach((post, index) => {
        if (post.kind !== 'ladder') return;
        const at = toSea(ship, post.x, post.z);
        const d = Math.hypot(at.x - a.x, at.y - a.z);
        if (d >= near) return;
        near = d;
        best = { what: 'ladder', deck, post: index };
      });
    }
    return best;
  }
  return null;
}

/** Takes the hands off a post. The pirate stays where it stood. */
export function leavePost(world: World, crew: Crew, a: Actor) {
  if (a.mode !== 'post') return;
  const deck = deckOfShip(crew, a.ship);
  if (deck) {
    if (deck.helm === a.id) {
      deck.helm = 0;
      deck.helmFree = 0;
      world.events.push({ type: 'helm', ship: deck.shipId, actor: 0, mine: false });
    }
    for (const gun of deck.guns) if (gun.actor === a.id) gun.actor = 0;
  }
  a.mode = 'walk';
  a.post = -1;
  tell(world, a, 'unpost');
}

function takePost(world: World, crew: Crew, a: Actor, { deck, post: index }: Use) {
  const post = deck.plan.posts[index]!;
  const holder = actorOf(crew, holderOf(deck, index, post));
  if (holder) {
    // A mate makes room, and keeps its hands to itself for a while.
    leavePost(world, crew, holder);
    if (holder.mind) holder.mind.shy = world.config.crew.mates.shySec;
  }
  a.mode = 'post';
  a.post = index;
  a.task = null;
  a.x = post.standX;
  a.z = post.standZ;
  a.y = floorAt(deck.plan, post.standX, post.standZ);
  a.vx = a.vz = a.vy = 0;
  a.face = post.face;
  if (post.kind === 'wheel') {
    deck.helm = a.id;
    world.events.push({ type: 'helm', ship: deck.shipId, actor: a.id, mine: a.id === crew.seat });
  } else {
    const gun = gunAt(deck, index);
    if (gun) gun.actor = a.id;
  }
  tell(world, a, 'post');
}

/** The context button went down. */
export function interact(world: World, crew: Crew, a: Actor) {
  const use = usable(world, crew, a);
  if (!use) return;
  const home = shipOf(world, use.deck.shipId);
  if (use.what === 'rope' || use.what === 'cut') {
    const line = ropeNear(world, crew, a);
    if (!line) return;
    if (use.what === 'rope') return startRope(world, crew, a, line.link, line.index, line.toThem);
    line.link.ropes[line.index]!.cut = true;
    return tell(world, a, 'cutrope');
  }
  if (use.what === 'swing') {
    const link = swingNear(world, crew, a);
    return link ? startSwing(world, a, link) : undefined;
  }
  if (use.what === 'plunder' || use.what === 'scuttle') {
    const link = linkOf(crew, a.ship);
    if (link) (use.what === 'plunder' ? plunder : scuttle)(world, a, link);
    return;
  }
  if (use.what === 'leave') leavePost(world, crew, a);
  else if (use.what === 'capstan' || use.what === 'weigh') turnCapstan(world, use.deck, a);
  else if (use.what === 'plank' || use.what === 'dive') {
    if (home) startCross(world, a, use.deck, home, use.post, a.ship === 0);
  } else if (use.what === 'launch') {
    if (home) launchBoat(world, crew, a, use.deck, home, use.post);
  } else if (use.what === 'embark') embark(world, crew, a);
  else if (use.what === 'ashore') disembark(world, crew, a);
  else if (use.what === 'dig' || use.what === 'lift') {
    a.vx = a.vz = 0;
    a.task = { what: use.what, chest: use.post, t: 0 };
  } else if (use.what === 'drop') dropChest(world, crew, a);
  else if (use.what === 'stow') stowChest(world, crew, a);
  else if (use.what === 'ladder' && a.mode === 'row') {
    if (home) stowBoat(world, crew, a, use.post, home);
  }
  else if (use.what === 'patch' || use.what === 'scoop' || use.what === 'throw') startTask(world, crew, a, use.what, use.post);
  else if (use.what === 'ladder') {
    const ship = shipOf(world, use.deck.shipId);
    if (ship) startClimb(world, a, use.post, ship);
  } else takePost(world, crew, a, use);
}

/** Where a gun's muzzle is on the sea chart, and the way it points. */
export function muzzleOf(ship: Ship, post: Post, gun: GunState): { x: number; y: number; angle: number } {
  const turn = post.face + gun.yaw;
  const at = toSea(ship, post.x + Math.cos(turn) * 5, post.z + Math.sin(turn) * 5);
  return { ...at, angle: wrapAngle(ship.heading + turn) };
}

/** Guns reload by themselves; a manned one follows the eyes of its gunner and fires at its word. */
export function stepGuns(world: World, crew: Crew, inputs: ReadonlyMap<number, PirateInput>, dt: number) {
  const { swivel } = world.config.crew;
  for (const deck of crew.decks) {
    const ship = shipOf(world, deck.shipId);
    if (!ship?.alive) continue;
    for (const gun of deck.guns) {
      gun.cooldown = Math.max(0, gun.cooldown - dt);
      const gunner = actorOf(crew, gun.actor);
      if (!gunner) continue;
      const post = deck.plan.posts[gun.post]!;
      const input = inputs.get(gunner.id);
      if (!input) continue;
      const want = clamp(wrapAngle(input.aim - ship.heading - post.face), -(post.arc ?? 1), post.arc ?? 1);
      gun.yaw += clamp(want - gun.yaw, -swivel.slew * dt, swivel.slew * dt);
      gunner.face = post.face + gun.yaw;
      if (!input.act || gun.cooldown > 0) continue;
      gun.cooldown = swivel.cooldown;
      const { x, y, angle } = muzzleOf(ship, post, gun);
      const mine = ship.kind === 'player';
      spawnProjectile(world, mine ? 'player' : 'enemy', mine ? 'swivel' : 'enemy', ship.id, x, y, angle, swivel.projectileSpeed, swivel.projectileLifetime, swivel.damage, 0, floorAt(deck.plan, post.standX, post.standZ) + 6);
      world.events.push({ type: 'fired', shipId: ship.id, kind: ship.kind, weapon: mine ? 'swivel' : 'enemy', x, y, angle, gunner: gunner.id });
    }
  }
}
