import { Model } from '../../../clay/shape';
import type { PirateKind } from '../../simulation/crew/types';

/**
 * The cast. Every pirate is a puppet of loose pieces, as on an animator's table: a body, a head, a
 * hat, eyes that are separate balls, mouths that are swapped between takes, and limbs rolled from
 * the same coil of clay. One pirate is about ten units tall; pieces are modelled around the joint
 * they hang from, x to the front, y up, z to the puppet's right.
 */

const INK = 0x1d1a20;
const WOOD = 0x9a6236;
const GOLD = 0xf2b632;
const IRON = 0x3b3e49;
const TOOTH = 0xfff6dc;
const BONE = 0xece4cc;

/** Length of the coil `limb` is rolled to, and its thickness: both are stretched to fit. */
export const LIMB = { length: 2, thick: 0.62 };

/** How a puppet is put together: where its joints are and how it carries itself. Lengths in units. */
export interface Build {
  /** Hip joints above the ground when standing, and half the distance between them. */
  hip: number;
  hipWide: number;
  thigh: number;
  shin: number;
  /** Neck above the hips. */
  torso: number;
  /** Shoulder joint from the hips: forward, up, half width. */
  shoulder: readonly [number, number, number];
  upper: number;
  fore: number;
  armThick: number;
  legThick: number;
  hand: number;
  boot: number;
  head: number;
  /** On the head piece, from the neck: forward, up, half the distance between the eyes; then the radius. */
  eye: readonly [number, number, number, number];
  mouth: readonly [number, number, number];
  hat: readonly [number, number, number];
  skin: number;
  sleeve: number;
  trouser: number;
  shoe: number;
  /** Standing habit: spine bent forward (radians), head carried forward. */
  hunch: number;
  /** The walk: rise of the hips per step, sway to the side, swing of the arms, half width between the feet, steps per unit of the usual, lean into the walk. */
  gait: { bob: number; sway: number; swing: number; width: number; cadence: number; lean: number; lift: number };
  /** What hangs from it and swings behind: piece, where on the torso or head, and how heavy. */
  tail?: { piece: FigureName; on: 'torso' | 'head'; at: readonly [number, number, number]; loose: number };
  /** A wooden leg below the right knee, a hook for the left hand. */
  peg?: boolean;
  hook?: boolean;
  /** Colour of loose eyebrows; heads that have theirs modelled on leave it out. */
  brow?: number;
  bones?: boolean;
}

export const BUILDS: Record<PirateKind, Build> = {
  captain: {
    hip: 3.5, hipWide: 1.05, thigh: 2, shin: 1.9, torso: 4, shoulder: [0, 3.35, 2.05], upper: 1.95, fore: 1.85, armThick: 0.72, legThick: 0.74, hand: 1.05, boot: 1.1, head: 1,
    eye: [1.5, 2.25, 0.72, 0.5], mouth: [1.62, 1.0, 0.85], hat: [0, 3.5, 0], skin: 0xe9a57a, sleeve: 0x7d1f2a, trouser: 0x2c2a3a, shoe: 0x2a2024, hunch: -0.1,
    gait: { bob: 0.35, sway: 0.07, swing: 0.5, width: 1.15, cadence: 1, lean: 0.02, lift: 1.3 },
    tail: { piece: 'coatTail', on: 'torso', at: [-1.35, 0.5, 0], loose: 1 },
    hook: true,
  },
  brute: {
    hip: 3.1, hipWide: 1.6, thigh: 1.8, shin: 1.7, torso: 5.7, shoulder: [0.3, 4.9, 3.3], upper: 3, fore: 2.9, armThick: 1.15, legThick: 1.05, hand: 1.65, boot: 1.35, head: 0.82,
    eye: [1.45, 1.75, 0.6, 0.36], mouth: [1.75, 0.72, 1.05], hat: [-0.1, 2.9, 0], skin: 0xd88a66, sleeve: 0xd88a66, trouser: 0x4a5a78, shoe: 0x3a2a24, hunch: 0.22,
    gait: { bob: 0.55, sway: 0.16, swing: 0.3, width: 1.9, cadence: 0.78, lean: 0.1, lift: 1.1 },
  },
  beanpole: {
    hip: 6.1, hipWide: 0.7, thigh: 3.3, shin: 3.2, torso: 3.3, shoulder: [0, 2.9, 1.3], upper: 2.8, fore: 2.7, armThick: 0.48, legThick: 0.5, hand: 0.9, boot: 1.05, head: 0.86,
    eye: [1.25, 3.5, 0.5, 0.44], mouth: [1.3, 2.3, 0.7], hat: [-0.1, 4.75, 0], skin: 0xf0c69c, sleeve: 0xf3ecd8, trouser: 0x7a4a2c, shoe: 0x2a2024, hunch: 0.16,
    gait: { bob: 0.8, sway: 0.04, swing: 0.75, width: 0.75, cadence: 0.72, lean: 0.1, lift: 2.4 },
    tail: { piece: 'scarf', on: 'head', at: [-0.7, 0.9, 0], loose: 1.4 },
    brow: 0xb8782e,
  },
  oldsalt: {
    hip: 2.4, hipWide: 0.95, thigh: 1.4, shin: 1.35, torso: 3, shoulder: [0.2, 2.45, 1.55], upper: 1.6, fore: 1.55, armThick: 0.6, legThick: 0.62, hand: 1, boot: 0.95, head: 1.06,
    eye: [1.5, 1.95, 0.7, 0.42], mouth: [1.55, 0.95, 0.6], hat: [0, 3.1, 0], skin: 0xc98b60, sleeve: 0x3f6a8a, trouser: 0x5a4a3a, shoe: 0x33261f, hunch: 0.5,
    gait: { bob: 0.3, sway: 0.2, swing: 0.25, width: 1.1, cadence: 1.25, lean: 0.12, lift: 0.8 },
    tail: { piece: 'beardLong', on: 'head', at: [1.1, 0.55, 0], loose: 0.8 },
    peg: true,
  },
  cook: {
    hip: 2.6, hipWide: 1.45, thigh: 1.5, shin: 1.45, torso: 4.3, shoulder: [0, 3.3, 2.75], upper: 1.75, fore: 1.65, armThick: 0.85, legThick: 0.8, hand: 1.1, boot: 1, head: 0.95,
    eye: [1.55, 2.0, 0.62, 0.4], mouth: [1.7, 0.85, 0.8], hat: [-0.1, 3.3, 0], skin: 0xf2ae8e, sleeve: 0xf3ecd8, trouser: 0x4f6a5a, shoe: 0x2a2024, hunch: -0.14,
    gait: { bob: 0.4, sway: 0.24, swing: 0.4, width: 1.6, cadence: 1.12, lean: -0.05, lift: 0.9 },
    brow: 0x5a3a26,
  },
  gunner: {
    hip: 3.3, hipWide: 1.25, thigh: 1.9, shin: 1.8, torso: 4, shoulder: [0, 3.5, 2.5], upper: 2, fore: 2.05, armThick: 1, legThick: 0.82, hand: 1.25, boot: 1.2, head: 1,
    eye: [1.5, 2.05, 0.68, 0.38], mouth: [1.6, 0.85, 0.95], hat: [0, 3.0, 0], skin: 0xb9794f, sleeve: 0xb9794f, trouser: 0x3a3a44, shoe: 0x1f1c20, hunch: 0.04,
    gait: { bob: 0.28, sway: 0.05, swing: 0.62, width: 1.3, cadence: 0.95, lean: 0.04, lift: 1.5 },
  },
  kid: {
    hip: 2.3, hipWide: 0.72, thigh: 1.3, shin: 1.3, torso: 2.5, shoulder: [0, 2.1, 1.3], upper: 1.3, fore: 1.3, armThick: 0.5, legThick: 0.55, hand: 0.85, boot: 0.9, head: 1.16,
    eye: [1.5, 2.1, 0.78, 0.56], mouth: [1.6, 0.85, 0.75], hat: [0, 3.2, 0], skin: 0xf4b98c, sleeve: 0xf3ecd8, trouser: 0x8a3a3a, shoe: 0x3a2a24, hunch: 0,
    gait: { bob: 0.75, sway: 0.08, swing: 0.8, width: 0.8, cadence: 1.4, lean: 0.08, lift: 1.4 },
    tail: { piece: 'pigtail', on: 'head', at: [-1.75, 2.2, 0], loose: 1.5 },
    brow: 0xa8401f,
  },
  skeleton: {
    hip: 4.2, hipWide: 0.95, thigh: 2.3, shin: 2.25, torso: 3.6, shoulder: [0, 3.2, 1.9], upper: 2.2, fore: 2.15, armThick: 0.36, legThick: 0.38, hand: 0.95, boot: 0.85, head: 1,
    eye: [1.35, 2.15, 0.7, 0.3], mouth: [1.4, 0.75, 0.9], hat: [0, 3.35, 0], skin: BONE, sleeve: BONE, trouser: BONE, shoe: BONE, hunch: 0.12,
    gait: { bob: 0.5, sway: 0.1, swing: 0.9, width: 1, cadence: 1.05, lean: 0.02, lift: 1.9 },
    bones: true,
  },
};

/** Fine clay for small things: `r` is about the size of the piece. */
const fine = (m: Model, r: number, lump = 0.1) => m.part(Math.max(0.2, r * 0.13), r * lump, Math.max(1, r * 0.9));

/** A head from the neck up: skull, jaw, nose and ears. Returns the model for more. */
function face(m: Model, skin: number, { skull = [1.85, 1.9, 1.75], jaw = 1.5, nose = [0.75, 0.55, 0.55], noseAt = [1.85, 1.55], noseTint = skin, ears = 0.5, chin = 0.5 }: { skull?: readonly [number, number, number]; jaw?: number; nose?: readonly [number, number, number]; noseAt?: readonly [number, number]; noseTint?: number; ears?: number; chin?: number } = {}) {
  fine(m, 2, 0.13);
  m.coil(0.6, 0.75, 0.7, skin, { at: [0, 0.1, 0], turn: [0, 0, 90] });
  m.ball(skull, skin, { at: [0.1, 2.1, 0], k: 0.4 });
  m.ball([jaw, 1.05, jaw * 0.95], skin, { at: [0.45, chin + 0.45, 0], k: 0.9 });
  m.ball(nose, noseTint, { at: [noseAt[0], noseAt[1], 0], k: 0.25 });
  if (ears > 0) for (const s of [-1, 1]) m.ball([ears * 0.5, ears, ears * 0.45], skin, { at: [-0.1, 1.75, s * (skull[2] + 0.05)], k: 0.2 });
  return m;
}

/** A dent where an eye ball will sit. */
const sockets = (m: Model, [x, y, z, r]: readonly [number, number, number, number], skin: number) =>
  m.carve(() => {
    for (const s of [-1, 1]) m.ball(r * 0.8, skin, { at: [x - r * 0.1, y, s * z], k: 0.2 });
  });

const HEADS: Record<PirateKind, (g: number) => Model> = {
  /** Proud chin in a rolled beard, a moustache like two croissants. */
  captain: (g) => {
    const b = BUILDS.captain;
    const m = face(new Model(g), b.skin, { nose: [0.9, 0.6, 0.62], noseAt: [1.95, 1.6], noseTint: 0xe58f6c });
    sockets(m, b.eye, b.skin);
    fine(m, 1.2, 0.12);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.5;
      m.coil(0.55, 0.52, 0.34, 0x2b2024, { at: [0.75 + Math.cos(a) * 0.75, 0.2 - Math.cos(a) * 0.55, Math.sin(a) * 1.4], turn: [0, 0, -78], k: 0.2 });
    }
    for (const s of [-1, 1]) m.coil(0.75, 0.36, 0.14, 0x2b2024, { at: [1.72, 1.12, s * 0.8], turn: [0, -s * 72, s * 16] }).ball(0.22, 0x2b2024, { at: [1.5, 1.42, s * 1.55], k: 0.1 });
    fine(m, 1, 0.1);
    for (const s of [-1, 1]) m.coil(0.42, 0.2, 0.13, 0x2b2024, { at: [1.55, 2.86, s * 0.72], turn: [0, -s * 78, s * 14] });
    return m;
  },
  /** A small head sunk between the shoulders: all jaw, one tooth up. */
  brute: (g) => {
    const b = BUILDS.brute;
    const m = face(new Model(g), b.skin, { skull: [1.6, 1.45, 1.6], jaw: 1.95, chin: 0.2, nose: [0.62, 0.5, 0.7], noseAt: [1.7, 1.3], ears: 0.62 });
    sockets(m, b.eye, b.skin);
    fine(m, 1, 0.1).coil(1.25, 0.24, 0.24, INK, { at: [1.42, 2.2, 0], turn: [0, 90, 0] });
    fine(m, 0.6, 0.05).box([0.2, 0.3, 0.22], 0.1, TOOTH, { at: [1.86, 0.95, 0.55] });
    // Stubble pressed in with a pin.
    m.stain(() => m.ball([1.9, 1, 2], 0x8a5a48, { at: [0.6, 0.35, 0], k: 0.5 }));
    return m;
  },
  /** A long neck with an apple in it, a nose like a carrot and a hanging moustache. */
  beanpole: (g) => {
    const b = BUILDS.beanpole;
    const m = new Model(g);
    fine(m, 2, 0.12);
    m.coil(1.1, 0.5, 0.42, b.skin, { at: [0, 0.9, 0], turn: [0, 0, 90] }).ball(0.36, b.skin, { at: [0.36, 0.95, 0], k: 0.2 });
    m.ball([1.4, 1.75, 1.3], b.skin, { at: [0.1, 3.3, 0], k: 0.3 }).ball([1, 0.8, 0.95], b.skin, { at: [0.4, 2.2, 0], k: 0.6 });
    m.coil(0.95, 0.42, 0.2, 0xe89a74, { at: [2.05, 2.85, 0], turn: [0, 0, -14], k: 0.2 });
    for (const s of [-1, 1]) m.ball([0.3, 0.7, 0.26], b.skin, { at: [-0.1, 3.0, s * 1.36], k: 0.2 });
    sockets(m, b.eye, b.skin);
    fine(m, 1, 0.1);
    for (const s of [-1, 1]) m.coil(0.8, 0.26, 0.1, 0xb8782e, { at: [1.3, 2.05, s * 0.42], turn: [0, -s * 20, -76] });
    return m;
  },
  /** One eye under a patch, the other under a brow like a brush; the beard hangs from here to the knees. */
  oldsalt: (g) => {
    const b = BUILDS.oldsalt;
    const m = face(new Model(g), b.skin, { skull: [1.75, 1.7, 1.7], nose: [0.85, 0.72, 0.7], noseAt: [1.9, 1.5], noseTint: 0xc66f52, ears: 0.6 });
    sockets(m, b.eye, b.skin);
    fine(m, 1.4, 0.2);
    // Whiskers round the jaw; the long part is a piece of its own.
    for (let i = 0; i < 8; i++) {
      const a = (i / 7 - 0.5) * 3.6;
      m.ball([0.6, 0.72, 0.6], 0xf1ece0, { at: [0.5 + Math.cos(a) * 1.05, 0.72 - Math.cos(a) * 0.3, Math.sin(a) * 1.6], k: 0.3 });
    }
    for (const s of [-1, 1]) m.ball([0.5, 0.3, 0.62], 0xf1ece0, { at: [1.5, 2.62, s * 0.72], k: 0.1 });
    // Patch on the left eye, with its strap.
    fine(m, 1, 0.06).ball([0.22, 0.5, 0.5], INK, { at: [1.62, 1.98, -0.7] }).loop(1.7, 1.66, 1.6, 0.11, INK, { at: [0.08, 2.35, 0], turn: [0, 0, 14] });
    return m;
  },
  /** Round and red-cheeked, a nose like a potato. */
  cook: (g) => {
    const b = BUILDS.cook;
    const m = face(new Model(g), b.skin, { skull: [1.8, 1.7, 1.85], jaw: 1.95, chin: 0.25, nose: [0.82, 0.7, 0.8], noseAt: [1.95, 1.45], noseTint: 0xe8826a, ears: 0.45 });
    sockets(m, b.eye, b.skin);
    m.stain(() => {
      for (const s of [-1, 1]) m.ball(0.62, 0xe8826a, { at: [1.35, 1.2, s * 1.25], k: 0.6 });
    });
    fine(m, 1, 0.1);
    for (const s of [-1, 1]) m.coil(0.6, 0.3, 0.1, 0x5a3a26, { at: [1.82, 1.0, s * 0.55], turn: [0, -s * 80, s * 24] });
    // A second chin.
    fine(m, 1.2, 0.12).ball([1.2, 0.6, 1.5], b.skin, { at: [0.75, 0.0, 0], k: 0.4 });
    return m;
  },
  /** A jaw like an anvil, a leather cap with flaps, soot round the eyes. */
  gunner: (g) => {
    const b = BUILDS.gunner;
    const m = face(new Model(g), b.skin, { skull: [1.75, 1.7, 1.8], jaw: 1.85, chin: 0.3, nose: [0.7, 0.6, 0.6], noseAt: [1.85, 1.5] });
    m.box([0.9, 0.55, 1.2], 0.45, b.skin, { at: [1.0, 0.35, 0], k: 0.5 });
    sockets(m, b.eye, b.skin);
    m.stain(() => m.ball([0.9, 0.75, 1.9], 0x4a3a36, { at: [1.5, 2.1, 0], k: 0.7 }));
    fine(m, 1.2, 0.1).coil(1.4, 0.3, 0.3, 0x2a2022, { at: [1.45, 2.72, 0], turn: [0, 90, 0] });
    // Three hairs that the last blast left standing.
    fine(m, 0.8, 0.1);
    for (const [z, lean] of [[-0.5, -20], [0.1, 6], [0.6, 24]] as const) m.coil(0.5, 0.14, 0.08, 0x2a2022, { at: [-0.9, 3.85, z], turn: [lean, 0, 112] });
    return m;
  },
  /** A big round head, freckles, a gap between the front teeth. */
  kid: (g) => {
    const b = BUILDS.kid;
    const m = face(new Model(g), b.skin, { skull: [1.9, 1.85, 1.9], jaw: 1.55, chin: 0.55, nose: [0.42, 0.4, 0.42], noseAt: [1.85, 1.5], ears: 0.58 });
    sockets(m, b.eye, b.skin);
    m.stain(() => {
      for (const [y, z] of [[1.45, 0.85], [1.25, 1.1], [1.5, 1.3], [1.45, -0.85], [1.25, -1.1], [1.5, -1.3]] as const) m.ball(0.16, 0xc9784c, { at: [1.6, y, z], k: 0.9 });
    });
    // A mop of red hair with a fringe.
    fine(m, 1.6, 0.22);
    m.ball([1.75, 1.0, 1.95], 0xc8502a, { at: [-0.35, 3.25, 0] });
    for (let i = 0; i < 5; i++) m.ball([0.5, 0.45, 0.5], 0xc8502a, { at: [1.25, 3.3 - Math.abs(i - 2) * 0.12, (i - 2) * 0.62], k: 0.2 });
    m.ball([1.2, 1.5, 1.85], 0xc8502a, { at: [-1.0, 2.2, 0], k: 0.4 });
    return m;
  },
  /** A skull: the lower jaw is a piece of its own and chatters. */
  skeleton: (g) => {
    const m = new Model(g);
    fine(m, 2, 0.1);
    m.coil(0.55, 0.3, 0.28, BONE, { at: [0, 0.2, 0], turn: [0, 0, 90] });
    m.ball([1.75, 1.6, 1.65], BONE, { at: [0, 2.3, 0] }).box([0.75, 0.5, 1.0], 0.35, BONE, { at: [0.85, 1.15, 0], k: 0.4 });
    m.carve(() => {
      for (const s of [-1, 1]) m.ball([0.6, 0.62, 0.52], INK, { at: [1.45, 2.15, s * 0.7], k: 0.15 });
      m.ball([0.3, 0.42, 0.24], INK, { at: [1.72, 1.4, 0], k: 0.1 });
    });
    fine(m, 0.5, 0.03);
    for (let i = 0; i < 5; i++) m.box([0.12, 0.2, 0.14], 0.06, TOOTH, { at: [1.52 - Math.abs(i - 2) * 0.06, 0.72, (i - 2) * 0.32] });
    return m;
  },
};

const TORSOS: Record<PirateKind, (g: number) => Model> = {
  /** A long red coat with gold down the front and a sash. */
  captain: (g) => {
    const m = new Model(g);
    fine(m, 3, 0.12);
    m.ball([1.55, 1.7, 1.9], 0x7d1f2a, { at: [0.1, 2.6, 0] }).ball([1.75, 1.6, 1.95], 0x7d1f2a, { at: [0.25, 1.0, 0], k: 0.8 }).ball([0.75, 0.5, 2.2], 0x7d1f2a, { at: [0, 3.45, 0], k: 0.5 });
    // Skirts of the coat, open at the front.
    m.box([1.5, 0.9, 1.9], 0.7, 0x7d1f2a, { at: [-0.2, -0.3, 0], k: 0.6 });
    m.carve(() => m.box([1, 1.2, 0.5], 0.3, 0x5a1420, { at: [1.5, -0.6, 0], k: 0.3 }));
    fine(m, 1.2, 0.08);
    m.box([0.3, 1.6, 0.42], 0.2, 0xf3ecd8, { at: [1.55, 2.3, 0] }).loop(1.82, 2.02, 1.8, 0.3, 0xe0a53a, { at: [0.2, 0.75, 0], turn: [0, 0, -6] });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.ball(0.2, GOLD, { at: [1.72 - i * 0.04, 1.5 + i * 0.75, s * 0.75] });
    for (const s of [-1, 1]) m.ball([0.7, 0.3, 0.75], GOLD, { at: [0, 3.8, s * 2.05] });
    return m;
  },
  /** A barrel in a striped shirt that is too short for it. */
  brute: (g) => {
    const m = new Model(g);
    fine(m, 4, 0.14);
    m.ball([2.5, 2.3, 3.3], 0xf3ecd8, { at: [0.2, 4, 0] }).ball([2.4, 2.2, 2.7], 0xf3ecd8, { at: [0.5, 1.9, 0], k: 1 }).ball([1.9, 1.2, 2.2], 0xd88a66, { at: [0.55, 0.45, 0], k: 0.5 });
    m.ball([1.3, 0.9, 3.5], 0xf3ecd8, { at: [0.1, 5.0, 0], k: 0.8 });
    m.stain(() => {
      for (let i = 0; i < 5; i++) m.box([4, 0.26, 5], 0.1, 0xb8322a, { at: [0, 1.6 + i * 0.95, 0], k: 1 });
    });
    fine(m, 1.5, 0.08).loop(1.95, 2.25, 1.9, 0.34, 0x3a2a24, { at: [0.5, 0.1, 0] }).box([0.3, 0.42, 0.5], 0.15, GOLD, { at: [2.5, 0.1, 0] });
    // Belly button under the shirt.
    m.carve(() => m.ball(0.2, 0xb86a4c, { at: [2.45, 0.75, 0], k: 0.1 }));
    return m;
  },
  /** A little round vest on top of the longest legs of the seven seas. */
  beanpole: (g) => {
    const m = new Model(g);
    fine(m, 2.4, 0.12);
    m.ball([1.05, 1.4, 1.3], 0xf3ecd8, { at: [0.05, 2.1, 0] }).ball([1.0, 1.1, 1.05], 0xf3ecd8, { at: [0.1, 0.85, 0], k: 0.7 }).ball([0.6, 0.4, 1.45], 0xf3ecd8, { at: [0, 2.95, 0], k: 0.4 });
    fine(m, 1.5, 0.1);
    for (const s of [-1, 1]) m.box([0.95, 1.25, 0.55], 0.4, 0x2f6b5a, { at: [0.05, 1.9, s * 0.92], k: 0.2 });
    m.box([0.5, 1.2, 1.2], 0.4, 0x2f6b5a, { at: [-0.72, 1.9, 0], k: 0.3 });
    fine(m, 1, 0.08).loop(1.0, 1.05, 0.95, 0.24, 0x8a3a3a, { at: [0.1, 0.25, 0] });
    return m;
  },
  /** Bent like a hook, in a blue jersey with patches. */
  oldsalt: (g) => {
    const m = new Model(g);
    fine(m, 2.4, 0.14);
    m.ball([1.35, 1.35, 1.6], 0x3f6a8a, { at: [0.05, 1.9, 0] }).ball([1.3, 1.15, 1.4], 0x3f6a8a, { at: [0.15, 0.7, 0], k: 0.8 }).ball([1.2, 0.8, 1.3], 0x3f6a8a, { at: [-0.75, 2.2, 0], k: 0.8 });
    m.stain(() => m.box([0.6, 0.6, 0.6], 0.1, 0x8a5a3a, { at: [-0.4, 1.2, 1.4], k: 1 }).box([0.5, 0.5, 0.5], 0.1, 0x9a8a5a, { at: [1, 0.9, -0.9], k: 1 }));
    fine(m, 1, 0.08).loop(1.35, 1.45, 1.3, 0.24, 0x8a6a3a, { at: [0.15, 0.05, 0] });
    return m;
  },
  /** A ball of a belly behind an apron that has seen every soup. */
  cook: (g) => {
    const m = new Model(g);
    fine(m, 3.4, 0.12);
    m.ball([2.75, 2.5, 2.9], 0xf3ecd8, { at: [0.35, 1.9, 0] }).ball([1.6, 1.4, 2.5], 0xf3ecd8, { at: [0, 3.5, 0], k: 1.1 });
    fine(m, 2.5, 0.1);
    m.ball([1.3, 2.3, 2.25], 0xe9dcc0, { at: [2.0, 1.45, 0] }).coil(0.85, 0.2, 0.2, 0xe9dcc0, { at: [1.75, 3.9, 0.9], turn: [0, 20, 70] }).coil(0.85, 0.2, 0.2, 0xe9dcc0, { at: [1.75, 3.9, -0.9], turn: [0, -20, 70] });
    m.stain(() => m.ball(0.6, 0xb8663a, { at: [3.1, 1.9, 0.8], k: 0.7 }).ball(0.42, 0x7a8a3a, { at: [3.2, 0.9, -0.7], k: 0.7 }).ball(0.5, 0xb8322a, { at: [2.9, 2.9, -0.9], k: 0.7 }));
    fine(m, 1.2, 0.08).loop(2.75, 2.85, 2.7, 0.2, 0xe9dcc0, { at: [0.35, 2.0, 0] });
    return m;
  },
  /** Square as a powder chest, a leather apron and a belt of charges. */
  gunner: (g) => {
    const m = new Model(g);
    fine(m, 3, 0.12);
    m.box([1.25, 1.75, 2.1], 1, 0x6a6a52, { at: [0.1, 2.3, 0] }).box([1.2, 1.0, 1.75], 0.8, 0x6a6a52, { at: [0.15, 0.7, 0], k: 0.7 }).ball([0.9, 0.6, 2.5], 0x6a6a52, { at: [0, 3.55, 0], k: 0.6 });
    fine(m, 2, 0.1).box([0.42, 1.7, 1.35], 0.3, 0x5a3a26, { at: [1.3, 1.5, 0] });
    fine(m, 1.2, 0.08).loop(1.55, 2.2, 1.4, 0.28, 0x2a2022, { at: [0.15, 2.7, 0], turn: [38, 0, 0] });
    for (let i = 0; i < 4; i++) m.coil(0.3, 0.2, 0.2, 0xd9bd85, { at: [1.45, 3.35 - i * 0.5, -1.1 + i * 0.7], turn: [0, 0, 90] });
    m.loop(1.4, 1.9, 1.3, 0.26, 0x2a2022, { at: [0.15, 0.2, 0] });
    return m;
  },
  /** A striped shirt three sizes too big. */
  kid: (g) => {
    const m = new Model(g);
    fine(m, 2, 0.12);
    m.ball([1.05, 1.2, 1.3], 0xf3ecd8, { at: [0.05, 1.55, 0] }).ball([1.15, 0.9, 1.25], 0xf3ecd8, { at: [0.1, 0.5, 0], k: 0.6 }).ball([0.55, 0.36, 1.4], 0xf3ecd8, { at: [0, 2.2, 0], k: 0.4 });
    m.stain(() => {
      for (let i = 0; i < 4; i++) m.box([2, 0.2, 2], 0.1, 0x2f5f9a, { at: [0, 0.35 + i * 0.6, 0], k: 1 });
    });
    fine(m, 1, 0.08).coil(0.5, 0.2, 0.14, 0xb8322a, { at: [1.05, 2.0, 0.45], turn: [0, 0, -70] }).ball(0.26, 0xb8322a, { at: [1.0, 2.4, 0.1] });
    return m;
  },
  /** Ribs, a spine, and what is left of a sash. */
  skeleton: (g) => {
    const m = new Model(g);
    fine(m, 1.6, 0.08);
    m.coil(1.9, 0.3, 0.3, BONE, { at: [-0.2, 1.8, 0], turn: [0, 0, 90] });
    for (let i = 0; i < 4; i++) m.loop(1.05 - i * 0.08, 1.5 - i * 0.14, 0.9, 0.2, BONE, { at: [0.15, 3.05 - i * 0.55, 0], turn: [0, 0, -8] });
    m.box([0.5, 0.42, 1.25], 0.3, BONE, { at: [0, 0.1, 0], k: 0.3 }).coil(1.9, 0.24, 0.24, BONE, { at: [0, 3.3, 0], turn: [0, 90, 0] });
    fine(m, 1.2, 0.14).loop(0.9, 1.3, 0.8, 0.26, 0x7d1f2a, { at: [0, 0.5, 0], turn: [0, 0, 8] }).box([0.14, 0.9, 0.4], 0.1, 0x7d1f2a, { at: [0.3, -0.3, 1.2], turn: [10, 0, 0], sag: [0, 0.2] });
    return m;
  },
};

const HATS: Record<PirateKind, (g: number) => Model> = {
  /** A hat wider than the man under it, with a feather and the badge of the trade. */
  captain: (g) => {
    const m = new Model(g);
    fine(m, 3.4, 0.1);
    m.ball([1.9, 1.25, 1.9], 0x24212b, { at: [0, 0.7, 0] });
    m.box([1.5, 0.3, 4.3], 0.28, 0x24212b, { at: [0.1, 0.1, 0], sag: [1.3, 0], k: 0.3 });
    // The brim is pinned up at the front and at the back.
    m.box([0.34, 1.35, 3.7], 0.3, 0x24212b, { at: [1.7, 1.1, 0], turn: [0, 0, 14], sag: [1.2, 0], k: 0.4 }).box([0.34, 1.1, 3.6], 0.3, 0x24212b, { at: [-1.6, 0.9, 0], turn: [0, 0, -14], sag: [1.2, 0], k: 0.4 });
    fine(m, 1.4, 0.06);
    m.coil(3.5, 0.13, 0.13, GOLD, { at: [1.95, 2.25, 0], turn: [0, 90, 0] });
    m.ball([0.25, 0.5, 0.55], TOOTH, { at: [2.1, 1.25, 0] }).coil(0.6, 0.1, 0.1, TOOTH, { at: [2.1, 0.75, 0], turn: [0, 90, 28] }).coil(0.6, 0.1, 0.1, TOOTH, { at: [2.1, 0.75, 0], turn: [0, 90, -28] });
    fine(m, 1.6, 0.16).coil(1.9, 0.5, 0.16, 0xd9442e, { at: [-0.6, 2.7, 1.3], turn: [0, 20, 58], k: 0.2 }).coil(1.2, 0.36, 0.12, 0xf08a3a, { at: [-1.2, 2.5, 1.5], turn: [0, 30, 40], k: 0.2 });
    return m;
  },
  /** A red rag knotted at the back. */
  brute: (g) => {
    const m = new Model(g);
    fine(m, 2, 0.12);
    m.ball([1.7, 0.95, 1.72], 0xb8322a, { at: [0, 0.1, 0] });
    m.carve(() => m.box([3, 1, 3], 0.2, 0xb8322a, { at: [0, -1.0, 0], k: 0.2 }));
    m.ball(0.4, 0xb8322a, { at: [-1.7, 0.0, 0.2] }).coil(0.6, 0.28, 0.12, 0xb8322a, { at: [-2.1, -0.4, 0.6], turn: [0, -30, -50] }).coil(0.5, 0.26, 0.12, 0xb8322a, { at: [-2.1, -0.3, -0.2], turn: [0, 20, -62] });
    m.stain(() => {
      for (const [x, z] of [[1, 0.6], [0.2, -1.1], [-0.8, 0.9], [0.9, -0.5], [-0.3, 0.1]] as const) m.ball(0.2, TOOTH, { at: [x, 0.85, z], k: 0.9 });
    });
    return m;
  },
  /** A knitted cap with a bobble. */
  beanpole: (g) => {
    const m = new Model(g);
    fine(m, 1.6, 0.16);
    m.ball([1.4, 1.15, 1.35], 0x2f6b5a, { at: [0, 0.2, 0] }).coil(0.7, 0.9, 0.3, 0x2f6b5a, { at: [-0.7, 1.2, 0], turn: [0, 0, 128], k: 0.5 });
    m.carve(() => m.box([3, 1, 3], 0.2, 0x2f6b5a, { at: [0, -1.1, 0], k: 0.2 }));
    m.loop(1.38, 1.33, 1.3, 0.28, 0xe9dcc0, { at: [0, -0.05, 0] });
    fine(m, 0.8, 0.25).ball(0.5, 0xe9dcc0, { at: [-1.3, 1.85, 0] });
    return m;
  },
  /** A sou'wester that has lost its shape. */
  oldsalt: (g) => {
    const m = new Model(g);
    fine(m, 2.4, 0.16);
    m.ball([1.6, 1.0, 1.6], 0xd9b23a, { at: [0, 0.3, 0] }).box([1.9, 0.22, 2.1], 0.2, 0xd9b23a, { at: [-0.5, -0.2, 0], turn: [0, 0, 12], sag: [0.6, 0.9], k: 0.4 });
    m.box([0.9, 0.2, 1.5], 0.18, 0xd9b23a, { at: [1.6, 0.0, 0], turn: [0, 0, -18], k: 0.4 });
    return m;
  },
  /** A cook's hat that leans, as they all do. */
  cook: (g) => {
    const m = new Model(g);
    fine(m, 2.6, 0.18);
    m.coil(0.9, 1.45, 1.35, 0xfbf6ea, { at: [0, 0.8, 0], turn: [0, 0, 90] });
    for (let i = 0; i < 6; i++) m.ball([1.05, 0.95, 1.05], 0xfbf6ea, { at: [Math.cos(i * 1.05) * 0.95 - 0.3, 2.4 + (i % 2) * 0.25, Math.sin(i * 1.05) * 0.95 + 0.25], k: 0.5 });
    m.ball([1.2, 0.9, 1.2], 0xfbf6ea, { at: [-0.5, 3.0, 0.4], k: 0.6 });
    return m;
  },
  /** A leather cap with flaps, and goggles pushed up. */
  gunner: (g) => {
    const m = new Model(g);
    fine(m, 2, 0.1);
    m.ball([1.82, 1.2, 1.86], 0x5a3a26, { at: [-0.1, 0.15, 0] });
    m.carve(() => m.box([3, 1, 3], 0.2, 0x5a3a26, { at: [0.4, -1.05, 0], k: 0.2 }));
    for (const s of [-1, 1]) m.box([0.6, 0.9, 0.2], 0.18, 0x5a3a26, { at: [-0.2, -0.9, s * 1.8], turn: [s * 8, 0, 0], k: 0.2 });
    fine(m, 0.8, 0.06);
    for (const s of [-1, 1]) m.loop(0.1, 0.1, 0.1, 0.46, 0xc9a24a, { at: [1.5, 0.75, s * 0.62], turn: [0, 0, 62] }).ball([0.12, 0.36, 0.36], 0x8fc4d2, { at: [1.52, 0.76, s * 0.62], turn: [0, 0, -28] });
    m.loop(1.75, 1.8, 1.7, 0.13, 0x2a2022, { at: [0, 0.6, 0], turn: [0, 0, -10] });
    return m;
  },
  /** A paper hat folded from a sea chart. */
  kid: (g) => {
    const m = new Model(g);
    fine(m, 2, 0.08);
    m.star(3, 2.6, 1.3, 0.5, 0.3, 0xe9dcc0, { at: [0, 1.0, 0], turn: [90, 0, 90] });
    m.box([0.5, 0.26, 2.3], 0.2, 0xe9dcc0, { at: [0, 0, 0] });
    m.stain(() => m.ball(0.35, 0xb8322a, { at: [0.4, 0.9, 0], k: 0.9 }).box([0.2, 0.1, 1.5], 0.05, 0x3f6a8a, { at: [0.5, 0.3, 0], k: 1 }));
    return m;
  },
  /** What the sea left of a captain's hat. */
  skeleton: (g) => {
    const m = new Model(g);
    fine(m, 2.6, 0.2);
    m.ball([1.7, 1.0, 1.7], 0x3a3440, { at: [0, 0.5, 0] }).box([1.2, 0.26, 3.2], 0.24, 0x3a3440, { at: [0, 0.1, 0], sag: [0.9, 0], k: 0.3 }).box([0.3, 0.95, 2.6], 0.26, 0x3a3440, { at: [1.5, 0.8, 0], turn: [0, 0, 16], sag: [0.9, 0], k: 0.4 });
    m.carve(() => m.ball([1, 1.2, 1], 0x24212b, { at: [0.6, 1.2, 2.6], k: 0.3 }).ball(0.6, 0x24212b, { at: [-1, 1.2, -1.2], k: 0.2 }));
    return m;
  },
};

/** Pieces every puppet shares; white clay is tinted for each of them. */
const SHARED = {
  limb: (g) => new Model(g).part(0.22, 0.05, 1.4).coil(LIMB.length / 2, LIMB.thick, LIMB.thick * 0.88, 0xffffff, { at: [0, -LIMB.length / 2, 0], turn: [0, 0, -90] }),
  bone: (g) => new Model(g).part(0.2, 0.03, 1).coil(LIMB.length / 2, LIMB.thick * 0.7, LIMB.thick * 0.7, 0xffffff, { at: [0, -LIMB.length / 2, 0], turn: [0, 0, -90] }).ball(LIMB.thick * 1.2, 0xffffff, { at: [0, -0.1, 0], k: 0.3 }).ball(LIMB.thick * 1.15, 0xffffff, { at: [0, -LIMB.length + 0.1, 0], k: 0.3 }),
  /** A mitten with a thumb: fingers are pressed in with a tool. */
  hand: (g) => {
    const m = new Model(g).part(0.17, 0.07, 1).ball([0.62, 0.72, 0.5], 0xffffff, { at: [0.05, -0.62, 0] }).coil(0.34, 0.24, 0.2, 0xffffff, { at: [0.5, -0.45, 0], turn: [0, 0, -40], k: 0.15 });
    m.carve(() => {
      for (const z of [-0.2, 0.06, 0.3]) m.box([0.5, 0.3, 0.035], 0.02, 0xd8b8a0, { at: [0.1, -1.25, z], k: 0.05 });
    });
    return m;
  },
  boot: (g) => new Model(g).part(0.2, 0.08, 1.2).coil(0.5, 0.62, 0.7, 0xffffff, { at: [0, 0.1, 0], turn: [0, 0, 90] }).ball([1.15, 0.52, 0.72], 0xffffff, { at: [0.6, -0.42, 0], k: 0.3 }).box([1.25, 0.14, 0.72], 0.12, 0x6a6a6a, { at: [0.5, -0.9, 0], k: 0.1 }),
  /** A turned leg of wood with an iron shoe. */
  peg: (g) => new Model(g).part(0.2, 0.05, 1).coil(0.9, 0.5, 0.2, WOOD, { at: [0, -0.9, 0], turn: [0, 0, -90] }).part(0.18, 0.03, 1).loop(0.1, 0.1, 0.1, 0.34, IRON, { at: [0, -0.2, 0] }).ball([0.26, 0.16, 0.26], IRON, { at: [0, -1.82, 0] }),
  hook: (g) => new Model(g).part(0.15, 0.03, 1).coil(0.3, 0.5, 0.42, GOLD, { at: [0, -0.25, 0], turn: [0, 0, -90] }).part(0.11, 0.02, 1).loop(0.36, 0.1, 0.1, 0.13, 0xb9bcc6, { at: [0.12, -1.0, 0], turn: [90, 0, 0] }).coil(0.25, 0.13, 0.13, 0xb9bcc6, { at: [0, -0.62, 0], turn: [0, 0, -90] }),
  /** An eye is a white ball with a pupil stuck on: turned, it looks elsewhere. */
  eye: (g) => new Model(g).part(0.14, 0.02, 1).ball(1, 0xfdfaf0).part(0.12, 0, 1).ball([0.3, 0.46, 0.46], INK, { at: [0.82, 0, 0] }),
  /** The same eye, shut: skin with a crease. */
  lid: (g) => {
    const m = new Model(g).part(0.15, 0.03, 1).ball(1, 0xffffff);
    m.carve(() => m.box([0.3, 0.05, 0.9], 0.03, 0x9a6a50, { at: [0.95, -0.1, 0], k: 0.05 }));
    return m;
  },
  brow: (g) => new Model(g).part(0.13, 0.04, 1).coil(0.62, 0.2, 0.14, 0xffffff, { turn: [0, 90, 0] }),
  /** Mouths, swapped between takes: shut, a little open, a round shout, teeth. */
  mouth0: (g) => new Model(g).part(0.1, 0.02, 1).coil(0.56, 0.1, 0.1, INK, { turn: [0, 90, 0] }).ball(0.13, INK, { at: [0, 0.12, 0.6], k: 0.05 }).ball(0.13, INK, { at: [0, 0.12, -0.6], k: 0.05 }),
  mouth1: (g) => new Model(g).part(0.1, 0.02, 1).ball([0.14, 0.28, 0.5], INK).part(0.09, 0.02, 1).ball([0.1, 0.12, 0.3], 0xd8563e, { at: [0.08, -0.14, 0] }),
  mouth2: (g) => new Model(g).part(0.11, 0.02, 1).ball([0.16, 0.62, 0.58], INK).part(0.09, 0.02, 1).ball([0.12, 0.26, 0.36], 0xd8563e, { at: [0.1, -0.3, 0] }).box([0.08, 0.13, 0.36], 0.05, TOOTH, { at: [0.12, 0.42, 0] }),
  mouth3: (g) => {
    const m = new Model(g).part(0.1, 0.02, 1).box([0.12, 0.36, 0.72], 0.14, INK).part(0.08, 0.01, 1);
    for (let i = 0; i < 4; i++) m.box([0.08, 0.14, 0.14], 0.05, TOOTH, { at: [0.1, 0.14, (i - 1.5) * 0.33] }).box([0.08, 0.13, 0.14], 0.05, TOOTH, { at: [0.1, -0.16, (i - 1.5) * 0.33 + 0.08] });
    return m;
  },
  /** The lower jaw of a skull. */
  jaw: (g) => {
    const m = new Model(g).part(0.14, 0.04, 1).loop(0.62, 0.8, 0.5, 0.2, BONE, { at: [0.45, 0, 0] });
    m.part(0.09, 0.01, 1);
    for (let i = 0; i < 4; i++) m.box([0.1, 0.16, 0.12], 0.05, TOOTH, { at: [1.02, 0.22, (i - 1.5) * 0.32] });
    return m;
  },
  /* ---- what swings behind */
  coatTail: (g) => new Model(g).part(0.24, 0.1, 1.6).box([0.3, 1.5, 1.75], 0.28, 0x7d1f2a, { at: [0, -1.4, 0], sag: [0, 0.3] }).part(0.14, 0.02, 1).ball(0.18, GOLD, { at: [-0.3, -0.5, 0.5] }).ball(0.18, GOLD, { at: [-0.3, -0.5, -0.5] }),
  scarf: (g) => new Model(g).part(0.2, 0.14, 1.2).coil(1.5, 0.42, 0.26, 0xb8322a, { at: [-0.4, -1.4, 0.3], turn: [0, 0, -100] }).ball(0.3, 0xe9dcc0, { at: [-0.15, -2.95, 0.3] }),
  beardLong: (g) => {
    const m = new Model(g).part(0.24, 0.22, 1.3);
    for (let i = 0; i < 6; i++) m.ball([0.95 - i * 0.12, 0.72, 1.25 - i * 0.17], 0xf1ece0, { at: [0.05 + (i % 2) * 0.16, -0.3 - i * 0.62, (i % 2 ? 0.14 : -0.14)], k: 0.35 });
    return m.coil(0.3, 0.2, 0.06, 0xf1ece0, { at: [0.1, -4.05, 0], turn: [0, 0, -90], k: 0.2 });
  },
  pigtail: (g) => {
    const m = new Model(g).part(0.18, 0.14, 1);
    for (let i = 0; i < 4; i++) m.ball(0.44 - i * 0.06, 0xc8502a, { at: [-0.12 * i, -0.3 - i * 0.56, 0], k: 0.12 });
    return m.part(0.12, 0.02, 1).loop(0.1, 0.1, 0.1, 0.26, 0x2f5f9a, { at: [0, -0.1, 0] });
  },
  /** A green bird that has seen everything, on the captain's shoulder. */
  parrot: (g) => {
    const m = new Model(g).part(0.17, 0.08, 1.2).ball([0.6, 0.85, 0.58], 0x3aa04a, { at: [0, 0.9, 0] }).ball(0.5, 0x3aa04a, { at: [0.2, 1.9, 0], k: 0.25 }).coil(0.8, 0.3, 0.12, 0xd9442e, { at: [-0.7, 0.1, 0], turn: [0, 0, 140], k: 0.15 });
    for (const s of [-1, 1]) m.ball([0.5, 0.62, 0.16], 0x2f7fb8, { at: [-0.12, 0.92, s * 0.58], k: 0.1 });
    m.part(0.11, 0.02, 1).coil(0.26, 0.22, 0.06, GOLD, { at: [0.72, 1.82, 0], turn: [0, 0, -30] });
    for (const s of [-1, 1]) m.ball(0.12, 0xfdfaf0, { at: [0.5, 2.06, s * 0.36] }).ball(0.06, INK, { at: [0.58, 2.07, s * 0.4] });
    return m;
  },
  /* ---- what the ship carries for them */
  /** The wheel: eight spokes with handles. It turns round its hub, flat towards the bow. */
  wheel: (g) => {
    const m = new Model(g).part(0.3, 0.06, 2).loop(2.8, 2.8, 2.8, 0.42, WOOD, { turn: [0, 0, 90] });
    m.part(0.26, 0.05, 2);
    for (let i = 0; i < 4; i++) m.coil(3.7, 0.26, 0.26, 0xb97c47, { turn: [0, 90, i * 45] });
    m.part(0.24, 0.04, 2).ball([0.55, 0.8, 0.8], GOLD);
    return m;
  },
  /** A small gun on a fork: it pivots where the fork meets the rail; the muzzle is at +x. */
  swivel: (g) => {
    const m = new Model(g).part(0.3, 0.08, 2).coil(3.3, 1.2, 0.85, 0x4a4e5a, { at: [1.3, 0, 0] }).loop(0.1, 0.1, 0.1, 1.0, 0x4a4e5a, { at: [4.5, 0, 0], turn: [0, 0, 90], k: 0.3 }).ball(1.0, 0x4a4e5a, { at: [-2.1, 0, 0], k: 0.3 });
    m.carve(() => m.coil(1, 0.5, 0.5, INK, { at: [4.6, 0, 0], k: 0.1 }));
    m.part(0.24, 0.05, 2).coil(1, 0.3, 0.3, WOOD, { at: [-3, -0.2, 0], turn: [0, 0, 12] }).ball(0.5, WOOD, { at: [-3.9, -0.4, 0] });
    m.part(0.22, 0.03, 2).loop(0.1, 0.1, 0.1, 1.35, GOLD, { at: [-0.4, 0, 0], turn: [0, 0, 90] });
    return m;
  },
  fork: (g) => new Model(g).part(0.26, 0.05, 2).coil(1.6, 0.5, 0.4, IRON, { at: [0, -1.7, 0], turn: [0, 0, 90] }).box([0.4, 0.3, 1.5], 0.26, IRON, { at: [0, -0.2, 0], k: 0.2 }),
  /** Splintered planks round a dark gap. */
  hole: (g) => {
    const m = new Model(g).part(0.26, 0.06, 2).star(7, 2.5, 1.35, 0.22, 0.18, 0x1a1512);
    m.part(0.22, 0.05, 2);
    for (const [x, z, t] of [[1.9, 0.6, 20], [-1.5, 1.4, -50], [-0.6, -2, 75], [1.3, -1.6, -25]] as const) m.box([0.95, 0.16, 0.22], 0.1, 0xd9bd85, { at: [x, 0.35, z], turn: [14, t, 22] });
    return m;
  },
  /** Two planks nailed across it. */
  patch: (g) => {
    const m = new Model(g).part(0.26, 0.06, 2).box([2.9, 0.26, 0.95], 0.18, 0xb9834c, { at: [0, 0.3, 0], turn: [0, 18, 0] }).box([2.7, 0.26, 0.9], 0.18, 0x9a6236, { at: [0, 0.62, 0], turn: [0, -52, 0] });
    m.part(0.18, 0.02, 1);
    for (const [x, z] of [[2, 0.65], [-2, -0.65], [1.25, -1.6], [-1.25, 1.6]] as const) m.ball(0.2, IRON, { at: [x, 0.92, z] });
    return m;
  },
  /** Hangs from the hands by its rim: the rim is at the origin, the bottom below. */
  bucket: (g) => {
    const m = new Model(g).part(0.24, 0.06, 2).coil(1.05, 1.15, 0.9, 0xa8703c, { at: [0, -1.05, 0], turn: [0, 0, -90] });
    m.carve(() => m.coil(0.9, 0.9, 0.7, 0x5c3a20, { at: [0, -0.75, 0], turn: [0, 0, -90], k: 0.1 }));
    m.part(0.2, 0.03, 1.5).loop(1.14, 1.14, 1.14, 0.16, IRON, { at: [0, -0.35, 0] }).loop(0.98, 0.98, 0.98, 0.15, IRON, { at: [0, -1.7, 0] });
    return m;
  },
  /** What is in it. */
  slosh: (g) => new Model(g).part(0.22, 0.12, 1.5).ball([0.86, 0.3, 0.86], 0x4fb3d6, { at: [0, -0.12, 0] }),
  /** Held at the end of its handle, which runs along x to the head. */
  hammer: (g) => new Model(g).part(0.2, 0.03, 1.5).coil(1.3, 0.24, 0.2, WOOD, { at: [1.3, 0, 0] }).box([0.5, 0.85, 0.5], 0.18, IRON, { at: [2.6, 0, 0] }),
  /** Water standing on a deck: one unit of it, stretched to the planks it covers. */
  bilge: (g) => new Model(g).part(0.2, 0.09, 3).box([1, 0.5, 1], 0.16, 0x3f9fc4, { at: [0, 0.5, 0] }),
  /** The capstan: a drum on the deck with four bars. Its foot is at the origin. */
  capstan: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).coil(1.5, 1.7, 1.25, WOOD, { at: [0, 1.5, 0], turn: [0, 0, 90] }).coil(0.35, 1.9, 1.9, 0x7a4a26, { at: [0, 3.1, 0], turn: [0, 0, 90] });
    m.part(0.24, 0.04, 2);
    for (let i = 0; i < 2; i++) m.coil(3.3, 0.24, 0.24, 0xb97c47, { at: [0, 2.6, 0], turn: [0, i * 90 + 20, 0] });
    m.part(0.24, 0.04, 2).loop(1.75, 1.75, 1.75, 0.2, IRON, { at: [0, 0.5, 0] });
    return m;
  },
  /** A board two units long from the origin along x: stretched to the gap it bridges. */
  board: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).box([1, 0.16, 1.5], 0.12, 0xc99a5b, { at: [1, 0, 0] });
    m.part(0.2, 0.02, 1.5);
    for (const x of [0.5, 1.5]) m.box([0.05, 0.2, 1.5], 0.04, 0x9a6236, { at: [x, 0.02, 0] });
    return m;
  },
  /** The canoe: bow at +x, keel at the origin. */
  canoe: (g) => {
    const m = new Model(g).part(0.42, 0.09, 2.5).ball([7.2, 2.1, 2.7], 0xa8703c, { at: [0, 1.5, 0] });
    m.carve(() => m.ball([6.5, 1.9, 2.15], 0x7a4a26, { at: [0, 2.3, 0], k: 0.2 }).box([8, 1.2, 3], 0.1, 0xa8703c, { at: [0, 4, 0] }));
    m.part(0.3, 0.04, 2);
    for (const x of [-2.6, 2.4]) m.box([0.45, 0.16, 2.1], 0.1, 0xc99a5b, { at: [x, 2.05, 0] });
    m.part(0.26, 0.03, 2).loop(7.1, 2.6, 2.4, 0.22, 0x7a4a26, { at: [0, 2.8, 0] });
    return m;
  },
  /** A paddle: the grip at the origin, the blade six units along y. */
  paddle: (g) => new Model(g).part(0.2, 0.03, 1.5).coil(2.4, 0.19, 0.17, WOOD, { at: [0, 2.4, 0], turn: [0, 0, 90] }).ball([0.5, 0.22, 0.22], 0xb97c47, { at: [0, 0, 0] }).box([0.16, 1.25, 0.72], 0.14, 0xc99a5b, { at: [0, 5.6, 0] }),
  /** A sea chest, bottom at the origin, lock to +x. */
  chest: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).box([1.35, 0.8, 1.9], 0.2, 0x8a5630, { at: [0, 0.8, 0] });
    m.part(0.3, 0.07, 2).coil(1.9, 1.36, 1.36, 0x9a6236, { at: [0, 1.5, 0], turn: [0, 90, 0] });
    m.part(0.22, 0.03, 1.5);
    for (const z of [-1.25, 1.25]) m.box([1.44, 1.2, 0.17], 0.14, GOLD, { at: [0, 1.25, z] });
    m.part(0.2, 0.03, 1.5).box([0.16, 0.36, 0.3], 0.1, GOLD, { at: [1.42, 1.35, 0] }).ball(0.13, INK, { at: [1.6, 1.3, 0] });
    return m;
  },
  /** Where the map says to dig: a heap of sand with a cross on it. */
  cross: (g) => {
    const m = new Model(g).part(0.34, 0.1, 2.5).ball([2.9, 0.7, 2.9], 0xf0d9a0, { at: [0, 0.1, 0] });
    m.part(0.24, 0.03, 2);
    for (const turn of [45, -45]) m.box([1.9, 0.14, 0.34], 0.12, 0xc0392b, { at: [0, 0.78, 0], turn: [0, turn, 0] });
    return m;
  },
  /** An anchor, hung by its ring at the origin. */
  anchor: (g) => {
    const m = new Model(g).part(0.24, 0.04, 2).coil(2, 0.3, 0.3, IRON, { at: [0, -2.2, 0], turn: [0, 0, 90] }).loop(0.45, 0.45, 0.45, 0.17, IRON, { at: [0, 0, 0], turn: [90, 0, 0] }).box([0.2, 0.2, 1.2], 0.15, IRON, { at: [0, -0.9, 0] });
    for (const side of [-1, 1]) m.coil(1, 0.3, 0.2, IRON, { at: [0, -3.9, side * 0.8], turn: [side * 55, 0, 90] }).ball([0.25, 0.5, 0.45], IRON, { at: [0, -3.3, side * 1.6] });
    return m;
  },
  /** A cutlass: the grip at the origin, the blade down along -y (a limb at rest), its edge to +x. */
  cutlass: (g) => {
    const m = new Model(g).part(0.2, 0.03, 1.5).coil(0.55, 0.26, 0.24, 0x5a3a22, { at: [0, 0.1, 0], turn: [0, 0, 90] }).ball([0.75, 0.2, 0.5], GOLD, { at: [0.15, -0.55, 0] }).ball(0.3, GOLD, { at: [0, 0.75, 0] });
    m.part(0.18, 0.02, 1.2).box([0.42, 2.6, 0.09], 0.08, 0xcfd6dc, { at: [0.12, -3.3, 0], turn: [0, 0, -4] }).box([0.3, 0.8, 0.08], 0.07, 0xcfd6dc, { at: [0.42, -6.1, 0], turn: [0, 0, -22] });
    return m;
  },
  /** A flintlock, held by the butt at the origin, the barrel along -y. */
  pistol: (g) => {
    const m = new Model(g).part(0.2, 0.04, 1.5).box([0.34, 0.75, 0.3], 0.2, 0x7a4a26, { at: [-0.35, 0.35, 0], turn: [0, 0, 28] }).box([0.3, 1.1, 0.3], 0.18, 0x7a4a26, { at: [0, -0.9, 0] });
    m.part(0.16, 0.02, 1.2).coil(1.5, 0.26, 0.3, IRON, { at: [0.1, -1.9, 0], turn: [0, 0, 90] }).loop(0.34, 0.34, 0.34, 0.08, GOLD, { at: [0.1, -3.3, 0] }).ball([0.16, 0.3, 0.12], GOLD, { at: [0.42, -0.5, 0] });
    return m;
  },
  /** The ramrod: held at the origin, down along -y. */
  ramrod: (g) => new Model(g).part(0.14, 0.02, 1.2).coil(1.6, 0.1, 0.1, WOOD, { at: [0, -1.6, 0], turn: [0, 0, 90] }).ball(0.2, GOLD, { at: [0, 0.05, 0] }),
  /** Clouds of cotton wool on wires, in front of the painted sky. */
  cloud: (g) => {
    const m = new Model(g).part(3.2, 2.6, 12);
    for (const [x, y, z, r] of [[0, 0, 0, 15], [17, -2, 2, 11], [-16, -3, -1, 12], [7, 8, 0, 10], [-7, 6, 1, 9], [29, -5, 0, 7], [-28, -6, 0, 7]] as const) m.ball([r, r * 0.7, r * 0.6], 0xffffff, { at: [x, y, z], k: 5 });
    return m;
  },
} as const satisfies Record<string, (g: number) => Model>;

const named = <P extends string>(prefix: P, set: Record<PirateKind, (g: number) => Model>) =>
  Object.fromEntries(Object.entries(set).map(([kind, make]) => [prefix + kind, make])) as Record<`${P}${PirateKind}`, (g: number) => Model>;

export const FIGURES = { ...SHARED, ...named('head_', HEADS), ...named('torso_', TORSOS), ...named('hat_', HATS) };
export type FigureName = keyof typeof FIGURES;

/** How many of each can be on the table: every pirate has two of most things. */
export const FIGURE_COUNT: Partial<Record<FigureName, number>> = { limb: 160, bone: 100, hand: 44, boot: 44, eye: 44, lid: 44, brow: 44, mouth0: 22, mouth1: 22, mouth2: 22, mouth3: 22, cloud: 14, swivel: 40, fork: 40, wheel: 12, hole: 8, patch: 10, bucket: 8, slosh: 8, hammer: 8, bilge: 2, capstan: 4, board: 8, canoe: 2, paddle: 2, chest: 8, cross: 6, anchor: 2, cutlass: 20, pistol: 6, ramrod: 6 };
