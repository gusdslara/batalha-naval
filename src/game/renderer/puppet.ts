import type { ClayKit } from './clay/ClayKit';
import type { Bend } from './clay/Pieces';
import { ANKLE, BUILDS, GIVE, PALM, type Build, type PuppetKind } from './clay/builds';
import { FIGURES, type FigureName } from './clay/pirates';

/**
 * The armature inside every pirate, and inside whoever lives on the islands. A pose says where the hips are, how the spine bends and where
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

/** The turn that carries x to `front` and y to `up`; both of length one and square to each other. */
export function frame(front: V3, up: V3): Quat {
  const side = cross(front, up);
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [front[0], front[1], front[2], up[0], up[1], up[2], side[0], side[1], side[2]];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
}
/** What is left of `v` square to `axis` (of length one), made one long; `spare` when nothing is left. */
function square(v: V3, axis: V3, spare: V3): V3 {
  const rest = sub(v, scale(axis, dot(v, axis)));
  if (length(rest) > 0.05) return unit(rest);
  const other = sub(spare, scale(axis, dot(spare, axis)));
  return length(other) > 0.05 ? unit(other) : unit(cross(axis, [axis[1], axis[2], axis[0]]));
}

/** What the hands hold on to, and what trails behind: things a pose cannot know. */
export interface Extras {
  /** Places for the hands in the puppet's frame; they win over the pose. A hand that has a place closes round it. */
  gripL?: V3 | null;
  gripR?: V3 | null;
  /** The way the handle in that fist runs, towards the thumb, in the puppet's frame: the blade of a cutlass, the shaft of a paddle. Across the body when left out. */
  holdL?: V3;
  holdR?: V3;
  /** Both hands are closed although nothing gives them a place: they are round a rope. */
  fists?: boolean;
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
  /** Not one of the two the lens is nearest to: the lighter copy of every piece. */
  coarse?: boolean;
  /** Near enough all the same to be looked in the face: the head and the eyes stay the fine ones. */
  face?: boolean;
  /** Seen from over the table: the lighter copies, and none of the small pieces. */
  far?: boolean;
  /** Not of our crew: a boarder wears a black rag over the nose, a guard has embers for eyes. */
  foe?: boolean;
}

const tinted = (tint: number | undefined, colour: number) => {
  if (tint === undefined || tint === 0xffffff) return colour;
  const ch = (s: number) => Math.round((((colour >> s) & 255) * ((tint >> s) & 255)) / 255) << s;
  return ch(16) | ch(8) | ch(0);
};

/** Pieces nobody can tell from the height of the table camera. */
const FINE: ReadonlySet<string> = new Set(['eye', 'lid', 'brow', 'jaw', 'parrot', 'ember']);
/** Pieces of a face, which can be the fine ones on a body that is not. */
const FACE = /^(head_[a-z]+\d|eye|lid|brow|jaw)$/;
const UP: V3 = [0, 1, 0];

/** Where the joints of one pirate come to lie for a pose: what `drawPuppet` builds on, and what the tests measure. */
export function skeletonOf(kind: PuppetKind, pose: Pose, extras: Extras = {}) {
  const b: Build = BUILDS[kind];
  const hips: V3 = [pose.hip[0], b.hip + pose.hip[1], pose.hip[2]];
  const qHips = mul(mul(yaw(pose.twist), pitch(pose.lean)), roll(pose.roll));
  const qTrunk = mul(mul(mul(qHips, yaw(pose.turn)), pitch(b.hunch + pose.bend)), roll(pose.tilt));
  const wide = 1 / Math.sqrt(pose.squash);
  const neck = add(hips, rotate(qTrunk, [0, b.torso * pose.squash, 0]));
  // The head is carried level, whatever the back does.
  const qHead = mul(mul(mul(mul(qTrunk, pitch(-b.hunch * 0.85 - pose.bend * 0.5)), yaw(pose.head[0])), pitch(pose.head[1])), roll(pose.head[2]));

  const reach = b.upper + b.fore;
  const arms = ([-1, 1] as const).map((s) => {
    const shoulder = add(hips, rotate(qTrunk, [b.shoulder[0], b.shoulder[1] * pose.squash, s * b.shoulder[2] * wide]));
    const h = s < 0 ? pose.handL : pose.handR;
    const grip = (s < 0 ? extras.gripL : extras.gripR) ?? null;
    const pole = rotate(qTrunk, [-0.7, -0.45, s * 0.75]);
    const hooked = !!b.hook && s < 0;
    let goal = grip ?? add(shoulder, rotate(qTrunk, [h[0] * reach, h[1] * reach, s * h[2] * reach]));
    let { mid, end } = reachFor(shoulder, goal, b.upper, b.fore, pole);
    let fore = unit(sub(end, mid));
    let qHand: Quat;
    let wrist = end;
    if (grip && !hooked) {
      // The handle lies in the palm: the wrist stops short of it, and the hand turns to lie round it.
      const hold = unit((s < 0 ? extras.holdL : extras.holdR) ?? rotate(qTrunk, [0, 0, 1]));
      const down = square(fore, hold, rotate(qTrunk, [0, -1, 0]));
      goal = sub(grip, scale(down, PALM * b.hand));
      ({ mid, end } = reachFor(shoulder, goal, b.upper, b.fore, pole));
      fore = unit(sub(end, mid));
      qHand = frame(hold, scale(down, -1));
      // The hand stays on the arm: what is out of reach is reached for, not flown to.
      wrist = end;
    } else {
      // An empty hand hangs on from the forearm, thumb to the front.
      qHand = frame(square(rotate(qTrunk, [1, 0, 0]), fore, rotate(qTrunk, UP)), scale(fore, -1));
    }
    const upper = unit(sub(mid, shoulder));
    // The inside of the elbow looks where the forearm goes; a straight arm keeps it away from where the elbow would point.
    const front = square(fore, upper, scale(pole, -1));
    const angle = Math.acos(Math.min(1, Math.max(-1, dot(upper, fore))));
    return { s, shoulder, mid, end, wrist, qHand, closed: (!!grip || !!extras.fists) && !hooked, hooked, q: frame(front, scale(upper, -1)), first: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] as Quat, angle };
  });

  const leg = b.thigh + b.shin;
  const legs = ([-1, 1] as const).map((s) => {
    const joint = add(hips, rotate(qHips, [0, 0, s * b.hipWide]));
    const f = s < 0 ? pose.footL : pose.footR;
    const down = Math.max(0, f[3]);
    const sole: V3 = [f[0] * leg, f[1] * leg, s * b.gait.width + s * f[2] * leg];
    const pegged = !!b.peg && s > 0;
    const ankle: V3 = pegged ? sole : [sole[0] - Math.sin(down) * 0.5 * b.boot, sole[1] + (ANKLE + Math.sin(down) * 0.9) * b.boot, sole[2]];
    const pole = rotate(yaw(pose.twist), [1, 0.15, s * 0.3]);
    const { mid, end } = reachFor(joint, ankle, b.thigh, b.shin, pole);
    const thigh = unit(sub(mid, joint));
    const shin = unit(sub(end, mid));
    // The knee looks away from where the shin goes.
    const front = square(scale(shin, -1), thigh, pole);
    const angle = Math.acos(Math.min(1, Math.max(-1, dot(thigh, shin))));
    const q = frame(front, scale(thigh, -1));
    const first: Quat = [0, 0, -Math.sin(angle / 2), Math.cos(angle / 2)];
    // The boot stands as the pose says, whatever the shin above it does.
    const qFoot = mul(yaw(pose.twist + s * 0.12), pitch(f[3]));
    let second = mul(conj(mul(q, first)), qFoot);
    if (second[3] < 0) second = [-second[0], -second[1], -second[2], -second[3]];
    return { s, joint, mid, end, pegged, q, first, second: pegged ? IDENTITY : second, angle };
  });
  return { b, hips, qHips, qTrunk, wide, neck, qHead, arms, legs };
}

/**
 * Where a point of a limb comes to lie when its joints are bent: the sum the vertex shader does
 * (material.ts), without the swelling of the joint. The tests measure joints with it.
 */
export function bentAt(p: V3, { first, second = IDENTITY, joints: [l1, h1, l2, h2] }: Bend): V3 {
  const ease = (from: number, to: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const part = (q: Quat, w: number): Quat => {
    const m: Quat = [q[0] * w, q[1] * w, q[2] * w, 1 - w + q[3] * w];
    const l = Math.hypot(m[0], m[1], m[2], m[3]) || 1;
    return [m[0] / l, m[1] / l, m[2] / l, m[3] / l];
  };
  const r1 = part(first as Quat, ease(l1 - h1, l1 + h1, -p[1]));
  const r2 = part(second as Quat, ease(l2 - h2, l2 + h2, -p[1]));
  const [j1, j2]: [V3, V3] = [[0, -l1, 0], [0, -l2, 0]];
  return add(j1, rotate(r1, sub(add(j2, rotate(r2, sub(p, j2))), j1)));
}

/** Puts every piece of one pirate or islander on the table. */
export function drawPuppet(kit: ClayKit, kind: PuppetKind, at: Mount, pose: Pose, extras: Extras = {}) {
  const { tint, glow = 0, hand = 0, boil = 0.22, far = false, foe = false } = extras;
  const coarse = far || !!extras.coarse;
  const plainFace = far || (coarse && !extras.face);
  const { b, hips, qTrunk, wide, neck, qHead, arms, legs } = skeletonOf(kind, pose, extras);
  const put = (name: FigureName, p: V3, q: Quat, size: number, colour = 0xffffff, stretch?: V3, bend?: Bend, light = glow) =>
    // The fine copy may still be in the kiln: then the lighter one stands in.
    far && FINE.has(name) ? undefined : (((FACE.test(name) ? plainFace : coarse) ? null : kit.figure(name)) ?? kit.farFigure(name))?.put({ ...xyz(place(at, p)), q: mul(at.q, q), size: size * at.s, stretch, tint: tinted(tint, colour), glow: light, hand: hand + name.length, boil, bend });

  /* ---- trunk and head */
  put(`torso_${kind}`, hips, qTrunk, 1, 0xffffff, [wide, pose.squash, wide]);
  const onHead = (v: V3): V3 => add(neck, rotate(qHead, scale(v, b.head)));
  const mouth = Math.round(Math.min(3, Math.max(0, pose.mouth))) as 0 | 1 | 2 | 3;
  const [ex, ey, ez, er] = b.eye;
  if (!b.bones) {
    // Faces are swapped whole between takes, as replacement faces are: the mouth is part of the head. Islanders have two.
    const wanted = `head_${kind}${mouth}` in FIGURES ? mouth : mouth === 3 ? 2 : 0;
    const face = `head_${kind}${wanted}` as FigureName;
    put(!plainFace && kit.figure(face) ? face : `head_${kind}0`, neck, qHead, b.head);
    const shut = pose.lids >= 0.5;
    for (const s of [-1, 1]) {
      if (b.patch && s < 0) continue; // under the patch
      const qEye = mul(mul(qHead, yaw(pose.look[0] + s * 0.06)), pitch(pose.look[1]));
      const eye = onHead([ex, ey, s * ez]);
      put('eye', eye, qEye, er * b.head);
      // The lid is half a shell over the ball: it comes down over it, and angry or afraid it slants.
      const lidded = shut ? 1.3 : Math.min(0.9, b.lid * (1 - Math.max(0, pose.brow) * 0.8) + Math.max(0, -pose.brow) * 0.2) - 1;
      put('lid', eye, mul(mul(qHead, roll(s * (pose.brow < 0 ? -0.45 : 0.25) * Math.abs(pose.brow))), pitch(lidded)), er * b.head, b.skin);
      put('brow', onHead([ex + er * 0.45, ey + er * (1.3 + b.browLift) + Math.abs(pose.brow) * 0.08 + Math.max(0, pose.brow) * er * 0.35, s * ez * 1.02]), mul(qHead, roll(s * (0.1 + pose.brow * 0.5))), b.head * er * b.browSize, b.brow);
    }
  } else {
    put(`head_${kind}0`, neck, qHead, b.head);
    put('jaw', onHead([0.2, 0.62 - pose.mouth * 0.05, 0]), mul(qHead, pitch(pose.mouth * 0.16)), b.head);
    // A guard looks out of its skull with two embers.
    if (foe) for (const s of [-1, 1]) put('ember', onHead([ex - er * 0.9, ey, s * ez]), qHead, er * b.head * 0.9, 0xffffff, undefined, undefined, 0.9);
  }
  const lift = extras.hat ?? 0;
  put(`hat_${kind}`, onHead([b.hat[0], b.hat[1] + lift, b.hat[2]]), mul(qHead, pitch(-lift * 0.12)), b.head);
  if (foe && !b.bones && `rag_${kind}` in FIGURES) put(`rag_${kind}` as FigureName, neck, qHead, b.head);
  if (b.tail) {
    const base = b.tail.on === 'head' ? qHead : qTrunk;
    const from = b.tail.on === 'head' ? onHead(b.tail.at) : add(hips, rotate(qTrunk, b.tail.at));
    put(b.tail.piece, from, mul(base, pitch(-(extras.swing ?? 0) * b.tail.loose)), b.tail.on === 'head' ? b.head : 1);
  }

  /* ---- arms: one roll of clay each, bent at the elbow */
  const give = b.bones ? GIVE.bone : 1;
  for (const arm of arms) {
    const name = (arm.s < 0 && `armL_${kind}` in FIGURES ? `armL_${kind}` : `arm_${kind}`) as FigureName;
    put(name, arm.shoulder, arm.q, 1, 0xffffff, undefined, { first: arm.first, joints: [b.upper, b.armThick * GIVE.arm * give, 1e6, 1] });
    if (!arm.hooked && !far) put(`${arm.closed ? 'fist' : 'hand'}${arm.s < 0 ? 'L' : ''}`, arm.wrist, arm.qHand, b.hand, b.skin);
    if (kind === 'captain' && arm.s > 0) put('parrot', add(arm.shoulder, rotate(qTrunk, [-0.2, 0.62, 0.2])), mul(qTrunk, yaw(-0.5 + pose.head[0] * 0.5)), 0.8);
  }

  /* ---- legs: thigh, shin and boot in one, bent at the knee and at the ankle */
  for (const leg of legs) {
    const name = (leg.s > 0 && `legR_${kind}` in FIGURES ? `legR_${kind}` : `leg_${kind}`) as FigureName;
    put(name, leg.joint, leg.q, 1, 0xffffff, undefined, { first: leg.first, second: leg.second, joints: [b.thigh, b.legThick * GIVE.leg * give, leg.pegged ? 1e6 : b.thigh + b.shin, b.legThick * GIVE.ankle * give] });
  }
}

const xyz = (v: V3) => ({ x: v[0], y: v[1], z: v[2] });
