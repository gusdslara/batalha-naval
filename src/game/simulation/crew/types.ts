import type { DeckPlan } from './deck';

/** The cast. Each kind is a puppet of its own (renderer/crew) and moves in its own way (config.crew.kinds). */
export const PIRATE_KINDS = ['captain', 'brute', 'beanpole', 'oldsalt', 'cook', 'gunner', 'kid', 'skeleton'] as const;
export type PirateKind = (typeof PIRATE_KINDS)[number];

/**
 * What one pirate is told to do in one step. Every pirate gets one, from a player's hands or from its
 * own head (mates.ts), and the rules read nothing else: who gave it makes no difference.
 */
export interface PirateInput {
  /** Where to go, on the sea chart: a vector no longer than 1. */
  moveX: number;
  moveY: number;
  run: boolean;
  jump: boolean;
  /** The context button: take or leave the wheel, a gun, a ladder. Acts when it goes down. */
  use: boolean;
  /** The main action of what the hands hold: fire the gun they are at. */
  act: boolean;
  /** Where the eyes point, on the sea chart (radians): a manned gun follows it, and so does a pistol. */
  aim: number;
  /** On foot `act` is the cutlass. Held: the blade is up to block (and `act` shoves). */
  guard?: boolean;
  /** Draws the pistol and fires its one ball. Acts when it goes down. */
  shoot?: boolean;
  /** A quick step out of the way, where `move` points (back, with none). Acts when it goes down. */
  dodge?: boolean;
}

export const IDLE_INPUT: Readonly<PirateInput> = Object.freeze({ moveX: 0, moveY: 0, run: false, jump: false, use: false, act: false, aim: 0, guard: false, shoot: false, dodge: false });

/** What every pirate starts a fight with. */
export const UNHURT = { swing: 0, swingT: 0, swingHit: false, queued: false, combo: 0, chain: 0, guardT: 0, stun: 0, dodge: 0, dodgeCool: 0, dodgeX: 0, dodgeZ: 0, shoveCool: 0, loaded: true, reload: 0, draw: 0, calm: 99 } as const;

/**
 * 'walk' on a floor, 'air' above one, 'swim' in the sea, 'post' at the wheel or a gun, 'climb' up a
 * ladder, 'away' until somebody is fished out and comes back, 'row' at the oars of the canoe,
 * 'cross' on the way over a plank.
 */
export type ActorMode = 'walk' | 'air' | 'swim' | 'post' | 'climb' | 'away' | 'row' | 'cross';

/** What a mate has set its mind on (mates.ts). */
export interface Mind {
  /** 'guard' stands by a buried chest; 'boarder' belongs to an enemy ship. Both are somebody else's crew. */
  role: 'mate' | 'gunner' | 'hand' | 'guard' | 'boarder';
  /** Fighters: where a guard belongs (sea chart), who it is after (0: nobody), its own dice, seconds its blade stays up, and cuts still to come. */
  home?: { x: number; y: number };
  foe?: number;
  dice?: number;
  block?: number;
  hits?: number;
  /** Spot on board it walks to, and the post it wants there (-1: just to stand about). */
  goal: { x: number; z: number; post: number } | null;
  /** Seconds it stays where it is before it thinks again, and seconds it keeps its hands off posts. */
  wait: number;
  shy: number;
  /** Seconds it has made no headway: it gives the goal up. `best`: the nearest it has been to the goal so far. */
  stuck: number;
  best: number;
  /** Seconds it hurries, after a bucket of water in the face. */
  pep: number;
  /** Seconds until it jumps for joy. */
  cheer: number;
}

/** Work that takes time and both hands: `t` counts the seconds done. */
export type Task =
  | { what: 'patch'; hole: number; t: number }
  | { what: 'scoop'; t: number }
  | { what: 'throw'; t: number }
  | { what: 'dig'; chest: number; t: number }
  | { what: 'lift'; chest: number; t: number };

/** The canoe of the ship: stowed on her side, or on the water with or without somebody at the oars. */
export interface Boat {
  id: number;
  x: number;
  y: number;
  heading: number;
  prevX: number;
  prevY: number;
  prevHeading: number;
  speed: number;
  afloat: boolean;
  /** Who rows it, or 0. */
  rower: number;
  /** Strokes rowed, with the fraction of the one under way. */
  stroke: number;
  /** Its keel is on the sand. */
  beached: boolean;
}

/** A chest of an island: under the sand, on the ground, on somebody's back, or in the hold. */
export interface Chest {
  id: number;
  /** On the sea chart while it lies on the ground. */
  x: number;
  y: number;
  height: number;
  state: 'buried' | 'ground' | 'hauled' | 'stowed';
  /** Who carries it, or 0. */
  by: number;
  /** Share of the digging done, 0 to 1. */
  dug: number;
  island: number;
  /** The beach a straight walk leads from to where it was buried, and the way inland there. */
  beach: { x: number; y: number; inland: number };
}

/** A walk that is not the pirate's to steer: down or up the plank of a ship. */
export interface Crossing {
  /** 'rope': hand over hand along a grappling line; 'swing': on a rope from the enemy's masthead. */
  kind: 'plank' | 'rope' | 'swing';
  /** The ship it belongs to; for a rope or a swing, the enemy at its other end. */
  ship: number;
  /** The post of the plank, or the index of the rope. */
  post: number;
  /** Up the plank; along a rope or a swing, towards the enemy. */
  up: boolean;
  /** A swing: where it started (sea chart and height), and whether the hands have let go. */
  from?: { x: number; y: number; height: number };
  back?: boolean;
}

/** One grappling line from our rail to theirs. */
export interface Rope {
  /** Where along our deck it is made fast (x of the plan). */
  x: number;
  cut: boolean;
}

/** Two hulls held together by grapnels. */
export interface Link {
  /** The enemy ship. */
  ship: number;
  /** Who threw the lines. */
  by: 'us' | 'them';
  /** The side of our ship she lies on: 1 starboard, -1 port. */
  side: 1 | -1;
  /** Seconds since the grapnels bit, and whether the hulls lie side by side. */
  t: number;
  taut: boolean;
  ropes: Rope[];
  /** Her hold has been emptied. */
  plundered: boolean;
}

/** A hole a hit has opened in the planks of a deck, at a spot of the plan. */
export interface Hole {
  id: number;
  x: number;
  z: number;
  open: boolean;
  /** Share of the patch that is nailed on, 0 to 1. */
  work: number;
  /** Seconds it has been open. */
  age: number;
}

export interface Actor {
  readonly id: number;
  readonly kind: PirateKind;
  /** 0 is the player's crew. */
  readonly team: number;
  /** The ship whose frame the pose is in (x to its bow, z to starboard), or 0: the sea chart (x, z = y of the chart). */
  ship: number;
  x: number;
  z: number;
  /** Height of the feet over the water. */
  y: number;
  vx: number;
  vz: number;
  vy: number;
  /** The way the body looks, in the same frame. */
  face: number;
  /** Pose of the step before, in the frame `ship` is now: the renderer draws between the two. */
  prevX: number;
  prevZ: number;
  prevY: number;
  prevFace: number;
  mode: ActorMode;
  /** Index of the post it holds in the plan of its ship, or -1. */
  post: number;
  /** A timed act (climbing, lying after a hard landing, being away): seconds left and its whole length. */
  busy: number;
  busyFor: number;
  /** Seconds it still drips. */
  soaked: number;
  /** What its hands are busy with, or null. */
  task: Task | null;
  /** A full bucket in its hands. */
  carry: boolean;
  /** Id of the chest on its back, or 0. */
  haul: number;
  /** The plank it is on. */
  cross: Crossing | null;
  /** Seconds in the sea without a deck in reach. */
  adrift: number;
  /** Health: at 0 one of ours is carried off and comes back out of the barrel; anybody else is beaten for good. */
  hp: number;
  /** The cut under way (1 to 3 of a sequence, 0: none), seconds into it, whether it has landed, and whether the next is already asked for. */
  swing: number;
  swingT: number;
  swingHit: boolean;
  queued: boolean;
  /** The last cut made, and the seconds left to follow it up. */
  combo: number;
  chain: number;
  /** Seconds the blade has been up: a cut that lands on it in the first moments is parried. 0: not guarding. */
  guardT: number;
  /** Seconds it sees stars; seconds left of a dodge and until the next; seconds until it can shove again. */
  stun: number;
  dodge: number;
  dodgeCool: number;
  dodgeX: number;
  dodgeZ: number;
  shoveCool: number;
  /** The pistol: a ball in the barrel, seconds of ramming left, and seconds it has been levelled (0: not drawn). */
  loaded: boolean;
  reload: number;
  draw: number;
  /** Seconds since it was last hurt. */
  calm: number;
  /** What it was told in the last step: buttons act when they go down. */
  held: PirateInput;
  /** Null while a player's hands move it. */
  mind: Mind | null;
  /** The mind it gets back when the player lets go of it. */
  readonly ownMind: Mind;
}

export interface GunState {
  /** Index of its post in the plan. */
  post: number;
  /** Turn away from the post's own direction, inside its arc. */
  yaw: number;
  /** Seconds until it is loaded again, and the whole reload: the gunner's hands follow it. */
  cooldown: number;
  /** Who mans it, or 0. */
  actor: number;
}

/** A ship that pirates walk on. */
export interface Manned {
  shipId: number;
  plan: DeckPlan;
  /** Who holds the wheel, or 0: nobody is captain by nature. */
  helm: number;
  /** Seconds the wheel has been free. */
  helmFree: number;
  guns: GunState[];
  holes: Hole[];
  /** Water in the hull: 0 dry, 1 lost. */
  water: number;
  /** Damage taken since the last hole opened. */
  strain: number;
  /** Holes opened so far: the next one takes the next place. */
  holed: number;
  /** The side a mate at the wheel keeps the enemy on (1 starboard, -1 port), or 0 with nobody to fight. */
  orbit: number;
  /** The anchor is on the bottom: she lies where she is, and her planks are out. */
  anchored: boolean;
}

export interface Crew {
  actors: Actor[];
  decks: Manned[];
  /** The pirate the player's hands move. */
  seat: number;
  boat: Boat;
  loot: Chest[];
  /** Chests brought home so far. */
  stowed: number;
  /** Ships we are grappled to, and the step at which lines were last thrown or let go. */
  links: Link[];
  lastLink: number;
}

export type PirateEvent = 'jump' | 'land' | 'thud' | 'splash' | 'climb' | 'aboard' | 'post' | 'unpost' | 'overboard' | 'fished' | 'back' | 'swap' | 'hole' | 'hammer' | 'patched' | 'scoop' | 'throw' | 'pour' | 'soaked' | 'anchor' | 'weigh' | 'plank' | 'dive' | 'launch' | 'embark' | 'ashore' | 'beached' | 'stroke' | 'dig' | 'found' | 'lift' | 'drop' | 'stowed' | 'slash' | 'hit' | 'block' | 'parry' | 'break' | 'shove' | 'dodge' | 'aim' | 'shot' | 'miss' | 'reload' | 'loaded' | 'down' | 'beaten' | 'alert' | 'grapple' | 'taut' | 'adrift' | 'rope' | 'swing' | 'release' | 'flop' | 'boarded' | 'cutrope' | 'plunder' | 'scuttle' | 'boarders';
