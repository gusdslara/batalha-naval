import { Model, type Vec3 } from '../../../clay/shape';
import type { PirateKind } from '../../simulation/crew/types';
import { ANKLE, BUILDS, type TailName } from './builds';
import { bone, BONE, cap, CELL, clay, close, CREAM, GOLD, INK, IRON, leg, lips, mouthHole, shade, skull, sleeve, stripes, TOOTH, trim, WOOD, type MouthShape, type Skull } from './sculpt';

/**
 * The cast, one puppet at a time. Each has a head for every mouth (faces are swapped whole, as
 * replacement faces are), a torso in its clothes, a hat, an arm and a leg, and whatever hangs from it.
 * Every one is to be known by its outline alone, from the front and from behind.
 */

type Piece = (g: number) => Model;
type Head = (g: number, mouth: MouthShape) => Model;

/* ------------------------------------------------------------------ the captain */

const COAT = 0x7d1f2a;
const COAT_DARK = 0x571521;
const SASH = 0xd9902f;
const RAVEN = 0x2b2024;
const FELT = 0x24212b;
const RIBBON = 0xb8322a;
const STEEL = 0xb9bcc6;

/** Rum in the nose, a beard rolled curl by curl, a moustache like the horns of a bull, one tooth of gold. */
const captainHead: Head = (g, mouth) => {
  const b = BUILDS.captain;
  const m = new Model(g);
  const drop = skull(m, g, b, mouth, SKULLS.captain);
  const NOSE = 0xe58f6c;
  m.rod([1.55, 2.5, 0], [2.0, 1.9, 0], 0.27, 0.4, b.skin, 0.25);
  m.ball([0.62, 0.54, 0.58], NOSE, { at: [2.12, 1.72, 0], k: 0.22 });
  for (const s of [-1, 1]) m.ball(0.27, NOSE, { at: [1.84, 1.54, s * 0.42], k: 0.14 });
  m.stain(() => {
    for (const s of [-1, 1]) m.ball(0.5, 0xd9715a, { at: [1.32, 1.42 - drop * 0.3, s * 1.12], k: 0.55 });
  });
  lips(m, b, mouth, { smile: -16, gold: 0.4, lip: 0.55, drop: 0.34 });

  // The beard: a mass under the lip, with sideburns up to the hat.
  clay(m, CELL.hair, 0.07, 0.9);
  for (const s of [-1, 1]) m.rod([0.3, 2.05, s * 1.6], [0.8, 0.85 - drop * 0.6, s * 1.4], 0.36, 0.55, RAVEN, 0.25);
  m.ball([1.25, 0.9, 1.5], RAVEN, { at: [0.8, 0.1 - drop, 0], k: 0.4 }).ball([0.85, 0.8, 0.95], RAVEN, { at: [1.2, -0.45 - drop, 0], k: 0.5 });
  mouthHole(m, b, mouth, 0.34);
  // What shows of his hair under the hat: locks rolled one by one, and a queue. He is seen from behind most of the time.
  m.ball([1.32, 1.4, 1.62], RAVEN, { at: [-0.72, 2.2, 0] });
  for (let i = 0; i < 7; i++) {
    const a = ((i - 3) / 3) * 1.3 + Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // Long at the nape, short behind the ears.
    const low = 0.5 + Math.abs(i - 3) * 0.33 + (i % 2) * 0.12;
    m.rod([c * 1.3, 3.2, s * 1.35], [c * 1.42 - 0.12, low, s * 1.22], 0.5, 0.3, RAVEN, 0.1);
  }
  m.rod([-1.6, 1.0, 0.05], [-2.2, -0.7, 0.22], 0.42, 0.26, RAVEN, 0.2).ball(0.33, RAVEN, { at: [-2.26, -0.98, 0.24], k: 0.1 });

  // Curls and the moustache, pressed on.
  clay(m, CELL.curl, 0.03, 0.8);
  if (close(g)) {
    for (const [y, n, wide, r] of [[0.42, 5, 2.2, 0.23], [-0.22, 4, 1.7, 0.22], [-0.84, 2, 0.8, 0.21]] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * wide;
        const far = 1.22 - Math.abs(y - 0.1) * 0.25;
        m.bow(0.46, r, r * 0.72, 230, RAVEN, { at: [0.85 + Math.cos(a) * far, y - drop, Math.sin(a) * (far + 0.3)], along: [-Math.sin(a), 0, Math.cos(a)], up: [0, i % 2 ? 1 : -1, 0], k: 0.05 });
      }
    }
  }
  for (const s of [-1, 1]) m.bow(0.98, 0.36, 0.16, 88, RAVEN, { at: [1.72, 1.2 - drop * 0.12, s * 0.98], along: [-0.4, 0.05, s], up: [0, 1, 0], k: 0.1 });
  mouthHole(m, b, mouth, 0.34);
  if (close(g)) {
    trim(m);
    m.loop(0.42, 0.42, 0.42, 0.15, RIBBON, { at: [-1.78, 0.5, 0.1], along: [1, -0.3, 0], up: [0.3, 0.95, -0.05] });
    for (const s of [-1, 1]) m.ball([0.16, 0.28, 0.42], RIBBON, { at: [-2.18, 0.5, 0.1 + s * 0.44], turn: [s * 25, 0, 0] });
  }
  return m;
};

/** A cocked hat wider than the man under it: both sides turned up and hanging down at the tips, braid along the edges, the badge of the trade on the front. It sits askew. */
const captainHat: Piece = (g) => {
  const m = new Model(g);
  const [wide, hang] = [3.3, 1.9];
  const side = (f: 1 | -1, build: (tall: number) => void) => m.group([f * 1.28, f > 0 ? 1.62 : 1.5, 0], [0, 0, f * 9], () => build(f > 0 ? 0.92 : 0.8));
  clay(m, CELL.cloth, 0.07, 1.6);
  m.group([0, 0, 0], [5, 0, -5], () => {
    m.ball([1.55, 1.2, 1.65], FELT, { at: [0, 0.85, 0] });
    m.box([1.05, close(g) ? 0.25 : 0.4, 2.7], 0.23, FELT, { at: [0, 0.5, 0], sag: [1.25, 0], k: 0.3 });
    // On the lighter copy the sides are thicker, so that its wide mesh does not tear them.
    const thick = close(g) ? 0.27 : 0.42;
    for (const f of [1, -1] as const) side(f, (tall) => m.box([thick, tall, wide], thick - 0.02, FELT, { sag: [hang, 0], k: 0.3 }));
    // The tips, pinched together.
    for (const s of [-1, 1]) m.ball([1.25, 0.5, 0.42], FELT, { at: [0, -0.3, s * (wide - 0.1)], turn: [s * 30, 0, 0], k: 0.4 });
    trim(m, close(g) ? 0.15 : 0.22);
    if (close(g)) {
      for (const f of [1, -1] as const) side(f, (tall) => {
        const edge = (z: number): Vec3 => [f * 0.06, tall - 0.04 - hang * (z / wide) ** 2, z];
        for (let i = -4; i < 4; i++) m.rod(edge((i / 4) * wide * 0.98), edge(((i + 1) / 4) * wide * 0.98), 0.17, 0.17, GOLD);
      });
      // The badge: a skull over two crossed bones.
      m.ball([0.17, 0.34, 0.36], CREAM, { at: [1.5, 1.72, 0] }).box([0.14, 0.15, 0.2], 0.1, CREAM, { at: [1.55, 1.4, 0] });
      for (const s of [-1, 1]) m.rod([1.6, 1.08, -0.5 * s], [1.52, 1.62, 0.5 * s], 0.11, 0.11, CREAM);
      m.cut(() => {
        for (const s of [-1, 1]) m.ball(0.1, INK, { at: [1.68, 1.76, s * 0.15], k: 0.02 });
      });
    } else m.ball([0.17, 0.4, 0.4], CREAM, { at: [1.5, 1.62, 0] });
  });
  // A feather that has known better days, and a smaller one behind it.
  clay(m, 0.16, 0.04, 0.7);
  m.bow(1.5, 0.3, 0.17, 58, 0xd9442e, { at: [-0.5, 2.9, 1.2], along: [-0.5, 1, 0.2], up: [-1, 0, 0.1] });
  m.bow(0.95, 0.25, 0.15, 46, 0xf08a3a, { at: [-0.9, 2.5, 1.6], along: [-0.6, 1, 0.5], up: [-1, 0, 0.3] });
  return m;
};

/** A red frock coat over a proud belly: lapels, a jabot, gold buttons, a sash wound twice and knotted on the hip, a strap for the cutlass, and one epaulette that hangs by a thread. */
const captainTorso: Piece = (g) => {
  const b = BUILDS.captain;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.06, 1.9);
  m.ball([1.5, 1.3, 1.8], b.trouser, { at: [0, 0, 0] });
  m.taper([1.42, 1.5, 1.75], 0.85, [1, 1.1], COAT, { at: [0.15, 2.4, 0], k: 0.3 }).ball([1.74, 1.45, 1.88], COAT, { at: [0.35, 1.25, 0], k: 0.6 });
  for (const s of [-1, 1]) m.ball([0.92, 0.88, 0.98], COAT, { at: [0, 3.28, s * 1.93], k: 0.4 });
  // The skirts of the coat stand off at the sides and leave the legs free.
  for (const s of [-1, 1]) m.taper([1.25, 1.05, 0.36], 0.32, [0.8, 1], COAT, { at: [-0.2, -0.5, s * 2.14], turn: [s * -10, 0, 0], k: 0.3 });
  m.loop(0.98, 1.16, 0.98, 0.32, COAT_DARK, { at: [-0.05, 3.9, 0] });
  // Shirt and lapels.
  m.rod([1.38, 3.55, 0], [2.02, 1.65, 0], 0.4, 0.36, CREAM, 0.05);
  for (const s of [-1, 1]) m.rod([0.95, 3.72, s * 0.8], [1.9, 1.5, s * 0.5], 0.32, 0.25, COAT_DARK, 0.06);
  if (close(g)) m.cut(() => m.box([0.6, 1.45, 0.07], 0.04, shade(COAT, 0.5), { at: [-1.78, 2.35, 0] }));
  // The sash, wound twice, with its knot and two ends on the left hip.
  clay(m, 0.22, 0.03, 1.2);
  m.loop(1.86, 2.02, 1.8, 0.25, SASH, { at: [0.3, 1.08, 0], turn: [0, 0, -5] }).loop(1.84, 2.0, 1.8, 0.25, shade(SASH, 0.88), { at: [0.3, 0.72, 0], turn: [0, 0, -3] });
  m.ball([0.4, 0.42, 0.36], SASH, { at: [0.75, 0.88, -2.16] });
  m.rod([0.75, 0.7, -2.2], [0.98, -0.75, -2.42], 0.27, 0.21, SASH).rod([0.55, 0.7, -2.27], [0.22, -0.5, -2.52], 0.25, 0.2, shade(SASH, 0.88));
  // The strap of the cutlass, from the right shoulder to the left hip.
  m.loop(1.78, 2.4, 1.6, 0.2, 0x5a3a26, { at: [0.26, 2.22, -0.22], along: [1, 0, 0], up: [0, 0.78, -0.63] });
  // Epaulettes: one as it should be, one coming off.
  m.ball([0.8, 0.27, 0.84], GOLD, { at: [0, 4.18, 2.0], turn: [8, 0, 0] });
  m.ball([0.72, 0.26, 0.78], GOLD, { at: [0.2, 3.98, -2.2], turn: [-30, 0, 0] });
  if (close(g)) {
    trim(m);
    for (let i = 0; i < 3; i++) m.ball([0.3, 0.26, 0.5], CREAM, { at: [1.6 + i * 0.16, 3.2 - i * 0.52, 0] });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.ball([0.14, 0.2, 0.2], GOLD, { at: [1.98 - i * 0.2, 1.75 + i * 0.6, s * (1.0 + i * 0.06)] });
    m.box([0.14, 0.27, 0.3], 0.1, GOLD, { at: [1.82, 2.62, 0.42], turn: [38, 0, -8] });
    for (let i = 0; i < 5; i++) m.ball(0.18, GOLD, { at: [(i - 2) * 0.31, 4.0, 2.78] }).ball(0.17, GOLD, { at: [0.2 + (i - 2) * 0.28, 3.55, -2.82] });
    // Two buttons over the pleat of the back.
    for (const s of [-1, 1]) m.ball([0.14, 0.2, 0.2], GOLD, { at: [-1.52, 1.52, s * 0.42] });
  }
  return m;
};

/** The tails of the coat: two, with a slit between them. */
const coatTail: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.cloth, 0.07, 1.4);
  m.box([0.36, 0.4, 1.5], 0.32, COAT, { at: [0.05, -0.2, 0] });
  for (const s of [-1, 1]) m.taper([0.32, 1.25, 0.72], 0.29, [1, 0.85], COAT, { at: [-0.05 - 0.06 * s, -1.45, s * 0.82], turn: [s * -5, 0, 4], k: 0.3 });
  return m;
};

/** A sleeve with a turned-back cuff, braid round it, and lace at the wrist; or a cup of brass and the hook. */
const captainArm = (g: number, hooked: boolean) => {
  const b = BUILDS.captain;
  const m = new Model(g);
  clay(m, CELL.limb, 0.04, 1.2);
  const long = sleeve(m, b, COAT, { taper: [1.08, 1, 0.9] });
  m.rod([0, -long + 0.82, 0], [0, -long + 0.22, 0], 0.8, 0.92, COAT_DARK, 0.05);
  if (hooked) m.rod([0, -long + 0.2, 0], [0, -long - 0.36, 0], 0.62, 0.44, GOLD);
  else m.loop(0.5, 0.5, 0.5, 0.26, CREAM, { at: [0, -long + 0.06, 0] });
  if (close(g)) {
    trim(m);
    m.loop(0.8, 0.8, 0.8, 0.15, GOLD, { at: [0, -long + 0.84, 0] });
    for (const x of [-0.25, 0.25]) m.ball([0.19, 0.19, 0.14], GOLD, { at: [x, -long + 0.5, 0.88] });
  }
  if (!hooked) return m;
  clay(m, 0.13, 0.02, 0.8);
  m.rod([0, -long - 0.3, 0], [0, -long - 0.85, 0], 0.21, 0.2, STEEL);
  m.bow(0.8, 0.2, 0.13, 215, STEEL, { at: [0.52, -long - 1.3, 0], along: [0.75, -0.66, 0], up: [-0.66, -0.75, 0] });
  return m;
};

/** Breeches, and boots with tops folded down, a buckle on each. */
const captainLeg: Piece = (g) => {
  const b = BUILDS.captain;
  const m = new Model(g);
  clay(m, CELL.limb, 0.04, 1.2);
  const { ankle, ground } = leg(m, b, { trouser: b.trouser, boot: b.shoe, top: 0.36, cuff: 0.24 });
  if (close(g)) {
    trim(m);
    m.box([0.16, 0.22, 0.44], 0.1, GOLD, { at: [0.6 * b.boot, (ankle + ground) / 2 + 0.22, 0], turn: [0, 0, -32] });
  }
  return m;
};

/* ------------------------------------------------------------------ what the heads are built on */

const SKULLS: Record<Exclude<PirateKind, 'skeleton'>, Skull> = {
  captain: { jaw: [1.25, 0.8, 1.4], jawTop: [1, 1.05], cheeks: 0.6, ridge: 0.3, drop: 0.34 },
  brute: { dome: [1.5, 1.42, 1.45], domeAt: [-0.05, 1.95, 0], jaw: [1.4, 0.95, 1.72], jawTop: [0.85, 0.78], jawRound: 0.55, jawAt: [0.5, 0.82, 0], chin: 0.62, cheeks: 0.45, ridge: 0.36, neck: 1.0, neckLong: 0.3, ears: 0.52, drop: 0.3 },
  beanpole: { dome: [1.35, 1.4, 1.3], domeAt: [0.05, 3.55, 0], jaw: [0.95, 0.75, 0.95], jawTop: [1.05, 1.1], jawAt: [0.3, 2.5, 0], chin: 0.2, cheeks: 0.36, ridge: 0.14, neck: 0.42, neckLong: 2.0, ears: 0.62, drop: 0.3 },
  oldsalt: { dome: [1.75, 1.7, 1.7], domeAt: [0, 2.0, 0], jaw: [1.15, 0.75, 1.25], jawAt: [0.4, 0.95, 0], chin: 0.4, cheeks: 0.5, ridge: 0.3, neck: 0.7, neckLong: 0.6, ears: 0.55, drop: 0.26 },
  cook: { dome: [1.75, 1.65, 1.75], domeAt: [0, 2.0, 0], jaw: [1.3, 0.85, 1.6], jawTop: [1, 1], jawRound: 0.8, jawAt: [0.35, 0.95, 0], chin: 0.38, cheeks: 0.78, ridge: 0.1, neck: 0.95, neckLong: 0.5, ears: 0.45, drop: 0.32 },
  gunner: { dome: [1.7, 1.6, 1.7], domeAt: [0, 2.0, 0], jaw: [1.3, 0.9, 1.55], jawTop: [1, 0.95], jawRound: 0.45, jawAt: [0.35, 0.9, 0], chin: 0.55, cheeks: 0.5, ridge: 0.32, neck: 0.9, neckLong: 0.5, ears: 0.5, drop: 0.3 },
  kid: { dome: [1.8, 1.8, 1.85], domeAt: [0, 2.2, 0], jaw: [1.1, 0.7, 1.25], jawTop: [1.1, 1.15], jawRound: 0.65, jawAt: [0.4, 1.0, 0], chin: 0.28, cheeks: 0.68, ridge: 0, neck: 0.55, neckLong: 0.5, ears: 0.62, drop: 0.3 },
};
/** A place on the head, as the hat sees it. */
const under = (kind: PirateKind, v: Vec3): Vec3 => [v[0] - BUILDS[kind].hat[0], v[1] - BUILDS[kind].hat[1], v[2] - BUILDS[kind].hat[2]];

const NAVY = 0x2f3f66;
const BANDANA = 0xb8322a;
const LEATHER = 0x5a3a26;
const ROPE = 0xcdb88a;
const WHITE_HAIR = 0xf1ece0;
const PATCH = 0xb88a4a;

/** A patch sewn on: a square of another cloth, painted, and its stitches cut round it. `face` is the way it looks. */
function patch(m: Model, g: number, at: Vec3, half: number, colour: number, face: Vec3 = [1, 0, 0]) {
  m.paint(() => m.box([0.5, half, half * 1.1], 0.05, colour, { at, along: face, up: [0.15, 1, 0.1], k: 1 }));
  if (!close(g)) return;
  const side: Vec3 = Math.abs(face[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1];
  m.cut(() => {
    for (const s of [-1, 1]) for (const t of [-0.5, 0.5]) {
      m.rod([at[0] + side[0] * s * half * 1.1 + face[0] * 0.3, at[1] + t * half - 0.12, at[2] + side[2] * s * half * 1.1 + face[2] * 0.3], [at[0] + side[0] * s * half * 1.1 + face[0] * 0.3, at[1] + t * half + 0.12, at[2] + side[2] * s * half * 1.1 + face[2] * 0.3], 0.05, 0.05, shade(colour, 0.5), 0.03);
    }
  });
}

/* ------------------------------------------------------------------ the brute */

/** A head too small for the body, a jaw too big for the head, a nose broken twice and one tooth that will not stay in. */
const bruteHead: Head = (g, mouth) => {
  const b = BUILDS.brute;
  const m = new Model(g);
  const drop = skull(m, g, b, mouth, SKULLS.brute);
  m.rod([1.42, 2.0, 0.06], [1.9, 1.42, -0.14], 0.3, 0.42, b.skin, 0.25).ball([0.46, 0.4, 0.62], shade(b.skin, 0.93), { at: [1.98, 1.3, -0.12], k: 0.2 });
  // Rolls at the nape, and the shadow of a beard.
  for (const y of [0.55, 1.05]) m.ball([0.5, 0.3, 1.15], b.skin, { at: [-1.05, y, 0], k: 0.1 });
  m.stain(() => m.ball([1.5, 1.0, 1.9], 0x8a6558, { at: [0.8, 0.35 - drop, 0], k: 0.45 }));
  if (close(g)) m.cut(() => m.rod([1.52, 1.55, 0.8], [1.3, 0.85, 1.3], 0.055, 0.055, 0xa2564a, 0.03));
  lips(m, b, mouth, { smile: -24, lip: 0.85, drop: 0.3, gaps: [-0.45] });
  trim(m);
  m.box([0.12, 0.2, 0.14], 0.09, TOOTH, { at: [b.mouth[0] + 0.02, b.mouth[1] + 0.08 - drop, 0.52] });
  return m;
};

/** A red kerchief with white spots, knotted at the back. */
const bruteHat: Piece = (g) => {
  const m = new Model(g);
  const at = under('brute', SKULLS.brute.domeAt!);
  clay(m, CELL.cloth, 0.04, 1.2);
  cap(m, SKULLS.brute.dome!, at, BANDANA, { edge: 0.2, slant: 10, roll: 0.22 });
  if (close(g)) m.paint(() => {
    for (const [a, h] of [[0.4, 0.9], [1.5, 1.1], [2.6, 0.8], [3.7, 1.15], [4.9, 0.85], [5.8, 1.2], [1.0, 1.5], [3.1, 1.55]] as const) m.ball(0.2, CREAM, { at: [at[0] + Math.cos(a) * 1.45 * Math.cos(h * 0.6), at[1] + h * 0.85, at[2] + Math.sin(a) * 1.4 * Math.cos(h * 0.6)], k: 1 });
  });
  m.ball([0.36, 0.36, 0.4], BANDANA, { at: [at[0] - 1.72, at[1] + 0.05, 0.1] });
  m.rod([at[0] - 1.8, at[1], 0.2], [at[0] - 2.3, at[1] - 1.1, 0.75], 0.27, 0.18, BANDANA).rod([at[0] - 1.8, at[1], 0], [at[0] - 2.5, at[1] - 0.75, -0.4], 0.25, 0.17, BANDANA);
  return m;
};

/** Shoulders like a yard, no waist to speak of, and a striped shirt that gave up on the way down the belly. */
const bruteTorso: Piece = (g) => {
  const b = BUILDS.brute;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.06, 2);
  m.ball([1.75, 1.4, 2.3], b.trouser, { at: [0, 0.05, 0] });
  m.ball([1.95, 1.5, 2.35], b.skin, { at: [0.5, 1.55, 0], k: 0.25 });
  for (const s of [-1, 1]) m.ball([1.3, 1.2, 1.35], b.skin, { at: [0.25, 4.95, s * 3.1] });
  m.ball([1.1, 0.8, 1.5], b.skin, { at: [0, 5.45, 0], k: 0.5 });
  if (close(g)) m.cut(() => m.ball([0.2, 0.16, 0.16], shade(b.skin, 0.6), { at: [2.42, 1.35, 0], k: 0.08 }));
  // The shirt, in a lump of its own so that its stripes stay on it.
  clay(m, 0.2, 0.05, 1.8);
  m.taper([1.62, 1.75, 2.3], 1.0, [1.12, 1.38], CREAM, { at: [0.15, 3.75, 0] });
  m.loop(1.7, 2.35, 1.6, 0.2, CREAM, { at: [0.2, 2.12, 0], turn: [0, 0, 7] });
  stripes(m, NAVY, [2.6, 3.5, 4.4, 5.3], 0.25);
  // A belt that has run out of holes.
  clay(m, 0.2, 0.03, 1.2);
  m.loop(1.8, 2.34, 1.7, 0.24, LEATHER, { at: [0.05, 0.62, 0], turn: [0, 0, -6] });
  if (close(g)) {
    trim(m);
    m.box([0.16, 0.36, 0.42], 0.1, GOLD, { at: [1.92, 0.42, 0], turn: [0, 0, -6] });
    m.rod([1.85, 0.4, 0.4], [1.6, 0.1, 1.2], 0.14, 0.12, LEATHER);
  }
  return m;
};

/** An arm like a ham: bare, with an anchor pricked into it and a strap at the wrist. */
const bruteArm: Piece = (g) => {
  const b = BUILDS.brute;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.4);
  const long = sleeve(m, b, b.skin, { taper: [1.04, 0.9, 1.02] });
  m.ball([0.75, 1.0, 0.8], b.skin, { at: [0.4, -b.upper * 0.5, 0], k: 0.4 });
  m.ball([0.8, 1.1, 0.9], b.skin, { at: [0.1, -b.upper - b.fore * 0.45, 0], k: 0.5 });
  if (close(g)) m.paint(() => {
    const [x, y, z, ink] = [0.15, -b.upper * 0.52, 1.1, 0x35506e];
    m.rod([x, y + 0.55, z], [x, y - 0.5, z], 0.085, 0.085, ink, 1).rod([x - 0.3, y + 0.3, z], [x + 0.3, y + 0.3, z], 0.075, 0.075, ink, 1);
    m.bow(0.5, 0.08, 0.08, 150, ink, { at: [x, y - 0.42, z], along: [1, 0, 0], up: [0, 1, 0], k: 1 }).ball(0.14, ink, { at: [x, y + 0.66, z], k: 1 });
  });
  clay(m, 0.17, 0.02, 1);
  m.rod([0, -long + 0.85, 0], [0, -long + 0.2, 0], 1.27, 1.22, LEATHER);
  if (close(g)) {
    trim(m);
    for (let i = 0; i < 6; i++) m.ball(0.14, STEEL, { at: [Math.cos(i * 1.05) * 1.27, -long + 0.52, Math.sin(i * 1.05) * 1.27] });
  }
  return m;
};

/** Trousers mended at the knee, in boots that have kicked a great many doors. */
const bruteLeg: Piece = (g) => {
  const b = BUILDS.brute;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.4);
  leg(m, b, { trouser: b.trouser, boot: b.shoe, top: 0.5, cuff: 0.14, foot: [1, 1, 1.05] });
  patch(m, g, [b.legThick * 0.95, -b.thigh * 0.62, 0.1], 0.42, 0x7d8fae);
  return m;
};

/* ------------------------------------------------------------------ the beanpole */

const WOOL = 0x2f7f86;
const STRAW = 0xb8782e;

/** A neck like a mast with a knot in it, a nose that arrives first, two front teeth and ears to sail by. */
const beanpoleHead: Head = (g, mouth) => {
  const b = BUILDS.beanpole;
  const m = new Model(g);
  const my = b.mouth[1];
  skull(m, g, b, mouth, SKULLS.beanpole);
  m.ball(0.24, b.skin, { at: [0.36, 1.15, 0], k: 0.15 });
  m.rod([1.2, 3.42, 0], [2.2, 2.82, 0], 0.22, 0.3, b.skin, 0.22).ball([0.36, 0.33, 0.34], 0xe8a184, { at: [2.3, 2.74, 0], k: 0.15 });
  if (close(g)) m.paint(() => {
    for (const s of [-1, 1]) for (const [dx, dy, dz] of [[0, 0, 0], [-0.12, 0.2, 0.2], [-0.2, -0.12, 0.3]] as const) m.ball(0.1, 0xc58a55, { at: [1.18 + dx, 2.86 + dy, s * (0.72 + dz)], k: 1 });
  });
  lips(m, b, mouth, { smile: 30, drop: 0.3 });
  // Two front teeth that are always out.
  trim(m);
  m.box([0.11, 0.22, 0.25], 0.08, TOOTH, { at: [b.mouth[0] + 0.03, my - 0.1, 0] });
  if (close(g)) m.cut(() => m.box([0.2, 0.26, 0.025], 0.01, 0xcbbf9e, { at: [b.mouth[0] + 0.1, my - 0.1, 0] }));
  // Straw for hair, where the cap lets it out.
  clay(m, CELL.curl, 0.03, 0.8);
  for (let i = 0; i < 6; i++) {
    const a = ((i - 2.5) / 2.5) * 1.5 + Math.PI;
    m.rod([Math.cos(a) * 1.15, 3.25, Math.sin(a) * 1.1], [Math.cos(a) * 1.55 - 0.1, 2.55 + (i % 2) * 0.22, Math.sin(a) * 1.45], 0.28, 0.14, STRAW, 0.08);
  }
  for (const s of [-1, 1]) m.rod([0.9, 3.75, s * 1.0], [1.35, 3.55 + s * 0.08, s * 1.22], 0.24, 0.13, STRAW, 0.08);
  // The scarf, twice round the neck.
  clay(m, CELL.hair, 0.04, 1);
  m.loop(0.62, 0.66, 0.6, 0.3, BANDANA, { at: [0, 0.55, 0], turn: [6, 0, 5] }).loop(0.58, 0.62, 0.56, 0.27, shade(BANDANA, 0.85), { at: [0.02, 0.98, 0], turn: [-5, 0, -4] });
  return m;
};

/** A knitted cap, too long, with a bobble that hangs over one ear. */
const beanpoleHat: Piece = (g) => {
  const m = new Model(g);
  const at = under('beanpole', SKULLS.beanpole.domeAt!);
  clay(m, CELL.cloth, 0.06, 1.1);
  cap(m, SKULLS.beanpole.dome!, at, WOOL, { edge: 0.05, slant: 6, roll: 0 });
  m.rod([at[0], at[1] + 0.9, 0], [at[0] - 0.5, at[1] + 1.75, 0.75], 0.95, 0.5, WOOL, 0.3).rod([at[0] - 0.5, at[1] + 1.75, 0.75], [at[0] - 0.6, at[1] + 1.1, 1.75], 0.48, 0.3, WOOL, 0.25);
  if (close(g)) m.cut(() => {
    for (let i = 0; i < 9; i++) m.rod([at[0] + Math.cos(i * 0.7) * 1.5, at[1] + 0.15, Math.sin(i * 0.7) * 1.45], [at[0] + Math.cos(i * 0.7) * 0.9, at[1] + 1.3, Math.sin(i * 0.7) * 0.85], 0.05, 0.05, shade(WOOL, 0.6), 0.03);
  });
  clay(m, 0.17, 0.05, 0.6);
  m.loop(1.5, 1.45, 1.35, 0.27, CREAM, { at: [at[0], at[1] + 0.08, at[2]], turn: [0, 0, 6] });
  m.ball(0.46, CREAM, { at: [at[0] - 0.62, at[1] + 0.8, 1.95] });
  return m;
};

/** A shirt he has grown out of, trousers pulled up to the ribs by red braces, and the spyglass he is never without stuck in the back of them. */
const beanpoleTorso: Piece = (g) => {
  const b = BUILDS.beanpole;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.05, 1.6);
  m.ball([0.98, 0.95, 1.12], b.trouser, { at: [0, 0, 0] }).taper([0.92, 0.8, 1.05], 0.6, [0.95, 0.98], b.trouser, { at: [0.05, 0.85, 0], k: 0.3 }).ball([0.85, 0.6, 0.9], b.trouser, { at: [0.4, 0.85, 0], k: 0.4 });
  m.taper([0.84, 1.0, 1.08], 0.6, [0.92, 1.12], b.sleeve, { at: [0, 2.3, 0], k: 0.12 });
  for (const s of [-1, 1]) m.ball(0.58, b.sleeve, { at: [0, 2.88, s * 1.24], k: 0.25 });
  m.loop(0.5, 0.56, 0.5, 0.2, b.sleeve, { at: [0, 3.25, 0] });
  patch(m, g, [-0.95, 0.15, 0.42], 0.36, PATCH, [-1, 0, 0]);
  // The braces: straight in front, crossed behind.
  clay(m, 0.16, 0.02, 1);
  for (const s of [-1, 1]) {
    m.rod([0.98, 1.5, s * 0.55], [0.72, 3.0, s * 0.72], 0.17, 0.17, BANDANA).rod([0.72, 3.0, s * 0.72], [-0.55, 3.12, s * 0.72], 0.17, 0.17, BANDANA).rod([-0.55, 3.12, s * 0.72], [-0.95, 1.5, s * -0.5], 0.17, 0.17, BANDANA);
  }
  // The spyglass.
  m.rod([-0.95, 0.5, -0.55], [-1.45, 2.5, -1.05], 0.24, 0.3, 0x8a5a2a);
  if (close(g)) {
    trim(m);
    for (const s of [-1, 1]) m.ball([0.12, 0.17, 0.17], GOLD, { at: [1.1, 1.5, s * 0.55] }).ball([0.12, 0.17, 0.17], GOLD, { at: [-1.08, 1.5, s * 0.5] });
    m.rod([-1.4, 2.3, -1.0], [-1.47, 2.58, -1.07], 0.36, 0.36, GOLD).rod([-1.12, 1.2, -0.72], [-1.17, 1.4, -0.77], 0.31, 0.31, GOLD);
  }
  return m;
};

/** A sleeve that stops short of the wrist, darned at the elbow. */
const beanpoleArm: Piece = (g) => {
  const b = BUILDS.beanpole;
  const m = new Model(g);
  clay(m, CELL.limb * 0.8, 0.03, 1.2);
  const long = sleeve(m, b, b.sleeve, { taper: [1.1, 1.05, 0.95], short: 0.75 });
  m.loop(0.5, 0.5, 0.5, 0.14, shade(b.sleeve, 0.9), { at: [0, -long + 0.78, 0] });
  m.paint(() => m.ball(0.42, PATCH, { at: [-0.4, -b.upper, 0], k: 1 }));
  return m;
};

/** Legs that go on for ever in trousers that do not: striped socks, knobbly knees, long shoes. */
const beanpoleLeg: Piece = (g) => {
  const b = BUILDS.beanpole;
  const m = new Model(g);
  clay(m, CELL.limb * 0.8, 0.03, 1.2);
  const { start, ankle } = leg(m, b, { trouser: b.trouser, boot: b.shoe, shaft: CREAM, top: 0.55, taper: [1.1, 1.0, 0.85], foot: [1.3, 0.85, 0.95] });
  m.ball(b.legThick * 1.25, b.trouser, { at: [0.12, -b.thigh, 0], k: 0.25 });
  m.paint(() => {
    for (let y = start - 0.3; y > ankle + 0.1; y -= 0.5) m.box([2, 0.11, 2], 0, BANDANA, { at: [0, y, 0], k: 1 });
  });
  patch(m, g, [b.legThick * 1.15, -b.thigh, 0], 0.3, PATCH);
  return m;
};

/** The end of the scarf, flying behind. */
const scarf: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.hair, 0.04, 1);
  m.ball(0.33, BANDANA, { at: [0, 0, 0] });
  m.rod([0, 0, 0], [-0.5, -1.5, 0.12], 0.3, 0.26, BANDANA, 0.1).rod([0, 0, 0], [-0.25, -1.1, -0.3], 0.27, 0.23, shade(BANDANA, 0.85), 0.1);
  if (close(g)) {
    trim(m);
    for (const z of [-0.2, 0.12, 0.42]) m.rod([-0.5, -1.55, z * 0.6 + 0.05], [-0.6, -1.98, z + 0.05], 0.1, 0.09, CREAM);
  }
  return m;
};

/* ------------------------------------------------------------------ the old salt */

const OILSKIN = 0xe0b23a;

/** A nose the rum has ripened, one eye under a patch, a pipe, and more beard than face. */
const oldsaltHead: Head = (g, mouth) => {
  const b = BUILDS.oldsalt;
  const m = new Model(g);
  const [ex, ey, ez] = b.eye;
  const [mx, my] = b.mouth;
  const drop = skull(m, g, b, mouth, SKULLS.oldsalt);
  m.rod([1.5, 2.2, 0], [1.95, 1.7, 0], 0.26, 0.4, b.skin, 0.25).ball([0.64, 0.6, 0.62], 0xd9715a, { at: [2.1, 1.5, 0], k: 0.2 });
  if (close(g)) m.cut(() => {
    for (const s of [0.2, 0.5]) m.rod([1.3, ey + 0.1 - s * 0.3, ez + 0.45], [1.05, ey + 0.2 - s, ez + 0.85], 0.045, 0.045, shade(b.skin, 0.6), 0.03);
  });
  lips(m, b, mouth, { smile: -10, drop: 0.26, gaps: [0.3] });
  // The beard round the jaw; the long of it hangs from the chin and swings by itself.
  clay(m, CELL.hair, 0.07, 0.9);
  for (const s of [-1, 1]) m.rod([0.25, 1.9, s * 1.62], [0.75, 0.75 - drop * 0.5, s * 1.35], 0.4, 0.6, WHITE_HAIR, 0.25);
  m.ball([1.2, 0.85, 1.5], WHITE_HAIR, { at: [0.85, 0.15 - drop, 0], k: 0.4 });
  m.ball([1.1, 1.0, 1.5], WHITE_HAIR, { at: [-0.75, 1.55, 0] });
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) / 2) * 1.15 + Math.PI;
    m.rod([Math.cos(a) * 1.4, 2.0, Math.sin(a) * 1.4], [Math.cos(a) * 1.55 - 0.1, 0.95 + (i % 2) * 0.16, Math.sin(a) * 1.4], 0.42, 0.3, WHITE_HAIR, 0.2);
  }
  mouthHole(m, b, mouth, 0.26);
  // A moustache like a walrus, and the patch on its strap.
  clay(m, CELL.curl, 0.03, 0.8);
  for (const s of [-1, 1]) m.bow(0.8, 0.36, 0.2, 70, WHITE_HAIR, { at: [mx + 0.12, my + 0.12 - drop * 0.1, s * 0.62], along: [-0.3, -0.75, s], up: [0.4, 1, 0], k: 0.1 });
  if (mouth >= 2) mouthHole(m, b, mouth, 0.26);
  m.ball([0.2, 0.52, 0.55], INK, { at: [ex + 0.16, ey, -ez], turn: [0, 12, 0] });
  if (close(g)) {
    m.loop(1.78, 1.74, 1.7, 0.1, INK, { at: [0, ey + 0.25, 0], turn: [-14, 0, 4] });
    // The pipe.
    m.rod([mx + 0.1, my - 0.12 - drop, 0.5], [mx + 0.95, my - 0.55 - drop, 0.8], 0.11, 0.13, 0x4a3024).rod([mx + 0.95, my - 0.6 - drop, 0.8], [mx + 1.0, my - 0.1 - drop, 0.82], 0.2, 0.25, 0x6a4028);
  }
  return m;
};

/** A sou'wester: short in front, long behind, to keep the rain out of the collar. */
const oldsaltHat: Piece = (g) => {
  const m = new Model(g);
  const at = under('oldsalt', SKULLS.oldsalt.domeAt!);
  clay(m, CELL.cloth, 0.06, 1.4);
  m.ball([1.92, 1.72, 1.86], OILSKIN, { at: [at[0], at[1] + 0.1, at[2]] });
  m.carve(() => m.box([4, 2, 4], 0, OILSKIN, { at: [at[0], at[1] - 1.75, at[2]], turn: [0, 0, 12] }));
  m.ball([2.9, 0.3, 2.6], OILSKIN, { at: [at[0] - 0.75, at[1] + 0.3, 0], turn: [0, 0, 15], k: 0.25 });
  if (close(g)) m.cut(() => {
    for (const a of [0.5, 1.6, 2.7, 3.8, 4.9, 5.9]) m.rod([at[0], at[1] + 1.85, 0], [at[0] + Math.cos(a) * 1.95, at[1] + 0.55, Math.sin(a) * 1.9], 0.05, 0.05, shade(OILSKIN, 0.6), 0.03);
  });
  if (close(g)) {
    trim(m);
    m.ball([0.26, 0.15, 0.26], shade(OILSKIN, 0.8), { at: [at[0], at[1] + 1.84, 0] });
  }
  return m;
};

/** A pea jacket buttoned over a back bent by sixty years of decks, a rope for a belt, and a patch where the hump rubs. */
const oldsaltTorso: Piece = (g) => {
  const b = BUILDS.oldsalt;
  const m = new Model(g);
  const coat = b.sleeve;
  clay(m, CELL.cloth, 0.06, 1.6);
  m.ball([1.2, 1.0, 1.42], b.trouser, { at: [0, -0.1, 0] });
  m.taper([1.22, 1.35, 1.45], 0.75, [0.95, 1.08], coat, { at: [0.1, 1.5, 0], k: 0.25 }).ball([1.36, 1.1, 1.5], coat, { at: [0.3, 0.95, 0], k: 0.5 });
  m.ball([0.95, 0.95, 1.25], coat, { at: [-0.72, 2.15, 0], k: 0.5 });
  m.taper([1.42, 0.55, 1.62], 0.4, [0.94, 0.94], coat, { at: [0.08, 0.05, 0], k: 0.3 });
  for (const s of [-1, 1]) m.ball(0.74, coat, { at: [0.2, 2.42, s * 1.5], k: 0.35 });
  m.loop(0.8, 0.98, 0.8, 0.34, shade(coat, 0.75), { at: [0, 2.9, 0], turn: [0, 0, -8] });
  patch(m, g, [-1.3, 1.15, 0.45], 0.5, 0x86a6bd, [-1, 0, 0]);
  if (close(g)) m.cut(() => m.rod([1.55, 2.6, 0.12], [1.72, 0.2, 0.12], 0.05, 0.05, shade(coat, 0.55), 0.03));
  clay(m, 0.16, 0.03, 0.8);
  m.loop(1.52, 1.62, 1.45, 0.17, ROPE, { at: [0.2, 0.92, 0], turn: [0, 0, -8] });
  m.ball(0.26, ROPE, { at: [1.6, 0.7, 0.7] }).rod([1.6, 0.7, 0.7], [1.75, -0.25, 0.95], 0.15, 0.13, ROPE).rod([1.6, 0.7, 0.7], [1.55, -0.05, 0.5], 0.15, 0.13, ROPE);
  if (close(g)) {
    trim(m);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.ball([0.12, 0.18, 0.18], GOLD, { at: [1.62 - i * 0.1 - (i === 0 ? 0.0 : 0), 1.3 + i * 0.55, 0.12 + s * 0.5] });
  }
  return m;
};

const oldsaltArm: Piece = (g) => {
  const b = BUILDS.oldsalt;
  const m = new Model(g);
  clay(m, CELL.limb * 0.9, 0.04, 1.2);
  const long = sleeve(m, b, b.sleeve, { taper: [1.1, 1.02, 0.98] });
  m.loop(0.6, 0.6, 0.6, 0.17, shade(b.sleeve, 0.75), { at: [0, -long + 0.3, 0] });
  m.paint(() => m.ball(0.48, 0x7d9ab0, { at: [-0.5, -b.upper, 0], k: 1 }));
  return m;
};

/** The leg he kept, in a sea boot; and the one the shark kept, turned on a lathe. */
const oldsaltLeg = (g: number, pegged: boolean) => {
  const b = BUILDS.oldsalt;
  const m = new Model(g);
  const r = b.legThick;
  clay(m, CELL.limb * 0.9, 0.04, 1.2);
  if (!pegged) {
    leg(m, b, { trouser: b.trouser, boot: b.shoe, top: 0.2, cuff: 0.26 });
    return m;
  }
  const end = -(b.thigh + b.shin);
  m.ball(r * 1.08, b.trouser).rod([0, 0, 0], [0, -b.thigh, 0], r * 1.05, r, b.trouser, 0.2).ball(r * 1.02, b.trouser, { at: [0, -b.thigh, 0], k: 0.3 });
  m.rod([0, -b.thigh - 0.05, 0], [0, -b.thigh - 0.5, 0], r * 1.12, r * 0.8, LEATHER);
  clay(m, 0.13, 0.02, 0.8);
  m.rod([0, -b.thigh - 0.45, 0], [0, end + 0.16, 0], r * 0.55, r * 0.3, WOOD);
  m.ball([r * 0.62, 0.12, r * 0.62], WOOD, { at: [0, -b.thigh - 0.8, 0] });
  m.rod([0, end + 0.3, 0], [0, end + 0.06, 0], r * 0.36, r * 0.36, IRON);
  return m;
};

/** The long of the beard, with a knot in it so that it stays out of the soup. */
const beardLong: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.hair, 0.07, 0.8);
  m.ball([0.6, 0.5, 0.9], WHITE_HAIR, { at: [0, -0.1, 0] });
  m.rod([0, -0.2, 0], [0.12, -1.35, 0], 0.62, 0.36, WHITE_HAIR, 0.2).rod([0.12, -1.6, 0], [0.3, -2.35, 0.08], 0.36, 0.14, WHITE_HAIR, 0.15);
  if (close(g)) m.cut(() => {
    for (const z of [-0.3, 0, 0.3]) m.rod([0.55, -0.3, z], [0.5, -1.25, z * 0.6], 0.05, 0.05, 0xb5ae9c, 0.03);
  });
  clay(m, 0.13, 0.02, 0.8);
  m.loop(0.36, 0.36, 0.36, 0.13, BANDANA, { at: [0.12, -1.48, 0], turn: [0, 0, -8] });
  return m;
};

/* ------------------------------------------------------------------ the cook */

const APRON = 0xc9bd9c;
const LINEN = 0xfbf6e8;

/** A face like a full moon: cheeks, chins, a moustache waxed with lard and the smile of a man who has tasted the sauce. */
const cookHead: Head = (g, mouth) => {
  const b = BUILDS.cook;
  const m = new Model(g);
  const [mx, my] = b.mouth;
  const drop = skull(m, g, b, mouth, SKULLS.cook);
  m.ball([0.95, 0.5, 1.4], b.skin, { at: [0.72, 0.08 - drop, 0], k: 0.3 });
  for (const y of [0.3, 0.82]) m.ball([0.55, 0.3, 1.25], b.skin, { at: [-1.12, y, 0], k: 0.1 });
  m.ball(0.38, 0xe88f7c, { at: [2.02, 1.52, 0], k: 0.15 });
  m.stain(() => {
    for (const s of [-1, 1]) m.ball(0.55, 0xe07f6a, { at: [1.35, 1.25 - drop * 0.3, s * 1.15], k: 0.6 });
  });
  lips(m, b, mouth, { smile: 40, lip: 0.6, drop: 0.32 });
  clay(m, CELL.curl, 0.03, 0.8);
  for (const s of [-1, 1]) m.bow(0.55, 0.2, 0.11, 150, b.brow, { at: [mx + 0.1, my + 0.32, s * 0.55], along: [-0.2, 0, s], up: [0, -1, 0], k: 0.05 });
  // What hair he has left, in a roll round the back.
  m.bow(2.75, 0.34, 0.3, 178, b.brow, { at: [-1.76, 2.0, 0], along: [0, 0, 1], up: [1, 0, 0] }).bow(2.6, 0.3, 0.26, 172, b.brow, { at: [-1.74, 1.52, 0], along: [0, 0.03, 1], up: [1, 0, 0], k: 0.12 });
  return m;
};

/** A cook's hat that has risen like a loaf and fallen over to one side. */
const cookHat: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.cloth, 0.07, 1.3);
  m.group([0, 0, 0], [-8, 0, -6], () => {
    m.rod([0, -0.45, 0], [0, 0.85, 0], 1.6, 1.52, LINEN);
    m.ball([1.9, 0.95, 1.9], LINEN, { at: [-0.1, 1.55, 0.25], k: 0.3 });
    for (let i = 0; i < 5; i++) m.ball([0.85, 0.75, 0.85], LINEN, { at: [-0.1 + Math.cos(i * 1.257) * 1.35, 1.5 + (i % 2) * 0.2, 0.25 + Math.sin(i * 1.257) * 1.35], k: 0.3 });
    m.ball([1.0, 0.7, 1.0], LINEN, { at: [-0.35, 2.2, 0.7], k: 0.4 });
    if (close(g)) m.cut(() => {
      for (let i = 0; i < 10; i++) m.rod([Math.cos(i * 0.628) * 1.6, -0.3, Math.sin(i * 0.628) * 1.6], [Math.cos(i * 0.628) * 1.55, 0.8, Math.sin(i * 0.628) * 1.55], 0.055, 0.055, 0xcfc6ac, 0.03);
    });
  });
  return m;
};

/** A belly that enters the galley a moment before he does, under an apron that tells what was for dinner all week; the bow of it behind, and the ladle stuck through the bow. */
const cookTorso: Piece = (g) => {
  const b = BUILDS.cook;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.06, 2.2);
  m.ball([1.95, 1.45, 2.25], b.trouser, { at: [0, 0, 0] });
  m.ball([2.45, 2.25, 2.7], b.sleeve, { at: [0.3, 1.75, 0], k: 0.2 }).taper([1.6, 1.2, 2.4], 0.9, [0.9, 1.05], b.sleeve, { at: [-0.05, 3.25, 0], k: 0.5 });
  for (const s of [-1, 1]) m.ball(1.02, b.sleeve, { at: [0, 3.3, s * 2.62], k: 0.3 });
  m.loop(0.95, 1.1, 0.9, 0.28, b.sleeve, { at: [0, 4.2, 0] });
  m.stain(() => m.ball([0.6, 1.1, 1.3], 0xd6cba8, { at: [-2.1, 2.6, 0], k: 0.55 }));
  // The apron lies over the belly, a lump of its own.
  clay(m, CELL.cloth, 0.04, 1.6);
  m.ball([2.6, 2.28, 2.35], APRON, { at: [0.3, 1.6, 0] }).box([0.3, 0.75, 1.15], 0.25, APRON, { at: [1.7, 3.6, 0], turn: [0, 0, 14] });
  m.carve(() => m.box([2, 4, 4], 0, APRON, { at: [-1.1, 1.5, 0] }).box([4, 2, 4], 0, APRON, { at: [0.3, 5.35, 0] }));
  m.paint(() => {
    m.ball([0.5, 0.42, 0.55], 0x9a6a36, { at: [2.7, 1.3, 0.8], k: 1 }).ball(0.3, 0xb8402a, { at: [2.75, 2.3, -0.7], k: 1 }).ball([0.3, 0.5, 0.3], 0x7a8a3e, { at: [2.5, 0.6, -1.0], k: 1 }).ball(0.2, 0x9a6a36, { at: [2.55, 2.9, 0.5], k: 1 });
  });
  clay(m, 0.17, 0.03, 1);
  // Its strings, the bow they are tied in, and the ladle. (The lighter copy keeps the knot and the ladle: thread would tear in its mesh.)
  if (close(g)) {
    m.loop(2.62, 2.78, 2.5, 0.16, APRON, { at: [0.3, 2.25, 0], turn: [0, 0, -3] });
    for (const s of [-1, 1]) m.rod([1.6, 4.2, s * 1.0], [0.2, 4.45, s * 1.0], 0.15, 0.15, APRON).rod([0.2, 4.45, s * 1.0], [-0.9, 4.2, s * 0.6], 0.15, 0.15, APRON);
    for (const s of [-1, 1]) m.bow(0.7, 0.17, 0.17, 300, APRON, { at: [-2.5, 2.3, s * 0.52], along: [0, 0.25, s], up: [-1, 0, 0] }).rod([-2.42, 2.3, s * 0.1], [-2.62, 0.95, s * 0.5], 0.16, 0.13, APRON);
  }
  m.ball(close(g) ? 0.25 : 0.4, APRON, { at: [-2.42, 2.35, 0] });
  m.rod([-2.6, 1.7, -0.25], [-3.0, 4.6, -1.1], 0.17, 0.2, STEEL).ball([0.62, 0.5, 0.62], STEEL, { at: [-3.1, 5.0, -1.2] });
  m.carve(() => m.ball([0.45, 0.36, 0.45], shade(STEEL, 0.6), { at: [-3.42, 5.12, -1.2] }));
  return m;
};

/** Sleeves rolled to the elbow, and forearms that have kneaded a good deal of dough. */
const cookArm: Piece = (g) => {
  const b = BUILDS.cook;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.3);
  const long = sleeve(m, b, b.sleeve, { taper: [1.08, 1.02, 0.96], short: b.fore * 0.72 });
  m.loop(0.86, 0.86, 0.86, 0.24, b.sleeve, { at: [0, -long + b.fore * 0.72, 0] });
  return m;
};

const cookLeg: Piece = (g) => {
  const b = BUILDS.cook;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.3);
  leg(m, b, { trouser: b.trouser, boot: WOOD, sole: shade(WOOD, 0.7), top: 0.95, foot: [1.12, 1.12, 1.15], taper: [1.08, 0.98, 0.86] });
  stripes(m, shade(b.trouser, 0.72), [-0.5, -1.2, -1.9, -2.6], 0.09);
  return m;
};

/* ------------------------------------------------------------------ the gunner */

const SOOT = 0x3a3030;
const SINGLET = 0xb9b3a2;
const HIDE = 0x6a4028;

/** A jaw like an anvil, a moustache down to the chin, a ring in one ear and powder burnt into the rest. */
const gunnerHead: Head = (g, mouth) => {
  const b = BUILDS.gunner;
  const m = new Model(g);
  const [mx, my, mw] = b.mouth;
  const drop = skull(m, g, b, mouth, SKULLS.gunner);
  m.rod([1.45, 2.3, 0], [1.9, 1.7, 0], 0.3, 0.42, b.skin, 0.25).ball([0.52, 0.46, 0.66], shade(b.skin, 0.95), { at: [1.98, 1.5, 0], k: 0.2 });
  m.stain(() => {
    m.ball([1.4, 0.95, 1.8], shade(b.skin, 0.72), { at: [0.8, 0.4 - drop, 0], k: 0.4 });
    m.ball([0.7, 0.6, 0.7], SOOT, { at: [1.3, 1.35, 1.15], k: 0.6 }).ball([0.6, 0.45, 0.8], SOOT, { at: [1.4, 3.05, -0.5], k: 0.5 });
  });
  lips(m, b, mouth, { smile: -12, lip: 0.6, drop: 0.3, gaps: [0.5] });
  // Cropped hair, and the moustache.
  clay(m, CELL.hair, 0.05, 0.8);
  m.ball([1.45, 1.3, 1.66], b.brow, { at: [-0.42, 1.75, 0] });
  for (const s of [-1, 1]) m.rod([0.35, 2.1, s * 1.6], [0.6, 1.25, s * 1.5], 0.3, 0.2, b.brow, 0.15);
  clay(m, CELL.curl, 0.03, 0.8);
  m.rod([mx + 0.12, my + 0.3, -mw * 0.75], [mx + 0.12, my + 0.3, mw * 0.75], 0.25, 0.25, b.brow, 0.1);
  for (const s of [-1, 1]) m.rod([mx + 0.06, my + 0.3, s * mw * 0.8], [mx - 0.2, my - 0.85 - drop, s * (mw + 0.08)], 0.25, 0.17, b.brow, 0.12);
  if (close(g)) {
    trim(m, 0.1);
    m.loop(0.2, 0.2, 0.2, 0.08, GOLD, { at: [-0.15, 1.3, -1.82], along: [1, 0, 0], up: [0, 0, 1] });
  }
  return m;
};

/** A leather cap with its flaps up, and the goggles he made himself pushed onto the forehead. */
const gunnerHat: Piece = (g) => {
  const m = new Model(g);
  const at = under('gunner', SKULLS.gunner.domeAt!);
  clay(m, CELL.cloth, 0.05, 1.3);
  cap(m, SKULLS.gunner.dome!, at, HIDE, { edge: 0.28, slant: 7, roll: 0.2 });
  for (const s of [-1, 1]) m.ball([0.6, 0.72, 0.24], HIDE, { at: [at[0] - 0.25, at[1] + 0.05, s * 1.86], turn: [s * 12, 0, 0], k: 0.15 });
  if (close(g)) m.cut(() => m.rod([at[0] + 1.6, at[1] + 0.9, 0], [at[0] - 1.6, at[1] + 0.7, 0], 0.05, 0.05, shade(HIDE, 0.55), 0.03).rod([at[0], at[1] + 1.9, 0], [at[0] + 1.6, at[1] + 0.9, 0], 0.05, 0.05, shade(HIDE, 0.55), 0.03));
  clay(m, 0.13, 0.02, 0.8);
  m.loop(1.9, 1.88, 1.8, 0.13, INK, { at: [at[0], at[1] + 0.72, at[2]], turn: [0, 0, 12] });
  for (const s of [-1, 1]) {
    m.loop(0.4, 0.4, 0.4, 0.14, GOLD, { at: [at[0] + 1.62, at[1] + 1.02, s * 0.6], along: [0.2, 1, 0], up: [1, -0.25, s * 0.2] });
    m.ball([0.14, 0.34, 0.34], 0x4f7f8c, { at: [at[0] + 1.6, at[1] + 1.02, s * 0.6], turn: [0, s * -12, 14] });
  }
  return m;
};

/** Square as a powder chest: a singlet, a leather apron against the sparks, and a belt of cartridges from shoulder to hip. */
const gunnerTorso: Piece = (g) => {
  const b = BUILDS.gunner;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.06, 1.8);
  m.ball([1.55, 1.25, 1.95], b.trouser, { at: [0, 0, 0] });
  m.taper([1.5, 1.85, 2.15], 0.8, [1, 1.08], SINGLET, { at: [0.1, 2.15, 0], k: 0.25 }).ball([1.6, 1.2, 2.0], SINGLET, { at: [0.3, 1.2, 0], k: 0.5 });
  m.stain(() => m.ball([0.8, 1.0, 1.2], shade(SINGLET, 0.7), { at: [-1.4, 2.6, 0.4], k: 0.5 }).ball(0.6, SOOT, { at: [-1.3, 1.3, -1.0], k: 0.5 }));
  clay(m, CELL.cloth, 0.05, 1.6);
  for (const s of [-1, 1]) m.ball([1.08, 1.02, 1.1], b.skin, { at: [0, 3.48, s * 2.42] });
  m.ball([1.0, 0.7, 1.3], b.skin, { at: [0, 3.85, 0], k: 0.4 });
  // The apron: thick hide, hung from the neck and tied behind.
  clay(m, 0.2, 0.04, 1.4);
  m.box([0.3, 1.7, 1.45], 0.27, HIDE, { at: [1.72, 1.35, 0], turn: [0, 0, 4] }).box([0.26, 0.6, 0.95], 0.24, HIDE, { at: [1.55, 3.2, 0], turn: [0, 0, 12] });
  for (const s of [-1, 1]) m.rod([1.4, 3.7, s * 0.85], [-0.3, 4.05, s * 0.7], 0.14, 0.14, HIDE);
  m.loop(1.72, 2.12, 1.6, 0.15, HIDE, { at: [0.15, 1.65, 0] });
  m.ball(0.24, HIDE, { at: [-1.5, 1.65, 0] }).rod([-1.5, 1.65, 0.1], [-1.75, 0.7, 0.4], 0.13, 0.11, HIDE).rod([-1.5, 1.65, -0.1], [-1.7, 0.85, -0.45], 0.13, 0.11, HIDE);
  // The cartridge belt, from the left shoulder to the right hip, and the horn behind.
  m.loop(1.82, 2.55, 1.7, 0.22, 0x2f2a2e, { at: [0.15, 2.2, 0.15], along: [1, 0, 0], up: [0, 0.76, 0.65] });
  m.bow(0.85, 0.36, 0.14, 70, 0xe9dfc6, { at: [-1.75, 0.55, 1.2], along: [0.1, -0.5, 1], up: [-0.4, 1, 0.3] });
  if (close(g)) {
    trim(m);
    for (const [x, y, z] of [[1.98, 3.0, -0.75], [2.12, 2.2, 0.1], [1.95, 1.4, 0.95], [-1.62, 3.1, -0.6], [-1.7, 2.3, 0.2]] as const) m.box([0.22, 0.3, 0.3], 0.12, LEATHER, { at: [x, y, z], turn: [40, 0, 0] });
    m.box([0.16, 0.34, 0.4], 0.1, STEEL, { at: [1.6, 0.25, 0] });
    m.rod([-1.9, 0.32, 1.72], [-1.95, 0.22, 1.9], 0.17, 0.17, GOLD);
  }
  return m;
};

/** Arms bare to the shoulder, black to the elbow, with a hide bracer for the hot breech. */
const gunnerArm: Piece = (g) => {
  const b = BUILDS.gunner;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.3);
  const long = sleeve(m, b, b.skin, { taper: [1.05, 0.95, 1.0] });
  m.ball([0.7, 0.9, 0.75], b.skin, { at: [0.3, -b.upper * 0.5, 0], k: 0.4 });
  m.stain(() => m.ball([1.3, 0.9, 1.3], SOOT, { at: [0, -long + 0.2, 0], k: 0.6 }).ball(0.6, SOOT, { at: [-0.6, -b.upper * 0.6, 0.5], k: 0.45 }));
  clay(m, 0.17, 0.02, 1);
  m.rod([0, -long + 1.25, 0], [0, -long + 0.3, 0], 1.02, 0.98, HIDE);
  if (close(g)) m.cut(() => {
    for (let i = 0; i < 4; i++) m.rod([0.3, -long + 1.1 - i * 0.22, 1.0], [-0.3, -long + 0.98 - i * 0.22, 1.0], 0.05, 0.05, shade(HIDE, 0.5), 0.03);
  });
  return m;
};

const gunnerLeg: Piece = (g) => {
  const b = BUILDS.gunner;
  const m = new Model(g);
  clay(m, CELL.limb, 0.05, 1.3);
  const { ground } = leg(m, b, { trouser: b.trouser, boot: b.shoe, top: 0.42, cuff: 0.12, foot: [1.05, 1.1, 1.1] });
  // Toecaps of iron: a ball weighs more than a toe.
  clay(m, 0.15, 0.02, 1);
  m.ball([0.6 * b.boot, 0.5 * b.boot, 0.78 * b.boot], 0x5d616d, { at: [1.1 * b.boot, ground + 0.56 * b.boot, 0] });
  return m;
};

/* ------------------------------------------------------------------ the kid */

const GINGER = 0xc8561f;
const PAPER = 0xf1ead6;

/** All head: freckles, ears, a gap where a tooth was last week, and hair no hat has ever held down. */
const kidHead: Head = (g, mouth) => {
  const b = BUILDS.kid;
  const m = new Model(g);
  skull(m, g, b, mouth, SKULLS.kid);
  m.ball([0.32, 0.28, 0.34], 0xeea07a, { at: [2.0, 1.56, 0], k: 0.15 });
  if (close(g)) m.paint(() => {
    for (const s of [-1, 1]) for (const [dx, dy, dz] of [[0, 0, 0], [-0.1, 0.22, 0.25], [-0.25, -0.1, 0.42], [0.1, 0.05, -0.3]] as const) m.ball(0.11, 0xcf8552, { at: [1.52 + dx, 1.45 + dy, s * (0.95 + dz)], k: 1 });
  });
  m.stain(() => {
    for (const s of [-1, 1]) m.ball(0.42, 0xf2a288, { at: [1.3, 1.25, s * 1.3], k: 0.35 });
  });
  lips(m, b, mouth, { smile: 38, drop: 0.3, gaps: [0.12] });
  // Hair like a fire that somebody tried to put out with a hat.
  clay(m, CELL.hair, 0.07, 0.7);
  cap(m, SKULLS.kid.dome!, SKULLS.kid.domeAt!, GINGER, { grow: 0.2, edge: 0.5, slant: 16, roll: 0 });
  const tufts: [number, number, number][] = [[0.3, 0.5, 1.0], [-0.5, 0.42, 0.9], [1.3, 0.3, 0.85], [-1.4, 0.25, 0.85], [2.2, 0.1, 1.0], [-2.3, 0.12, 0.95], [3.0, 0.0, 1.1], [-3.0, 0.3, 0.9], [0.0, 0.2, 0.9]];
  for (const [a, h, long] of tufts) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 1.9 * Math.cos(h);
    m.rod([c * r * 0.8, 2.6 + h * 1.4, s * r * 0.8], [c * (r + long * 0.55), 2.45 + h * 1.6 - long * 0.25, s * (r + long * 0.55)], 0.42, 0.14, GINGER, 0.12);
  }
  return m;
};

/** A hat folded out of the page of an old chart, worn as the captain wears his. */
const kidHat: Piece = (g) => {
  const m = new Model(g);
  clay(m, 0.2, 0.03, 1.2);
  m.group([0, 0.55, 0], [6, 0, -10], () => {
    m.taper([0.62, 0.95, 2.1], 0.2, [0.4, 0.06], PAPER, { at: [0, 0.75, 0] });
    for (const f of [-1, 1]) m.box([close(g) ? 0.2 : 0.3, 0.3, 2.15], 0.18, PAPER, { at: [f * 0.66, 0.05, 0], turn: [0, 0, f * -12] });
    if (close(g)) m.cut(() => {
      for (const [y, w] of [[0.6, 1.3], [0.85, 1.0], [1.1, 0.7]] as const) for (const f of [-1, 1]) m.rod([f * 0.55, y, -w], [f * 0.55, y, w * 0.6], 0.04, 0.04, 0x8f8a7c, 0.03);
    });
  });
  return m;
};

/** A sailor's shirt handed down from somebody three sizes bigger, held in with a rope; the catapult in the back of it is his own. */
const kidTorso: Piece = (g) => {
  const b = BUILDS.kid;
  const m = new Model(g);
  clay(m, CELL.cloth * 0.85, 0.05, 1.4);
  m.ball([0.98, 0.85, 1.08], b.trouser, { at: [0, -0.2, 0] });
  clay(m, 0.17, 0.05, 1.4);
  m.taper([1.0, 1.35, 1.25], 0.55, [0.8, 0.86], b.sleeve, { at: [0, 1.1, 0] });
  for (const s of [-1, 1]) m.ball(0.62, b.sleeve, { at: [0, 2.08, s * 1.22], k: 0.3 });
  m.loop(1.08, 1.3, 1.0, 0.16, b.sleeve, { at: [0, -0.18, 0] });
  stripes(m, BANDANA, [0.2, 0.95, 1.7, 2.4], 0.2);
  m.ball([0.75, 0.3, 0.9], NAVY, { at: [-0.1, 2.5, 0], k: 0.05 }).box([0.2, 0.5, 0.75], 0.18, NAVY, { at: [-0.88, 2.05, 0], turn: [0, 0, -10] });
  clay(m, 0.15, 0.03, 0.8);
  m.loop(1.02, 1.24, 0.98, 0.14, ROPE, { at: [0, 0.62, 0], turn: [0, 0, 5] });
  m.ball(0.22, ROPE, { at: [1.02, 0.55, -0.4] }).rod([1.02, 0.55, -0.4], [1.2, -0.25, -0.6], 0.12, 0.1, ROPE);
  // The catapult.
  m.rod([-1.02, 0.3, 0.3], [-1.2, 1.15, 0.4], 0.14, 0.14, WOOD);
  for (const s of [-1, 1]) m.rod([-1.2, 1.15, 0.4], [-1.3, 1.7, 0.4 + s * 0.36], 0.13, 0.11, WOOD);
  return m;
};

/** A sleeve that comes down over the knuckles. */
const kidArm: Piece = (g) => {
  const b = BUILDS.kid;
  const m = new Model(g);
  clay(m, CELL.limb * 0.8, 0.03, 1.2);
  const long = sleeve(m, b, b.sleeve, { taper: [1.1, 1.1, 1.35] });
  m.loop(0.66, 0.66, 0.66, 0.14, b.sleeve, { at: [0, -long - 0.05, 0] });
  stripes(m, BANDANA, [-0.4, -1.1, -1.8, -2.45], 0.17);
  return m;
};

/** Short breeches, scabbed knees, and boots he will grow into. */
const kidLeg: Piece = (g) => {
  const b = BUILDS.kid;
  const m = new Model(g);
  clay(m, CELL.limb * 0.8, 0.03, 1.2);
  const { ankle } = leg(m, b, { trouser: b.trouser, boot: b.shoe, shaft: b.skin, top: 0.08, foot: [1.3, 1.2, 1.25], taper: [1.15, 1.0, 0.85] });
  m.rod([0, ankle + 0.75, 0], [0, ankle + 0.18, 0], b.legThick * 1.5, b.legThick * 1.15, b.shoe);
  m.paint(() => m.ball(0.2, 0xb8503a, { at: [b.legThick * 0.95, -b.thigh - 0.1, 0.1], k: 1 }));
  return m;
};

/** A pigtail that sticks out, tied with whatever was to hand. */
const pigtail: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.curl, 0.04, 0.7);
  for (let i = 0; i < 4; i++) m.ball([0.36 - i * 0.04, 0.3 - i * 0.03, 0.36 - i * 0.04], GINGER, { at: [-0.12 - i * 0.36, -0.1 - i * 0.3, i % 2 ? 0.06 : -0.06], k: 0.06 });
  m.rod([-1.42, -1.2, 0], [-1.75, -1.75, 0.08], 0.2, 0.09, GINGER, 0.1);
  m.loop(0.24, 0.24, 0.24, 0.12, NAVY, { at: [-1.38, -1.14, 0], along: [0.55, 0.83, 0], up: [-0.83, 0.55, 0] });
  for (const s of [-1, 1]) m.ball([0.13, 0.22, 0.32], NAVY, { at: [-1.38, -1.1, s * 0.4], turn: [s * 25, 0, 0] });
  return m;
};

/* ------------------------------------------------------------------ the skeleton */

const HOLLOW = 0x2a2228;
const FADED = 0x4a4552;
const SHROUD = 0x5d4a66;

/** A skull that has been dropped more than once. The lower jaw is a piece of its own and chatters. */
const skeletonHead: Head = (g) => {
  const b = BUILDS.skeleton;
  const m = new Model(g);
  const [ex, ey, ez] = b.eye;
  clay(m, CELL.face, 0.05, 1.3);
  for (let i = 0; i < 3; i++) m.ball([0.34, 0.24, 0.36], BONE, { at: [-0.12 + i * 0.05, i * 0.36, 0], k: 0.05 });
  m.ball([1.68, 1.6, 1.56], BONE, { at: [-0.05, 2.35, 0], k: 0.1 });
  m.taper([0.85, 0.55, 1.02], 0.4, [1.05, 1.15], BONE, { at: [0.75, 1.32, 0], k: 0.35 });
  for (const s of [-1, 1]) m.ball([0.5, 0.3, 0.42], BONE, { at: [0.95, 1.62, s * 1.12], k: 0.25 });
  m.bow(1.25, 0.26, 0.24, 50, BONE, { at: [1.38, 2.72, 0], along: [0, 0, 1], up: [-1, 0.2, 0], k: 0.3 });
  m.cut(() => {
    for (const s of [-1, 1]) m.ball([0.5, 0.54, 0.5], HOLLOW, { at: [ex + 0.02, ey, s * ez], k: 0.12 });
    m.ball([0.3, 0.3, 0.14], HOLLOW, { at: [1.62, 1.62, 0.12], turn: [20, 0, 0], k: 0.04 }).ball([0.3, 0.3, 0.14], HOLLOW, { at: [1.62, 1.62, -0.12], turn: [-20, 0, 0], k: 0.04 });
    // A bite out of the crown, and the crack that runs from it.
    m.ball([0.5, 0.42, 0.5], HOLLOW, { at: [0.6, 3.85, 1.0], k: 0.05 });
    if (close(g)) m.rod([0.9, 3.5, 0.8], [1.35, 3.15, 0.35], 0.05, 0.05, HOLLOW, 0.03).rod([1.35, 3.15, 0.35], [1.25, 2.95, 0.6], 0.045, 0.045, HOLLOW, 0.03);
  });
  trim(m);
  m.box([0.13, 0.17, 0.82], 0.1, TOOTH, { at: [1.46, 0.92, 0] });
  if (close(g)) m.cut(() => {
    for (let i = -3; i <= 3; i++) m.box([0.2, 0.2, 0.022], 0.01, 0xa89e80, { at: [1.55, 0.9, i * 0.23] });
  });
  return m;
};

/** The lower jaw of a skull: it hangs by its hinges, a little behind the teeth. */
const jaw: Piece = (g) => {
  const m = new Model(g);
  clay(m, 0.15, 0.03, 1);
  m.box([0.62, 0.2, 0.9], 0.19, BONE, { at: [0.72, -0.2, 0] }).ball([0.36, 0.26, 0.5], BONE, { at: [1.22, -0.3, 0], k: 0.2 });
  for (const s of [-1, 1]) m.rod([0.2, -0.15, s * 0.9], [-0.05, 0.62, s * 1.02], 0.2, 0.17, BONE, 0.12);
  m.carve(() => m.box([0.5, 0.3, 0.6], 0.2, BONE, { at: [0.5, 0, 0] }));
  trim(m);
  m.box([0.12, 0.15, 0.76], 0.09, TOOTH, { at: [1.24, 0.02, 0] });
  if (close(g)) m.cut(() => {
    for (let i = -3; i <= 3; i++) m.box([0.2, 0.18, 0.022], 0.01, 0xa89e80, { at: [1.32, 0.03, i * 0.215 + 0.1] });
  });
  return m;
};

/** What is left of somebody's best hat: a tall crown with a dent, a wide brim that hangs at the sides and is pinned up in front with a bone. Something has been eating it. */
const skeletonHat: Piece = (g) => {
  const m = new Model(g);
  const thin = close(g) ? 0.26 : 0.36;
  m.group([0, -0.05, 0], [-6, 0, -4], () => {
    clay(m, 0.22, 0.05, 1.6);
    m.ball([2.35, thin, 2.0], FADED, { at: [-0.35, 0.3, 0] });
    // The brim hangs down on both sides and over the neck.
    for (const s of [-1, 1]) m.ball([1.95, thin, 1.35], FADED, { at: [-0.2, 0.0, s * 1.95], turn: [s * 24, 0, 0], k: 0.35 });
    m.taper([1.5, 1.05, 1.42], 0.65, [0.74, 0.76], FADED, { at: [-0.05, 1.2, 0], k: 0.3 });
    m.carve(() => {
      m.ball([1.05, 0.5, 0.42], FADED, { at: [-0.05, 2.42, 0], k: 0.3 });
      // Bites, each as clean as a thumb.
      m.ball([0.55, 0.8, 0.5], FADED, { at: [-1.35, -0.6, 2.95], k: 0.08 }).ball([0.5, 0.8, 0.45], FADED, { at: [0.75, -0.6, -3.05], k: 0.08 }).ball([0.36, 0.5, 0.36], FADED, { at: [-1.2, 1.7, -0.85], k: 0.06 });
    });
    // The front of the brim, turned up against the crown.
    clay(m, 0.2, 0.04, 1.4);
    m.box([thin * 0.9, 0.85, 1.25], thin * 0.85, FADED, { at: [1.62, 1.0, 0], turn: [0, 0, 6], sag: [0.35, 0] });
    clay(m, 0.17, 0.03, 1);
    m.loop(1.45, 1.38, 1.3, 0.2, SHROUD, { at: [-0.05, 0.62, 0] });
    clay(m, 0.13, 0.02, 0.8);
    bone(m, [1.98, 0.75, -0.62], [1.92, 1.25, 0.62], 0.14, 1.9);
  });
  return m;
};

/** Ribs, a spine, the wings of the hips; and round them the sash he was buried in. */
const skeletonTorso: Piece = (g) => {
  const b = BUILDS.skeleton;
  const m = new Model(g);
  clay(m, 0.15, 0.04, 1);
  for (let i = 0; i < 9; i++) m.ball([0.3, 0.22, 0.34], BONE, { at: [-0.35 - Math.sin((i / 8) * Math.PI) * 0.2, 0.25 + i * 0.41, 0], k: 0.06 });
  for (const s of [-1, 1]) m.ball([0.42, 0.72, 0.8], BONE, { at: [-0.05, 0.25, s * 0.68], turn: [s * 24, 0, -12], k: 0.15 });
  m.ball([0.4, 0.36, 0.5], BONE, { at: [0.25, -0.15, 0], k: 0.2 });
  for (let i = 0; i < 5; i++) {
    const wide = 1.42 - (4 - i) * 0.12;
    m.loop(0.82 - (4 - i) * 0.05, wide, 0.72, 0.15, BONE, { at: [0.25, 1.55 + i * 0.42, 0], turn: [0, 0, -14] });
  }
  m.rod([1.12, 3.1, 0], [1.2, 1.75, 0], 0.26, 0.2, BONE, 0.08);
  for (const s of [-1, 1]) {
    m.rod([0.9, 3.2, s * 0.15], [0, 3.22, s * 1.85], 0.16, 0.15, BONE, 0.08).ball(0.34, BONE, { at: [0, b.shoulder[1], s * b.shoulder[2]], k: 0.1 });
    m.ball([0.2, 0.62, 0.52], BONE, { at: [-0.82, 2.65, s * 0.9], turn: [s * 14, 0, 8], k: 0.05 });
  }
  // The sash, rotten at the ends.
  clay(m, 0.18, 0.05, 0.9);
  m.loop(0.75, 1.15, 0.7, 0.24, SHROUD, { at: [-0.05, 0.42, 0], turn: [6, 0, -6] });
  m.ball(0.3, SHROUD, { at: [0.5, 0.4, -1.1] });
  m.rod([0.5, 0.3, -1.15], [0.75, -1.3, -1.3], 0.26, 0.15, SHROUD).rod([0.4, 0.3, -1.2], [0.1, -0.9, -1.5], 0.24, 0.13, SHROUD).rod([-0.75, 0.35, 0.3], [-1.0, -1.1, 0.45], 0.25, 0.12, shade(SHROUD, 0.8));
  return m;
};

/** An arm of bones: one above the elbow, two below. */
const skeletonArm: Piece = (g) => {
  const b = BUILDS.skeleton;
  const m = new Model(g);
  const r = b.armThick;
  clay(m, 0.13, 0.03, 0.9);
  bone(m, [0, 0, 0], [0, -b.upper, 0], r * 0.8);
  const wrist = -(b.upper + b.fore);
  for (const s of [-1, 1]) m.rod([s * 0.1, -b.upper - 0.1, s * r * 0.5], [s * 0.05, wrist + 0.1, s * r * 0.42], r * 0.5, r * 0.44, BONE, 0.06);
  m.ball([r * 1.05, r * 0.7, r * 1.25], BONE, { at: [0, wrist + 0.05, 0], k: 0.1 });
  return m;
};

/** A leg of bones, and a foot of a great many small ones. */
const skeletonLeg: Piece = (g) => {
  const b = BUILDS.skeleton;
  const m = new Model(g);
  const r = b.legThick;
  const [knee, ankle] = [-b.thigh, -(b.thigh + b.shin)];
  const ground = ankle - ANKLE * b.boot;
  clay(m, 0.13, 0.03, 0.9);
  bone(m, [0, 0, 0], [0, knee, 0], r * 0.85);
  m.ball(r * 0.9, BONE, { at: [r * 0.9, knee, 0], k: 0.08 });
  m.rod([0.05, knee - 0.1, 0], [0, ankle + 0.05, 0], r * 0.7, r * 0.6, BONE, 0.06).rod([-0.05, knee - 0.25, r * 0.75], [0, ankle + 0.1, r * 0.6], r * 0.4, r * 0.36, BONE, 0.06);
  m.ball(r * 1.05, BONE, { at: [0, ankle, 0], k: 0.1 }).ball([r * 1.1, r * 0.9, r * 1.0], BONE, { at: [-0.25, ground + r * 0.85, 0], k: 0.15 });
  for (const z of [-1, 0, 1]) m.rod([0.1, ground + r * 0.9, z * r * 0.5], [1.1 * b.boot + (z === 0 ? 0.1 : 0), ground + r * 0.62, z * r * 1.15], r * 0.6, r * 0.52, BONE, 0.08);
  return m;
};

/* ------------------------------------------------------------------ what marks a boarder, and the bird */

/** A black rag over the nose, knotted behind, its ends hanging down the back: whoever wears it is not of our crew. */
const rag = (kind: Exclude<PirateKind, 'skeleton'>): Piece => (g) => {
  const b = BUILDS[kind];
  const m = new Model(g);
  const { dome = [1.8, 1.85, 1.75], domeAt = [0.05, 2.15, 0] } = SKULLS[kind];
  const [mx, my, mw] = b.mouth;
  const ey = b.eye[1];
  const y = (my + ey) / 2 + 0.05;
  const BLACK = 0x26232b;
  clay(m, CELL.cloth, 0.05, 1);
  m.ball([0.85, (ey - my) * 0.62 + 0.4, mw + 0.72], BLACK, { at: [mx - 0.5, my + 0.08, 0] });
  m.ball([0.5, 0.45, 0.45], BLACK, { at: [mx + 0.32, y - 0.15, 0], k: 0.3 });
  m.loop(dome[0] + 0.1, dome[2] + 0.1, Math.min(dome[0], dome[2]), 0.27, BLACK, { at: [domeAt[0], y, 0], turn: [0, 0, 7] });
  const back = domeAt[0] - dome[0] - 0.2;
  m.ball([0.42, 0.44, 0.5], BLACK, { at: [back, y + 0.25, 0.1] });
  m.rod([back, y + 0.2, 0.3], [back - 0.55, y - 1.9, 0.95], 0.34, 0.2, BLACK).rod([back, y + 0.2, -0.05], [back - 0.8, y - 1.45, -0.5], 0.32, 0.19, BLACK);
  return m;
};

/** The captain's parrot: it has an opinion of everybody. */
const parrot: Piece = (g) => {
  const m = new Model(g);
  const [GREEN, RED, BLUE, YELLOW] = [0x3f9a4a, 0xd9442e, 0x2f6fb0, 0xf2c23a];
  clay(m, 0.14, 0.04, 0.6);
  m.ball([0.58, 0.8, 0.55], GREEN, { at: [-0.05, 0.95, 0], turn: [0, 0, -12] }).ball(0.5, GREEN, { at: [0.2, 1.8, 0], k: 0.15 });
  m.ball([0.4, 0.3, 0.42], YELLOW, { at: [0.3, 1.72, 0], k: 0.02 });
  for (const s of [-1, 1]) m.ball([0.45, 0.72, 0.2], BLUE, { at: [-0.2, 0.92, s * 0.5], turn: [s * 10, 0, -22] });
  for (const [z, colour, long] of [[-0.18, RED, 1.2], [0, BLUE, 1.45], [0.18, RED, 1.15]] as const) m.rod([-0.4, 0.5, z], [-0.4 - long * 0.62, 0.5 - long * 0.8, z * 1.6], 0.2, 0.12, colour);
  for (const [z, lean] of [[-0.12, -0.2], [0.05, 0.1], [0.2, 0.3]] as const) m.rod([0.05, 2.2, z], [-0.3 + lean, 2.75, z * 1.5], 0.14, 0.09, RED);
  clay(m, 0.1, 0.02, 0.6);
  m.bow(0.34, 0.24, 0.1, 110, 0x2a2428, { at: [0.78, 1.72, 0], along: [0.8, -0.6, 0], up: [-0.6, -0.8, 0] });
  for (const s of [-1, 1]) m.ball([0.1, 0.17, 0.17], CREAM, { at: [0.5, 1.95, s * 0.36] }).ball(0.09, INK, { at: [0.57, 1.96, s * 0.4] }).rod([0.05, 0.2, s * 0.22], [0.3, 0.02, s * 0.26], 0.11, 0.09, 0xe08a3a);
  return m;
};

export const HEADS: Record<PirateKind, Head> = { captain: captainHead, brute: bruteHead, beanpole: beanpoleHead, oldsalt: oldsaltHead, cook: cookHead, gunner: gunnerHead, kid: kidHead, skeleton: skeletonHead };
export const TORSOS: Record<PirateKind, Piece> = { captain: captainTorso, brute: bruteTorso, beanpole: beanpoleTorso, oldsalt: oldsaltTorso, cook: cookTorso, gunner: gunnerTorso, kid: kidTorso, skeleton: skeletonTorso };
export const HATS: Record<PirateKind, Piece> = { captain: captainHat, brute: bruteHat, beanpole: beanpoleHat, oldsalt: oldsaltHat, cook: cookHat, gunner: gunnerHat, kid: kidHat, skeleton: skeletonHat };
export const ARMS: Record<PirateKind, Piece> = { captain: (g) => captainArm(g, false), brute: bruteArm, beanpole: beanpoleArm, oldsalt: oldsaltArm, cook: cookArm, gunner: gunnerArm, kid: kidArm, skeleton: skeletonArm };
export const LEGS: Record<PirateKind, Piece> = { captain: captainLeg, brute: bruteLeg, beanpole: beanpoleLeg, oldsalt: (g) => oldsaltLeg(g, false), cook: cookLeg, gunner: gunnerLeg, kid: kidLeg, skeleton: skeletonLeg };
/** Arms and legs that are not the same as the other one, what swings behind, what a boarder wears, and what goes with a puppet. */
export const ODD = {
  armL_captain: (g: number) => captainArm(g, true),
  legR_oldsalt: (g: number) => oldsaltLeg(g, true),
  coatTail,
  scarf,
  beardLong,
  pigtail,
  rag_brute: rag('brute'),
  rag_gunner: rag('gunner'),
  rag_beanpole: rag('beanpole'),
  rag_oldsalt: rag('oldsalt'),
  parrot,
  jaw,
} satisfies Record<TailName | string, Piece>;
