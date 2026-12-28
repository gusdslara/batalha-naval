import { Model, type Vec3 } from '../../../clay/shape';
import { BUILDS, type FolkKind } from './builds';
import { cap, CELL, clay, close, CREAM, GOLD, INK, leg, lips, shade, skull, sleeve, trim, WOOD, type MouthShape, type Skull } from './sculpt';

/**
 * Those who live on the islands and work on the piers, made on the same bench as the pirates and hung
 * on the same armature: a fisherman, a grandmother who sells fruit, a girl, and the carpenter of the
 * harbour. They have two faces each, with the mouth shut and open.
 */

type Piece = (g: number) => Model;
type Head = (g: number, mouth: MouthShape) => Model;

const STRAW = 0xe3b552;
const STRAW_DARK = 0xc4913a;
const VEST = 0x3f7fb8;
const ROPE = 0xcdb88a;
const LEATHER = 0x6a4028;
const SCARF = 0xcf4a34;
const SHAWL = 0xf0c04a;
const SKIRT = 0x2f7f86;
const BLOUSE = 0xf3e6cf;
const APRON = 0xf6efdc;
const DRESS = 0xf09a3a;
const CURLS = 0x2a1f1e;
const OVERALLS = 0x3a6ea8;
const KERCHIEF = 0xf2c23f;
const AUBURN = 0x8a3f22;
const SILVER = 0xa9bcc6;
const CORAL = 0xe8705a;

const SKULLS: Record<FolkKind, Skull> = {
  fisher: { dome: [1.55, 1.7, 1.5], domeAt: [0, 2.35, 0], jaw: [1.05, 0.8, 1.1], jawTop: [1.1, 1.12], jawAt: [0.35, 1.1, 0], chin: 0.5, cheeks: 0.42, ridge: 0.26, neck: 0.6, neckLong: 0.9, ears: 0.62, drop: 0.3 },
  granny: { dome: [1.75, 1.65, 1.75], domeAt: [0, 2.0, 0], jaw: [1.2, 0.75, 1.4], jawTop: [1.05, 1.05], jawRound: 0.65, jawAt: [0.4, 0.95, 0], chin: 0.42, cheeks: 0.74, ridge: 0.1, neck: 0.8, neckLong: 0.5, ears: 0, drop: 0.3 },
  lass: { dome: [1.75, 1.75, 1.75], domeAt: [0, 2.15, 0], jaw: [1.05, 0.7, 1.15], jawTop: [1.1, 1.15], jawRound: 0.65, jawAt: [0.4, 1.0, 0], chin: 0.28, cheeks: 0.62, ridge: 0, neck: 0.5, neckLong: 0.5, ears: 0.5, drop: 0.3 },
  joiner: { dome: [1.7, 1.65, 1.65], domeAt: [0, 2.05, 0], jaw: [1.2, 0.85, 1.35], jawTop: [1.02, 1.05], jawRound: 0.55, jawAt: [0.4, 0.95, 0], chin: 0.46, cheeks: 0.58, ridge: 0.18, neck: 0.72, neckLong: 0.6, ears: 0.5, drop: 0.3 },
};
/** Dots of another clay, rolled between two fingers and pressed flat; on the lighter copy they are painted. Each has a place and the way it looks. */
function dots(m: Model, g: number, colour: number, r: number, spots: ReadonlyArray<readonly [Vec3, Vec3]>) {
  if (!close(g)) {
    m.paint(() => {
      for (const [at] of spots) m.ball(r * 1.1, colour, { at, k: 1 });
    });
    return;
  }
  trim(m, 0.105);
  for (const [at, out] of spots) m.ball([r * 0.45, r, r], colour, { at, along: out, up: [0.1, 1, 0.05] });
}
/** A place on the head, as whatever is worn on it sees it. */
const under = (kind: FolkKind, v: Vec3): Vec3 => [v[0] - BUILDS[kind].hat[0], v[1] - BUILDS[kind].hat[1], v[2] - BUILDS[kind].hat[2]];

/* ------------------------------------------------------------------ the fisherman */

/** Baked by the sun like a fig, with a nose that points at the weather and a moustache that hangs like seaweed. */
const fisherHead: Head = (g, mouth) => {
  const b = BUILDS.fisher;
  const m = new Model(g);
  const [ex, ey, ez] = b.eye;
  const [mx, my] = b.mouth;
  const drop = skull(m, g, b, mouth, SKULLS.fisher);
  m.rod([1.4, 2.6, 0], [2.05, 1.75, 0], 0.24, 0.36, b.skin, 0.25).ball([0.46, 0.38, 0.44], shade(b.skin, 1.08), { at: [2.12, 1.66, 0], k: 0.18 });
  if (close(g)) m.cut(() => {
    // Sixty summers of looking into the light.
    for (const s of [-1, 1]) for (const lean of [-0.22, 0.02, 0.26]) m.rod([ex - 0.3, ey + lean * 0.5, s * (ez + 0.5)], [ex - 0.62, ey + lean * 1.6, s * (ez + 0.78)], 0.04, 0.04, shade(b.skin, 0.62), 0.03);
    m.rod([1.42, 3.12, -0.6], [1.42, 3.12, 0.6], 0.045, 0.045, shade(b.skin, 0.62), 0.03);
  });
  lips(m, b, mouth, { smile: 22, lip: 0.6, drop: 0.3 });
  clay(m, CELL.curl, 0.03, 0.8);
  for (const s of [-1, 1]) m.bow(0.72, 0.27, 0.13, 74, b.brow, { at: [mx + 0.14, my + 0.24 - drop * 0.1, s * 0.56], along: [-0.25, -0.62, s], up: [0.3, 1, 0], k: 0.08 });
  m.ball([0.36, 0.5, 0.42], b.brow, { at: [mx - 0.12, my - 0.95 - drop, 0] });
  clay(m, CELL.hair, 0.06, 0.8);
  m.ball([1.0, 0.95, 1.42], b.brow, { at: [-0.72, 1.9, 0] });
  return m;
};

/** A hat of plaited straw, one long roll wound round and round: a wide brim that has seen rain, a crown, a red ribbon. */
const fisherHat: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.cloth, 0.04, 1);
  m.group([-0.1, 0.18, 0], [4, 0, 9], () => {
    for (let i = 0; i < 4; i++) m.loop(1.72 + i * 0.4, 1.72 + i * 0.4, 1.72 + i * 0.4, 0.25, i % 2 ? STRAW_DARK : STRAW, { at: [0, 0.1 - i * i * 0.045, 0], k: 0.06 });
    // The crown, with a dent where it is taken off.
    for (const [r, y] of [[1.6, 0.42], [1.55, 0.8], [1.46, 1.16], [1.24, 1.48], [0.84, 1.66], [0.4, 1.66]] as const) m.loop(r, r, r, 0.27, y === 0.8 || y === 1.48 ? STRAW_DARK : STRAW, { at: [0, y, 0], k: 0.06 });
    m.ball([1.5, 0.3, 1.5], STRAW_DARK, { at: [0, 0.35, 0], k: 0.1 }).ball([0.95, 0.25, 0.95], STRAW, { at: [0, 1.5, 0], k: 0.1 });
    clay(m, 0.15, 0.02, 1);
    m.loop(1.72, 1.72, 1.72, 0.2, SCARF, { at: [0, 0.48, 0] });
    m.rod([-1.7, 0.45, 0.2], [-2.5, 0.05, 0.75], 0.2, 0.13, SCARF).rod([-1.7, 0.45, -0.05], [-2.6, 0.12, -0.35], 0.2, 0.13, SCARF);
    if (close(g)) {
      trim(m, 0.12);
      for (const [a, long] of [[0.7, 0.4], [2.4, 0.35], [3.6, 0.45], [5.4, 0.35]] as const) m.rod([Math.cos(a) * 2.95, -0.3, Math.sin(a) * 2.95], [Math.cos(a + 0.1) * (3.1 + long), -0.45, Math.sin(a + 0.1) * (3.1 + long)], 0.09, 0.05, STRAW);
    }
  });
  return m;
};

/** Ribs and sinew under a waistcoat that has lost its buttons; today's catch hangs from the rope that holds up the trousers. */
const fisherTorso: Piece = (g) => {
  const b = BUILDS.fisher;
  const m = new Model(g);
  clay(m, CELL.cloth, 0.05, 1.6);
  m.ball([1.05, 1.0, 1.25], b.trouser, { at: [0, 0, 0] });
  m.taper([0.98, 1.45, 1.18], 0.7, [1.05, 1.15], b.skin, { at: [0.08, 1.95, 0], k: 0.15 }).ball([0.7, 0.55, 0.85], b.skin, { at: [0, 3.2, 0], k: 0.35 });
  if (close(g)) m.cut(() => {
    m.ball([0.16, 0.12, 0.12], shade(b.skin, 0.55), { at: [1.12, 1.15, 0], k: 0.05 });
    m.rod([1.2, 2.95, 0], [1.16, 1.7, 0], 0.05, 0.05, shade(b.skin, 0.68), 0.05);
  });
  // The waistcoat: a coat of clay all round, cut open in front.
  clay(m, 0.2, 0.05, 1.4);
  m.taper([1.2, 1.3, 1.42], 0.75, [1.04, 1.12], VEST, { at: [0.0, 2.0, 0] });
  for (const s of [-1, 1]) m.ball([0.72, 0.62, 0.62], VEST, { at: [0, 2.98, s * 1.36], k: 0.25 });
  m.carve(() => m.box([1.4, 3, 0.52], 0.2, shade(VEST, 0.7), { at: [1.55, 2.2, 0] }).ball([1.0, 0.62, 0.95], shade(VEST, 0.7), { at: [0.12, 3.5, 0], k: 0.08 }));
  clay(m, 0.17, 0.03, 0.8);
  m.loop(1.08, 1.28, 1.0, 0.16, ROPE, { at: [0, 0.62, 0], turn: [0, 0, -4] });
  m.ball(0.24, ROPE, { at: [1.12, 0.52, 0.35] }).rod([1.12, 0.5, 0.35], [1.25, -0.35, 0.55], 0.13, 0.11, ROPE);
  // Two fish on a string.
  m.rod([0.1, 0.6, -1.36], [0.12, 0.1, -1.6], 0.09, 0.09, ROPE);
  for (const [x, colour, long] of [[-0.22, SILVER, 0.86], [0.42, CORAL, 0.72]] as const) {
    m.ball([0.36, long, 0.22], colour, { at: [x, 0.1 - long, -1.64], turn: [4, 0, x * 14] }).ball([0.4, 0.2, 0.13], shade(colour, 0.85), { at: [x * 1.5, -0.02 - long * 2, -1.7], k: 0.05 });
  }
  if (close(g)) {
    trim(m);
    for (const [x, long] of [[-0.22, 0.86], [0.42, 0.72]] as const) m.ball([0.09, 0.09, 0.07], INK, { at: [x + 0.12, 0.1 - long * 0.45, -1.85] });
    // A shark's tooth on a cord.
    m.loop(0.72, 0.78, 0.7, 0.07, LEATHER, { at: [0.42, 3.1, 0], turn: [0, 0, -30] });
    m.rod([1.12, 2.68, 0], [1.24, 2.25, 0], 0.17, 0.05, CREAM);
  }
  return m;
};

const fisherArm: Piece = (g) => {
  const b = BUILDS.fisher;
  const m = new Model(g);
  clay(m, CELL.limb * 0.85, 0.04, 1.2);
  const long = sleeve(m, b, b.skin, { taper: [1.08, 0.96, 0.8] });
  m.ball([0.46, 0.62, 0.46], b.skin, { at: [0.14, -b.upper * 0.5, 0], k: 0.3 });
  if (close(g)) {
    trim(m);
    m.loop(0.42, 0.42, 0.42, 0.1, SCARF, { at: [0, -long + 0.22, 0] });
  }
  return m;
};

/** Trousers rolled to the knee over bare brown shins, and feet that have never met a shoe they liked. */
const fisherLeg: Piece = (g) => {
  const b = BUILDS.fisher;
  const m = new Model(g);
  clay(m, CELL.limb * 0.85, 0.04, 1.2);
  const { start, ankle, ground } = leg(m, b, { trouser: b.trouser, boot: b.skin, sole: LEATHER, top: 0.22, taper: [1.12, 1.04, 0.72], foot: [1.05, 0.72, 0.95] });
  m.loop(b.legThick * 1.04, b.legThick * 1.04, b.legThick * 1.04, 0.2, shade(b.trouser, 0.88), { at: [0, start + 0.08, 0] });
  // The strap of a sandal.
  clay(m, 0.13, 0.02, 0.8);
  m.bow(0.72, 0.13, 0.13, 150, LEATHER, { at: [0.72, ground + 0.72, 0], along: [0, 0, 1], up: [0, -1, 0] });
  if (close(g)) m.loop(0.42, 0.42, 0.42, 0.09, LEATHER, { at: [0, ankle + 0.12, 0] });
  return m;
};

/* ------------------------------------------------------------------ the grandmother */

/** Cheeks like two apples, a nose like a third, and spectacles over which she sees everything. */
const grannyHead: Head = (g, mouth) => {
  const b = BUILDS.granny;
  const m = new Model(g);
  const [ex, ey, ez, er] = b.eye;
  skull(m, g, b, mouth, SKULLS.granny);
  m.rod([1.5, 2.2, 0], [1.95, 1.65, 0], 0.22, 0.34, b.skin, 0.2).ball([0.5, 0.45, 0.5], 0xd9806a, { at: [2.08, 1.52, 0], k: 0.18 });
  m.stain(() => {
    for (const s of [-1, 1]) m.ball(0.5, 0xd9705a, { at: [1.35, 1.2, s * 1.12], k: 0.55 });
  });
  lips(m, b, mouth, { smile: 42, lip: 0.55, drop: 0.3 });
  // What the scarf does not hide of her hair.
  clay(m, CELL.curl, 0.03, 0.8);
  for (let i = -2; i <= 2; i++) m.ball([0.36, 0.34, 0.36], b.brow, { at: [1.36 - Math.abs(i) * 0.12, 3.08 - Math.abs(i) * 0.12, i * 0.46], k: 0.08 });
  if (close(g)) {
    trim(m, 0.1);
    for (const s of [-1, 1]) m.loop(er * 1.32, er * 1.32, er * 1.32, 0.075, GOLD, { at: [ex + er * 0.95, ey - 0.12, s * ez], along: [0.12, 1, 0], up: [1, -0.12, s * 0.12] });
    m.rod([ex + er * 1.0, ey - 0.05, -0.16], [ex + er * 1.0, ey - 0.05, 0.16], 0.07, 0.07, GOLD);
  }
  return m;
};

/** A red scarf with white spots, pulled over the bun and tied under the chin. */
const grannyScarf: Piece = (g) => {
  const m = new Model(g);
  const at = under('granny', SKULLS.granny.domeAt!);
  clay(m, 0.22, 0.05, 1.3);
  m.ball([1.98, 1.88, 1.98], SCARF, { at }).ball([1.25, 1.05, 1.72], SCARF, { at: [at[0] - 0.2, at[1] - 1.2, 0], k: 0.4 });
  // The bun under it, and the corner that hangs down behind.
  m.ball([0.85, 0.8, 0.9], SCARF, { at: [at[0] - 1.75, at[1] + 0.35, 0], k: 0.35 });
  m.taper([0.24, 0.95, 0.42], 0.2, [1, 2.7], SCARF, { at: [at[0] - 1.55, at[1] - 1.6, 0], turn: [0, 0, -10], k: 0.3 });
  m.carve(() => m.ball([1.75, 1.72, 1.52], shade(SCARF, 0.7), { at: [at[0] + 1.85, at[1] - 0.25, 0], k: 0.1 }));
  dots(m, g, CREAM, 0.23, ([[0.75, 0.95], [1.7, 0.55], [2.5, 0.75], [3.8, 0.75], [4.6, 0.55], [5.5, 0.95], [2.1, 0.0], [4.2, 0.0], [0, 1.2], [1.6, 1.15], [4.7, 1.15], [3.14, 1.2]] as const).map(([a, h]) => {
    const out: Vec3 = [Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)];
    return [[at[0] + out[0] * 1.99, at[1] + out[1] * 1.89, out[2] * 1.99], out] as [Vec3, Vec3];
  }));
  clay(m, 0.16, 0.03, 0.8);
  m.ball([0.32, 0.28, 0.36], SCARF, { at: [at[0] + 0.95, at[1] - 2.2, 0] });
  for (const s of [-1, 1]) m.rod([at[0] + 1.0, at[1] - 2.2, s * 0.1], [at[0] + 1.35, at[1] - 2.85, s * 0.62], 0.24, 0.14, SCARF).rod([at[0] + 0.9, at[1] - 2.15, s * 0.2], [at[0] + 0.35, at[1] - 1.75, s * 1.35], 0.24, 0.3, SCARF);
  return m;
};

/** A skirt like a bell that comes to the ground in folds, an apron with a pocket, and a shawl she knitted when the king was a boy. */
const grannyTorso: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.cloth, 0.05, 1.8);
  m.taper([2.12, 1.6, 2.2], 0.42, [0.64, 0.7], SKIRT, { at: [0, -0.5, 0] });
  // Folds pressed in with the side of a finger.
  m.cut(() => {
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      if (Math.cos(a) > 0.75) continue;
      m.rod([Math.cos(a) * 1.62, 0.4, Math.sin(a) * 1.78], [Math.cos(a) * 2.5, -2.2, Math.sin(a) * 2.6], 0.07, 0.24, SKIRT, 0.12);
    }
  });
  clay(m, 0.16, 0.03, 1.2);
  m.loop(2.04, 2.13, 0.62, close(g) ? 0.15 : 0.27, BLOUSE, { at: [0, -1.62, 0] });
  clay(m, CELL.cloth, 0.05, 1.8);
  m.taper([1.3, 1.15, 1.52], 0.8, [0.92, 1.02], BLOUSE, { at: [0, 2.05, 0] }).ball([1.45, 0.95, 1.55], BLOUSE, { at: [0.2, 1.7, 0], k: 0.4 });
  // The apron, tied behind in a bow.
  clay(m, 0.2, 0.03, 1.4);
  m.box([0.2, 1.4, 1.12], 0.18, APRON, { at: [1.88, -0.4, 0], turn: [0, 0, 14] });
  m.loop(1.42, 1.58, 1.35, 0.2, APRON, { at: [0.04, 1.05, 0] });
  dots(m, g, SCARF, 0.2, [-0.68, 0, 0.68].map((z) => [[2.37, -1.25, z], [1, 0.25, 0]] as [Vec3, Vec3]));
  if (close(g)) {
    m.ball(0.26, APRON, { at: [-1.5, 1.05, 0] });
    for (const s of [-1, 1]) m.bow(0.62, 0.17, 0.17, 290, APRON, { at: [-1.6, 1.0, s * 0.46], along: [0, 0.3, s], up: [-1, 0, 0] }).rod([-1.55, 1.0, s * 0.1], [-1.95, -0.15, s * 0.45], 0.17, 0.13, APRON);
    m.cut(() => m.bow(0.62, 0.05, 0.05, 60, shade(APRON, 0.7), { at: [2.02, -0.3, 0], along: [0, 0, 1], up: [0, 1, 0], k: 0.03 }));
  }
  // The shawl: over both shoulders, a corner down the back, a knot in front.
  clay(m, 0.21, 0.05, 1.2);
  m.ball([1.5, 0.82, 2.12], SHAWL, { at: [-0.05, 2.92, 0] });
  m.taper([0.26, 1.05, 0.34], 0.22, [1, 4.2], SHAWL, { at: [-1.42, 2.15, 0], turn: [0, 0, -6], k: 0.3 });
  for (const s of [-1, 1]) m.rod([0.9, 3.05, s * 1.0], [1.55, 2.3, 0], 0.42, 0.24, SHAWL, 0.2);
  m.carve(() => m.ball([0.85, 0.7, 0.85], shade(SHAWL, 0.75), { at: [0.05, 3.85, 0], k: 0.1 }));
  m.ball([0.3, 0.3, 0.34], SHAWL, { at: [1.62, 2.22, 0], k: 0.05 });
  for (const s of [-1, 1]) m.rod([1.62, 2.2, s * 0.08], [1.78, 1.42, s * 0.36], 0.24, 0.16, SHAWL, 0.05);
  if (close(g)) {
    // Two rows of red, knitted in.
    trim(m);
    for (const [y, z] of [[2.45, 0.98], [2.05, 0.68]] as const) for (let i = -3; i <= 3; i++) m.ball([0.09, 0.12, z / 6.4], SCARF, { at: [-1.72 + (2.45 - y) * 0.12, y, (i / 3) * z * 0.86] });
  }
  return m;
};

const grannyArm: Piece = (g) => {
  const b = BUILDS.granny;
  const m = new Model(g);
  clay(m, CELL.limb * 0.9, 0.04, 1.2);
  const long = sleeve(m, b, BLOUSE, { taper: [1.12, 1.08, 0.92], short: 0.55 });
  m.loop(0.55, 0.55, 0.55, 0.16, BLOUSE, { at: [0, -long + 0.58, 0] });
  if (close(g)) {
    trim(m);
    m.loop(0.5, 0.5, 0.5, 0.09, GOLD, { at: [0, -long + 0.2, 0] });
  }
  return m;
};

const grannyLeg: Piece = (g) => {
  const b = BUILDS.granny;
  const m = new Model(g);
  clay(m, CELL.limb * 0.9, 0.04, 1.2);
  leg(m, b, { trouser: BLOUSE, boot: b.shoe, shaft: CREAM, top: 0.6, taper: [1.0, 0.95, 0.85], foot: [1.05, 0.95, 1.05] });
  return m;
};

/* ------------------------------------------------------------------ the girl */

/** Eyes that miss nothing and a grin with a tooth on the way. */
const lassHead: Head = (g, mouth) => {
  const b = BUILDS.lass;
  const m = new Model(g);
  skull(m, g, b, mouth, SKULLS.lass);
  m.ball([0.34, 0.28, 0.4], shade(b.skin, 1.08), { at: [1.98, 1.56, 0], k: 0.16 });
  m.stain(() => {
    for (const s of [-1, 1]) m.ball(0.42, 0xb8604a, { at: [1.32, 1.22, s * 1.2], k: 0.4 });
  });
  lips(m, b, mouth, { smile: 44, lip: 0.5, drop: 0.3 });
  return m;
};

/** Hair in two clouds tied with ribbon, and a flower she found on the way. */
const lassHair: Piece = (g) => {
  const m = new Model(g);
  const at = under('lass', SKULLS.lass.domeAt!);
  clay(m, CELL.hair, 0.06, 0.6);
  cap(m, SKULLS.lass.dome!, at, CURLS, { grow: 0.15, edge: 0.12, slant: 36, roll: 0 });
  for (const s of [-1, 1]) {
    const c: Vec3 = [at[0] - 0.45, at[1] + 1.35, s * 1.95];
    m.ball(0.92, CURLS, { at: c, k: 0.15 });
    // Every cloud is a handful of small balls rolled between two fingers.
    for (let i = 0; i < 9; i++) {
      const [a, h] = [i * 2.4, -0.75 + (i / 8) * 1.6];
      m.ball(0.42, CURLS, { at: [c[0] + Math.cos(a) * Math.cos(h) * 0.82, c[1] + Math.sin(h) * 0.82, c[2] + Math.sin(a) * Math.cos(h) * 0.82], k: 0.06 });
    }
  }
  if (close(g)) m.cut(() => m.rod([at[0] + 1.75, at[1] + 1.1, 0], [at[0] - 1.6, at[1] + 1.1, 0], 0.055, 0.055, shade(CURLS, 1.7), 0.03));
  clay(m, 0.14, 0.02, 0.8);
  for (const s of [-1, 1]) m.loop(0.5, 0.5, 0.5, 0.17, CORAL, { at: [at[0] - 0.35, at[1] + 1.1, s * 1.32], along: [1, 0, 0], up: [0, 0.75, s * -0.66] });
  const f: Vec3 = [at[0] + 1.05, at[1] + 1.35, 1.0];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    m.ball([0.16, 0.27, 0.27], 0xfff3e0, { at: [f[0] - Math.cos(a) * 0.16, f[1] + Math.cos(a) * 0.3, f[2] + Math.sin(a) * 0.3], turn: [0, -40, 25], k: 0.02 });
  }
  m.ball(0.17, KERCHIEF, { at: [f[0] + 0.12, f[1] + 0.06, f[2] + 0.06] });
  return m;
};

/** A dress like a tent, cut from an old sail and dyed twice, with a pocket full of shells. */
const lassTorso: Piece = (g) => {
  const m = new Model(g);
  clay(m, 0.2, 0.04, 1.5);
  m.taper([1.4, 1.72, 1.45], 0.42, [0.56, 0.68], DRESS, { at: [0, 0.6, 0] });
  for (const s of [-1, 1]) m.ball(0.52, DRESS, { at: [0, 1.95, s * 1.02], k: 0.25 });
  // The dress is a rounded block: the dots lie on its four sides.
  const spots: [Vec3, Vec3][] = [];
  for (const [y, k] of [[-0.45, 1], [0.35, 0.86], [1.15, 0.72]] as const) for (const u of y === 0.35 ? [0] : [-0.45, 0.45]) {
    for (const s of [-1, 1]) spots.push([[s * 1.36 * k, y, u * 1.5 * k], [s, 0.25, 0]], [[u * 1.4 * k, y, s * 1.43 * k], [0, 0.2, s]]);
  }
  dots(m, g, CREAM, 0.19, spots);
  clay(m, 0.14, 0.02, 0.8);
  m.loop(1.36, 1.43, 0.48, close(g) ? 0.14 : 0.25, CREAM, { at: [0, -0.98, 0] });
  m.loop(0.62, 0.72, 0.6, 0.15, CREAM, { at: [0, 2.28, 0] });
  if (close(g)) {
    trim(m);
    for (let i = -2; i <= 2; i++) m.ball([0.12, 0.17, 0.15], i % 2 ? CORAL : 0xfff3e0, { at: [0.92 - Math.abs(i) * 0.08, 1.86 + Math.abs(i) * 0.1, i * 0.28] });
  }
  return m;
};

const lassArm: Piece = (g) => {
  const b = BUILDS.lass;
  const m = new Model(g);
  clay(m, CELL.limb * 0.75, 0.03, 1.1);
  const long = sleeve(m, b, b.skin, { taper: [1.0, 0.95, 0.84] });
  clay(m, 0.16, 0.04, 0.9);
  m.ball([0.62, 0.56, 0.62], DRESS, { at: [0, -0.1, 0] });
  if (close(g)) {
    trim(m);
    m.loop(0.36, 0.36, 0.36, 0.08, KERCHIEF, { at: [0, -long + 0.2, 0] });
  }
  return m;
};

const lassLeg: Piece = (g) => {
  const b = BUILDS.lass;
  const m = new Model(g);
  clay(m, CELL.limb * 0.75, 0.03, 1.1);
  const { ground } = leg(m, b, { trouser: b.skin, boot: b.skin, sole: LEATHER, top: 0.5, taper: [1.05, 1.0, 0.8], foot: [1.05, 0.8, 0.95] });
  clay(m, 0.12, 0.02, 0.8);
  m.bow(0.56, 0.11, 0.11, 150, CORAL, { at: [0.56, ground + 0.6, 0], along: [0, 0, 1], up: [0, -1, 0] });
  if (close(g)) m.paint(() => m.ball(0.17, 0xb8503a, { at: [b.legThick, -b.thigh, 0], k: 1 }));
  return m;
};

/* ------------------------------------------------------------------ the carpenter of the harbour */

/** Freckles, a chin that settles arguments, and a pencil behind the ear. */
const joinerHead: Head = (g, mouth) => {
  const b = BUILDS.joiner;
  const m = new Model(g);
  skull(m, g, b, mouth, SKULLS.joiner);
  m.rod([1.5, 2.3, 0], [1.88, 1.72, 0], 0.2, 0.3, b.skin, 0.2).ball([0.4, 0.34, 0.42], 0xe59a78, { at: [1.98, 1.58, 0], k: 0.16 });
  if (close(g)) m.paint(() => {
    for (const s of [-1, 1]) for (const [dy, dz] of [[0, 0], [0.2, 0.26], [-0.08, 0.42], [0.1, -0.28]] as const) m.ball(0.1, 0xb8703f, { at: [1.56, 1.46 + dy, s * (0.95 + dz)], k: 1 });
  });
  lips(m, b, mouth, { smile: 20, lip: 0.6, drop: 0.3 });
  clay(m, CELL.hair, 0.06, 0.8);
  m.ball([1.4, 1.35, 1.62], AUBURN, { at: [-0.5, 1.9, 0] });
  for (const s of [-1, 1]) m.rod([0.45, 2.5, s * 1.58], [0.62, 1.25, s * 1.46], 0.26, 0.14, AUBURN, 0.12);
  // Rolled up at the back, out of the way of the saw.
  m.loop(0.42, 0.42, 0.42, 0.36, AUBURN, { at: [-1.95, 2.0, 0], along: [0.15, 1, 0], up: [1, -0.15, 0], k: 0.15 });
  if (close(g)) {
    trim(m, 0.1);
    m.rod([-0.75, 2.75, 1.85], [0.75, 2.5, 1.84], 0.11, 0.11, KERCHIEF).rod([0.75, 2.5, 1.84], [1.0, 2.46, 1.84], 0.1, 0.03, INK);
  }
  return m;
};

/** A yellow kerchief with the knot on top. */
const joinerHat: Piece = (g) => {
  const m = new Model(g);
  const at = under('joiner', SKULLS.joiner.domeAt!);
  clay(m, 0.2, 0.04, 1.2);
  cap(m, SKULLS.joiner.dome!, at, KERCHIEF, { grow: 0.14, edge: 0.34, slant: 20, roll: 0 });
  // Folded into a band over the forehead.
  m.loop(1.76, 1.71, 1.65, 0.24, KERCHIEF, { at: [at[0], at[1] + 0.5, 0], turn: [0, 0, 20], k: 0.2 });
  m.ball([0.36, 0.34, 0.38], KERCHIEF, { at: [at[0] + 1.35, at[1] + 1.55, 0], k: 0.1 });
  for (const s of [-1, 1]) m.ball([0.22, 0.52, 0.34], KERCHIEF, { at: [at[0] + 1.35, at[1] + 2.0, s * 0.45], turn: [s * 38, 0, -14], k: 0.08 });
  dots(m, g, SCARF, 0.17, ([[1.1, 0.75], [2.0, 0.55], [2.9, 0.85], [3.7, 0.5], [4.4, 0.8], [5.3, 0.7], [1.6, 1.15], [4.0, 1.2]] as const).map(([a, h]) => {
    const out: Vec3 = [Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)];
    return [[at[0] + out[0] * 1.83, at[1] + out[1] * 1.78, out[2] * 1.78], out] as [Vec3, Vec3];
  }));
  return m;
};

/** Overalls over a rolled-up shirt, and a belt with everything in it that a ship can break. */
const joinerTorso: Piece = (g) => {
  const m = new Model(g);
  clay(m, CELL.cloth, 0.05, 1.7);
  m.ball([1.35, 1.15, 1.65], OVERALLS, { at: [0, 0, 0] }).taper([1.32, 0.75, 1.55], 0.5, [0.95, 0.98], OVERALLS, { at: [0.05, 0.9, 0], k: 0.3 });
  // The shirt is another lump, so that the blue ends in a line.
  clay(m, CELL.cloth, 0.05, 1.7);
  m.taper([1.25, 1.35, 1.6], 0.75, [0.98, 1.1], CREAM, { at: [0, 2.4, 0] });
  for (const s of [-1, 1]) m.ball(0.86, CREAM, { at: [0, 3.05, s * 1.88], k: 0.3 });
  m.loop(0.78, 0.88, 0.76, 0.24, CREAM, { at: [0, 3.65, 0] });
  // The bib and its straps, crossed behind.
  clay(m, 0.19, 0.03, 1.2);
  m.box([0.2, 0.95, 0.98], 0.18, OVERALLS, { at: [1.32, 2.2, 0], turn: [0, 0, 3] });
  for (const s of [-1, 1]) m.rod([1.25, 3.0, s * 0.72], [0.2, 3.78, s * 0.98], 0.2, 0.2, OVERALLS).rod([0.2, 3.78, s * 0.98], [-1.0, 3.2, s * 0.6], 0.2, 0.2, OVERALLS).rod([-1.0, 3.2, s * 0.6], [-1.32, 1.4, s * -0.6], 0.2, 0.2, OVERALLS);
  clay(m, 0.17, 0.03, 1);
  m.loop(1.44, 1.68, 1.35, 0.23, LEATHER, { at: [0, 0.62, 0], turn: [0, 0, -4] });
  // A pouch on the left with a mallet and two chisels, a coil of line on the right.
  m.box([0.6, 0.55, 0.3], 0.2, LEATHER, { at: [0.15, 0.1, -1.95] });
  m.rod([-0.15, 0.3, -1.98], [-0.3, 1.35, -2.12], 0.12, 0.12, WOOD).box([0.36, 0.24, 0.24], 0.12, shade(WOOD, 0.8), { at: [-0.32, 1.5, -2.14], turn: [0, 0, 8] });
  m.rod([0.3, 0.3, -1.98], [0.36, 1.05, -2.1], 0.13, 0.15, SCARF);
  m.loop(0.42, 0.5, 0.42, 0.17, ROPE, { at: [0.1, -0.1, 1.95], along: [1, 0, 0], up: [0, 0.2, 1] });
  if (close(g)) {
    trim(m);
    for (const s of [-1, 1]) m.ball([0.12, 0.18, 0.18], GOLD, { at: [1.52, 2.9, s * 0.72] });
    m.box([0.14, 0.27, 0.3], 0.1, GOLD, { at: [1.62, 0.5, 0] });
    m.cut(() => m.box([0.12, 0.05, 0.5], 0.02, shade(OVERALLS, 0.6), { at: [1.55, 2.45, 0] }));
  }
  return m;
};

const joinerArm: Piece = (g) => {
  const b = BUILDS.joiner;
  const m = new Model(g);
  clay(m, CELL.limb, 0.04, 1.3);
  const long = sleeve(m, b, CREAM, { taper: [1.08, 1.02, 0.94], short: b.fore * 0.78 });
  m.loop(0.72, 0.72, 0.72, 0.2, CREAM, { at: [0, -long + b.fore * 0.78, 0] });
  m.ball([0.66, 0.8, 0.68], b.skin, { at: [0.05, -long + b.fore * 0.42, 0], k: 0.3 });
  return m;
};

const joinerLeg: Piece = (g) => {
  const b = BUILDS.joiner;
  const m = new Model(g);
  clay(m, CELL.limb, 0.04, 1.3);
  leg(m, b, { trouser: OVERALLS, boot: b.shoe, top: 0.62, cuff: 0.16, taper: [1.08, 1.0, 0.86] });
  m.paint(() => m.box([0.5, 0.42, 0.42], 0.05, 0x7fa8d0, { at: [b.legThick, -b.thigh, 0], k: 1 }));
  return m;
};

/* ------------------------------------------------------------------ */

export const FOLK_HEADS: Record<FolkKind, Head> = { fisher: fisherHead, granny: grannyHead, lass: lassHead, joiner: joinerHead };
export const FOLK_TORSOS: Record<FolkKind, Piece> = { fisher: fisherTorso, granny: grannyTorso, lass: lassTorso, joiner: joinerTorso };
export const FOLK_HATS: Record<FolkKind, Piece> = { fisher: fisherHat, granny: grannyScarf, lass: lassHair, joiner: joinerHat };
export const FOLK_ARMS: Record<FolkKind, Piece> = { fisher: fisherArm, granny: grannyArm, lass: lassArm, joiner: joinerArm };
export const FOLK_LEGS: Record<FolkKind, Piece> = { fisher: fisherLeg, granny: grannyLeg, lass: lassLeg, joiner: joinerLeg };

/** A basket of fruit, held by the top of its handle. */
export const basket: Piece = (g) => {
  const m = new Model(g).part(0.2, 0.03, 1);
  for (let i = 0; i < 5; i++) m.loop(0.86 + i * 0.09, 0.86 + i * 0.09, 0.8, 0.17, i % 2 ? STRAW_DARK : STRAW, { at: [0, -2.45 + i * 0.25, 0], k: 0.04 });
  m.ball([0.9, 0.2, 0.9], STRAW_DARK, { at: [0, -2.45, 0], k: 0.1 });
  m.bow(1.95, 0.13, 0.13, 170, STRAW_DARK, { at: [0, 0, 0], along: [1, 0, 0], up: [0, -1, 0] });
  m.part(0.18, 0.03, 0.9);
  for (const [x, y, z, r, colour] of [[0.4, -1.25, 0.3, 0.46, 0xf08a2e], [-0.42, -1.25, 0.36, 0.42, 0xd2402f], [0.05, -1.22, -0.45, 0.46, 0x8fae3a], [0.0, -0.95, 0.08, 0.4, 0xf2c23f], [-0.55, -1.3, -0.35, 0.36, 0xf08a2e]] as const) m.ball(r, colour, { at: [x, y, z] });
  return m;
};
