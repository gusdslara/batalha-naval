import { actorOf, deckOf, floorAt, gunAt, maxHpOf, plankOf, seatOf, shipOf, toRail, type Actor, type Crew, type PirateKind } from '../simulation/crew';
import { ropeEnds } from '../simulation/crew';
import { LINE_HIGH } from '../simulation/crew/board';
import { toDeck, toSea } from '../simulation/crew/deck';
import { groundHeight, solidAt, thingTop } from '../simulation/terrain';
import { wrapAngle } from '../simulation/math';
import type { GameEvent, World } from '../simulation/types';
import { BUILDS, LIMB, type Build, type FigureName } from './clay/pirates';
import type { ClayKit } from './clay/ClayKit';
import type { Shot } from './clay/Studio';
import type { Feedback } from './feedback';
import { CLAY } from './palette';
import { add, along, conj, drawPuppet, unit, IDENTITY, mixPose, mul, pitch, place, REST, roll, rotate, strip, sub, yaw, type Extras, type Key, type Mount, type Pose, type Quat, type V3 } from './puppet';
import { PRESENT_FPS } from './stage';
import { clamp, jitter, type Table } from './table';

/**
 * The animator of the crew, and the camera that stands among them. Pirates are moved by the rules at
 * every step; what is decided here is only how the puppet looks while it does what the rules say.
 * Poses change on the 12 pictures of the film, but a foot that stands on the planks stays where it
 * was put: it is the body that passes over it.
 */

const BEAT = 1 / PRESENT_FPS;
const TAU = Math.PI * 2;
/** Height of the water where somebody swims, and of the wheel's hub and a gun's fork over their floor. */
export const SWIM_LEVEL = -3.4;
export const HUB = 4.5;
export const WHEEL_RADIUS = 2.8;
const FORK = 0.9;

const frac = (v: number) => v - Math.floor(v);
const ease = (t: number) => t * t * (3 - 2 * t);

/* ------------------------------------------------------------------ poses */

/** How far a foot travels on the ground in one step, as a share of the leg, and the share of a cycle it stands. */
const reachOf = (b: Build, run: number) => Math.min(1.2, (1.02 + 0.2 * run) / b.gait.cadence);
const dutyOf = (run: number) => 0.62 - 0.26 * run;
/** Cycles of the legs per unit walked. */
export const cyclesPerUnit = (b: Build, run: number) => dutyOf(run) / (reachOf(b, run) * (b.thigh + b.shin));

/** One foot of a walk at `phase`; the one in the air is read at `held`, the pose of the film. */
function step(b: Build, run: number, phase: number, held: number, offset: number): readonly [number, number, number, number] {
  const duty = dutyOf(run);
  const half = reachOf(b, run) / 2;
  const u = frac(phase + offset);
  if (u < duty) {
    const k = u / duty;
    return [half * (1 - 2 * k), 0, 0, k < 0.2 ? -0.32 * (1 - k / 0.2) : k > 0.72 ? 0.6 * ((k - 0.72) / 0.28) : 0];
  }
  const w = clamp((frac(held + offset) - duty) / (1 - duty), 0, 1);
  const lift = (b.gait.lift / (b.thigh + b.shin)) * (0.55 + 0.6 * run);
  return [half * (2 * ease(w) - 1), Math.sin(Math.PI * w) * lift, 0, 0.75 * (1 - w * 1.5)];
}

export function walking(b: Build, run: number, phase: number, held: number): Pose {
  const g = b.gait;
  const a = held * TAU;
  const swing = g.swing * (0.34 + 0.2 * run);
  const up = -0.9 + run * 0.42;
  return {
    ...REST,
    hip: [0, -0.07 * (b.thigh + b.shin) * (1 + run * 0.7) + g.bob * (0.5 - 0.5 * Math.cos(a * 2 + 0.6)) * (1 + run * 0.6), g.sway * b.hip * -Math.sin(a)],
    roll: g.sway * -Math.sin(a) * 0.7,
    twist: 0.16 * Math.cos(a),
    turn: -0.3 * Math.cos(a) * (0.6 + run * 0.6),
    bend: run * 0.12,
    head: [0.1 * Math.cos(a), -run * 0.14 + 0.04 * Math.sin(a * 2), g.sway * Math.sin(a) * 0.5],
    handL: [-swing * Math.cos(a) + run * 0.12, up + Math.abs(Math.cos(a)) * 0.05 * (1 + run * 4), 0.2 + run * 0.08],
    handR: [swing * Math.cos(a) + run * 0.12, up + Math.abs(Math.cos(a)) * 0.05 * (1 + run * 4), 0.2 + run * 0.08],
    footL: step(b, run, phase, held, 0),
    footR: step(b, run, phase, held, 0.5),
    mouth: run > 0.6 ? 1 : 0,
  };
}

/** Standing about. Every one of the cast has something it does when nobody is looking. */
const FIDGET: Record<PirateKind, readonly Key[]> = {
  // Twirls the moustache, chest out.
  captain: [{ t: 0 }, { t: 0.25, handR: [0.72, 0.3, -0.22], bend: -0.12, head: [0.2, -0.1, 0.1] }, { t: 0.5, handR: [0.75, 0.38, -0.3], bend: -0.12, head: [0.2, -0.1, 0.1] }, { t: 0.75, handR: [0.72, 0.3, -0.22], bend: -0.12, head: [0.2, -0.1, 0.1] }, { t: 1, handR: [0.75, 0.38, -0.3], bend: -0.12, head: [0.15, -0.1, 0.1] }, { t: 1.4 }],
  // Scratches the belly and yawns.
  brute: [{ t: 0 }, { t: 0.3, handR: [0.55, -0.45, -0.3], mouth: 2, lids: 1, head: [0, -0.3, 0], bend: -0.1 }, { t: 0.5, handR: [0.55, -0.6, -0.2], mouth: 2, lids: 1, head: [0, -0.3, 0], bend: -0.1 }, { t: 0.7, handR: [0.55, -0.45, -0.3], mouth: 2, lids: 1, head: [0, -0.3, 0] }, { t: 0.9, handR: [0.55, -0.6, -0.2], mouth: 1 }, { t: 1.3 }],
  // Looks about like a heron.
  beanpole: [{ t: 0 }, { t: 0.2, head: [0.9, -0.1, 0], look: [0.4, 0], hip: [0, 0.2, 0] }, { t: 0.6, head: [0.9, -0.1, 0.1], look: [0.4, 0], hip: [0, 0.2, 0] }, { t: 0.8, head: [-0.9, -0.1, 0], look: [-0.4, 0] }, { t: 1.3, head: [-0.9, 0, -0.1], look: [-0.4, 0] }, { t: 1.6 }],
  // Nods off, and wakes with a start.
  oldsalt: [{ t: 0 }, { t: 0.5, head: [0, 0.45, 0.1], lids: 1, bend: 0.1 }, { t: 1.2, head: [0, 0.6, 0.15], lids: 1, bend: 0.14, mouth: 1 }, { t: 1.3, head: [0, -0.25, 0], hip: [0, 0.25, 0], mouth: 2, brow: 1, handL: [0.3, -0.5, 0.6], handR: [0.3, -0.5, 0.6] }, { t: 1.7 }],
  // Tastes from a finger and approves.
  cook: [{ t: 0 }, { t: 0.25, handR: [0.7, 0.32, -0.25], head: [0, 0.1, 0], mouth: 1 }, { t: 0.6, handR: [0.7, 0.32, -0.25], head: [0, 0.1, 0], lids: 1 }, { t: 0.8, handR: [0.3, -0.4, 0.5], head: [0, -0.15, 0.15], mouth: 1, hip: [0, 0.12, 0] }, { t: 1.2, handR: [0.5, -0.5, -0.2], handL: [0.5, -0.5, -0.2] }, { t: 1.6 }],
  // Wets a finger and tries the wind.
  gunner: [{ t: 0 }, { t: 0.2, handR: [0.7, 0.3, -0.25], mouth: 1 }, { t: 0.45, handR: [0.3, 0.95, 0.2], head: [0.2, -0.35, 0], look: [0.2, -0.4] }, { t: 1.1, handR: [0.3, 0.95, 0.25], head: [0.25, -0.35, 0], look: [0.2, -0.4], brow: -0.6 }, { t: 1.4 }],
  // Cannot stand still: two hops and a wave.
  kid: [{ t: 0 }, { t: 0.12, hip: [0, -0.3, 0], squash: 0.85 }, { t: 0.26, hip: [0, 0.9, 0], squash: 1.12, footL: [0, 0.3, 0, 0.6], footR: [0, 0.3, 0, 0.6], handL: [0.1, 0.9, 0.5], handR: [0.1, 0.9, 0.5], mouth: 2 }, { t: 0.42, hip: [0, -0.25, 0], squash: 0.88 }, { t: 0.55, hip: [0, 0.8, 0], squash: 1.1, footL: [0, 0.3, 0, 0.6], footR: [0, 0.3, 0, 0.6], handR: [0.1, 1, 0.3], mouth: 2 }, { t: 0.7, hip: [0, -0.2, 0], squash: 0.9, handR: [0, 0.95, 0.5] }, { t: 0.9, handR: [0, 0.95, 0.2], mouth: 1 }, { t: 1.1, handR: [0, 0.95, 0.5], mouth: 1 }, { t: 1.4 }],
  // The head drops to one side; a hand puts it back.
  skeleton: [{ t: 0 }, { t: 0.15, head: [0, 0, 0.9], mouth: 2 }, { t: 0.6, head: [0, 0, 0.95], mouth: 2 }, { t: 0.8, head: [0, 0, 0.9], handR: [0.2, 0.55, -0.2] }, { t: 1, head: [0, 0, 0], handR: [0.2, 0.6, -0.25], mouth: 3 }, { t: 1.3 }],
};

function standing(kind: PirateKind, time: number, fidget: number, seed: number): Pose {
  const breath = Math.sin(time * 2.1 + seed);
  const base: Pose = {
    ...REST,
    squash: 1 + breath * 0.02,
    hip: [0, breath * 0.04, 0],
    head: [Math.sin(time * 0.37 + seed * 2) * 0.25, 0, Math.sin(time * 0.23 + seed) * 0.04],
    handL: [0.1 + breath * 0.01, -0.93, 0.21],
    handR: [0.1 - breath * 0.01, -0.93, 0.21],
    lids: frac(time * 0.31 + seed * 0.37) < 0.035 ? 1 : 0,
  };
  const keys = FIDGET[kind];
  if (fidget < 0 || fidget >= keys.at(-1)!.t) return base;
  const k = strip(keys, fidget);
  return { ...k, squash: k.squash * base.squash, lids: Math.max(k.lids, base.lids) };
}

/** Up, over the top, and down again. `rise` is the speed upwards, as a share of a full jump. */
function flying(rise: number, beat: number): Pose {
  if (rise > 0.25) return { ...REST, squash: 1.16, lean: -0.08, handL: [0.15, 0.85, 0.42], handR: [0.15, 0.85, 0.42], footL: [-0.22, 0.12, 0, 0.9], footR: [-0.1, 0.2, 0, 0.9], head: [0, -0.3, 0], mouth: 2, brow: 0.3 };
  if (rise > -0.25) return { ...REST, squash: 0.94, handL: [0.3, 0.35, 0.75], handR: [0.3, 0.35, 0.75], footL: [0.2, 0.42, 0.05, 0], footR: [0.12, 0.5, 0.05, 0.2], head: [0, 0.1, 0], mouth: 1, brow: 0.5 };
  const odd = beat % 2 === 0;
  return {
    ...REST, squash: 1.08, lean: 0.14, bend: 0.1, mouth: 2, brow: 1, head: [0, 0.3, odd ? 0.1 : -0.1],
    handL: odd ? [0.25, 0.8, 0.6] : [-0.2, 0.5, 0.9],
    handR: odd ? [-0.2, 0.5, 0.9] : [0.25, 0.8, 0.6],
    footL: odd ? [0.3, 0.3, 0.1, 0.4] : [-0.3, 0.22, 0.1, 0.9],
    footR: odd ? [-0.3, 0.22, 0.1, 0.9] : [0.3, 0.3, 0.1, 0.4],
  };
}

/** The clay gives when it lands, springs back too far, and settles. */
const LANDING: readonly Key[] = [
  { t: 0, squash: 0.66, hip: [0, -0.5, 0], handL: [0.35, -0.45, 0.75], handR: [0.35, -0.45, 0.75], footL: [0, 0, 0.12, 0], footR: [0, 0, 0.12, 0], head: [0, 0.35, 0], lids: 1 },
  { t: 0.09, squash: 0.74, hip: [0, -0.4, 0], handL: [0.3, -0.6, 0.6], handR: [0.3, -0.6, 0.6], footL: [0, 0, 0.1, 0], footR: [0, 0, 0.1, 0], head: [0, 0.2, 0] },
  { t: 0.2, squash: 1.1, hip: [0, 0.08, 0], handL: [0.05, -0.85, 0.35], handR: [0.05, -0.85, 0.35], head: [0, -0.12, 0] },
  { t: 0.34 },
];

/** Flat on its face, and up again on shaky arms. `hipH` is the height it has to fall. */
const flat = (hipH: number): readonly Key[] => [
  { t: 0, lean: 1.5, hip: [0.4, -hipH + 0.9, 0], squash: 0.8, handL: [0.2, 0.9, 0.7], handR: [0.2, 0.9, 0.7], footL: [-0.8, 0.12, 0.1, 1.3], footR: [-0.85, 0.1, 0.1, 1.3], head: [0, -0.6, 0.3], lids: 1, mouth: 3 },
  { t: 0.3, lean: 1.5, hip: [0.4, -hipH + 0.95, 0], squash: 0.84, handL: [0.3, 0.7, 0.8], handR: [0.3, 0.7, 0.8], footL: [-0.8, 0.1, 0.1, 1.3], footR: [-0.85, 0.26, 0.1, 1.1], head: [0, -0.6, -0.3], lids: 1, mouth: 3 },
  { t: 0.45, lean: 0.8, hip: [0.1, -hipH * 0.5, 0], handL: [0.6, -0.5, 0.4], handR: [0.6, -0.5, 0.4], footL: [-0.3, 0, 0.1, 0.4], footR: [-0.45, 0, 0.1, 0.5], head: [0, -0.4, 0.2], brow: 1, mouth: 1 },
  { t: 0.6, lean: -0.1, hip: [0, 0.1, 0], squash: 1.06, head: [0.2, 0, -0.2], brow: 1 },
  { t: 0.75 },
];

/** Crawling through the water, and treading it when there is nowhere to go. */
function swimming(b: Build, time: number, moving: number): Pose {
  const a = time * 6.4;
  const crawl: Pose = {
    ...REST, lean: 1.18, hip: [0, -b.hip + 0.5, 0], head: [Math.sin(a) * 0.25, -0.95, 0], roll: Math.sin(a) * 0.22, mouth: Math.sin(a) > 0.3 ? 2 : 0,
    handR: [0.3 * Math.sin(a), 0.2 + 0.72 * Math.cos(a), 0.25], handL: [-0.3 * Math.sin(a), 0.2 - 0.72 * Math.cos(a), 0.25],
    footL: [-0.82, 0.02 + 0.1 * Math.sin(a * 2), 0, 1.3], footR: [-0.82, 0.02 - 0.1 * Math.sin(a * 2), 0, 1.3],
  };
  const t = time * 4.2;
  const tread: Pose = {
    ...REST, lean: 0.12, hip: [0, -b.hip - b.torso * 0.55 + Math.sin(t) * 0.25, 0], head: [Math.sin(t * 0.3) * 0.5, -0.25, 0], mouth: frac(time * 0.4) < 0.2 ? 2 : 0, brow: 0.6,
    handL: [0.25 + 0.2 * Math.cos(t), -0.02, 0.8 + 0.14 * Math.sin(t)], handR: [0.25 - 0.2 * Math.cos(t), -0.02, 0.8 - 0.14 * Math.sin(t)],
    footL: [0.1 * Math.sin(t), 0.2, 0, 0.8], footR: [-0.1 * Math.sin(t), 0.2, 0, 0.8],
  };
  return mixPose(tread, crawl, moving);
}

/** Up the ladder hand over hand, then a belly-roll over the rail. `t` runs from 0 to 1. */
function climbing(t: number): Pose {
  const UP = 0.68;
  if (t < UP) {
    const a = (t / UP) * 5 * Math.PI;
    const [l, r] = [Math.sin(a) * 0.5 + 0.5, Math.sin(a + Math.PI) * 0.5 + 0.5];
    return { ...REST, lean: 0.1, head: [0, -0.5, 0], brow: -0.4, mouth: 3, handL: [0.5, 0.3 + l * 0.55, 0.12], handR: [0.5, 0.3 + r * 0.55, 0.12], footL: [0.3, 0.12 + r * 0.3, 0, 0.3], footR: [0.3, 0.12 + l * 0.3, 0, 0.3] };
  }
  return strip(
    [
      { t: 0, lean: 0.7, handL: [0.7, -0.2, 0.3], handR: [0.7, -0.2, 0.3], footL: [-0.3, 0.2, 0, 0.9], footR: [-0.2, 0.1, 0, 0.9], head: [0, -0.3, 0], mouth: 3 },
      { t: 0.5, lean: 1.2, hip: [0, -0.6, 0], handL: [0.8, -0.5, 0.3], handR: [0.8, -0.5, 0.3], footL: [-0.7, 0.6, 0.1, 1.2], footR: [-0.6, 0.8, 0.1, 1.2], head: [0, -0.5, 0], mouth: 2, brow: 1 },
      { t: 0.85, lean: 0.5, hip: [0, -0.5, 0], squash: 0.8, handL: [0.4, -0.6, 0.6], handR: [0.4, -0.6, 0.6], lids: 1 },
      { t: 1, squash: 1.05 },
    ],
    (t - UP) / (1 - UP),
  );
}

/** Feet apart, eyes ahead: the hands are put on the spokes by whoever draws the wheel. */
const steering = (b: Build, rudder: number, time: number): Pose => ({
  ...REST, hip: [0, -0.06 * b.hip + Math.sin(time * 2) * 0.03, rudder * 0.5], roll: rudder * 0.16, tilt: rudder * 0.14, lean: 0.06, head: [rudder * 0.5, -0.08, -rudder * 0.1],
  footL: [0.05, 0, 0.14, 0], footR: [-0.08, 0, 0.14, 0], brow: -0.3, lids: frac(time * 0.29) < 0.03 ? 1 : 0,
});

/** Bent behind the gun, one eye along the barrel; `kick` is the shot that has just gone. */
const gunning = (b: Build, kick: number): Pose => ({
  ...REST, hip: [-kick * 0.9, -0.14 * b.hip, 0], lean: 0.3 - kick * 0.55, bend: 0.12, squash: 1 - kick * 0.12, head: [0, -0.12 - kick * 0.3, 0.12], footL: [0.22, 0, 0.1, 0], footR: [-0.28, 0, 0.12, 0],
  lids: kick > 0.5 ? 1 : 0, mouth: kick > 0.2 ? 2 : 0, brow: -0.7,
});

const CHEER: readonly Key[] = [
  { t: 0, hip: [0, -0.35, 0], squash: 0.84 },
  { t: 0.14, hip: [0, 1.1, 0], squash: 1.14, handL: [0.1, 1, 0.45], handR: [0.1, 1, 0.45], footL: [0, 0.35, 0.1, 0.7], footR: [0, 0.35, 0.1, 0.7], mouth: 2, head: [0, -0.4, 0] },
  { t: 0.32, hip: [0, -0.3, 0], squash: 0.86, handL: [0.1, 0.9, 0.6], handR: [0.1, 0.9, 0.6], mouth: 2 },
  { t: 0.46, hip: [0, 1, 0], squash: 1.12, handL: [0, 1, 0.3], handR: [0.2, 1, 0.55], footL: [0.1, 0.4, 0.1, 0.7], footR: [-0.1, 0.3, 0.1, 0.7], mouth: 2, head: [0, -0.4, 0.2] },
  { t: 0.64, hip: [0, -0.25, 0], squash: 0.9, handL: [0.1, 0.8, 0.6], handR: [0.1, 0.8, 0.6], mouth: 1 },
  { t: 0.85 },
];
const DUCK: Pose = { ...REST, hip: [0, -0.9, 0], lean: 0.55, squash: 0.86, handL: [0.3, 0.72, -0.08], handR: [0.3, 0.72, -0.08], head: [0, 0.5, 0], lids: 1, mouth: 3, brow: 1, footL: [0.05, 0, 0.12, 0], footR: [-0.05, 0, 0.12, 0] };

/* ------------------------------------------------------------------ the animator's notes */

/** On one knee over a hole. `up`: how high the hammer is (it rises slowly and comes down in one picture). */
const hammering = (b: Build, up: number, hit: boolean): Pose => ({
  ...REST, hip: [0.3, -0.52 * b.hip, 0], lean: 0.5 + (hit ? 0.14 : -up * 0.14), bend: 0.22, twist: 0.15, squash: hit ? 0.9 : 1 + up * 0.04, head: [0.1, 0.32 - up * 0.2, 0],
  footL: [0.42, 0, 0.12, 0], footR: [-0.5, 0.02, 0.14, 1], brow: -0.7, mouth: hit ? 3 : up > 0.8 ? 1 : 0, lids: hit ? 1 : 0, look: [0, 0.3],
});

/** Down with the bucket and up again; `s` runs from 0 to 1. */
const scooping = (b: Build, s: number): Pose => {
  const down = Math.sin(Math.min(1, s * 1.25) * Math.PI);
  return { ...REST, hip: [0.25 * down, -0.42 * b.hip * down, 0], lean: 0.85 * down, bend: 0.2 * down, squash: 1 - 0.08 * down, head: [0, 0.25 * down, 0], footL: [0.2, 0, 0.14, 0], footR: [-0.2, 0, 0.14, 0], brow: -0.3, mouth: down > 0.6 ? 1 : 0 };
};

/** On the thwart of the canoe: reaches forward, digs in, leans back into the pull, and swings the paddle over to the other side. */
const paddling = (b: Build, stroke: number, pull: number): Pose => {
  const side = Math.floor(stroke) % 2 ? 1 : -1;
  const u = frac(stroke);
  const s = u < 0.45 ? ease(u / 0.45) : 1 - ease((u - 0.45) / 0.55);
  const lean = (0.42 - 0.7 * s) * pull;
  return {
    ...REST, hip: [-0.3, -0.52 * b.hip, 0], lean, bend: 0.1 * pull, twist: side * (0.3 - 0.5 * s) * pull, turn: side * 0.15 * pull, squash: 0.94 + 0.06 * s,
    head: [side * 0.2 * pull, -0.1, 0], footL: [0.75, 0.42, 0.08, -0.5], footR: [0.75, 0.42, 0.08, -0.5], brow: u < 0.45 ? -0.7 : 0.1, mouth: u < 0.45 && pull > 0.3 ? 3 : 0,
  };
};

/** Where the paddle is in the puppet's frame at this moment of a stroke: its grip and its blade. */
function paddleAt(b: Build, stroke: number, pull: number): { grip: V3; blade: V3; side: number } {
  const side = Math.floor(stroke) % 2 ? 1 : -1;
  const u = frac(stroke);
  const chest = b.hip * 0.48 + b.torso * 0.8;
  if (pull <= 0.05) return { grip: [0.6, chest - 0.6, -1.2], blade: [1.4, chest - 0.9, 3.2], side: 1 };
  const s = u < 0.45 ? ease(u / 0.45) : 1 - ease((u - 0.45) / 0.55);
  // In the water on the way back, over it (and across the bow at the end) on the way forward.
  const lifted = u < 0.45 ? 0 : Math.sin(((u - 0.45) / 0.55) * Math.PI);
  return { grip: [1.5 - 1.7 * s, chest + 1.4 + lifted * 0.8, -side * 0.5], blade: [3.6 - 5.4 * s, -1.6 + lifted * 3.4, side * (3 - lifted * 1.2)], side };
}

/** On all fours over the cross in the sand: both hands fling it back between the legs, like a dog after a bone. */
const digging = (b: Build, t: number, every: number): Pose => {
  const u = frac(t / every);
  const odd = Math.floor(t / every) % 2 ? 1 : -1;
  const fling = Math.sin(u * Math.PI);
  return {
    ...REST, hip: [-0.15, -0.5 * b.hip, 0], lean: 1.05 + fling * 0.08, bend: 0.25, roll: odd * 0.07, squash: 0.94, head: [odd * 0.25, -0.35 + fling * 0.2, 0],
    handL: odd > 0 ? [0.75 - fling * 0.9, -0.75 + fling * 0.25, 0.1] : [0.8, -0.85, 0.12], handR: odd < 0 ? [0.75 - fling * 0.9, -0.75 + fling * 0.25, 0.1] : [0.8, -0.85, 0.12],
    footL: [-0.25, 0, 0.22, 0], footR: [-0.25, 0, 0.22, 0], brow: -0.6, mouth: fling > 0.6 ? 2 : 3, look: [0, 0.8],
  };
};

/** Down to the chest, a heave that goes nowhere, and up with it. */
const LIFTING: readonly Key[] = [
  { t: 0, hip: [0.2, -1.7, 0], lean: 0.7, squash: 0.9, handL: [0.7, -0.6, -0.1], handR: [0.7, -0.6, -0.1], brow: -0.6, mouth: 0 },
  { t: 0.22, hip: [0.1, -1.5, 0], lean: 0.55, squash: 1.1, handL: [0.7, -0.5, -0.1], handR: [0.7, -0.5, -0.1], brow: -1, mouth: 3, lids: 1 },
  { t: 0.36, hip: [0.2, -1.8, 0], lean: 0.75, squash: 0.86, handL: [0.7, -0.6, -0.1], handR: [0.7, -0.6, -0.1], brow: -1, mouth: 3, lids: 1 },
  { t: 0.5, hip: [-0.1, -0.4, 0], lean: 0.2, squash: 1.12, handL: [0.2, 0.5, 0], handR: [0.2, 0.5, 0], brow: 0.6, mouth: 2 },
  { t: 0.6, hip: [-0.2, -0.6, 0], lean: 0.45, squash: 0.95, handL: [-0.2, 0.6, 0.1], handR: [-0.2, 0.6, 0.1], brow: -0.3, mouth: 1 },
];

/** Winds up over the shoulder and lets fly. */
const THROWING: readonly Key[] = [
  { t: 0, twist: 0.5, turn: 0.35, lean: -0.16, hip: [-0.3, -0.25, 0], squash: 0.92, footL: [0.25, 0, 0.1, 0], footR: [-0.3, 0, 0.12, 0], brow: -0.8, mouth: 0 },
  { t: 0.16, twist: 0.6, turn: 0.45, lean: -0.22, hip: [-0.4, -0.3, 0], squash: 0.9, footL: [0.25, 0, 0.1, 0], footR: [-0.3, 0, 0.12, 0], brow: -0.8, mouth: 3 },
  { t: 0.24, twist: -0.35, turn: -0.3, lean: 0.42, hip: [0.5, 0.1, 0], squash: 1.12, footL: [0.4, 0, 0.1, 0], footR: [-0.45, 0.05, 0.12, 0.8], mouth: 2, head: [0, -0.2, 0] },
  { t: 0.4, twist: -0.2, turn: -0.15, lean: 0.3, hip: [0.35, 0, 0], footL: [0.35, 0, 0.1, 0], footR: [-0.35, 0, 0.12, 0.4], mouth: 2 },
  { t: 0.5, lean: 0.1 },
];

type Clip = 'stand' | 'walk' | 'air' | 'land' | 'flat' | 'swim' | 'climb' | 'helm' | 'gun' | 'patch' | 'scoop' | 'throw' | 'row' | 'dig' | 'lift' | 'cross' | 'rope' | 'swing';

/** What is remembered about one puppet between two pictures. */
interface Act {
  clip: Clip;
  /** Pictures left in which the last pose is still let go of. */
  easing: number;
  shown: Pose;
  /** Legs: cycles walked, and where they were when the last picture was taken. */
  phase: number;
  held: number;
  beats: number;
  time: number;
  since: number;
  /** Seconds into its fidget, or -1; and when the next is due. */
  fidget: number;
  nextFidget: number;
  /** Springs: the lean into a run, the hat, and whatever hangs behind. */
  lean: number;
  leanV: number;
  hat: number;
  hatV: number;
  swing: number;
  swingV: number;
  /** Speed of the last picture, to feel a start, a stop and a drop. */
  speed: number;
  fall: number;
  cheer: number;
  duck: number;
  kick: number;
  /** Seconds since a foot last came down, for the sound of it. */
  footfall: number;
  /** Seconds into the work of its hands, as the last picture saw it. */
  work: number;
  /** Seconds left of leaning into the bars of the capstan. */
  crank: number;
  /** Seconds the cutlass stays in the hand after the last time it was wanted, and seconds a wound still shows. */
  armed: number;
  hurt: number;
  /** What is left of a jump of the puppet that the picture has not followed yet, and where it was drawn last. */
  slip: V3;
  glide: Glide;
  last: { ship: number; mode: Actor['mode']; world: V3; local: V3 } | null;
}

const newAct = (id: number): Act => ({
  clip: 'stand', easing: 0, shown: REST, phase: (id * 0.37) % 1, held: 0, beats: 0, time: id * 1.7, since: 9, fidget: -1, nextFidget: 2 + ((id * 2.3) % 4),
  lean: 0, leanV: 0, hat: 0, hatV: 0, swing: 0, swingV: 0, speed: 0, fall: 0, cheer: 0, duck: 0, kick: 0, footfall: 0, work: 0, crank: 0, armed: 0, hurt: 0, slip: [0, 0, 0], glide: { from: [0, 0, 0], t: GLIDE }, last: null,
});

/**
 * A cut that is shown as a move: what is left of a jump, `t` seconds after it. It leaves gently and
 * arrives gently, so that neither the puppet nor the lens that follows it starts or stops at once.
 */
interface Glide {
  from: V3;
  t: number;
}
const GLIDE = 0.42;
/** How many puppets are shown as their finely modelled copy: the ones nearest the lens. */
const NEAR_PUPPETS = 2;
/** And how many more keep their fine face on a lighter body, as long as the lens is this near (units). */
const NEAR_FACES = 4;
const FACE_REACH = 80;
/** The ways of being somewhere that begin or end with a pirate set down in another place (a seat in the canoe, a post, a rope). */
const SET_DOWN: ReadonlySet<Actor['mode']> = new Set(['row', 'cross', 'post', 'climb']);
/** True when a pirate has just changed deck, or begun or ended one of those: whatever its place did then, however little, is a cut. */
const changed = (last: { ship: number; mode: Actor['mode'] }, a: Actor) => last.ship !== a.ship || (last.mode !== a.mode && (SET_DOWN.has(last.mode) || SET_DOWN.has(a.mode)));
function glideAt(g: Glide): V3 {
  const u = clamp(g.t / GLIDE, 0, 1);
  const left = 1 - u * u * (3 - 2 * u);
  return [g.from[0] * left, g.from[1] * left, g.from[2] * left];
}

/** A step somebody took: for the sound of it. */
export interface Footfall {
  x: number;
  y: number;
  mine: boolean;
  wet: boolean;
  run: boolean;
  wood: boolean;
}

const SEA: Mount = { p: [0, 0, 0], q: IDENTITY, s: 1 };

/** The camera on deck: how far behind the pirate it stands, how high it looks from, and how fast it comes round. */
/** How far beside the line of sight a mast begins to push the camera in. */
const MAST_EASE = 5;
const CAM = { back: 42, pitch: 0.27, minPitch: -0.12, maxPitch: 0.95, head: 2.2, follow: 0.55, crane: 0.85, clear: 4 } as const;

/** Where the fleet draws a ship: her place on the sea chart and her heading. */
type Lie = (id: number) => { x: number; y: number; heading: number } | null;

/** What a photographer asks of the pirate under the player's hands (`direct` of the test API). Changes no rule. */
export interface Direction {
  /** Where the lens stands, from the head of the pirate: ahead of it, to its right, up (units). */
  lens: V3;
  /** What the lens looks at, measured the same way. */
  aim: V3;
  act: Partial<Pose>;
  /** How far the wheel is turned (radians). */
  wheel: number;
  /** The right hand leaves the wheel. */
  letGo: boolean;
}

export class CrewView {
  /** Pictures only: while it is set, the scene is played for the lens. */
  directed: Direction | null = null;
  private readonly acts = new Map<number, Act>();
  /** Where the camera looks on the sea chart (radians, as headings are), and how steeply down. */
  yaw = -Math.PI / 2;
  pitch: number = CAM.pitch;
  /** The player wants the camera on deck even at the wheel. */
  deckAtHelm = false;
  /** 0 over the table, 1 on deck. */
  low = 0;
  private sinceLook = 9;
  private carried: number | null = null;
  private wasLow = false;
  private eye: V3 = [0, 60, 0];
  private target: V3 = [0, 0, 0];
  readonly footfalls: Footfall[] = [];
  /** Where the player's pirate was put on the table in the last picture. */
  seatAt: V3 = [0, 0, 0];

  clear() {
    this.acts.clear();
    this.low = 0;
    this.carried = null;
    this.last = null;
    this.slip = [0, 0, 0];
    this.glide = { from: [0, 0, 0], t: GLIDE };
    this.wasLow = false;
    this.deckAtHelm = false;
    this.footfalls.length = 0;
  }

  /** The player turned the camera by hand. */
  /** Distance of the camera as a share of the usual: the photographer of the tests steps back with it. */
zoom = 1;
  /** How far behind the pirate there is room for the camera right now. */
  private room = 99;
  /** Seconds of film, for what bobs on the water; and how far the capstan has been turned. */
  private time = 0;
  private capstan = 0;
  private capstanTo = 0;
  private trail = 0;
  /** What planks, sails and higher decks add to the height of the lens, eased. */
  private fix = 0;
  private dtFrame = 0;
  private roomWant = 0;
  private fixWant = 0;
  /** What is left of a jump of the pirate that the lens has not followed yet. */
  private slip: V3 = [0, 0, 0];
  private glide: Glide = { from: [0, 0, 0], t: GLIDE };
  private last: { ship: number; mode: Actor['mode']; head: V3; local: V3 } | null = null;

  look(dYaw: number, dPitch: number) {
    this.yaw = wrapAngle(this.yaw + dYaw);
    this.pitch = clamp(this.pitch + dPitch, CAM.minPitch, CAM.maxPitch);
    this.sinceLook = 0;
  }

  get shot(): Shot {
    return { eye: this.eye, target: this.target };
  }

  /* --------------------------------------------------------------- where things are */

  /** The frame an actor is in, as the camera needs it: the ship as the rules have her, without the animator's wobble. */
  private frame(world: World, a: Actor, alpha: number): Mount {
    const ship = a.ship ? shipOf(world, a.ship) : null;
    if (!ship) return SEA;
    // As the fleet draws her, so that the lens and the deck never disagree by a frame.
    const drawn = this.lie(ship.id);
    if (drawn) return { p: [drawn.x, -1, drawn.y], q: yaw(drawn.heading), s: 1 };
    const heading = ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha;
    return { p: [ship.prevX + (ship.x - ship.prevX) * alpha, -1, ship.prevY + (ship.y - ship.prevY) * alpha], q: yaw(heading), s: 1 };
  }
  private lie: Lie = () => null;

  /** Where an actor is in its frame at this moment between two steps: forward, up, to the right, and its facing. */
  private static spot(a: Actor, alpha: number): { at: V3; face: number } {
    // (A pirate that the rules set down somewhere else in one step is there at once: half of a cut is no move, and the glide of the picture takes the whole of it.)
    if (Math.hypot(a.x - a.prevX, a.y - a.prevY, a.z - a.prevZ) > 2.5) alpha = 1;
    return {
      at: [a.prevX + (a.x - a.prevX) * alpha, a.prevY + (a.y - a.prevY) * alpha, a.prevZ + (a.z - a.prevZ) * alpha],
      face: a.prevFace + wrapAngle(a.face - a.prevFace) * alpha,
    };
  }

  /* --------------------------------------------------------------- per frame */

  handle(events: readonly GameEvent[], world: World, fx: Feedback) {
    for (const e of events) {
      if (e.type === 'pirate') {
        const act = this.acts.get(e.actor);
        if (e.what === 'splash' || e.what === 'fished') {
          fx.ripple(e.x, e.y, 0.6, 0.25, 0.9);
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU;
            fx.foam.emit({ piece: 'ball', x: e.x, y: e.y, h: 2, life: 0.55, vx: Math.cos(a) * 26, vy: Math.sin(a) * 26, vh: 46 + (i % 3) * 14, fall: 190, ground: 0, scaleFrom: 2.2, scaleTo: 1.2, tint: CLAY.foam });
          }
        } else if (e.what === 'land' || e.what === 'thud' || e.what === 'jump' || e.what === 'aboard' || e.what === 'back') {
          const hard = e.what === 'thud' || e.what === 'back';
          for (let i = 0; i < (hard ? 7 : 3); i++) {
            const a = (i / (hard ? 7 : 3)) * TAU + e.actor;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 0.6, life: hard ? 0.42 : 0.25, vx: Math.cos(a) * (hard ? 20 : 11), vy: Math.sin(a) * (hard ? 20 : 11), vh: 6, scaleFrom: hard ? 1.7 : 1.1, scaleTo: 0.5, flat: 0.7, tint: 0xe9dcc0, ground: e.height });
          }
          if (hard && e.mine) fx.camera.shake(0.16, 3);
          if (act && e.what !== 'jump') act.since = 0;
        }
        else if (e.what === 'hole') {
          // Planks fly, and everybody on deck feels it.
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU + 0.4;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 1, life: 0.5, vx: Math.cos(a) * 24, vy: Math.sin(a) * 24, vh: 26 + (i % 3) * 10, fall: 170, ground: e.height, scaleFrom: 0.26, scaleTo: 0.14, flat: 0.5, tint: i % 2 ? 0xd9bd85 : 0x9a6236 });
          }
          fx.camera.shake(0.3, 5);
        } else if (e.what === 'hammer' || e.what === 'patched') {
          const who = world.crew ? actorOf(world.crew, e.actor) : null;
          const ship = who?.ship ? shipOf(world, who.ship) : null;
          const way = (who?.face ?? 0) + (ship?.heading ?? 0);
          for (let i = 0; i < (e.what === 'patched' ? 6 : 2); i++) {
            const a = way + (i - 1) * 1.3 + e.actor;
            fx.bits.emit({ piece: 'ball', x: e.x + Math.cos(way) * 3, y: e.y + Math.sin(way) * 3, h: e.height + 0.8, life: 0.24, vx: Math.cos(a) * 10, vy: Math.sin(a) * 10, vh: 9, scaleFrom: 0.8, scaleTo: 0.3, tint: 0xe9dcc0, ground: e.height });
          }
          if (e.what === 'patched' && act) act.cheer = 0.85;
        } else if (e.what === 'throw' || e.what === 'pour' || e.what === 'soaked') {
          const who = world.crew ? actorOf(world.crew, e.actor) : null;
          const ship = who?.ship ? shipOf(world, who.ship) : null;
          const way = (who?.face ?? 0) + (ship?.heading ?? 0);
          const far = e.what === 'throw' ? 34 : e.what === 'pour' ? 12 : 0;
          for (let i = 0; i < 9; i++) {
            const a = way + (e.what === 'soaked' ? (i / 9) * TAU : ((i % 3) - 1) * 0.22);
            const v = e.what === 'soaked' ? 14 : far * (0.7 + (i % 4) * 0.12);
            fx.foam.emit({ piece: 'ball', x: e.x + Math.cos(way) * 3, y: e.y + Math.sin(way) * 3, h: e.height + (e.what === 'soaked' ? 8 : 6), life: 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 16 + (i % 3) * 9, fall: 150, ground: e.what === 'throw' ? 0 : e.height, scaleFrom: 1.5, scaleTo: 0.8, tint: i % 3 ? 0x6cc3de : CLAY.foam });
          }
          if (e.what === 'soaked' && act) act.duck = 0.7;
        } else if (e.what === 'anchor' || e.what === 'weigh') {
          this.capstanTo += (e.what === 'anchor' ? 1 : -1) * TAU * 1.25;
          if (act) act.crank = 0.9;
          const who = world.crew ? actorOf(world.crew, e.actor) : null;
          const ship = who?.ship ? shipOf(world, who.ship) : null;
          if (ship) {
            const [bx, by] = [ship.x + Math.cos(ship.heading) * 52, ship.y + Math.sin(ship.heading) * 52];
            fx.ripple(bx, by, 0.7, 0.3, 1);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              fx.foam.emit({ piece: 'ball', x: bx, y: by, h: 1, life: 0.6, vx: Math.cos(a) * 20, vy: Math.sin(a) * 20, vh: 50 + (i % 3) * 12, fall: 190, ground: 0, scaleFrom: 2, scaleTo: 1, tint: CLAY.foam });
            }
            if (e.mine) fx.camera.shake(0.2, e.what === 'anchor' ? 4 : 2);
          }
        } else if (e.what === 'launch' || e.what === 'beached' || e.what === 'stroke') {
          const boat = world.crew?.boat;
          if (boat) {
            const n = e.what === 'stroke' ? 3 : 8;
            const side = e.what === 'stroke' ? (Math.floor(boat.stroke) % 2 ? 1 : -1) : 0;
            const [bx, by] = [boat.x - Math.sin(boat.heading) * side * 3.4 + Math.cos(boat.heading) * 2, boat.y + Math.cos(boat.heading) * side * 3.4 + Math.sin(boat.heading) * 2];
            if (e.what !== 'beached') fx.ripple(bx, by, e.what === 'stroke' ? 0.25 : 0.6, 0.2, 0.7);
            for (let i = 0; i < n; i++) {
              const a = e.what === 'stroke' ? boat.heading + Math.PI + (i - 1) * 0.5 : (i / n) * TAU;
              fx.foam.emit({ piece: 'ball', x: bx, y: by, h: 0.5, life: 0.45, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, vh: 22 + (i % 3) * 8, fall: 170, ground: 0, scaleFrom: e.what === 'stroke' ? 1 : 1.8, scaleTo: 0.6, tint: e.what === 'beached' ? 0xf0d9a0 : CLAY.foam });
            }
          }
        } else if (e.what === 'dig' || e.what === 'found' || e.what === 'drop' || e.what === 'ashore') {
          // Sand flies back between the legs; the chest comes out in a burst of it.
          const who = world.crew ? actorOf(world.crew, e.actor) : null;
          const back = (who?.face ?? 0) + Math.PI;
          const n = e.what === 'found' ? 10 : e.what === 'dig' ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const a = e.what === 'dig' ? back + ((i % 3) - 1) * 0.35 : (i / n) * TAU;
            const v = e.what === 'dig' ? 18 + i * 4 : 16;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 0.8, life: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: e.what === 'dig' ? 20 + (i % 2) * 8 : 12, fall: 150, ground: e.height, scaleFrom: e.what === 'found' ? 1.5 : 1, scaleTo: 0.5, flat: 0.7, tint: i % 3 ? 0xf0d9a0 : 0xd9bd85 });
          }
          if (e.what === 'found' && act) act.cheer = 0.85;
        } else if (e.what === 'hit' || e.what === 'block' || e.what === 'parry' || e.what === 'break' || e.what === 'beaten' || e.what === 'down') {
          const steel = e.what === 'block' || e.what === 'parry';
          const n = e.what === 'beaten' ? 14 : e.what === 'parry' ? 10 : 7;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + e.actor;
            const v = steel ? 30 : 20 + (i % 3) * 6;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 5.5, life: steel ? 0.28 : 0.55, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 14 + (i % 4) * 8, fall: 160, ground: e.height, scaleFrom: steel ? 0.5 : e.what === 'beaten' ? 1.1 : 0.8, scaleTo: 0.3, flat: steel ? 0.3 : 0.8, tint: steel ? (i % 2 ? 0xfff2b0 : 0xf6c445) : e.what === 'beaten' ? 0xefe9d6 : e.kind === 'skeleton' ? 0xefe9d6 : i % 2 ? 0xd8433a : 0xf2b8a0 });
          }
          if (act && e.what === 'hit') act.hurt = 0.25;
          if (e.mine || e.what === 'parry' || e.what === 'beaten') fx.camera.shake(e.what === 'block' ? 0.1 : 0.2, e.what === 'block' ? 2 : 4);
        } else if (e.what === 'shot') {
          const who = world.crew ? actorOf(world.crew, e.actor) : null;
          const ship = who?.ship ? shipOf(world, who.ship) : null;
          const way = (who?.face ?? 0) + (ship?.heading ?? 0);
          const [mx, my] = [e.x + Math.cos(way) * 6, e.y + Math.sin(way) * 6];
          // More smoke than the little thing has any right to.
          for (let i = 0; i < 9; i++) {
            const a = way + ((i % 5) - 2) * 0.35;
            fx.bits.emit({ piece: 'ball', x: mx, y: my, h: e.height + 6.5, life: 0.9 + (i % 3) * 0.2, vx: Math.cos(a) * (10 + i * 2), vy: Math.sin(a) * (10 + i * 2), vh: 5 + (i % 3) * 3, fall: -4, ground: e.height, scaleFrom: 0.9, scaleTo: 2.6, tint: i % 2 ? 0xe9e4da : 0xbdb7ad });
          }
          fx.bits.emit({ piece: 'ball', x: mx, y: my, h: e.height + 6.5, life: 0.1, vx: 0, vy: 0, vh: 0, fall: 0, ground: e.height, scaleFrom: 2.4, scaleTo: 0.6, tint: 0xfff2b0 });
          if (act) act.kick = 1;
          fx.camera.shake(0.25, e.mine ? 6 : 3);
        } else if (e.what === 'dodge' || e.what === 'shove' || e.what === 'slash') {
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + e.actor;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 0.5, life: 0.25, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, vh: 5, scaleFrom: 0.9, scaleTo: 0.4, flat: 0.7, tint: 0xe9dcc0, ground: e.height });
          }
          if (act) act.armed = 4;
        } else if (e.what === 'stowed') {
          for (const other of this.acts.values()) other.cheer = 0.85;
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU;
            fx.bits.emit({ piece: 'ball', x: e.x, y: e.y, h: e.height + 2, life: 0.7, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, vh: 34 + (i % 3) * 8, fall: 150, ground: e.height, scaleFrom: 0.9, scaleTo: 0.5, flat: 0.4, tint: 0xf2c14e });
          }
        }
      } else if (e.type === 'fired' && e.weapon === 'swivel' && e.gunner) {
        const act = this.acts.get(e.gunner);
        if (act) act.kick = 1;
      } else if (e.type === 'destroyed' && e.kind !== 'player') {
        for (const act of this.acts.values()) act.cheer = 0.85;
      } else if (e.type === 'shipHit' && e.kind === 'player') {
        for (const [id, act] of this.acts) if (world.crew && actorOf(world.crew, id)?.mode === 'walk') act.duck = 0.5;
      }
    }
  }

  /** Reads the crew into the animator's notes and moves the camera. `onPose`: the film takes a new picture. */
  follow(world: World, alpha: number, dt: number, onPose: boolean, lie: Lie = () => null) {
    const { crew } = world;
    if (!crew) return;
    this.lie = lie;
    this.time += dt;
    this.dtFrame = dt;
    this.capstan += (this.capstanTo - this.capstan) * (dt > 0 ? 1 - Math.exp(-dt * 3) : 1);
    const live = new Set<number>();
    for (const a of crew.actors) {
      live.add(a.id);
      let act = this.acts.get(a.id);
      if (!act) this.acts.set(a.id, (act = newAct(a.id)));
      this.animate(world, crew, a, act, dt, onPose);
    }
    for (const id of this.acts.keys()) if (!live.has(id)) this.acts.delete(id);
    this.film(world, crew, alpha, dt);
  }

  private animate(world: World, crew: Crew, a: Actor, act: Act, dt: number, onPose: boolean) {
    const b = BUILDS[a.kind];
    const { crew: c } = world.config;
    const speed = Math.hypot(a.vx, a.vz);
    const run = clamp((speed - c.walk * 0.9) / (c.run * 0.7 - c.walk * 0.9), 0, 1);
    act.time += dt;
    act.since += dt;
    act.crank = Math.max(0, act.crank - dt);
    act.hurt = Math.max(0, act.hurt - dt);
    act.armed = a.team !== 0 || a.swing > 0 || a.guardT > 0 || a.stun > 0 ? 4 : Math.max(0, act.armed - dt);
    act.cheer = Math.max(0, act.cheer - dt);
    act.duck = Math.max(0, act.duck - dt);
    act.kick = Math.max(0, act.kick - dt * 5);
    const hanging = a.mode === 'cross' && a.cross !== null && a.cross.kind !== 'plank';
    const crossing = a.mode === 'cross' && !hanging;
    const moving = crossing || (a.mode === 'walk' && speed > 1.2 && a.busy <= 0);
    if (moving) {
      const before = act.phase;
      act.phase += (crossing ? c.shore.plankPace * 0.8 : speed) * dt * cyclesPerUnit(b, run);
      // A foot comes down twice in every cycle.
      if (Math.floor(act.phase * 2) !== Math.floor(before * 2)) {
        const ship = a.ship ? shipOf(world, a.ship) : null;
        const at = ship ? { x: ship.x, y: ship.y } : { x: a.x, y: a.z };
        this.footfalls.push({ ...at, mine: a.id === crew.seat, wet: a.soaked > 0, run: run > 0.5, wood: a.ship !== 0 });
      }
    }
    if (!onPose) return;
    act.beats += 1;
    act.held = act.phase;

    // Which strip of film this is.
    const flatOut = a.mode === 'walk' && a.busy > 0;
    act.work = a.task?.t ?? 0;
    const clip: Clip = a.mode === 'row' ? 'row' : hanging ? (a.cross!.kind === 'rope' ? 'rope' : 'swing') : crossing ? 'cross' : a.task && a.mode === 'walk' ? a.task.what : a.mode === 'post' ? (crew.decks.some((d) => d.helm === a.id) ? 'helm' : 'gun') : a.mode === 'air' ? 'air' : a.mode === 'swim' ? 'swim' : a.mode === 'climb' ? 'climb' : flatOut ? 'flat' : act.since < 0.34 && act.clip !== 'walk' && !moving ? 'land' : moving ? 'walk' : 'stand';
    if (clip !== act.clip) {
      act.easing = clip === 'land' || clip === 'flat' || clip === 'air' || clip === 'throw' || clip === 'lift' ? 0 : 2;
      act.clip = clip;
      act.fidget = -1;
    }
    // Something to do while standing about.
    if (clip === 'stand') {
      if (act.fidget >= 0) act.fidget += BEAT;
      else if ((act.nextFidget -= BEAT) <= 0) {
        act.fidget = 0;
        act.nextFidget = 4.5 + ((a.id * 1.9 + act.beats * 0.13) % 5);
      }
      if (act.fidget > FIDGET[a.kind].at(-1)!.t) act.fidget = -1;
    }
    let pose: Pose;
    switch (clip) {
      case 'walk':
        pose = walking(b, run, act.phase, act.held);
        break;
      case 'cross': {
        // Arms out, and a wobble the board answers.
        const sway = Math.sin(act.beats * 1.3 + a.id) * 0.16;
        pose = { ...walking(b, 0, act.phase, act.held), roll: sway, tilt: -sway * 0.8, handL: [0, 0.05 + sway * 0.5, 1], handR: [0, 0.05 - sway * 0.5, 1], brow: 0.8, mouth: act.beats % 6 < 3 ? 3 : 1, look: [0, 0.7] };
        break;
      }
      case 'row':
        pose = paddling(b, crew.boat.stroke, Math.min(1, crew.boat.speed / 8 + (Math.hypot(a.held.moveX, a.held.moveY) > 0.2 ? 1 : 0)));
        break;
      case 'dig':
        pose = digging(b, act.work, c.shore.digEvery);
        break;
      case 'lift':
        pose = strip(LIFTING, act.work);
        break;
      case 'air':
        pose = flying(a.vy / (c.jump * 0.9), act.beats);
        break;
      case 'land':
        pose = strip(LANDING, act.since);
        break;
      case 'flat':
        pose = strip(flat(b.hip), a.busyFor - a.busy);
        break;
      case 'swim':
        pose = swimming(b, act.time, clamp(speed / (c.swim * 0.5), 0, 1));
        break;
      case 'climb':
        pose = climbing(1 - a.busy / (a.busyFor || 1));
        break;
      case 'rope': {
        // Hand over hand under the line, legs pedalling at nothing.
        const odd = act.beats % 2 === 0;
        const kick = Math.sin(act.beats * 1.9 + a.id);
        pose = { ...REST, lean: -0.12, squash: 1.1, roll: kick * 0.14, head: [0, -0.35, kick * 0.1], brow: 0.9, mouth: act.beats % 6 < 3 ? 3 : 1, handL: odd ? [0.34, 0.94, 0.1] : [-0.1, 0.99, 0.1], handR: odd ? [-0.1, 0.99, 0.1] : [0.34, 0.94, 0.1], footL: [0.2 + kick * 0.3, 0.18, 0.06, 0.5], footR: [0.2 - kick * 0.3, 0.26, 0.06, 0.5] };
        break;
      }
      case 'swing': {
        // Both fists on the rope, the rest of him trailing behind like washing.
        const out = !a.cross?.back;
        const u = 1 - a.busy / (a.busyFor || 1);
        const trail = (out ? 1 : -1) * (0.55 - Math.abs(u - 0.5) * 0.5);
        pose = { ...REST, lean: -trail * 0.75, squash: 1.14, head: [0, out ? -0.25 : 0.3, 0], brow: out ? 1 : -0.8, mouth: act.beats % 4 < 2 ? 2 : 3, handL: [0.08, 0.99, 0.12], handR: [0.08, 0.99, 0.12], footL: [-trail * 0.8, 0.1 + Math.abs(trail) * 0.3, 0.05, 0.7], footR: [-trail * 0.55, 0.22 + Math.abs(trail) * 0.2, 0.05, 0.9] };
        break;
      }
      case 'helm': {
        const ship = shipOf(world, a.ship);
        pose = steering(b, ship ? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 0.6, -1, 1) : 0, act.time);
        break;
      }
      case 'gun':
        pose = gunning(b, act.kick);
        break;
      case 'patch': {
        const u = frac(act.work / c.hull.hammerEvery);
        pose = hammering(b, u < 0.62 ? ease(u / 0.62) : 0, u >= 0.62 && u < 0.82);
        break;
      }
      case 'scoop':
        pose = scooping(b, clamp(act.work / c.hull.scoopSec, 0, 1));
        break;
      case 'throw':
        pose = strip(THROWING, act.work);
        break;
      default:
        pose = standing(a.kind, act.time, act.fidget, a.id);
        if (act.cheer > 0) pose = strip(CHEER, 0.85 - act.cheer);
        else if (act.duck > 0) pose = mixPose(pose, DUCK, Math.min(1, act.duck * 6));
        else if (a.soaked > 0) {
          // Soaked to the bone: arms round itself, teeth going.
          const odd = act.beats % 2 ? 1 : -1;
          pose = { ...pose, roll: odd * 0.045, squash: pose.squash * 0.96, handL: [0.42, -0.4, -0.22], handR: [0.46, -0.34, -0.2], mouth: odd > 0 ? 3 : 0, brow: 0.8, head: [pose.head[0] * 0.3, 0.12, odd * 0.05] };
        }
    }
    // The body leans into a start and rocks back from a stop: a spring, read once per picture.
    const want = clip === 'walk' ? b.gait.lean + run * 0.2 + clamp((speed - act.speed) * 0.02, -0.25, 0.3) : clip === 'stand' ? clamp((speed - act.speed) * 0.02, -0.3, 0) : 0;
    act.leanV += ((want - act.lean) * 70 - act.leanV * 9) * BEAT;
    act.lean += act.leanV * BEAT;
    // Hats and beards are a moment behind the head.
    const drop = a.mode === 'air' ? a.vy : 0;
    const lifted = clamp(-drop * 0.03, 0, 1.5) + (clip === 'land' || clip === 'flat' ? -0.25 : 0);
    act.hatV += ((lifted - act.hat) * 110 - act.hatV * 9) * BEAT;
    act.hat = clamp(act.hat + act.hatV * BEAT, -0.3, 2);
    const trail = clamp(speed * 0.022 - (a.mode === 'air' ? a.vy * 0.012 : 0) + (clip === 'swim' ? 0.5 : 0), -0.6, 1.1);
    act.swingV += ((trail - act.swing) * 60 - act.swingV * 5) * BEAT;
    act.swing = clamp(act.swing + act.swingV * BEAT, -1, 1.4);
    act.speed = speed;
    pose = { ...pose, lean: pose.lean + act.lean };
    const fight = world.config.crew.fight;
    if (a.mode === 'walk' || a.mode === 'air') {
      const beatT = act.beats;
      if (a.stun > 0) {
        // Seeing stars: knees gone soft, the head going round.
        pose = { ...pose, hip: [pose.hip[0], pose.hip[1] - 0.5, pose.hip[2]], roll: Math.sin(beatT * 1.1) * 0.22, lean: 0.15 + Math.cos(beatT * 1.1) * 0.12, head: [Math.sin(beatT * 1.3) * 0.5, 0.25, Math.cos(beatT * 1.3) * 0.35], handL: [0.1, -0.85, 0.45], handR: [0.1, -0.85, 0.45], squash: 0.92, mouth: 1, lids: beatT % 4 < 2 ? 1 : 0, brow: 1, look: [Math.sin(beatT * 2), Math.cos(beatT * 2)] };
      } else if (a.dodge > 0) {
        pose = { ...pose, hip: [pose.hip[0], pose.hip[1] - 0.55 * b.hip, pose.hip[2]], lean: 0.5, squash: 0.8, handL: [-0.4, -0.3, 0.7], handR: [-0.4, -0.3, 0.7], footL: [0.5, 0.1, 0.2, 0], footR: [-0.6, 0.25, 0.2, 0.6], brow: 0.6, mouth: 2 };
      } else if (a.swing > 0) {
        const slow = a.team === 0 ? 1 : fight.foeSlow;
        const lands = fight.hitAt[a.swing - 1]! * slow;
        const wind = Math.min(1, a.swingT / lands);
        const through = a.swingT >= lands ? 1 : 0;
        const side = a.swing === 2 ? -1 : 1;
        // Wound up for as long as it takes, and through in one picture.
        pose = a.swing === 3
          ? { ...pose, hip: [through ? 0.5 : -0.25 * wind, -0.3 - (through ? 0.5 : 0), 0], lean: through ? 0.6 : -0.3 * wind, bend: through ? 0.3 : -0.15, squash: through ? 0.86 : 1 + 0.12 * wind, footL: [0.45, 0, 0.12, 0], footR: [-0.45, 0, 0.12, 0], brow: -1, mouth: through ? 2 : 3 }
          : { ...pose, hip: [through ? 0.35 : -0.1, -0.3, 0], twist: side * (through ? -0.7 : 0.6 * wind), turn: side * (through ? -0.3 : 0.3 * wind), lean: through ? 0.3 : 0.05, squash: through ? 0.94 : 1.04, footL: [0.4, 0, 0.14, 0], footR: [-0.4, 0, 0.14, 0], brow: -1, mouth: through ? 2 : 3 };
      } else if (a.guardT > 0) {
        pose = { ...pose, hip: [-0.2, -0.45, 0], lean: -0.08, twist: 0.25, squash: 0.95, handL: [-0.2, -0.5, 0.6], footL: [0.35, 0, 0.16, 0], footR: [-0.35, 0, 0.16, 0], brow: -0.9, mouth: 3, head: [0, 0.12, 0] };
      } else if (a.draw > 0) {
        pose = { ...pose, hip: [-0.15, -0.2, 0], lean: -0.12, twist: -0.45, turn: 0.3, handL: [-0.5, -0.6, 0.3], footL: [0.3, 0, 0.14, 0], footR: [-0.35, 0, 0.14, 0], brow: -1, mouth: 0, head: [0.25, 0.05, 0.2] };
      } else if (!a.loaded && !moving && a.mode === 'walk' && !a.task && !a.haul && !a.carry) {
        // Ramming the next ball home, tongue between the teeth.
        const ram = Math.sin(beatT * 2.4);
        pose = { ...pose, lean: 0.22, bend: 0.2, head: [-0.2, 0.45, 0], squash: 1 - 0.04 * ram, brow: -0.7, mouth: beatT % 6 < 4 ? 3 : 1, look: [-0.4, 0.9] };
      }
      if (act.hurt > 0) pose = { ...pose, squash: pose.squash * 0.86, lean: pose.lean - 0.3, mouth: 2, brow: 1, lids: 1 };
    }
    if (act.crank > 0 && a.mode === 'walk') {
      // Both hands on a bar, the whole weight behind it.
      const heave = Math.sin(act.crank * 14) * 0.08;
      pose = { ...pose, lean: 0.55 + heave, hip: [-0.5, -0.55, 0], squash: 0.93, handL: [0.85, -0.1, 0.1], handR: [0.85, -0.1, 0.1], footL: [-0.5, 0, 0.1, 0], footR: [0.25, 0, 0.1, 0], brow: -1, mouth: 3 };
    }
    if (a.haul && (clip === 'walk' || clip === 'stand' || clip === 'land' || clip === 'air' || clip === 'cross' || clip === 'swim')) {
      // Bent under it, knees giving at every step.
      const heave = clip === 'walk' ? Math.abs(Math.sin(act.phase * TAU)) * 0.25 : 0;
      pose = { ...pose, lean: pose.lean + 0.42, bend: 0.2, hip: [pose.hip[0], pose.hip[1] - 0.5 - heave, pose.hip[2]], squash: 0.93, brow: -0.7, mouth: act.beats % 8 < 4 ? 3 : 1, head: [pose.head[0], -0.3, pose.head[2]] };
    }
    act.shown = act.easing > 0 ? mixPose(act.shown, pose, act.easing === 2 ? 0.5 : 0.8) : pose;
    act.easing = Math.max(0, act.easing - 1);
  }

  /** Stands the camera behind the player's pirate, or lets it go back over the table. */
  private film(world: World, crew: Crew, alpha: number, dt: number) {
    const a = seatOf(crew);
    if (!a) return;
    const atHelm = a.mode === 'post' && crew.decks.some((d) => d.helm === a.id);
    const wantLow = world.player.alive && a.mode !== 'away' ? !atHelm || this.deckAtHelm : this.wasLow;
    if (wantLow && !this.wasLow) {
      // Coming down from above: the camera lands behind the pirate, looking where it looks.
      this.yaw = CrewView.facing(world, a, alpha);
      this.pitch = CAM.pitch;
      this.sinceLook = 9;
      this.carried = null;
    }
    this.wasLow = wantLow;
    this.low = clamp(this.low + (wantLow ? dt : -dt) / CAM.crane, 0, 1);
    if (dt <= 0 && this.low > 0 && this.low < 1) this.low = wantLow ? 1 : 0; // the test clock does not wait for a crane
    const ship = a.ship ? shipOf(world, a.ship) : null;
    // A deck that turns takes the camera round with it.
    const heading = ship ? (this.lie(ship.id)?.heading ?? ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha) : null;
    if (heading !== null && this.carried !== null) this.yaw = wrapAngle(this.yaw + wrapAngle(heading - this.carried));
    this.carried = heading;
    this.sinceLook += dt;
    const facing = CrewView.facing(world, a, alpha);
    const off = wrapAngle(facing - this.yaw);
    const speed = a.mode === 'row' ? crew.boat.speed : a.mode === 'cross' ? 9 : Math.hypot(a.vx, a.vz);
    // Left alone, it comes round behind a pirate that walks away from it; never behind one that walks at it.
    if (atHelm) this.yaw = wrapAngle(this.yaw + off * Math.min(1, dt * 3));
    // (Eased in and out: a lens that starts to turn at full speed is a jolt.)
    const trailing = !atHelm && a.mode !== 'post' && this.sinceLook > 2 && speed > 4 && Math.abs(off) < 2.4;
    this.trail = dt > 0 ? this.trail + ((trailing ? 1 : 0) - this.trail) * (1 - Math.exp(-dt * 4)) : 0;
    if (!atHelm) this.yaw = wrapAngle(this.yaw + Math.sin(off) * dt * CAM.follow * this.trail);

    const frame = this.frame(world, a, alpha);
    const { at } = CrewView.spot(a, alpha);
    const b = BUILDS[a.kind];
    const feet = place(frame, [at[0], a.mode === 'swim' ? SWIM_LEVEL + 3 : at[1], at[2]]);
    const raw: V3 = [feet[0], feet[1] + b.hip + b.torso + CAM.head, feet[2]];
    // Whatever puts the pirate somewhere else at once (another pirate taken, a post, a rescue) is a cut the lens does not make: it glides there.
    const moving = dt > 0 && this.low > 0;
    if (moving && this.last) {
      const carried = this.last.ship === a.ship && this.last.ship !== 0 ? place(frame, this.last.local) : this.last.head;
      const jump = sub(raw, carried);
      if (Math.hypot(jump[0], jump[1], jump[2]) > 70 * dt + 1.5 || changed(this.last, a)) this.glide = { from: sub(glideAt(this.glide), jump), t: 0 };
    }
    if (!moving) this.glide = { from: [0, 0, 0], t: GLIDE };
    this.glide.t += dt;
    this.slip = glideAt(this.glide);
    this.last = { ship: a.ship, mode: a.mode, head: raw, local: rotate(conj(frame.q), sub(raw, frame.p)) };
    const head = add(raw, this.slip);
    const back = CAM.back * (atHelm ? 1.25 : 1) * this.zoom;
    const [cy, sy, cp, sp] = [Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(this.pitch), Math.sin(this.pitch)];
    const plan = ship ? deckOf(ship.kind) : null;
    // A mast between the lens and the pirate: the camera steps in front of it, and begins to as the mast comes near the line.
    let room = back;
    if (ship && plan) {
      const from = rotate(conj(frame.q), sub(head, frame.p));
      const way = rotate(conj(frame.q), [-cy * cp, 0, -sy * cp]);
      for (const pillar of plan.pillars) {
        if (pillar.h !== undefined) continue;
        const [px, pz, r] = [pillar.x - from[0], pillar.z - from[2], pillar.r + 1.6];
        const along = px * way[0] + pz * way[2];
        const flat = Math.hypot(way[0], way[2]);
        if (along <= 0 || flat < 1e-3 || along / flat > back + r) continue;
        const beside = Math.abs(px * way[2] - pz * way[0]) / flat;
        if (beside >= r + MAST_EASE || px * px + pz * pz < r * r) continue;
        const inside = Math.min(beside, r);
        const limit = Math.max(24, along / (flat * flat) - Math.sqrt(r * r - inside * inside) / flat - 0.6);
        const near = clamp((r + MAST_EASE - beside) / MAST_EASE, 0, 1);
        room = Math.min(room, back + (Math.min(back, limit) - back) * near * near * (3 - 2 * near));
      }
    }
    // (On a line or a swing between two hulls there is nothing but hull around: the lens keeps its distance and only stays above the decks.)
    const hanging = a.mode === 'cross' && a.cross !== null && a.cross.kind !== 'plank';
    if (!ship && !hanging) {
      // Ashore: never through a hill, a tree or a hut.
      for (let d = 6; d <= back; d += 3) {
        const [x, y, z] = [head[0] - cy * cp * d, head[1] + sp * d, head[2] - sy * cp * d];
        const thing = solidAt(world, x, z, 2.5);
        // (Nor into the hull of a ship that lies beside the beach, the plank or the canoe.)
        const hulled = crew.decks.some((deck) => {
          const hull = shipOf(world, deck.shipId);
          if (!hull || Math.hypot(hull.x - x, hull.y - z) > 90) return false;
          const l = toDeck(hull, x, z);
          return toRail(deck.plan, l.x, l.z) < 5 && y < floorAt(deck.plan, l.x, l.z) + deck.plan.rail + 16;
        });
        if (!hulled && groundHeight(world, x, z) + 2.5 <= y && !(thing && thingTop(thing) > y)) continue;
        room = Math.max(ship ? 9 : 14, d - 4);
        break;
      }
    }
    // (Through two eases, like the height below: it starts gently.)
    this.roomWant = moving ? this.roomWant + (room - this.roomWant) * (1 - Math.exp(-dt * (room < this.roomWant ? 10 : 4))) : room;
    this.room = moving ? this.room + (this.roomWant - this.room) * (1 - Math.exp(-dt * 10)) : room;
    const reach = Math.min(back, this.room);
    // Pushed in by a mast, it looks from a little higher instead of into the back of a hat.
    // (How much higher is a rule like the ones below, and is eased with them: on a deck and off it the answer differs.)
    const level = head[1] + sp * reach;
    const open: V3 = [head[0] - cy * cp * reach, level + (back - reach) * (ship ? 0.3 : 0.55), head[2] - sy * cp * reach];
    let height = open[1];
    if (ship && plan) {
      // Whatever stands on a higher deck between the lens and the pirate (the wheel, the stern guns) is looked over, also from beyond the stern.
      const from = rotate(conj(frame.q), sub(head, frame.p));
      const to = rotate(conj(frame.q), sub(open, frame.p));
      height += overDeck(plan, from, to, at[1]);
      // Never under the planks,
      if (toRail(plan, to[0], to[2]) < 1.5) height = Math.max(height, frame.p[1] + floorAt(plan, to[0], to[2]) + CAM.clear);
      // and never up in the canvas: under a sail the camera stays below its lower edge.
      if (SAILS.some(([from, upTo, half]) => to[0] > from && to[0] < upTo && Math.abs(to[2]) < half)) height = Math.min(height, frame.p[1] + SAIL_LOW);
    }
    if (!ship) {
      // Over the canoe, a little from above: the paddle and the water it throws are the show.
      height = Math.max(height, groundHeight(world, open[0], open[2]) + 3.5) + (a.mode === 'row' ? 7 : 0);
      // Beside a ship (on her plank, in the canoe, on the beach she lies off) the lens stays out of her hull.
      for (const deck of crew.decks) {
        const hull = shipOf(world, deck.shipId);
        if (!hull || Math.hypot(hull.x - open[0], hull.y - open[2]) > 90) continue;
        const l = toDeck(hull, open[0], open[2]);
        const h = toDeck(hull, head[0], head[2]);
        const edge = toRail(deck.plan, l.x, l.z);
        if (edge < 6) height = Math.max(height, floorAt(deck.plan, l.x, l.z) + deck.plan.rail + 5 - Math.max(0, edge) * 1.5);
        if (!hanging) height = Math.max(height, open[1] + overDeck(deck.plan, [h.x, head[1], h.z], [l.x, open[1], l.z], -99));
      }
    }
    // Planks, sails and decks say where the lens may be; it goes there in its own time, never in one frame.
    const fix = Math.max(height, 3) - level;
    // (Through two eases, so that it also starts gently: what stands in the way appears at once, the lens may not answer at once.)
    this.fixWant = moving ? this.fixWant + (fix - this.fixWant) * (1 - Math.exp(-dt * 8)) : fix;
    this.fix = moving ? this.fix + (this.fixWant - this.fix) * (1 - Math.exp(-dt * 8)) : fix;
    this.eye = [open[0], Math.max(level + this.fix, 3), open[2]];
    this.target = [head[0] + cy * 6, head[1] - sp * 4, head[2] + sy * 6];
    if (this.directed) {
      // Bolted to the deck: the pirate stays where it is in the picture, and the sea sways.
      const from: Mount = { ...frame, p: place(frame, [at[0], at[1] + b.hip + b.torso + CAM.head, at[2]]), q: mul(frame.q, yaw(CrewView.spot(a, alpha).face)) };
      this.eye = place(from, this.directed.lens);
      this.target = place(from, this.directed.aim);
      this.low = 1;
    }
  }

  /** The way a pirate looks, on the sea chart. */
  private static facing(world: World, a: Actor, alpha: number): number {
    const ship = a.ship ? shipOf(world, a.ship) : null;
    const { face } = CrewView.spot(a, alpha);
    return ship ? wrapAngle(face + ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha) : face;
  }

  /* --------------------------------------------------------------- the table */

  /** Puts the crew on the table, and what they handle. `berth` says how a ship lies right now, with every wobble. */
  draw(world: World, table: Table, alpha: number, berth: (id: number) => Mount | null) {
    const { crew } = world;
    const { kit, beat, still } = table;
    const hand = still ? 0 : 1;
    // The wheel and the guns on the rail of every ship that has them.
    for (const ship of [world.player, ...world.enemies]) {
      const plan = deckOf(ship.kind);
      const at = plan && (ship.alive || ship.sinkingFor < 1) ? berth(ship.id) : null;
      if (!plan || !at) continue;
      const deck = crew?.decks.find((d) => d.shipId === ship.id) ?? null;
      const ashore = world.config.crew.shore.enabled;
      plan.posts.forEach((post, index) => {
        const floor = floorAt(plan, post.standX, post.standZ);
        if (post.kind === 'wheel') {
          const turned = (ship === world.player ? this.directed?.wheel : null) ?? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 1.6, -1.6, 1.6);
          kit.figure('wheel')?.put({ ...xyz(place(at, [post.x, floor + HUB, post.z])), q: mul(at.q, mul(yaw(post.face), roll(turned))), size: at.s, hand: ship.id, boil: 0.2 });
        } else if (post.kind === 'gun') {
          const gun = deck ? gunAt(deck, index) : null;
          const pivot: V3 = [post.x, floor + plan.rail + FORK, post.z];
          const kick = gun && gun.actor ? (this.acts.get(gun.actor)?.kick ?? 0) : 0;
          const q = mul(yaw(post.face + (gun?.yaw ?? 0)), pitch(-0.06 - kick * 0.2));
          kit.figure('fork')?.put({ ...xyz(place(at, pivot)), q: mul(at.q, yaw(post.face)), size: at.s * GUN, hand: index, boil: 0.2 });
          kit.figure('swivel')?.put({ ...xyz(place(at, add(pivot, rotate(q, [-kick * 0.8, 0.5 * GUN, 0])))), q: mul(at.q, q), size: at.s * GUN, hand: index + ship.id, boil: 0.2 });
        } else if (post.kind === 'capstan' && deck && ashore) {
          kit.figure('capstan')?.put({ ...xyz(place(at, [post.x, floor, post.z])), q: mul(at.q, yaw(this.capstan)), size: at.s, hand: ship.id, boil: 0.2 });
        } else if (post.kind === 'plank' && deck?.anchored && ashore && Math.abs(ship.speed) < 4) {
          const plank = plankOf(world, deck, ship, index);
          if (plank) {
            // From the rail to the sand, or out over the water for whoever wants to dive.
            const from: V3 = [plank.top.x, plank.top.height - 0.35, plank.top.y];
            const to: V3 = [plank.foot.x, plank.foot.height - 0.2, plank.foot.y];
            const way = sub(to, from);
            const flat = Math.hypot(way[0], way[2]);
            kit.figure('board')?.put({ ...xyz(from), q: mul(yaw(Math.atan2(way[2], way[0])), pitch(Math.atan2(way[1], flat))), stretch: [Math.hypot(flat, way[1]) / 2 + 0.6, 1, 1], hand: index, boil: 0.15 });
          }
        }
      });
      if (deck && ashore && ship.kind === 'player') {
        // The anchor at the bow, or its cable going down; the canoe on her side while nobody is out in it.
        const bow: V3 = place(at, [49, floorAt(plan, 44, 0) + 5, 9]);
        if (deck.anchored) rope(kit, bow, [bow[0] + Math.cos(ship.heading) * 5, -6, bow[2] + Math.sin(ship.heading) * 5], 0.5, 0x8a7a5c, 1);
        else kit.figure('anchor')?.put({ ...xyz(place(at, [50.5, floorAt(plan, 44, 0) + 3.5, 10.5])), q: mul(at.q, yaw(0.3)), size: at.s * 1.3, hand: 3, boil: 0.15 });
        if (crew && !crew.boat.afloat) kit.figure('canoe')?.put({ ...xyz(place(at, [-4, 8.5, 25.4])), q: mul(at.q, roll(1.25)), size: at.s, hand: 5, boil: 0.15 });
      }
      plan.posts.forEach(() => {
      });
    }
    if (!crew) return;
    // Grappling lines: sagging from rail to rail, or what is left of one that was cut; and the rope somebody swings on.
    for (const link of crew.links) {
      const tint = link.by === 'us' ? 0x9a8660 : 0x6f6a5c;
      link.ropes.forEach((line, index) => {
        const ends = ropeEnds(world, crew, link, index);
        if (!ends) return;
        const from: V3 = [ends.ours.x, ends.ours.height - 1, ends.ours.y];
        const to: V3 = [ends.theirs.x, ends.theirs.height - 1, ends.theirs.y];
        // (Each end on a stanchion at the rail.)
        rope(kit, [from[0], from[1] - LINE_HIGH - 1, from[2]], from, 0.7, 0x7a5236, index + 17);
        if (!line.cut) rope(kit, [to[0], to[1] - LINE_HIGH - 1, to[2]], to, 0.7, 0x7a5236, index + 19);
        if (line.cut) return rope(kit, from, [from[0] + (to[0] - from[0]) * 0.08, from[1] - 9, from[2] + (to[2] - from[2]) * 0.08], 0.42, tint, index + 11);
        // Slack while she is hauled in, nearly straight once she lies alongside.
        const sag = link.taut ? 1.2 : Math.min(9, ends.long * 0.12);
        const mid: V3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sag, (from[2] + to[2]) / 2];
        rope(kit, from, mid, 0.42, tint, index + 11);
        rope(kit, mid, to, 0.42, tint, index + 13);
        kit.figure('anchor')?.put({ ...xyz(to), q: mul(yaw(Math.atan2(to[2] - from[2], to[0] - from[0])), roll(Math.PI)), size: 0.45, hand: index + 15, boil: 0.15 });
      });
    }
    for (const a of crew.actors) {
      if (a.mode !== 'cross' || a.cross?.kind !== 'swing') continue;
      const hers = shipOf(world, a.cross.ship);
      const plan = hers ? deckOf(hers.kind) : null;
      if (!hers || !plan) continue;
      const mast = plan.pillars.find((p) => p.h === undefined) ?? { x: 0, z: 0 };
      const top = toSea(hers, mast.x, mast.z);
      const { at } = CrewView.spot(a, alpha);
      const b = BUILDS[a.kind];
      rope(kit, [top.x, world.config.crew.board.mastHigh, top.y], [at[0], at[1] + b.hip + b.torso + (b.upper + b.fore) * 0.8, at[2]], 0.4, 0x9a8660, a.id);
    }
    // Holes, patches, and the water that has come in.
    for (const deck of crew.decks) {
      const ship = shipOf(world, deck.shipId);
      const at = ship && (ship.alive || ship.sinkingFor < 1) ? berth(ship.id) : null;
      if (!at) continue;
      const hc = world.config.crew.hull;
      const main = floorAt(deck.plan, hc.hatch[0], hc.hatch[1]);
      for (const hole of deck.holes) {
        kit.figure(hole.open ? 'hole' : 'patch')?.put({ ...xyz(place(at, [hole.x, main + 0.05, hole.z])), q: mul(at.q, yaw(hole.id * 1.7)), size: at.s, hand: hole.id, boil: 0.15 });
        if (!hole.open) continue;
        // The sea comes up through it, a little different in every picture.
        for (let i = 0; i < 3; i++) {
          const up = still ? 1 + i : 0.6 + ((beat + i * 2 + hole.id) % 4) * 0.85;
          kit.piece('ball')?.put({ ...xyz(place(at, [hole.x + jitter(beat + i, hole.id) * 0.7 * hand, main + up, hole.z + jitter(hole.id, beat + i) * 0.7 * hand])), size: (0.62 - i * 0.12) * at.s, stretch: [0.8, 1.5, 0.8], tint: i ? CLAY.foam : 0x6cc3de, boil: 0.1 });
        }
      }
      if (deck.water > 0.004) {
        // It spreads from the hatch until it stands on the whole deck, then it rises.
        const spread = clamp(0.25 + (0.75 * deck.water) / hc.awash, 0.25, 1);
        const deep = 0.45 + deck.water * 4.4 + (still ? 0 : Math.sin(beat * 0.9) * 0.08);
        kit.figure('bilge')?.put({ ...xyz(place(at, [hc.hatch[0] - 2 * spread, main - 0.1, 0])), q: at.q, size: at.s, stretch: [23.5 * spread, deep, 13.6 * spread], hand: beat * 0.31, boil: 0.5, glow: 0.05 });
      }
    }
    const { boat } = crew;
    const swell = still ? 0 : Math.sin(this.time * 2.1) * 0.22;
    if (boat.afloat) {
      const [x, z] = [boat.prevX + (boat.x - boat.prevX) * alpha, boat.prevY + (boat.y - boat.prevY) * alpha];
      const heading = boat.prevHeading + wrapAngle(boat.heading - boat.prevHeading) * alpha;
      const q = mul(yaw(heading), mul(roll(still ? 0 : Math.sin(this.time * 1.7) * 0.05), pitch(boat.beached ? -0.1 : 0)));
      kit.figure('canoe')?.put({ x, y: -1.5 + swell + (boat.beached ? 0.7 : 0), z, q, hand: 5, boil: 0.15 });
      // Nobody at the oars: the paddle lies across the thwarts.
      if (!boat.rower) kit.figure('paddle')?.put({ ...xyz(place({ p: [x, swell + (boat.beached ? 0.9 : 0), z], q, s: 1 }, [-2.4, 0.2, -1.4])), q: mul(q, along([-0.93, -0.05, -0.36])), hand: 6, boil: 0.1 });
    }
    for (const chest of crew.loot) {
      if (chest.state === 'stowed' || chest.state === 'hauled' || !table.shows(chest.x, chest.y, 40)) continue;
      if (crew.actors.some((o) => o.task?.what === 'lift' && o.task.chest === chest.id)) continue;
      if (chest.state === 'buried') {
        kit.figure('cross')?.put({ x: chest.x, y: chest.height - 0.2, z: chest.y, turn: chest.id * 1.3, hand: chest.id, boil: 0.25 });
        // It comes up out of the sand as the digging goes on.
        if (chest.dug > 0.15) kit.figure('chest')?.put({ x: chest.x, y: chest.height - 2.6 * (1 - chest.dug), z: chest.y, q: mul(yaw(chest.id * 1.3), roll(0.25 * (1 - chest.dug))), hand: chest.id, boil: 0.2 });
      } else kit.figure('chest')?.put({ x: chest.x, y: chest.height, z: chest.y, turn: chest.id * 1.3, hand: chest.id, boil: 0.2, glow: still ? 0 : 0.06 + Math.sin(beat * 0.5) * 0.04 });
    }
    // The two the lens is nearest to are the finely modelled copies; the rest of the deck gets the lighter ones,
    // and whoever is near enough to be looked in the face keeps a fine one.
    const byDistance = this.low < 0.5 ? [] : crew.actors
      .filter((a) => a.mode !== 'away')
      .map((a) => {
        const ship = a.ship ? shipOf(world, a.ship) : null;
        const frame = ship ? berth(ship.id) : SEA;
        const spot = frame ? place(frame, CrewView.spot(a, alpha).at) : null;
        return { id: a.id, far: spot ? Math.hypot(spot[0] - this.eye[0], spot[1] - this.eye[1], spot[2] - this.eye[2]) - (a.id === crew.seat ? 1e3 : 0) : Infinity };
      })
      .sort((x, y) => x.far - y.far);
    const nearest = byDistance.slice(0, NEAR_PUPPETS).map((x) => x.id);
    const faces = byDistance.slice(NEAR_PUPPETS, NEAR_PUPPETS + NEAR_FACES).filter((x) => x.far < FACE_REACH).map((x) => x.id);
    for (const a of crew.actors) {
      const act = this.acts.get(a.id);
      if (act && a.mode === 'away') act.last = null;
      if (!act || a.mode === 'away') continue;
      const ship = a.ship ? shipOf(world, a.ship) : null;
      const frame = ship ? berth(ship.id) : SEA;
      if (!frame) continue;
      // A mate right in front of the lens would fill the picture: on deck the camera looks through it.
      if (this.low > 0.5 && a.id !== crew.seat) {
        const spot = place(frame, CrewView.spot(a, alpha).at);
        if (Math.hypot(spot[0] - this.eye[0], spot[2] - this.eye[2]) < 13 && Math.abs(spot[1] - this.eye[1]) < 16) {
          act.last = null;
          continue;
        }
      }
      const far = this.low < 0.5;
      const plan = ship ? deckOf(ship.kind) : null;
      const deck = crew.decks.find((d) => d.shipId === a.ship) ?? null;
      const b = BUILDS[a.kind];
      let { at, face } = CrewView.spot(a, alpha);
      const directed = a.id === crew.seat ? this.directed : null;
      let pose = directed ? { ...act.shown, ...directed.act } : act.shown;
      const extras: Extras = { far, coarse: !nearest.includes(a.id), face: faces.includes(a.id), foe: a.team !== 0, fists: act.clip === 'rope' || act.clip === 'swing' || act.clip === 'climb', hat: act.hat * hand, swing: act.swing, hand: a.id * 3.1, tint: a.soaked > 0 ? 0xc9dde6 : undefined };
      const arm = (b.upper + b.fore) * 0.86;
      if (a.mode === 'swim') at = [at[0], SWIM_LEVEL + (still ? 0 : Math.sin(act.beats * 0.7) * 0.25), at[2]];
      if (act.clip === 'walk') {
        // The foot on the planks is read at this very moment, so the deck does not slide under it.
        const run = clamp((Math.hypot(a.vx, a.vz) - world.config.crew.walk * 0.9) / (world.config.crew.run * 0.7 - world.config.crew.walk * 0.9), 0, 1);
        const duty = dutyOf(run);
        const [l, r] = [step(b, run, act.phase, act.held, 0), step(b, run, act.phase, act.held, 0.5)];
        pose = { ...pose, footL: frac(act.phase) < duty ? l : pose.footL, footR: frac(act.phase + 0.5) < duty ? r : pose.footR };
      }
      const post = a.mode === 'post' && plan ? plan.posts[a.post] : null;
      if (post && plan && post.kind === 'wheel') {
        // As near the wheel as its arms need, hands on two spokes that turn with it.
        const hub: V3 = [post.x, floorAt(plan, post.standX, post.standZ) + HUB, post.z];
        const turned = directed ? directed.wheel : ship ? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 1.6, -1.6, 1.6) : 0;
        const near = Math.max(1.6, Math.min(Math.hypot(post.standX - post.x, post.standZ - post.z), arm * 0.8));
        at = [post.x - Math.cos(post.face) * near, at[1], post.z - Math.sin(post.face) * near];
        face = post.face;
        const toPuppet = (v: V3): V3 => rotate(conj(yaw(face)), sub(v, at));
        const spoke = (angle: number): V3 => add(hub, rotate(yaw(post.face), [-0.5, Math.cos(angle) * WHEEL_RADIUS, Math.sin(angle) * WHEEL_RADIUS]));
        const hold = clamp(turned * 0.6, -0.7, 0.7);
        extras.gripL = toPuppet(spoke(-1.05 + hold));
        if (!directed?.letGo) extras.gripR = toPuppet(spoke(1.05 + hold));
        // A handle of the wheel points away from its hub.
        const handle = (angle: number): V3 => [0, Math.cos(angle), Math.sin(angle)];
        extras.holdL = handle(-1.05 + hold);
        extras.holdR = handle(1.05 + hold);
      } else if (post && plan && post.kind === 'gun') {
        // Behind the gun wherever it points, both hands on its tail.
        const gun = deck ? gunAt(deck, a.post) : null;
        const aim = post.face + (gun?.yaw ?? 0);
        const pivot: V3 = [post.x, floorAt(plan, post.standX, post.standZ) + plan.rail + FORK, post.z];
        const tail = add(pivot, rotate(yaw(aim), [-3.9 * GUN - act.kick * 0.8, 0.1, 0]));
        const near = 3.9 * GUN + Math.min(arm * 0.55, 1.7);
        at = [post.x - Math.cos(aim) * near, at[1], post.z - Math.sin(aim) * near];
        face = aim;
        const toPuppet = (v: V3): V3 => rotate(conj(yaw(face)), sub(v, at));
        extras.gripL = toPuppet(add(tail, rotate(yaw(aim), [0.2, 0, -0.35])));
        extras.gripR = toPuppet(add(tail, rotate(yaw(aim), [-0.1, 0, 0.35])));
        extras.holdL = extras.holdR = [1, 0.1, 0];
      }
      // What the hands hold: a hammer over a hole, or a bucket on its way.
      let tool: { piece: 'bucket' | 'hammer' | 'paddle' | 'chest'; at: V3; q: Quat; full: boolean } | null = null;
      const hc = world.config.crew.hull;
      const chest = b.hip + b.torso * 0.45;
      const reachOut = b.upper + b.fore;
      if (a.mode === 'walk' && a.task?.what === 'patch') {
        const u = frac(act.work / hc.hammerEvery);
        const up = u < 0.62 ? ease(u / 0.62) : 0;
        // Out to the side and high over the shoulder, where the camera behind the pirate sees it swing.
        const head: V3 = [Math.min(2.6, reachOut * 0.8) - up * 1.6, 1 + up * (b.hip * 0.55 + b.torso * 1.1), 1.4 + up * (b.shoulder[2] + 1.2)];
        extras.gripR = head;
        extras.gripL = [Math.min(2.7, reachOut * 0.85), 0.6, -0.9];
        tool = { piece: 'hammer', at: head, q: mul(roll(-up * 0.5), pitch(0.5 - up * 2.3)), full: false };
        extras.holdR = rotate(tool.q, [1, 0, 0]);
      } else if (a.mode === 'walk' && (a.carry || a.task?.what === 'scoop' || a.task?.what === 'throw')) {
        let at: V3 = [b.shoulder[0] + reachOut * 0.62, chest + 0.6, 0];
        let q: Quat = IDENTITY;
        let full = a.carry;
        if (a.task?.what === 'scoop') {
          const s = act.work / hc.scoopSec;
          const down = Math.sin(Math.min(1, s * 1.25) * Math.PI);
          at = [at[0] + down * 0.6, at[1] - down * (chest - 0.9), 0];
          q = pitch(down * 0.9);
          full = s > 0.55;
        } else if (a.task?.what === 'throw') {
          if (act.work < 0.2) [at, q, full] = [[-0.6, chest + 1.6, 1.9], pitch(-0.5), true];
          else if (act.work < 0.34) [at, q, full] = [[reachOut * 0.95, chest + b.torso * 0.7, 0], pitch(1.9), false];
          else [at, q, full] = [[reachOut * 0.8, chest + 0.2, 0], pitch(1.2), false];
        }
        extras.gripL = add(at, rotate(q, [0, 0, -1.05]));
        extras.gripR = add(at, rotate(q, [0, 0, 1.05]));
        extras.holdL = extras.holdR = rotate(q, [1, 0, 0]);
        tool = { piece: 'bucket', at, q, full };
      }
      if (a.mode === 'row') {
        // On the thwart, both hands on the paddle wherever the stroke has it.
        at = [at[0], 1.5 + swell + (boat.beached ? 0.7 : 0), at[2]];
        const pull = Math.min(1, boat.speed / 8 + (Math.hypot(a.held.moveX, a.held.moveY) > 0.2 ? 1 : 0));
        const { grip, blade, side } = paddleAt(b, still ? 0.2 : Math.floor(boat.stroke * 12) / 12, pull);
        const shaft = unit(sub(blade, grip));
        const low = add(grip, [shaft[0] * 2.7, shaft[1] * 2.7, shaft[2] * 2.7]);
        [extras.gripL, extras.gripR] = side > 0 ? [grip, low] : [low, grip];
        extras.holdL = extras.holdR = shaft;
        tool = { piece: 'paddle', at: grip, q: along([-shaft[0], -shaft[1], -shaft[2]]), full: false };
      } else if (a.task?.what === 'lift' && a.mode === 'walk') {
        const up = ease(clamp((act.work - 0.36) / 0.24, 0, 1));
        const spot: V3 = [2.3 - 3.9 * up, up * (b.hip + b.torso * 0.5), 0];
        extras.gripL = add(spot, [0, 1.2, -1.5]);
        extras.gripR = add(spot, [0, 1.2, 1.5]);
        extras.holdL = extras.holdR = [1, 0, 0];
        tool = { piece: 'chest', at: spot, q: pitch(-up * 0.35), full: false };
      } else if (a.haul && a.mode !== 'post') {
        // On the back, held by its ends over the shoulders, and it rides every step.
        const ride = act.clip === 'walk' ? Math.abs(Math.sin(act.held * TAU)) * 0.35 : 0;
        const spot: V3 = [-1.75, b.hip + b.torso * 0.42 - ride, 0];
        extras.gripL = add(spot, [1.1, 1.9, -1.55]);
        extras.gripR = add(spot, [1.1, 1.9, 1.55]);
        extras.holdL = extras.holdR = [1, 0, 0];
        tool = { piece: 'chest', at: spot, q: pitch(-0.35), full: false };
      }
      // Steel and powder.
      const more: { piece: FigureName; at: V3; q: Quat }[] = [];
      const fight = world.config.crew.fight;
      // Whatever has a handle lies in the right fist along the way it points.
      const point = (v: V3, left = false) => {
        if (left) extras.holdL = unit(v);
        else extras.holdR = unit(v);
        return along(unit(v));
      };
      if ((a.mode === 'walk' || a.mode === 'air') && !tool && !a.task && !a.haul && !a.carry) {
        const shoulderY = b.hip + b.shoulder[1];
        if (a.draw > 0) {
          const grip: V3 = [reachOut * 0.95, shoulderY + 0.2, b.shoulder[2] * 0.6];
          extras.gripR = grip;
          more.push({ piece: 'pistol', at: grip, q: point([1, 0.04, 0]) });
        } else if (a.swing > 0) {
          const slow = a.team === 0 ? 1 : fight.foeSlow;
          const lands = fight.hitAt[a.swing - 1]! * slow;
          const wind = ease(Math.min(1, a.swingT / lands));
          const through = a.swingT >= lands;
          const side = a.swing === 2 ? -1 : 1;
          let grip: V3;
          let blade: V3;
          if (a.swing === 3) [grip, blade] = through ? [[reachOut * 0.95, chest - 0.6, 0.4], [0.9, -0.42, 0]] : [[-0.4 * wind, shoulderY + 1.2 + 1.6 * wind, 0.9], [-0.55 * wind, 1, 0.1]];
          else [grip, blade] = through ? [[reachOut * 0.8, chest + 0.6, -side * 1.6], [0.55, 0.05, -side * 0.85]] : [[0.2, chest + 1 + wind, side * (1.6 + wind)], [0.1 - 0.5 * wind, 0.5, side * 0.85]];
          extras.gripR = grip;
          more.push({ piece: 'cutlass', at: grip, q: point(blade) });
        } else if (a.guardT > 0) {
          const grip: V3 = [reachOut * 0.6, shoulderY + 0.4, 1.1];
          extras.gripR = grip;
          more.push({ piece: 'cutlass', at: grip, q: point([0.15, 0.72, -0.68]) });
        } else if (!a.loaded && act.clip === 'stand' && a.stun <= 0) {
          const ram = Math.sin(act.beats * 2.4);
          const muzzle: V3 = [1.2, chest + 1.2, -0.5];
          extras.gripL = add(muzzle, [0, -1.9, 0]);
          extras.gripR = add(muzzle, [0, 2.2 + ram * 1.1, 0]);
          more.push({ piece: 'pistol', at: extras.gripL, q: point([0.05, 1, 0], true) }, { piece: 'ramrod', at: extras.gripR, q: point([0, -1, 0]) });
        } else if (act.armed > 0 && a.stun <= 0) {
          // Carried low, point to the planks, until there is nobody left to fight.
          const swingBy = act.clip === 'walk' ? Math.sin(act.held * TAU) * 0.5 : 0;
          const grip: V3 = [0.5 + swingBy, b.hip + 0.2, b.shoulder[2] + 0.9];
          extras.gripR = grip;
          more.push({ piece: 'cutlass', at: grip, q: point([0.7, -0.55, 0.25]) });
        } else if (a.stun > 0 && act.armed > 0) more.push({ piece: 'cutlass', at: [0.6, b.hip - 0.3, b.shoulder[2] + 1.1], q: point([0.3, -0.9, 0.3]) });
      }
      // Boarders have not seen soap since they were pressed; the guards have not seen anything.
      if (a.team !== 0 && a.kind !== 'skeleton') extras.tint = 0xc3ccb4;
      if (act.hurt > 0) extras.glow = 0.55;
      // Small things the hand that set it down did not mean.
      const nudge = hand * jitter(act.beats, a.id) * 0.02;
      // Put somewhere else at once (into the canoe, onto a post, hold of a rope), a puppet is not cut there: it is moved there, quickly.
      const spot = place(frame, at);
      const dtF = this.dtFrame;
      if (dtF > 0 && act.last) {
        const carried = act.last.ship === a.ship && a.ship !== 0 ? place(frame, act.last.local) : act.last.world;
        const jump = sub(spot, carried);
        const far = Math.hypot(jump[0], jump[1], jump[2]);
        if (far >= 45) act.glide = { from: [0, 0, 0], t: GLIDE };
        else if (far > 70 * dtF + 1.5 || changed(act.last, a)) act.glide = { from: sub(glideAt(act.glide), jump), t: 0 };
      }
      if (dtF <= 0) act.glide = { from: [0, 0, 0], t: GLIDE };
      act.glide.t += dtF;
      act.slip = glideAt(act.glide);
      act.last = { ship: a.ship, mode: a.mode, world: spot, local: rotate(conj(frame.q), sub(spot, frame.p)) };
      const mount: Mount = { p: add(spot, act.slip), q: mul(frame.q, yaw(face + nudge)), s: frame.s };
      if (a.id === crew.seat) this.seatAt = mount.p;
      drawPuppet(kit, a.kind, mount, pose, extras);
      if (tool) {
        const q = mul(mount.q, tool.q);
        kit.figure(tool.piece)?.put({ ...xyz(place(mount, tool.at)), q, size: mount.s, hand: a.id, boil: 0.2 });
        if (tool.full) kit.figure('slosh')?.put({ ...xyz(place(mount, tool.at)), q, size: mount.s, hand: a.id + beat, boil: 0.5 });
      }
      for (const t of more) kit.figure(t.piece)?.put({ ...xyz(place(mount, t.at)), q: mul(mount.q, t.q), size: mount.s, hand: a.id, boil: 0.1 });
      const top = b.hip + b.torso + b.head * 2 + 2.6;
      if (a.stun > 0 && !still) {
        // Stars going round the head.
        for (let i = 0; i < 3; i++) {
          const turn = beat * 0.9 + (i * TAU) / 3;
          const star = place(mount, [Math.cos(turn) * 2.2, top - 0.6 + Math.sin(turn * 2) * 0.3, Math.sin(turn) * 2.2]);
          kit.piece('ball')?.put({ x: star[0], y: star[1], z: star[2], size: 0.55, tint: 0xf6c445, glow: 0.5, boil: 0.2 });
        }
      }
      if (a.team !== 0 && a.hp < maxHpOf(world, a)) {
        // What is left of it, in beads over its head.
        const beads = Math.max(1, Math.ceil((a.hp / maxHpOf(world, a)) * 3));
        for (let i = 0; i < beads; i++) {
          const bead = place(mount, [0, top + 0.6, (i - (beads - 1) / 2) * 1.1]);
          kit.piece('ball')?.put({ x: bead[0], y: bead[1], z: bead[2], size: 0.5, tint: 0xd8433a, boil: 0.05 });
        }
      }
      // Water runs off whoever has been in the sea.
      if (a.soaked > 0 && a.mode !== 'swim' && beat % 3 === a.id % 3 && !still) {
        const drip = place(mount, [jitter(beat, a.id) * 2, b.hip + b.torso * 0.6, jitter(a.id, beat) * 2]);
        kit.piece('ball')?.put({ x: drip[0], y: drip[1] - (beat % 4) * 1.2, z: drip[2], size: 0.5, stretch: [0.8, 1.4, 0.8], tint: 0x8fc4d2, boil: 0.05 });
      }
    }
  }

  /** Cotton clouds on their wires, in front of the painted sky. They belong to the set, not to the sea. */
  drawSky(table: Table) {
    if (this.low <= 0) return;
    const { kit, beat, still } = table;
    const drift = still ? 0 : Math.floor(beat / 6) * 0.0009;
    for (let i = 0; i < 11; i++) {
      const bearing = i * 0.571 + jitter(i, 3) * 0.3 + drift * (1 + (i % 3) * 0.4);
      const far = 1010 + (i % 4) * 55;
      kit.figure('cloud')?.put({ x: this.target[0] + Math.cos(bearing) * far, y: 250 + ((i * 97) % 330), z: this.target[2] + Math.sin(bearing) * far, turn: bearing + Math.PI / 2, size: 3.6 + (i % 5) * 0.9, hand: i * 7, boil: 0.5, tint: i % 3 ? 0xffffff : 0xf6ead8, glow: 0.1 });
    }
  }
}

/**
 * How much higher the lens has to be for its line to the pirate's head (both in the frame of a deck) to
 * pass over what stands between them: the rail it leaves the ship over, the breech of a broadside gun,
 * the capstan, and a higher deck with whatever is on it.
 */
function overDeck(plan: NonNullable<ReturnType<typeof deckOf>>, from: V3, to: V3, feet: number): number {
  // Every reason comes in by degrees (how near the rail, how near the capstan, how much higher the planks), so that the
  // answer changes smoothly as the line sweeps over the deck: the lens may not hop.
  let lift = 0;
  const ramp = (v: number) => clamp(v, 0, 1);
  const [wx, wz] = [to[0] - from[0], to[2] - from[2]];
  const long = Math.hypot(wx, wz) || 1;
  const [ux, uz] = [(wx / long) * 2.5, (wz / long) * 2.5];
  for (let t = 0.2; t <= 1.001; t += 0.05) {
    const [x, z] = [from[0] + wx * t, from[2] + wz * t];
    const edge = toRail(plan, x, z);
    // (The height of the planks a little before and behind as well: a stair is a step, the answer is not.)
    const floor = (floorAt(plan, x - ux, z - uz) + floorAt(plan, x, z) + floorAt(plan, x + ux, z + uz)) / 3;
    lift = Math.max(lift, ramp((4.5 - Math.abs(edge)) / 2.5) * (from[1] + (floor + plan.rail + 3 - from[1]) / t - to[1]));
    for (const p of plan.pillars) if (p.h !== undefined) lift = Math.max(lift, ramp((p.r + 3.5 - Math.hypot(p.x - x, p.z - z)) / 2.5) * (from[1] + (floorAt(plan, p.x, p.z) + p.h + 6.5 - from[1]) / t - to[1]));
    lift = Math.max(lift, ramp((1.5 - edge) / 2) * ramp((t - 0.3) / 0.2) * ramp((floor - feet - 1) / 2.5) * (from[1] + (floor + 9 - from[1]) / t - to[1]));
  }
  return lift;
}

/** A length of rope between two points of the table: the coil every limb is rolled from, pulled thin. */
export function rope(kit: ClayKit, from: V3, to: V3, thick: number, tint: number, hand: number) {
  const way = sub(to, from);
  const long = Math.hypot(way[0], way[1], way[2]);
  if (long < 0.01) return;
  kit.figure('limb' satisfies FigureName)?.put({ ...xyz(from), q: along(unit(way)), stretch: [thick / LIMB.thick, long / LIMB.length, thick / LIMB.thick], tint, hand, boil: 0.1 });
}

/** The swivel guns are modelled bigger than they stand on the rail. */
const GUN = 0.72;
/** Where the sails of a ship with decks hang (from, to, half width) and how low their edge comes. */
const SAILS = [[-28, 12, 36], [12, 40, 27]] as const;
const SAIL_LOW = 57;

const xyz = (v: V3) => ({ x: v[0], y: v[1], z: v[2] });

/** How a ship that is drawn at `berth` carries what stands on her. */
export const mountOf = (berth: { x: number; y: number; z: number; turn: number; pitch: number; roll: number; size: number }): Mount => ({
  p: [berth.x, berth.y, berth.z],
  q: mul(mul(yaw(berth.turn), pitch(-berth.pitch)), roll(berth.roll)),
  s: berth.size,
});
