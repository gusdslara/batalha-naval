import { actorOf, deckOf, floorAt, gunAt, seatOf, shipOf, toRail, type Actor, type Crew, type PirateKind } from '../simulation/crew';
import { wrapAngle } from '../simulation/math';
import type { GameEvent, World } from '../simulation/types';
import { BUILDS, type Build } from './clay/pirates';
import type { Shot } from './clay/Studio';
import type { Feedback } from './feedback';
import { CLAY } from './palette';
import { add, conj, drawPuppet, IDENTITY, mixPose, mul, pitch, place, REST, roll, rotate, strip, sub, yaw, type Extras, type Key, type Mount, type Pose, type Quat, type V3 } from './puppet';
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

function walking(b: Build, run: number, phase: number, held: number): Pose {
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

/** Winds up over the shoulder and lets fly. */
const THROWING: readonly Key[] = [
  { t: 0, twist: 0.5, turn: 0.35, lean: -0.16, hip: [-0.3, -0.25, 0], squash: 0.92, footL: [0.25, 0, 0.1, 0], footR: [-0.3, 0, 0.12, 0], brow: -0.8, mouth: 0 },
  { t: 0.16, twist: 0.6, turn: 0.45, lean: -0.22, hip: [-0.4, -0.3, 0], squash: 0.9, footL: [0.25, 0, 0.1, 0], footR: [-0.3, 0, 0.12, 0], brow: -0.8, mouth: 3 },
  { t: 0.24, twist: -0.35, turn: -0.3, lean: 0.42, hip: [0.5, 0.1, 0], squash: 1.12, footL: [0.4, 0, 0.1, 0], footR: [-0.45, 0.05, 0.12, 0.8], mouth: 2, head: [0, -0.2, 0] },
  { t: 0.4, twist: -0.2, turn: -0.15, lean: 0.3, hip: [0.35, 0, 0], footL: [0.35, 0, 0.1, 0], footR: [-0.35, 0, 0.12, 0.4], mouth: 2 },
  { t: 0.5, lean: 0.1 },
];

type Clip = 'stand' | 'walk' | 'air' | 'land' | 'flat' | 'swim' | 'climb' | 'helm' | 'gun' | 'patch' | 'scoop' | 'throw';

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
}

const newAct = (id: number): Act => ({
  clip: 'stand', easing: 0, shown: REST, phase: (id * 0.37) % 1, held: 0, beats: 0, time: id * 1.7, since: 9, fidget: -1, nextFidget: 2 + ((id * 2.3) % 4),
  lean: 0, leanV: 0, hat: 0, hatV: 0, swing: 0, swingV: 0, speed: 0, fall: 0, cheer: 0, duck: 0, kick: 0, footfall: 0, work: 0,
});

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

export class CrewView {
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
    this.wasLow = false;
    this.deckAtHelm = false;
    this.footfalls.length = 0;
  }

  /** The player turned the camera by hand. */
  /** Distance of the camera as a share of the usual: the photographer of the tests steps back with it. */
zoom = 1;
  /** How far behind the pirate there is room for the camera right now. */
  private room = 99;
  private trail = 0;
  /** What planks, sails and higher decks add to the height of the lens, eased. */
  private fix = 0;
  /** What is left of a jump of the pirate that the lens has not followed yet. */
  private slip: V3 = [0, 0, 0];
  private last: { ship: number; head: V3; local: V3 } | null = null;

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
    act.cheer = Math.max(0, act.cheer - dt);
    act.duck = Math.max(0, act.duck - dt);
    act.kick = Math.max(0, act.kick - dt * 5);
    const moving = a.mode === 'walk' && speed > 1.2 && a.busy <= 0;
    if (moving) {
      const before = act.phase;
      act.phase += speed * dt * cyclesPerUnit(b, run);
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
    const clip: Clip = a.task && a.mode === 'walk' ? (a.task.what === 'dig' || a.task.what === 'lift' ? 'scoop' : a.task.what) : a.mode === 'post' ? (crew.decks.some((d) => d.helm === a.id) ? 'helm' : 'gun') : a.mode === 'air' ? 'air' : a.mode === 'swim' ? 'swim' : a.mode === 'climb' ? 'climb' : flatOut ? 'flat' : act.since < 0.34 && act.clip !== 'walk' && !moving ? 'land' : moving ? 'walk' : 'stand';
    if (clip !== act.clip) {
      act.easing = clip === 'land' || clip === 'flat' || clip === 'air' || clip === 'throw' ? 0 : 2;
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
    const speed = Math.hypot(a.vx, a.vz);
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
      if (Math.hypot(jump[0], jump[1], jump[2]) > 70 * dt + 1.5) this.slip = sub(this.slip, jump);
    }
    if (!moving) this.slip = [0, 0, 0];
    const fade = Math.exp(-dt * 5.5);
    this.slip = [this.slip[0] * fade, this.slip[1] * fade, this.slip[2] * fade];
    this.last = { ship: a.ship, head: raw, local: rotate(conj(frame.q), sub(raw, frame.p)) };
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
    this.room = moving ? this.room + (room - this.room) * (1 - Math.exp(-dt * (room < this.room ? 12 : 3))) : room;
    const reach = Math.min(back, this.room);
    // Pushed in by a mast, it looks from a little higher instead of into the back of a hat.
    const open: V3 = [head[0] - cy * cp * reach, head[1] + sp * reach + (back - reach) * 0.3, head[2] - sy * cp * reach];
    let height = open[1];
    if (ship && plan) {
      // Whatever stands on a higher deck between the lens and the pirate (the wheel, the stern guns) is looked over, also from beyond the stern.
      const from = rotate(conj(frame.q), sub(head, frame.p));
      const to = rotate(conj(frame.q), sub(open, frame.p));
      let lift = 0;
      for (let t = 0.4; t <= 1.001; t += 0.1) {
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[2] + (to[2] - from[2]) * t];
        if (toRail(plan, x, z) > 1.5) continue;
        const floor = floorAt(plan, x, z);
        if (floor > at[1] + 2) lift = Math.max(lift, from[1] + (floor + 9 - from[1]) / t - to[1]);
      }
      height += lift;
      // Never under the planks,
      if (toRail(plan, to[0], to[2]) < 1.5) height = Math.max(height, frame.p[1] + floorAt(plan, to[0], to[2]) + CAM.clear);
      // and never up in the canvas: under a sail the camera stays below its lower edge.
      if (SAILS.some(([from, upTo, half]) => to[0] > from && to[0] < upTo && Math.abs(to[2]) < half)) height = Math.min(height, frame.p[1] + SAIL_LOW);
    }
    // Planks, sails and decks say where the lens may be; it goes there in its own time, never in one frame.
    const fix = Math.max(height, 3) - open[1];
    this.fix = moving ? this.fix + (fix - this.fix) * (1 - Math.exp(-dt * 7)) : fix;
    this.eye = [open[0], Math.max(open[1] + this.fix, 3), open[2]];
    this.target = [head[0] + cy * 6, head[1] - sp * 4, head[2] + sy * 6];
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
      plan.posts.forEach((post, index) => {
        const floor = floorAt(plan, post.standX, post.standZ);
        if (post.kind === 'wheel') {
          const turned = clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 1.6, -1.6, 1.6);
          kit.figure('wheel')?.put({ ...xyz(place(at, [post.x, floor + HUB, post.z])), q: mul(at.q, mul(yaw(post.face), roll(turned))), size: at.s, hand: ship.id, boil: 0.2 });
        } else if (post.kind === 'gun') {
          const gun = deck ? gunAt(deck, index) : null;
          const pivot: V3 = [post.x, floor + plan.rail + FORK, post.z];
          const kick = gun && gun.actor ? (this.acts.get(gun.actor)?.kick ?? 0) : 0;
          const q = mul(yaw(post.face + (gun?.yaw ?? 0)), pitch(-0.06 - kick * 0.2));
          kit.figure('fork')?.put({ ...xyz(place(at, pivot)), q: mul(at.q, yaw(post.face)), size: at.s * GUN, hand: index, boil: 0.2 });
          kit.figure('swivel')?.put({ ...xyz(place(at, add(pivot, rotate(q, [-kick * 0.8, 0.5 * GUN, 0])))), q: mul(at.q, q), size: at.s * GUN, hand: index + ship.id, boil: 0.2 });
        }
      });
    }
    if (!crew) return;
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
    for (const a of crew.actors) {
      const act = this.acts.get(a.id);
      if (!act || a.mode === 'away') continue;
      const ship = a.ship ? shipOf(world, a.ship) : null;
      const frame = ship ? berth(ship.id) : SEA;
      if (!frame) continue;
      // A mate right in front of the lens would fill the picture: on deck the camera looks through it.
      if (this.low > 0.5 && a.id !== crew.seat) {
        const spot = place(frame, CrewView.spot(a, alpha).at);
        if (Math.hypot(spot[0] - this.eye[0], spot[2] - this.eye[2]) < 13 && Math.abs(spot[1] - this.eye[1]) < 16) continue;
      }
      const far = this.low < 0.5;
      const plan = ship ? deckOf(ship.kind) : null;
      const deck = crew.decks.find((d) => d.shipId === a.ship) ?? null;
      const b = BUILDS[a.kind];
      let { at, face } = CrewView.spot(a, alpha);
      let pose = act.shown;
      const extras: Extras = { far, hat: act.hat * hand, swing: act.swing, hand: a.id * 3.1, tint: a.soaked > 0 ? 0xc9dde6 : undefined };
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
        const turned = ship ? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 1.6, -1.6, 1.6) : 0;
        const near = Math.max(1.6, Math.min(Math.hypot(post.standX - post.x, post.standZ - post.z), arm * 0.8));
        at = [post.x - Math.cos(post.face) * near, at[1], post.z - Math.sin(post.face) * near];
        face = post.face;
        const toPuppet = (v: V3): V3 => rotate(conj(yaw(face)), sub(v, at));
        const spoke = (angle: number): V3 => add(hub, rotate(yaw(post.face), [-0.5, Math.cos(angle) * WHEEL_RADIUS, Math.sin(angle) * WHEEL_RADIUS]));
        const hold = clamp(turned * 0.6, -0.7, 0.7);
        extras.gripL = toPuppet(spoke(-1.05 + hold));
        extras.gripR = toPuppet(spoke(1.05 + hold));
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
      }
      // What the hands hold: a hammer over a hole, or a bucket on its way.
      let tool: { piece: 'bucket' | 'hammer'; at: V3; q: Quat; full: boolean } | null = null;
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
        tool = { piece: 'bucket', at, q, full };
      }
      // Small things the hand that set it down did not mean.
      const nudge = hand * jitter(act.beats, a.id) * 0.02;
      const mount: Mount = { p: place(frame, at), q: mul(frame.q, yaw(face + nudge)), s: frame.s };
      if (a.id === crew.seat) this.seatAt = mount.p;
      drawPuppet(kit, a.kind, mount, pose, extras);
      if (tool) {
        const q = mul(mount.q, tool.q);
        kit.figure(tool.piece)?.put({ ...xyz(place(mount, tool.at)), q, size: mount.s, hand: a.id, boil: 0.2 });
        if (tool.full) kit.figure('slosh')?.put({ ...xyz(place(mount, tool.at)), q, size: mount.s, hand: a.id + beat, boil: 0.5 });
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
