import { Model, type Vec3 } from '../../../clay/shape';
import { ANKLE, PALM, type Build } from './builds';

/**
 * What every puppet of the cast is made with: the clays, a skull to build a face on, replacement
 * mouths, sleeves and legs rolled to the length of the armature, hands, eyes and lids. Pieces are
 * modelled around the joint they hang from; a limb hangs down from it along -y with its front to +x.
 */

export const INK = 0x1d1a20;
export const WOOD = 0x9a6236;
export const GOLD = 0xf2b632;
export const IRON = 0x3b3e49;
export const TOOTH = 0xfff6dc;
export const BONE = 0xece4cc;
export const CREAM = 0xf3ecd8;
const INSIDE = 0x3a1418;
const TONGUE = 0xc9483a;

/** A clay made darker (below 1) or paler. */
export const shade = (colour: number, k: number) =>
  [16, 8, 0].reduce((out, s) => out | (Math.round(Math.min(255, ((colour >> s) & 255) * k)) << s), 0);

/** The copy the lens comes close to gets its buttons and stitches; the one seen from afar does without. */
export const close = (g: number) => g < 2;

/**
 * Sizes of the mesh. The big masses of a puppet are coarse and what is pressed onto them (braid, buttons,
 * curls, teeth) is a lump of its own, fine and small: that is where the triangles go, and it is also why
 * a button has an edge instead of being a smear of colour.
 */
export const CELL = { face: 0.185, hair: 0.24, cloth: 0.25, limb: 0.2, small: 0.12, trim: 0.13, curl: 0.15 };

/** A new lump for a puppet: the hand that made it left it a little uneven. */
export const clay = (m: Model, cell: number, lump = 0.04, spacing = 1.3) => m.part(cell, lump, spacing, close(m.grain) ? 0 : cell * COARSE);
/** How much wider the mesh of the lighter copy of a puppet is, at the least. */
const COARSE = 1.6;
/** A new lump for the small things pressed onto a puppet. */
export const trim = (m: Model, cell = CELL.trim) => m.part(cell, 0.012, 0.7);

export type MouthShape = 0 | 1 | 2 | 3;

export interface Skull {
  /** The cranium: its radii and its middle. */
  dome?: Vec3;
  domeAt?: Vec3;
  /** The jaw: half sizes of a block, how much narrower it is at the cheekbones (front to back, side to side), how round, and where. */
  jaw?: Vec3;
  jawTop?: readonly [number, number];
  jawRound?: number;
  jawAt?: Vec3;
  chin?: number;
  cheeks?: number;
  /** Thickness of the ridge over the eyes. */
  ridge?: number;
  neck?: number;
  /** Length of the neck up to where the jaw begins. */
  neckLong?: number;
  ears?: number;
  earAt?: readonly [number, number, number];
  /** How far the jaw falls for a shout. */
  drop?: number;
}

/** How far the jaw of this replacement face hangs. */
export const dropOf = (mouth: MouthShape, most = 0.3) => (mouth === 2 ? most : mouth === 1 ? most * 0.25 : 0);

/**
 * The bare head from the neck up, in skin: cranium, jaw, cheeks, the mound the mouth is cut into, a ridge
 * over the eyes, ears and sockets. The neck ends in a ball that turns in the collar.
 */
export function skull(m: Model, g: number, b: Build, mouth: MouthShape, s: Skull = {}) {
  const { dome = [1.8, 1.85, 1.75], domeAt = [0.05, 2.15, 0], jaw = [1.2, 0.8, 1.3], jawTop = [1.05, 1.1], jawRound = 0.6, jawAt = [0.4, 1.0, 0], chin = 0.5, cheeks = 0.55, ridge = 0.26, neck = 0.72, neckLong = 0.8, ears = 0.5 } = s;
  const drop = dropOf(mouth, s.drop);
  const skin = b.skin;
  const [ex, ey, ez, er] = b.eye;
  const [mx, my, mw] = b.mouth;
  clay(m, CELL.face, 0.05, 1.5);
  m.ball(neck, skin, { at: [0, 0, 0] }).rod([0, 0, 0], [0.05, neckLong, 0], neck * 0.95, neck * 0.88, skin, 0.2);
  m.ball(dome, skin, { at: domeAt, k: 0.35 });
  m.taper(jaw, jawRound, jawTop, skin, { at: [jawAt[0], jawAt[1] - drop, jawAt[2]], k: 0.45 });
  if (chin > 0) m.ball([chin, chin * 0.8, chin * 1.15], skin, { at: [mx - 0.3, my - 0.7 - drop, 0], k: 0.3 });
  for (const side of [-1, 1]) m.ball([cheeks, cheeks * 0.9, cheeks], skin, { at: [ex - 0.32, ey - 0.9 - drop * 0.3, side * (ez + 0.3)], k: 0.4 });
  m.ball([0.55, 0.5, mw + 0.3], skin, { at: [mx - 0.42, my - drop * 0.5, 0], k: 0.4 });
  if (ridge > 0) m.bow(ez + er * 1.3, ridge, ridge * 0.9, 60, skin, { at: [ex - 0.1, ey + er * 1.2, 0], along: [0, 0, 1], up: [-1, 0.15, 0], k: 0.3 });
  if (ears > 0) {
    const [ax, ay, az] = s.earAt ?? [-0.15, ey - 0.3, dome[2] + domeAt[2] - 0.02];
    for (const side of [-1, 1]) m.ball([ears * 0.5, ears, ears * 0.42], skin, { at: [ax, ay, side * az], turn: [side * -14, side * -22, 0], k: 0.12 });
    m.cut(() => {
      for (const side of [-1, 1]) m.ball([ears * 0.24, ears * 0.55, ears * 0.3], shade(skin, 0.72), { at: [ax + 0.08, ay, side * (az + ears * 0.34)], k: 0.06 });
    });
  }
  if (close(g)) m.cut(() => {
    for (const side of [-1, 1]) m.ball(er * 1.2, shade(skin, 0.74), { at: [ex - er * 0.12, ey, side * ez], k: 0.14 });
  });
  else {
    // From afar the beads are left in the box: the eyes are painted on.
    for (const side of [-1, 1]) if (!(b.patch && side < 0)) m.ball(er * 0.92, 0xfdfaf0, { at: [ex, ey, side * ez] });
    m.paint(() => {
      for (const side of [-1, 1]) if (!(b.patch && side < 0)) m.ball(er * 0.5, INK, { at: [ex + er * 0.8, ey, side * ez], k: 1 });
    });
  }
  return drop;
}

export interface Lips {
  /** Degrees the shut mouth curls: up is a smile. */
  smile?: number;
  /** How far the jaw falls for a shout. */
  drop?: number;
  /** One tooth of gold, at this place along the row (-1 to 1). */
  gold?: number;
  /** Teeth missing in the grin, by place along the row. */
  gaps?: readonly number[];
  /** A lower lip, as wide as the mouth times this. */
  lip?: number;
}

/** Cuts one of the four mouths into the lump so far, and puts teeth and tongue into it as a lump of their own: call it last for the skin. Hair that lies over the mouth is cut by `mouthHole`. */
export function lips(m: Model, b: Build, mouth: MouthShape, o: Lips = {}) {
  const [x, y, w] = b.mouth;
  const drop = dropOf(mouth, o.drop);
  const smile = o.smile ?? 28;
  if (o.lip) m.ball([0.26, 0.19, w * o.lip], shade(b.skin, 0.9), { at: [x - 0.04, y - 0.3 - drop * 1.1, 0], k: 0.16 });
  if (mouth === 0) {
    // A shut mouth is a groove drawn with a tool, and a thread of dark clay laid in it: fine enough to keep its line.
    const line = { at: [x + 0.03, y, 0] as Vec3, along: [0, 0, 1] as Vec3, up: [-0.5 * Math.sign(smile || 1), Math.sign(smile || 1), 0] as Vec3 };
    m.cut(() => m.bow(w * 0.95, 0.12, 0.08, Math.abs(smile), shade(b.skin, 0.8), { ...line, k: 0.1 }));
    if (!close(m.grain)) return;
    trim(m, 0.07);
    m.bow(w * 0.93, 0.07, 0.05, Math.abs(smile), shade(b.skin, 0.42), { ...line, at: [x - 0.035, y, 0] });
    return;
  }
  mouthHole(m, b, mouth, o.drop);
  if (mouth === 1) return;
  trim(m);
  const bar = (half: number, at: Vec3, colour: number) => m.box([0.1, 0.125, half], 0.07, colour, { at });
  if (mouth === 2) {
    m.ball([0.36, 0.16, w * 0.42], TONGUE, { at: [x - 0.3, y - 0.42 - drop, 0] });
    bar(w * 0.5, [x - 0.12, y + 0.1, 0], TOOTH);
    return;
  }
  bar(w * 0.84, [x - 0.1, y + 0.13, 0], TOOTH);
  bar(w * 0.78, [x - 0.13, y - 0.17, 0], TOOTH);
  if (o.gold !== undefined) m.box([0.12, 0.135, 0.15], 0.06, GOLD, { at: [x - 0.085, y + 0.125, o.gold * w * 0.7] });
  if (o.gaps) m.cut(() => {
    for (const at of o.gaps!) m.box([0.2, 0.15, 0.13], 0.05, INSIDE, { at: [x - 0.05, y + (at > 1 ? -0.17 : 0.13), ((at > 1 ? at - 2 : at)) * w * 0.7] });
  });
}

/** The hole of an open mouth alone: for a beard or a rag that lies over it. */
export function mouthHole(m: Model, b: Build, mouth: MouthShape, most?: number) {
  const [x, y, w] = b.mouth;
  const drop = dropOf(mouth, most);
  if (mouth === 1) m.cut(() => m.ball([0.38, 0.17, w * 0.6], INSIDE, { at: [x + 0.02, y - 0.05, 0], k: 0.06 }));
  else if (mouth === 2) m.cut(() => m.ball([0.66, 0.36 + drop * 0.55, w * 0.72], INSIDE, { at: [x - 0.08, y - 0.12 - drop * 0.55, 0], k: 0.08 }));
  else if (mouth === 3) m.cut(() => m.box([0.36, 0.3, w], 0.16, INSIDE, { at: [x, y - 0.02, 0], k: 0.06 }));
}

export interface Sleeve {
  /** Thickness at the shoulder, the elbow and the wrist, as shares of the arm's own. */
  taper?: readonly [number, number, number];
  /** The sleeve ends this far above the wrist; from there on the arm is `bare`. */
  short?: number;
  bare?: number;
}

/** An arm in its sleeve, hanging from the shoulder: a little thicker at the elbow, where the clay is pushed together. Returns the length. */
export function sleeve(m: Model, b: Build, colour: number, { taper = [1.06, 1, 0.86], short = 0, bare = b.skin }: Sleeve = {}) {
  const r = b.armThick;
  const [elbow, wrist] = [-b.upper, -(b.upper + b.fore)];
  m.ball(r * taper[0] * 1.04, colour, { at: [0, 0, 0] });
  m.rod([0, 0, 0], [0, elbow, 0], r * taper[0], r * taper[1] * 0.94, colour, 0.2);
  m.ball(r * taper[1] * 1.02, colour, { at: [0, elbow, 0], k: 0.35 });
  if (short > 0) {
    m.rod([0, elbow, 0], [0, wrist + short, 0], r * taper[1] * 0.94, r * (taper[1] + taper[2]) * 0.47, colour, 0.2);
    m.rod([0, wrist + short + 0.1, 0], [0, wrist, 0], r * taper[2] * 0.9, r * taper[2] * 0.78, bare);
  } else m.rod([0, elbow, 0], [0, wrist, 0], r * taper[1] * 0.94, r * taper[2], colour, 0.2);
  return -wrist;
}

export interface Leg {
  trouser: number;
  boot: number;
  /** What shows between the trouser and the shoe, when it is not the boot itself: a sock, a bare shin. */
  shaft?: number;
  sole?: number;
  /** Where the boot begins, as a share of the shin below the knee; 1 is a shoe. */
  top?: number;
  /** A folded top on the boot, this much wider than the leg. */
  cuff?: number;
  /** Thickness at the hip, the knee and the ankle, as shares of the leg's own. */
  taper?: readonly [number, number, number];
  /** Length, height and width of the foot, as shares of the usual. */
  foot?: readonly [number, number, number];
}

/** A leg from the hip to the sole of its boot: the boot is part of it and gives at the ankle. The toes point to +x. */
export function leg(m: Model, b: Build, { trouser, boot, shaft: sock = boot, sole = shade(boot, 0.6), top = 0.45, cuff = 0, taper = [1.05, 0.96, 0.82], foot = [1, 1, 1] }: Leg) {
  const r = b.legThick;
  const B = b.boot;
  const [knee, ankle] = [-b.thigh, -(b.thigh + b.shin)];
  const ground = ankle - ANKLE * B;
  const start = knee - b.shin * top;
  m.ball(r * taper[0] * 1.03, trouser, { at: [0, 0, 0] });
  m.rod([0, 0, 0], [0, knee, 0], r * taper[0], r * taper[1], trouser, 0.2);
  m.ball(r * taper[1] * 1.04, trouser, { at: [0, knee, 0], k: 0.35 });
  const shaft = r * (taper[1] + (taper[2] - taper[1]) * top);
  if (top > 0.02) m.rod([0, knee, 0], [0, start - 0.05, 0], r * taper[1], shaft, trouser, 0.2);
  m.rod([0, start, 0], [0, ankle, 0], shaft * (sock === boot ? 1.06 : 0.9), r * taper[2] * (sock === boot ? 1 : 0.92), sock);
  if (sock !== boot) m.loop(shaft * 1.02, shaft * 1.02, shaft * 1.02, 0.14, shade(trouser, 0.8), { at: [0, start, 0] });
  if (cuff > 0) m.rod([0, start + 0.14, 0], [0, start - 0.46, 0], shaft * (1 + cuff), shaft * (1 + cuff * 0.5), shade(boot, 1.45));
  // The foot: a block with a round toe cap and a heel, on a flat sole wide enough to stand on.
  const [fl, fh, fw] = [foot[0] * B, foot[1] * B, foot[2] * B];
  m.ball(r * taper[2] * 1.02, boot, { at: [0, ankle, 0], k: 0.2 });
  m.taper([0.8 * fl, 0.27 * fh, 0.6 * fw], 0.24 * fh, [0.72, 0.82], boot, { at: [0.36 * fl, ground + 0.4 * fh, 0], k: 0.25 });
  m.ball([0.52 * fl, 0.4 * fh, 0.63 * fw], boot, { at: [0.95 * fl, ground + 0.46 * fh, 0], k: 0.3 });
  m.ball([0.4 * fl, 0.36 * fh, 0.5 * fw], boot, { at: [-0.32 * fl, ground + 0.42 * fh, 0], k: 0.25 });
  m.box([1.0 * fl, 0.1 * B, 0.66 * fw], 0.09 * B, sole, { at: [0.42 * fl, ground + 0.1 * B, 0] });
  // A puppet is pressed down onto the table until it stands: the sole is flat, exactly where the armature puts the ground.
  m.cut(() => m.box([3 * B, 1, 3 * B], 0, sole, { at: [0.4 * fl, ground - 1, 0], k: 0.02 }));
  return { knee, ankle, ground, start };
}

/** A hand of four thick fingers in white clay, hanging from the wrist: open, or closed round a handle that runs along x. `side` 1 is the right one; its palm looks to -z. */
export function hand(g: number, side: 1 | -1, closed: boolean): Model {
  const m = new Model(g);
  clay(m, CELL.small, 0.025, 0.8);
  const W = 0xffffff;
  const palm = -side;
  m.ball(0.37, W, { at: [0, 0.02, 0] });
  if (!closed) {
    m.box([0.43, 0.36, 0.21], 0.19, W, { at: [0.04, -0.52, 0], k: 0.22 });
    for (const [x, long, r] of [[-0.3, 0.5, 0.175], [0.02, 0.6, 0.185], [0.33, 0.53, 0.18]] as const) m.bow(long / 2, r, r * 0.88, 48, W, { at: [x, -0.86 - long / 2, palm * 0.1], along: [0, -1, 0], up: [0, 0, palm], k: 0.04 });
    m.rod([0.36, -0.36, palm * 0.04], [0.82, -0.8, palm * 0.22], 0.22, 0.17, W, 0.1);
    // The line where the fingers begin, drawn with a tool.
    m.cut(() => m.rod([-0.45, -0.86, -palm * 0.2], [0.45, -0.86, -palm * 0.2], 0.05, 0.05, 0xd9c2b4, 0.03));
    return m;
  }
  m.box([0.4, 0.33, 0.3], 0.24, W, { at: [0.02, -0.5, palm * -0.08], k: 0.22 });
  const out: Vec3 = [0, -0.62, palm * 0.78];
  const far = Math.hypot(out[1], out[2]);
  const d: Vec3 = [0, out[1] / far, out[2] / far];
  for (const [x, ring] of [[-0.29, 0.29], [0.01, 0.31], [0.31, 0.3]] as const) m.bow((ring * 3.9) / 2, 0.175, 0.16, 222, W, { at: [x, -PALM + d[1] * ring, palm * 0.1 + d[2] * ring], along: [0, -d[2], d[1]], up: [0, -d[1], -d[2]], k: 0.03 });
  m.rod([0.34, -0.34, palm * 0.2], [-0.12, -0.5, palm * 0.48], 0.21, 0.17, W, 0.08);
  return m;
}

/** Bands of paint across whatever the lump is so far, at these heights: a striped shirt. */
export function stripes(m: Model, colour: number, heights: readonly number[], thick = 0.17, lean = 0) {
  m.paint(() => {
    for (const y of heights) m.box([9, thick, 9], 0, colour, { at: [0, y, 0], turn: [0, 0, lean], k: 1 });
  });
}

/** A cloth pulled over the top of a skull: the ball of the cranium grown a little and cut off below, with its rolled edge. The cut can slant (degrees: down at the back). */
export function cap(m: Model, dome: Vec3, at: Vec3, colour: number, { grow = 0.16, edge = -0.2, slant = 8, roll = 0.2 } = {}) {
  m.ball([dome[0] + grow, dome[1] + grow, dome[2] + grow], colour, { at });
  m.carve(() => m.box([4, 2, 4], 0, colour, { at: [at[0], at[1] + edge - 2, at[2]], turn: [0, 0, slant] }));
  const wide = Math.sqrt(Math.max(0.05, 1 - (edge / (dome[1] + grow)) ** 2));
  if (roll > 0) m.loop((dome[0] + grow) * wide, (dome[2] + grow) * wide, Math.min(dome[0], dome[2]) * wide, roll, colour, { at: [at[0], at[1] + edge, at[2]], turn: [0, 0, slant] });
}

/** A bone from one joint to the next: a shaft with a knob at each end. */
export function bone(m: Model, a: Vec3, b: Vec3, thick: number, knob = 1.7, colour = BONE) {
  m.rod(a, b, thick, thick * 0.9, colour, 0.12);
  const way: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(way[0], way[1], way[2]) || 1;
  // Two knuckles side by side at each end, as a bone has.
  const across: Vec3 = Math.abs(way[1]) > long * 0.7 ? [0, 0, 1] : [0, 1, 0];
  for (const [p, size] of [[a, knob], [b, knob * 0.92]] as const) for (const s of [-1, 1]) m.ball(thick * size * 0.78, colour, { at: [p[0] + across[0] * s * thick * 0.62, p[1] + across[1] * s * thick * 0.62, p[2] + across[2] * s * thick * 0.62], k: 0.12 });
}
