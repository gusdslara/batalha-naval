import type { PirateKind } from '../simulation/crew/types';
import type { ClayKit } from './clay/ClayKit';
import { BUILDS, LIMB, type Build, type FigureName } from './clay/pirates';

/**
 * The armature inside every pirate. A pose says where the hips are, how the spine bends and where
 * hands and feet should be; elbows and knees are found from that, as an animator finds them by
 * pulling a hand. Everything is in the puppet's own frame: x to its front, y up, z to its right.
 */

export type V3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => {
  const l = length(a);
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, -1, 0];
};

export const IDENTITY: Quat = [0, 0, 0, 1];
export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const rotate = (q: Quat, v: V3): V3 => {
  const [x, y, z, w] = q;
  const t: V3 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
};
export const conj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
const about = (x: number, y: number, z: number, angle: number): Quat => [x * Math.sin(angle / 2), y * Math.sin(angle / 2), z * Math.sin(angle / 2), Math.cos(angle / 2)];
/** Turned to the right, bent forward, leaning to the right: the three ways a body gives. */
export const yaw = (a: number) => about(0, 1, 0, -a);
export const pitch = (a: number) => about(0, 0, 1, -a);
export const roll = (a: number) => about(1, 0, 0, a);
const DOWN: V3 = [0, -1, 0];
/** The turn that lays a limb, which hangs down when at rest, along `to`. */
export function along(to: V3): Quat {
  const d = dot(DOWN, to);
  if (d < -0.9999) return [0, 0, 1, 0];
  const c = cross(DOWN, to);
  const q: Quat = [c[0], c[1], c[2], 1 + d];
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

/** Where a puppet stands in the scene: a place, a turn, and a size. */
export interface Mount {
  p: V3;
  q: Quat;
  s: number;
}
export const place = (m: Mount, v: V3): V3 => add(m.p, rotate(m.q, scale(v, m.s)));

export interface Pose {
  /** Hips, from where they are when standing. */
  hip: V3;
  /** The hips: bent forward, leaning right, turned right (radians). */
  lean: number;
  roll: number;
  twist: number;
  /** The spine on top of that. */
  bend: number;
  tilt: number;
  turn: number;
  /** Head: turned right, nodding down, tilted right. */
  head: V3;
  /** Length of the trunk: below 1 it is squashed and gets wider. */
  squash: number;
  /** Hands from their shoulder, in arm lengths: forward, up, outwards. */
  handL: V3;
  handR: V3;
  /** Feet from where they stand at rest, in leg lengths: forward, up, outwards; then toes down (radians). */
  footL: readonly [number, number, number, number];
  footR: readonly [number, number, number, number];
  /** 0 shut, 1 a little open, 2 a shout, 3 teeth. */
  mouth: number;
  /** 1 shuts the eyes. */
  lids: number;
  /** -1 angry, 1 afraid. */
  brow: number;
  /** Eyes: to the right, down. */
  look: readonly [number, number];
}

export const REST: Pose = {
  hip: [0, 0, 0], lean: 0, roll: 0, twist: 0, bend: 0, tilt: 0, turn: 0, head: [0, 0, 0], squash: 1,
  handL: [0.1, -0.93, 0.2], handR: [0.1, -0.93, 0.2], footL: [0, 0, 0, 0], footR: [0, 0, 0, 0], mouth: 0, lids: 0, brow: 0, look: [0, 0],
};

const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
const mixV = <T extends readonly number[]>(a: T, b: T, t: number) => a.map((v, i) => mixN(v, b[i]!, t)) as unknown as T;

/** A pose between two others. What cannot be halfway (a mouth) comes from the nearer one. */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const near = t < 0.5 ? a : b;
  return {
    hip: mixV(a.hip, b.hip, t), lean: mixN(a.lean, b.lean, t), roll: mixN(a.roll, b.roll, t), twist: mixN(a.twist, b.twist, t),
    bend: mixN(a.bend, b.bend, t), tilt: mixN(a.tilt, b.tilt, t), turn: mixN(a.turn, b.turn, t), head: mixV(a.head, b.head, t), squash: mixN(a.squash, b.squash, t),
    handL: mixV(a.handL, b.handL, t), handR: mixV(a.handR, b.handR, t), footL: mixV(a.footL, b.footL, t), footR: mixV(a.footR, b.footR, t),
    mouth: near.mouth, lids: near.lids, brow: mixN(a.brow, b.brow, t), look: mixV(a.look, b.look, t),
  };
}

/** A key pose at a time: only what differs from standing is written down. */
export type Key = Partial<Pose> & { t: number };
/** Reads a strip of keys at `t`: eased from each key into the next, as in-betweens are drawn. */
export function strip(keys: readonly Key[], t: number): Pose {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]!.t <= t) i++;
  const a = { ...REST, ...keys[i]! };
  const next = keys[i + 1];
  if (!next || t <= keys[i]!.t) return a;
  const k = (t - keys[i]!.t) / (next.t - keys[i]!.t);
  return mixPose(a, { ...REST, ...next }, k * k * (3 - 2 * k));
}

/** Pulls a two-jointed limb from `root` to `goal`: where the joint in the middle and the end come to lie. */
function reachFor(root: V3, goal: V3, first: number, second: number, pole: V3): { mid: V3; end: V3 } {
  const way = sub(goal, root);
  const far = Math.min(Math.max(length(way), Math.abs(first - second) + 0.02), first + second - 0.02);
  const dir = unit(way);
  const a = (first * first - second * second + far * far) / (2 * far);
  const h = Math.sqrt(Math.max(0, first * first - a * a));
  const side = unit(sub(pole, scale(dir, dot(pole, dir))));
  return { mid: add(add(root, scale(dir, a)), scale(side, h)), end: add(root, scale(dir, far)) };
}

/** What the hands hold on to, and what trails behind: things a pose cannot know. */
export interface Extras {
  /** Places for the hands in the puppet's frame; they win over the pose. */
  gripL?: V3 | null;
  gripR?: V3 | null;
  /** Lift of the hat off the head, and the swing of whatever hangs behind (radians). */
  hat?: number;
  swing?: number;
  /** Colour laid over all of it, and light of its own. */
  tint?: number;
  glow?: number;
  /** Tells one pirate's fingerprints from the next. */
  hand?: number;
  /** How much the clay boils between takes. */
  boil?: number;
  /** Seen from over the table: coarse body, head and hat, and none of the small pieces. */
  far?: boolean;
}

const tinted = (tint: number | undefined, colour: number) => {
  if (tint === undefined || tint === 0xffffff) return colour;
  const ch = (s: number) => Math.round((((colour >> s) & 255) * ((tint >> s) & 255)) / 255) << s;
  return ch(16) | ch(8) | ch(0);
};

const ANKLE = 0.55;
/** Pieces nobody can tell from the height of the table camera. */
const FINE: ReadonlySet<string> = new Set(['eye', 'lid', 'brow', 'mouth0', 'mouth1', 'mouth2', 'mouth3', 'jaw', 'parrot']);

/** Puts every piece of one pirate on the table. */
export function drawPuppet(kit: ClayKit, kind: PirateKind, at: Mount, pose: Pose, extras: Extras = {}) {
  const b: Build = BUILDS[kind];
  const { tint, glow = 0, hand = 0, boil = 0.22, far = false } = extras;
  const put = (name: FigureName, p: V3, q: Quat, size: number, colour = 0xffffff, stretch?: V3) =>
    far && FINE.has(name) ? undefined : (far ? kit.farFigure(name) : kit.figure(name))?.put({ ...xyz(place(at, p)), q: mul(at.q, q), size: size * at.s, stretch, tint: tinted(tint, colour), glow, hand: hand + name.length, boil });
  const limb = (from: V3, to: V3, thick: number, colour: number) => {
    const way = sub(to, from);
    put(b.bones ? 'bone' : 'limb', from, along(unit(way)), 1, colour, [thick / LIMB.thick, length(way) / LIMB.length, thick / LIMB.thick]);
  };

  /* ---- trunk */
  const hips: V3 = [pose.hip[0], b.hip + pose.hip[1], pose.hip[2]];
  const qHips = mul(mul(yaw(pose.twist), pitch(pose.lean)), roll(pose.roll));
  const qTrunk = mul(mul(mul(qHips, yaw(pose.turn)), pitch(b.hunch + pose.bend)), roll(pose.tilt));
  const wide = 1 / Math.sqrt(pose.squash);
  put(`torso_${kind}`, hips, qTrunk, 1, 0xffffff, [wide, pose.squash, wide]);
  const neck = add(hips, rotate(qTrunk, [0, b.torso * pose.squash, 0]));
  // The head is carried level, whatever the back does.
  const qHead = mul(mul(mul(mul(qTrunk, pitch(-b.hunch * 0.85 - pose.bend * 0.5)), yaw(pose.head[0])), pitch(pose.head[1])), roll(pose.head[2]));
  const onHead = (v: V3): V3 => add(neck, rotate(qHead, scale(v, b.head)));
  put(`head_${kind}`, neck, qHead, b.head);
  const [ex, ey, ez, er] = b.eye;
  if (!b.bones) {
    const shut = pose.lids >= 0.5;
    for (const s of [-1, 1]) {
      if (kind === 'oldsalt' && s < 0) continue; // under the patch
      const qEye = mul(mul(qHead, yaw(pose.look[0] + s * 0.06)), pitch(pose.look[1]));
      put(shut ? 'lid' : 'eye', onHead([ex, ey, s * ez]), qEye, er * b.head, shut ? b.skin : 0xffffff);
      if (b.brow !== undefined) put('brow', onHead([ex + er * 0.35, ey + er * 1.25 + Math.abs(pose.brow) * 0.08, s * ez]), mul(qHead, roll(s * (0.12 + pose.brow * 0.45))), b.head * er * 1.9, b.brow);
    }
    put(`mouth${Math.round(Math.min(3, Math.max(0, pose.mouth))) as 0 | 1 | 2 | 3}`, onHead([b.mouth[0], b.mouth[1], 0]), qHead, b.mouth[2] * b.head);
  } else {
    put('jaw', onHead([0.2, 0.62 - pose.mouth * 0.05, 0]), mul(qHead, pitch(pose.mouth * 0.16)), b.head);
  }
  const lift = extras.hat ?? 0;
  put(`hat_${kind}`, onHead([b.hat[0], b.hat[1] + lift, b.hat[2]]), mul(qHead, pitch(-lift * 0.12)), b.head);
  if (b.tail) {
    const base = b.tail.on === 'head' ? qHead : qTrunk;
    const from = b.tail.on === 'head' ? onHead(b.tail.at) : add(hips, rotate(qTrunk, b.tail.at));
    put(b.tail.piece, from, mul(base, pitch(-(extras.swing ?? 0) * b.tail.loose)), b.tail.on === 'head' ? b.head : 1);
  }

  /* ---- arms */
  const arm = b.upper + b.fore;
  for (const s of [-1, 1] as const) {
    const shoulder = add(hips, rotate(qTrunk, [b.shoulder[0], b.shoulder[1] * pose.squash, s * b.shoulder[2] * wide]));
    const h = s < 0 ? pose.handL : pose.handR;
    const grip = s < 0 ? extras.gripL : extras.gripR;
    const goal = grip ?? add(shoulder, rotate(qTrunk, [h[0] * arm, h[1] * arm, s * h[2] * arm]));
    const { mid, end } = reachFor(shoulder, goal, b.upper, b.fore, rotate(qTrunk, [-0.7, -0.45, s * 0.75]));
    limb(shoulder, mid, b.armThick, b.sleeve);
    limb(mid, end, b.armThick * 0.9, b.sleeve);
    const qHand = along(unit(sub(end, mid)));
    if (b.hook && s < 0) put('hook', end, qHand, b.hand);
    else put(b.bones ? 'bone' : 'hand', end, qHand, b.bones ? 0.5 : b.hand, b.skin, b.bones ? [1.6, 0.9, 0.9] : undefined);
    if (kind === 'captain' && s > 0) put('parrot', add(shoulder, rotate(qTrunk, [-0.2, 0.55, 0.25])), mul(qTrunk, yaw(-0.5 + pose.head[0] * 0.5)), 0.8);
  }

  /* ---- legs */
  const leg = b.thigh + b.shin;
  for (const s of [-1, 1] as const) {
    const joint = add(hips, rotate(qHips, [0, 0, s * b.hipWide]));
    const f = s < 0 ? pose.footL : pose.footR;
    const down = Math.max(0, f[3]);
    const sole: V3 = [f[0] * leg, f[1] * leg, s * b.gait.width + s * f[2] * leg];
    const pegged = b.peg && s > 0;
    const ankle: V3 = pegged ? sole : [sole[0] - Math.sin(down) * 0.5 * b.boot, sole[1] + (ANKLE + Math.sin(down) * 0.9) * b.boot, sole[2]];
    const { mid, end } = reachFor(joint, ankle, b.thigh, b.shin, rotate(yaw(pose.twist), [1, 0.15, s * 0.3]));
    limb(joint, mid, b.legThick, b.trouser);
    if (pegged) {
      put('peg', mid, along(unit(sub(end, mid))), 1, 0xffffff, [1, length(sub(end, mid)) / 1.9, 1]);
      continue;
    }
    limb(mid, end, b.legThick * 0.88, b.bones ? b.trouser : b.shoe);
    put(b.bones ? 'bone' : 'boot', end, mul(yaw(pose.twist + s * 0.12), b.bones ? mul(pitch(f[3]), about(0, 0, 1, Math.PI / 2)) : pitch(f[3])), b.bones ? 0.55 : b.boot, b.shoe, b.bones ? [1.5, 0.8, 1.2] : undefined);
  }
}

const xyz = (v: V3) => ({ x: v[0], y: v[1], z: v[2] });
