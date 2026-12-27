import { createRng } from '../random';
import { EMPTY_INPUT, type InputState, type World } from '../types';
import { actorOf, holdActor, keepApart, moveActor, placeOf, shipOf, tell } from './actors';
import { deckOf, floorAt, type DeckPlan } from './deck';
import { stepLinks } from './board';
import { beat, fightThink, stepFight } from './fight';
import { stepHull, stepTask } from './hull';
import { newMind, sail, think } from './mates';
import { interact, leavePost, stepGuns } from './posts';
import { buryLoot, dropChest, nearHelp, newBoat, stepBoat, stepLootTask } from './shore';
import { groundHeight } from '../terrain';
import { IDLE_INPUT, UNHURT, type Actor, type Crew, type Manned, type Mind, type PirateInput, type PirateKind } from './types';

export * from './types';
export { actorOf, deckOfShip, placeOf, shipOf } from './actors';
export { deckOf, floorAt, toDeck, toRail, toSea, type DeckPlan, type Post, type PostKind } from './deck';
export { gunAt, muzzleOf, usable, type Use } from './posts';
export { openHoles, strainHull, weighed } from './hull';
export { chestOf, plankOf, type Plank } from './shore';
export { maxHpOf, nearestFoe } from './fight';
export { boardsInstead, cleared, grapple, grappleTarget, linkOf, ropeEnds, swingAt } from './board';

const MATES: readonly PirateKind[] = ['brute', 'beanpole', 'oldsalt', 'cook', 'gunner', 'kid', 'skeleton'];
const ROLES: ReadonlyArray<Mind['role']> = ['mate', 'gunner', 'hand'];

function makeActor(id: number, kind: PirateKind, team: number, shipId: number, plan: DeckPlan, x: number, z: number, role: Mind['role']): Actor {
  const y = floorAt(plan, x, z);
  const mind = newMind(role);
  return {
    id, kind, team, ship: shipId, x, z, y, vx: 0, vz: 0, vy: 0, face: 0, prevX: x, prevZ: z, prevY: y, prevFace: 0,
    mode: 'walk', post: -1, busy: 0, busyFor: 0, soaked: 0, task: null, carry: false, haul: 0, cross: null, adrift: 0, held: { ...IDLE_INPUT }, mind, ownMind: mind,
    hp: 0, ...UNHURT,
  };
}

/** The skeletons that stand by every buried chest, on dry ground around it. */
function postGuards(world: World, crew: Crew) {
  const { guards } = world.config.crew.fight;
  const plan = deckOf('player')!;
  for (const chest of crew.loot) {
    for (let i = 0; i < guards.perChest; i++) {
      const turn = chest.beach.inland + 0.9 + i * 1.7;
      let [x, y] = [chest.x + Math.cos(turn) * 9, chest.y + Math.sin(turn) * 9];
      if (groundHeight(world, x, y) < 1.5) [x, y] = [chest.x + Math.cos(chest.beach.inland) * (3 + i * 3), chest.y + Math.sin(chest.beach.inland) * (3 + i * 3)];
      const guard = makeActor(world.nextId++, 'skeleton', 1, 0, plan, 0, 0, 'guard');
      guard.x = guard.prevX = x;
      guard.z = guard.prevZ = y;
      guard.y = guard.prevY = Math.max(0, groundHeight(world, x, y));
      guard.face = guard.prevFace = chest.beach.inland + Math.PI;
      guard.hp = guards.hp;
      guard.ownMind.home = { x, y };
      crew.actors.push(guard);
    }
  }
}

/**
 * The crew of a voyage: the captain at the wheel, where the player starts, and mates drawn from the
 * cast by the seed. Null for a ship nobody can walk on.
 */
export function createCrew(world: World): Crew | null {
  const plan = deckOf('player');
  if (!plan) return null;
  const { mates } = world.config.crew;
  // A stream of its own: the crew of a seed does not depend on what else the match draws.
  const rng = createRng((world.seed ^ 0x51ed270b) >>> 0);
  const pool = [...MATES];
  for (let i = pool.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [pool[i], pool[k]] = [pool[k]!, pool[i]!];
  }
  const shipId = world.player.id;
  const deck: Manned = {
    shipId,
    plan,
    helm: 0,
    helmFree: 0,
    guns: plan.posts.flatMap((post, index) => (post.kind === 'gun' ? [{ post: index, yaw: 0, cooldown: 0, actor: 0 }] : [])),
    holes: [],
    water: 0,
    strain: 0,
    holed: 0,
    anchored: false,
    orbit: 0,
  };
  const wheel = plan.posts.findIndex((p) => p.kind === 'wheel');
  const captain = makeActor(world.nextId++, 'captain', 0, shipId, plan, plan.posts[wheel]!.standX, plan.posts[wheel]!.standZ, 'hand');
  captain.mode = 'post';
  captain.post = wheel;
  captain.mind = null;
  deck.helm = captain.id;
  const actors = [captain];
  for (let i = 0; i < mates.count; i++) {
    const berth = plan.berths[(i + 1) % plan.berths.length]!;
    const mate = makeActor(world.nextId++, pool[i % pool.length]!, 0, shipId, plan, berth.x, berth.z, ROLES[i % ROLES.length]!);
    mate.face = mate.prevFace = (rng() - 0.5) * 4;
    mate.ownMind.wait = 1 + rng() * 3;
    actors.push(mate);
  }
  for (const a of actors) a.hp = world.config.crew.fight.hp;
  const crew: Crew = { actors, decks: [deck], seat: captain.id, boat: newBoat(world.nextId++), loot: buryLoot(world), stowed: 0, links: [], lastLink: -1e9 };
  postGuards(world, crew);
  return crew;
}

/** The player lets go of one pirate and takes the next of the crew that is there to be taken. */
function swapSeat(world: World, crew: Crew) {
  const mine = crew.actors.filter((a) => a.team === 0);
  const at = mine.findIndex((a) => a.id === crew.seat);
  for (let i = 1; i < mine.length; i++) {
    const next = mine[(at + i) % mine.length]!;
    if (next.mode === 'away') continue;
    const old = mine[at];
    if (old) {
      old.mind = old.ownMind;
      old.mind.goal = null;
      old.mind.wait = 1.5;
      old.mind.shy = 0;
    }
    next.mind = null;
    crew.seat = next.id;
    tell(world, next, 'swap');
    const deck = crew.decks.find((d) => d.helm === next.id || d.helm === old?.id);
    if (deck) world.events.push({ type: 'helm', ship: deck.shipId, actor: deck.helm, mine: deck.helm === next.id });
    return;
  }
}

const inputs = new Map<number, PirateInput>();
let grappleAsked = false;

/**
 * First half of a step, before the ships move: every pirate gets its input, context buttons are
 * answered, and whoever holds the wheel of the player's ship says how she sails. Returns that order.
 */
export function stepCrewMinds(world: World, crew: Crew, input: InputState, dt: number): InputState {
  for (const a of crew.actors) holdActor(a);
  if (input.swap) swapSeat(world, crew);
  grappleAsked = !!input.grapple;
  inputs.clear();
  for (const a of crew.actors) {
    if (a.mode === 'away') continue;
    const told = a.id === crew.seat ? (input.pirate ?? IDLE_INPUT) : a.mind ? (fightThink(world, crew, a, dt) ?? think(world, crew, a, dt)) : IDLE_INPUT;
    inputs.set(a.id, told);
    if (told.use && !a.held.use) interact(world, crew, a);
  }
  const deck = crew.decks[0]!;
  const holder = actorOf(crew, deck.helm);
  deck.helmFree = holder ? 0 : deck.helmFree + dt;
  const ship = shipOf(world, deck.shipId);
  if (!holder || !ship) return { ...EMPTY_INPUT, choose: input.choose };
  if (holder.id === crew.seat) return input;
  return { ...sail(world, crew, deck, ship), choose: input.choose };
}

/** A pirate left in the sea is fished out after a while, and comes back out of the barrel on deck. */
function mindTheSea(world: World, crew: Crew, a: Actor, dt: number) {
  const { crew: c } = world.config;
  const deck = crew.decks[0]!;
  const ship = shipOf(world, deck.shipId);
  // Only our own are fished out and come back.
  if (a.team !== 0) return;
  if (a.mode === 'away') {
    a.busy -= dt;
    if (a.busy > 0 || !ship?.alive) return;
    const barrel = deck.plan.posts.find((p) => p.kind === 'barrel') ?? deck.plan.posts[0]!;
    a.ship = ship.id;
    a.x = a.prevX = barrel.standX;
    a.z = a.prevZ = barrel.standZ;
    a.y = a.prevY = floorAt(deck.plan, a.x, a.z) + 3;
    a.face = a.prevFace = barrel.face;
    a.vx = a.vz = 0;
    a.vy = c.popUp;
    a.mode = 'air';
    a.busy = 0;
    a.soaked = c.soakedSec;
    a.adrift = 0;
    tell(world, a, 'back');
    return;
  }
  if (a.mode !== 'swim') return;
  const at = placeOf(world, a);
  const far = ship?.alive ? Math.hypot(at.x - ship.x, at.y - ship.y) : Infinity;
  // Nobody is fished out within a swim of a beach or of the canoe.
  a.adrift = far > c.rescueFar && nearHelp(world, crew, at.x, at.y) > c.shore.landNear ? a.adrift + dt : 0;
  if (a.adrift < c.rescueSec) return;
  tell(world, a, 'fished');
  if (a.haul) dropChest(world, crew, a, true);
  a.mode = 'away';
  a.busy = a.busyFor = c.respawnSec;
  a.vx = a.vz = a.vy = 0;
}

/** Second half of a step, after the ships have moved: guns, legs, and the sea. */
export function stepCrewBodies(world: World, crew: Crew, dt: number) {
  stepLinks(world, crew, grappleAsked, dt);
  grappleAsked = false;
  stepGuns(world, crew, inputs, dt);
  stepBoat(world, crew, inputs, dt);
  for (const a of crew.actors) {
    let told = inputs.get(a.id) ?? IDLE_INPUT;
    a.soaked = Math.max(0, a.soaked - dt);
    // Hands at work keep the feet where they are.
    if (stepLootTask(world, crew, a, told, dt) || stepTask(world, crew, a, told, dt)) told = { ...told, moveX: 0, moveY: 0, jump: false, run: false };
    told = stepFight(world, crew, a, told, dt);
    // Bones do not swim.
    if (a.team !== 0 && a.mode === 'swim') beat(world, crew, a);
    if (a.carry && (a.mode === 'swim' || a.mode === 'away' || a.ship === 0)) a.carry = false;
    moveActor(world, crew, a, told, dt);
    mindTheSea(world, crew, a, dt);
    a.held = told;
  }
  keepApart(world, crew);
  return stepHull(world, crew, dt);
}

/** The ship is lost: everybody lets go of what they hold. */
export function abandon(world: World, crew: Crew) {
  for (const a of crew.actors) if (a.mode === 'post') leavePost(world, crew, a);
}

/** The pirate the player's hands move. */
export const seatOf = (crew: Crew): Actor | null => actorOf(crew, crew.seat);

/** What the player's pirate is doing, for whoever shows controls and hints. */
export type SeatState = 'helm' | 'gun' | 'foot' | 'air' | 'swim' | 'climb' | 'away' | 'row';
export function seatState(crew: Crew): SeatState {
  const a = actorOf(crew, crew.seat);
  if (!a) return 'away';
  if (a.mode === 'post') return crew.decks.some((d) => d.helm === a.id) ? 'helm' : 'gun';
  return a.mode === 'walk' ? 'foot' : a.mode === 'cross' ? 'climb' : a.mode;
}
