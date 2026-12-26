import type { Rng } from '../simulation/random';

/**
 * What every kind of island is made of. An island is a pile of clay sheets, each with its own outline,
 * height and colour, and the things that stand on them. The simulation turns this into a height map
 * and a shoreline (simulation/landform.ts) and the kiln into clay (renderer/clay/islands.ts), from the
 * same numbers: what the player sees is what ships and cannonballs meet.
 *
 * Frame: the island's own, around its middle and before it is turned. x to the right, z down the
 * chart, y up. Units of the world. Sea level is 0 and a ball leaves a gun about 21 above it.
 */
export const ISLAND_KINDS = ['cay', 'crescent', 'atoll', 'twins', 'cliffs', 'jungle', 'skull', 'wreck', 'ruins', 'arches', 'fort', 'port', 'volcano', 'mesa'] as const;
export type IslandKind = (typeof ISLAND_KINDS)[number];

/** What a spot is made of: it decides how it takes a shot and what flies off. */
export type Clay = 'sand' | 'turf' | 'rock' | 'wood' | 'leaf' | 'stone' | 'cloth';

/** A rolled piece of clay from one point to another, each end with its own thickness. */
export interface Coil {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  r1: number;
  r2: number;
}

export interface SheetPlan {
  /** Height of its upper side, and how round its edge is: the edge is a ramp this wide. */
  top: number;
  lip: number;
  clay: 'sand' | 'turf' | 'rock' | 'stone';
  color: number;
  /** The outline: these pieces pressed together, minus the cuts. */
  add: Coil[];
  cut?: Coil[];
  /** Stays at least `by` inside another sheet of the pile. */
  within?: { sheet: number; by: number };
  /** How far the hand strayed from the plan, in units. */
  wobble?: number;
  /** Straight-sided floor: half sizes and corner. Only for things people laid out, and for plain test islands. */
  box?: { x: number; z: number; hx: number; hz: number; corner: number };
}

/* ------------------------------------------------------------------ things */

export interface ThingSpec {
  /** Radius of the solid part, and half the length of its middle line (0: round). Things without a radius are only looked at. */
  radius: number;
  long?: number;
  /** Height over the ground of every stage, whole first, rubble last. */
  heights: readonly number[];
  /** Hit points; 0 cannot be broken. */
  hp: number;
  clay: Clay;
  /** Blows up when it breaks and hurts what stands or floats near. */
  powder?: number;
}

/** Everything that can stand on an island. */
export const THINGS = {
  palm: { radius: 7, heights: [54, 7], hp: 15, clay: 'leaf' },
  tree: { radius: 14, heights: [46, 8], hp: 30, clay: 'leaf' },
  deadTree: { radius: 7, heights: [44, 7], hp: 15, clay: 'wood' },
  hut: { radius: 19, heights: [36, 24, 7], hp: 60, clay: 'wood' },
  watchtower: { radius: 13, heights: [60, 8], hp: 45, clay: 'wood' },
  lighthouse: { radius: 15, heights: [84, 44, 10], hp: 120, clay: 'stone' },
  stall: { radius: 13, heights: [24, 5], hp: 20, clay: 'cloth' },
  boulder: { radius: 19, heights: [32, 20, 6], hp: 90, clay: 'rock' },
  stack: { radius: 25, heights: [80, 48, 10], hp: 150, clay: 'rock' },
  arch: { radius: 15, long: 34, heights: [68, 40, 8], hp: 150, clay: 'rock' },
  skull: { radius: 56, heights: [88, 62, 9], hp: 240, clay: 'rock' },
  temple: { radius: 50, heights: [58, 42, 9], hp: 210, clay: 'stone' },
  column: { radius: 8, heights: [38, 9], hp: 30, clay: 'stone' },
  idol: { radius: 13, heights: [48, 8], hp: 60, clay: 'stone' },
  hulk: { radius: 27, long: 44, heights: [44, 28, 7], hp: 135, clay: 'wood' },
  wall: { radius: 9, long: 24, heights: [32, 8], hp: 45, clay: 'stone' },
  /** The gun tower of a fort: its hit points are those of the site. */
  tower: { radius: 38, heights: [66, 66, 9], hp: 0, clay: 'stone' },
  /** The mountain of a volcano. */
  cone: { radius: 92, heights: [118], hp: 0, clay: 'rock' },
  powder: { radius: 10, heights: [25, 0], hp: 5, clay: 'wood', powder: 74 },
  crates: { radius: 11, heights: [24, 3], hp: 15, clay: 'wood' },
  bush: { radius: 0, heights: [11, 0], hp: 0, clay: 'leaf' },
  fern: { radius: 0, heights: [9, 0], hp: 0, clay: 'leaf' },
  boat: { radius: 0, heights: [10, 0], hp: 0, clay: 'wood' },
  campfire: { radius: 0, heights: [9, 0], hp: 0, clay: 'wood' },
  bones: { radius: 0, heights: [8, 0], hp: 0, clay: 'stone' },
  cross: { radius: 0, heights: [4, 0], hp: 0, clay: 'cloth' },
  starfish: { radius: 0, heights: [4, 0], hp: 0, clay: 'stone' },
  torch: { radius: 0, heights: [30, 0], hp: 0, clay: 'wood' },
  goat: { radius: 0, heights: [14, 0], hp: 0, clay: 'cloth' },
  crab: { radius: 0, heights: [6, 0], hp: 0, clay: 'cloth' },
  hen: { radius: 0, heights: [8, 0], hp: 0, clay: 'cloth' },
  islander: { radius: 0, heights: [18, 0], hp: 0, clay: 'cloth' },
} as const satisfies Record<string, ThingSpec>;
export type ThingType = keyof typeof THINGS;
export const specOf = (type: ThingType): ThingSpec => THINGS[type];

/** What falls out of a thing when it breaks. */
export type Loot = 'coins' | 'crate' | 'chest';

export interface ThingPlan {
  type: ThingType;
  x: number;
  z: number;
  turn: number;
  size: number;
  loot?: Loot;
}

/** What a kind may ask about the sheets that are already laid while it puts things on them. */
export interface Bench {
  readonly w: number;
  readonly h: number;
  readonly rng: Rng;
  /** Distance from a point to the edge of a sheet: positive inside. */
  inside: (sheet: number, x: number, z: number) => number;
  /** Puts a thing down unless it would stand in the water or in another thing. Returns whether it did. */
  put: (type: ThingType, x: number, z: number, more?: { turn?: number; size?: number; loot?: Loot; force?: boolean }) => boolean;
  /** Up to `count` things anywhere on a sheet, `by` from its edge, `apart` from each other and what is there. */
  scatter: (type: ThingType, count: number, sheet: number, by: number, more?: { apart?: number; size?: readonly [number, number]; loot?: Loot; chance?: number; where?: (x: number, z: number) => boolean }) => number;
}

export interface KindPlan {
  /** Range of sizes the sea may ask for. */
  width: readonly [number, number];
  height: readonly [number, number];
  sheets: (w: number, h: number, rng: Rng) => SheetPlan[];
  furnish: (bench: Bench) => void;
}

/* ------------------------------------------------------------------ clays */

const SANDS = [0xe8bd7c, 0xe3b06a, 0xedc98f] as const;
const DRY = [0xf2d49c, 0xf0ca86, 0xf6dcae] as const;
/** Turf from the shore up to the top of a hill, a set per island. */
const TURFS = [
  [0x7fa647, 0x91b650, 0xa6c45c, 0xc0d273],
  [0x5f9450, 0x78a84a, 0x93bb52, 0xb3cc62],
  [0x93a53e, 0xabb84a, 0xc6c95a, 0xdcd676],
] as const;
const JUNGLE = [0x3f7f45, 0x4f9348, 0x68a64d, 0x86b955] as const;
const ROCKS = [0x7f8592, 0x949aa6, 0xaaaeb8, 0xc2c4ca] as const;
const RUST = [0xa8623c, 0xbc7647, 0xd08c56, 0xe2a76c] as const;
const BASALT = [0x4c4550, 0x5b525c, 0x6b606a, 0x7c6d74] as const;
const PAVING = [0xb3a58d, 0xc4b69b, 0xd3c6aa] as const;

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
const spread = (rng: Rng, by: number) => (rng() - 0.5) * 2 * by;

/** Coils in shares of the island: x and z from -1 to 1, thickness in shares of the short half. */
const sketch = (w: number, h: number) => (x1: number, z1: number, x2: number, z2: number, r1: number, r2 = r1): Coil => {
  const short = Math.min(w, h) / 2;
  return { x1: (x1 * w) / 2, z1: (z1 * h) / 2, x2: (x2 * w) / 2, z2: (z2 * h) / 2, r1: r1 * short, r2: r2 * short };
};
/** Coils along an arc, thick in the middle. Angles in turns of the circle, 0 to the right, clockwise on screen. */
function arc(w: number, h: number, from: number, to: number, radius: number, ends: number, middle: number, parts = 7): Coil[] {
  const c = sketch(w, h);
  const at = (i: number) => {
    const t = i / parts;
    const a = (from + (to - from) * t) * Math.PI * 2;
    return { x: Math.cos(a) * radius, z: Math.sin(a) * radius, r: ends + (middle - ends) * Math.sin(t * Math.PI) };
  };
  return Array.from({ length: parts }, (_, i) => {
    const [a, b] = [at(i), at(i + 1)];
    return c(a.x, a.z, b.x, b.z, a.r, b.r);
  });
}
const thinner = (coils: readonly Coil[], by: number): Coil[] => coils.map((c) => ({ ...c, r1: Math.max(4, c.r1 - by), r2: Math.max(4, c.r2 - by) }));

/** A hill as clay modellers build one: sheets of the same shape, each smaller than the one under it. */
function terraces(rng: Rng, on: number, coils: readonly Coil[], from: number, step: number, count: number, shrink: number, clay: 'turf' | 'rock', colors: readonly number[], lip: number): SheetPlan[] {
  const [dx, dz] = [spread(rng, 5), spread(rng, 5)];
  return Array.from({ length: count }, (_, i) => ({
    top: from + step * (i + 1),
    lip,
    clay,
    color: colors[Math.min(colors.length - 1, i)]!,
    add: thinner(coils, shrink * i).map((c) => ({ ...c, x1: c.x1 + dx * i, x2: c.x2 + dx * i, z1: c.z1 + dz * i, z2: c.z2 + dz * i })),
    within: { sheet: on, by: 10 },
    wobble: 5,
  }));
}

const SAND = 8;
const DUNE = 10;
const TURF = 14;
/** Beach, then a drier and paler sheet on it: every island with a beach starts like this. */
const shore = (rng: Rng, add: Coil[], more: { cut?: Coil[]; wobble?: number; dune?: number; sand?: number; dry?: number } = {}): SheetPlan[] => [
  { top: SAND, lip: 8, clay: 'sand', color: more.sand ?? pick(rng, SANDS), add, cut: more.cut, wobble: more.wobble ?? 10 },
  { top: DUNE, lip: 3, clay: 'sand', color: more.dry ?? pick(rng, DRY), add: thinner(add, more.dune ?? 15), cut: more.cut?.map((c) => ({ ...c, r1: c.r1 + 13, r2: c.r2 + 13 })), within: { sheet: 0, by: 10 }, wobble: 8 },
];

/* ------------------------------------------------------------------ kinds */

export const KINDS: Record<IslandKind, KindPlan> = {
  /** A sandbank with palms: low, so shots pass over all of it. */
  cay: {
    width: [250, 330],
    height: [180, 230],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const lean = spread(rng, 0.2);
      return shore(rng, [c(-0.5, lean, 0.3, -lean, 0.58, 0.7), c(0.2, 0.1, 0.62, 0.3, 0.5, 0.34), c(-0.3, 0.2, -0.66, -0.25, 0.4, 0.26)], { dune: 20 });
    },
    furnish: ({ put, scatter, w, h, rng }) => {
      put('palm', w * 0.02, -h * 0.05, { size: 1.05 });
      put('cross', w * 0.17, h * 0.1, { turn: rng() * 1.4, loot: 'crate' });
      scatter('palm', 3, 1, 14, { apart: 40, size: [0.75, 1] });
      scatter('boulder', 1, 1, 24, { size: [0.6, 0.75], loot: 'coins', chance: 0.6 });
      scatter('starfish', 2, 0, 9, { apart: 30 });
      scatter('crab', 2, 0, 10, { apart: 34 });
    },
  },

  /** A new moon around a sheltered bay, high at the back and low at the horns. */
  crescent: {
    width: [540, 660],
    height: [460, 540],
    sheets: (w, h, rng) => {
      const land = arc(w, h, 0.115, 0.885, 0.66, 0.17, 0.33);
      const turf = pick(rng, TURFS);
      return [
        ...shore(rng, land),
        { top: TURF, lip: 5, clay: 'turf', color: turf[0], add: thinner(arc(w, h, 0.19, 0.81, 0.68, 0.1, 0.3), 26), within: { sheet: 0, by: 20 }, wobble: 7 },
        ...terraces(rng, 2, thinner(arc(w, h, 0.36, 0.64, 0.7, 0.16, 0.24, 4), 8), TURF, 14, 3, 15, 'turf', turf.slice(1), 9),
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('hut', -w * 0.19, h * 0.2, { turn: 0.5, loot: 'coins' });
      put('campfire', -w * 0.13, h * 0.1);
      put('boat', w * 0.07, h * 0.285, { turn: 0.5 });
      put('islander', -w * 0.15, h * 0.13);
      scatter('boulder', 2, 3, 12, { size: [0.7, 1], loot: 'coins', chance: 0.7, apart: 60 });
      scatter('tree', 7, 2, 12, { apart: 34, size: [0.8, 1.15], loot: 'coins', chance: 0.12 });
      scatter('palm', 9, 1, 10, { apart: 44, size: [0.8, 1.1], where: (x, z) => inside(2, x, z) < 4 });
      scatter('bush', 9, 2, 6, { apart: 24, size: [0.7, 1.2] });
      scatter('goat', 2, 2, 12, { apart: 30 });
      scatter('crab', 3, 0, 9, { apart: 50 });
    },
  },

  /** A ring of sand around a lagoon, open on one side: a harbour nobody built, and a treasure in it. */
  atoll: {
    width: [600, 680],
    height: [560, 620],
    sheets: (w, h, rng) => {
      const turf = pick(rng, TURFS);
      return [
        ...shore(rng, arc(w, h, 0.095, 0.905, 0.77, 0.15, 0.2, 12), { dune: 13, wobble: 11 }),
        { top: TURF, lip: 5, clay: 'turf', color: turf[1], add: [...thinner(arc(w, h, 0.17, 0.33, 0.77, 0.1, 0.17, 3), 14), ...thinner(arc(w, h, 0.43, 0.6, 0.77, 0.1, 0.19, 3), 14), ...thinner(arc(w, h, 0.68, 0.83, 0.77, 0.1, 0.17, 3), 14)], within: { sheet: 0, by: 14 }, wobble: 6 },
      ];
    },
    furnish: ({ put, scatter, w }) => {
      put('idol', -w * 0.385, 0, { turn: 0, loot: 'crate' });
      put('torch', -w * 0.375, 34);
      put('torch', -w * 0.375, -34);
      scatter('palm', 16, 1, 6, { apart: 40, size: [0.75, 1.15] });
      scatter('boulder', 2, 0, 20, { size: [0.55, 0.8], apart: 120, loot: 'coins', chance: 0.6 });
      scatter('bush', 8, 2, 5, { apart: 24, size: [0.7, 1.1] });
      scatter('starfish', 5, 0, 9, { apart: 60 });
      scatter('crab', 4, 0, 9, { apart: 60 });
    },
  },

  /** Two hills, one green and one of red rock, tied together by a strip of sand that shots cross. */
  twins: {
    width: [640, 740],
    height: [340, 400],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const turf = pick(rng, TURFS);
      const west = [c(-0.62, 0.02, -0.5, -0.1, 0.78, 0.7)];
      const east = [c(0.56, -0.04, 0.66, 0.12, 0.7, 0.6)];
      return [
        ...shore(rng, [...west, ...east, c(-0.4, 0.2, 0.05, 0.3, 0.28, 0.2), c(0.05, 0.3, 0.45, 0.1, 0.2, 0.26)]),
        { top: TURF, lip: 5, clay: 'turf', color: turf[0], add: thinner(west, 22), within: { sheet: 0, by: 16 }, wobble: 6 },
        ...terraces(rng, 2, thinner(west, 42), TURF, 15, 3, 22, 'turf', turf.slice(1), 11),
        { top: 17, lip: 6, clay: 'rock', color: RUST[0], add: thinner(east, 20), within: { sheet: 0, by: 14 }, wobble: 9 },
        ...terraces(rng, 6, thinner(east, 34), 17, 16, 3, 18, 'rock', RUST.slice(1), 5),
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('watchtower', -w * 0.28, -h * 0.03, { turn: 0.3, loot: 'coins' });
      put('boat', w * 0.02, h * 0.17, { turn: 0.2 });
      scatter('tree', 8, 2, 10, { apart: 30, size: [0.75, 1.1], loot: 'coins', chance: 0.12 });
      scatter('boulder', 4, 6, 8, { apart: 36, size: [0.6, 0.95], loot: 'coins', chance: 0.5 });
      scatter('palm', 6, 1, 7, { apart: 40, size: [0.8, 1.05], where: (x, z) => inside(2, x, z) < 4 && inside(6, x, z) < 4 });
      scatter('goat', 3, 2, 14, { apart: 28 });
      scatter('bush', 6, 2, 6, { apart: 22, size: [0.7, 1.1] });
      scatter('crab', 3, 0, 9, { apart: 40 });
    },
  },

  /** A tableland that falls straight into the sea, with one beach where a boat can land. */
  cliffs: {
    width: [500, 600],
    height: [400, 470],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const turf = pick(rng, TURFS);
      const table = [c(-0.42, -0.16, 0.3, -0.26, 0.6, 0.56), c(0.2, -0.2, 0.56, 0.06, 0.5, 0.36), c(-0.5, 0, -0.44, 0.36, 0.42, 0.3)];
      return [
        ...shore(rng, [...table, c(-0.1, 0.42, 0.36, 0.5, 0.4, 0.3)], { dune: 12, wobble: 8 }),
        { top: 30, lip: 5, clay: 'rock', color: ROCKS[0], add: thinner(table, 7), within: { sheet: 0, by: 4 }, wobble: 8 },
        { top: 44, lip: 4, clay: 'rock', color: ROCKS[1], add: thinner(table, 16), within: { sheet: 2, by: 7 }, wobble: 8 },
        { top: 50, lip: 5, clay: 'turf', color: turf[0], add: thinner(table, 27), within: { sheet: 3, by: 8 }, wobble: 5 },
        ...terraces(rng, 4, [c(-0.36, -0.22, -0.02, -0.3, 0.34, 0.26)], 50, 13, 2, 15, 'turf', turf.slice(1), 9),
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('boat', w * 0.1, h * 0.31, { turn: -0.3 });
      put('crates', w * 0.19, h * 0.24, { loot: 'coins' });
      put('campfire', w * 0.05, h * 0.23);
      put('islander', w * 0.075, h * 0.255);
      scatter('tree', 9, 4, 12, { apart: 32, size: [0.75, 1.1] });
      scatter('boulder', 3, 4, 14, { apart: 60, size: [0.7, 1], loot: 'coins', chance: 0.8 });
      scatter('goat', 4, 4, 14, { apart: 30 });
      scatter('bush', 7, 4, 7, { apart: 24, size: [0.7, 1.1] });
      scatter('palm', 4, 1, 7, { apart: 36, size: [0.8, 1], where: (x, z) => inside(2, x, z) < -4 });
    },
  },

  /** Leaves from shore to shore, and something old in the clearing. */
  jungle: {
    width: [540, 640],
    height: [440, 520],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const land = [c(-0.4, -0.2, 0.36, 0.1, 0.62, 0.66), c(-0.2, 0.2, -0.5, 0.42, 0.5, 0.32), c(0.3, 0, 0.62, -0.42, 0.42, 0.3)];
      return [
        ...shore(rng, land, { wobble: 13, cut: [c(-0.02, 1.02, 0.06, 0.62, 0.22, 0.12)] }),
        { top: TURF, lip: 5, clay: 'turf', color: JUNGLE[0], add: thinner(land, 22), cut: [c(-0.02, 1, 0.06, 0.6, 0.34, 0.24)], within: { sheet: 0, by: 16 }, wobble: 9 },
        ...terraces(rng, 2, [c(-0.38, -0.28, -0.06, -0.4, 0.34, 0.24)], TURF, 14, 3, 17, 'turf', JUNGLE.slice(1), 9),
      ];
    },
    furnish: ({ put, scatter, w, h }) => {
      put('temple', w * 0.17, h * 0.02, { size: 0.86, turn: 0.35, loot: 'chest' });
      put('idol', w * 0.05, h * 0.2, { turn: 1.4, loot: 'coins' });
      put('torch', w * 0.09, h * 0.16);
      put('boat', -w * 0.04, h * 0.3, { turn: 1.3 });
      scatter('tree', 26, 2, 10, { apart: 29, size: [0.8, 1.35], loot: 'coins', chance: 0.12 });
      scatter('palm', 8, 1, 8, { apart: 40, size: [0.8, 1.1] });
      scatter('fern', 14, 2, 5, { apart: 20, size: [0.8, 1.4] });
      scatter('bush', 8, 2, 5, { apart: 22, size: [0.8, 1.3] });
      scatter('crab', 2, 0, 9, { apart: 50 });
    },
  },

  /** A rock that looks back. Nobody cuts the dead trees down. */
  skull: {
    width: [460, 540],
    height: [420, 480],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const land = [c(-0.25, -0.1, 0.25, -0.1, 0.7, 0.68), c(-0.1, 0.26, -0.48, 0.46, 0.36, 0.2), c(0.2, 0.2, 0.68, 0.22, 0.34, 0.2)];
      return [
        ...shore(rng, land, { sand: 0xcdb8a0, dry: 0xdcc9b0, wobble: 12 }),
        { top: 16, lip: 5, clay: 'rock', color: BASALT[0], add: thinner(land.slice(0, 1), 26), within: { sheet: 0, by: 16 }, wobble: 12 },
        { top: 25, lip: 5, clay: 'rock', color: BASALT[1], add: [c(-0.14, -0.2, 0.14, -0.2, 0.44, 0.44)], within: { sheet: 2, by: 10 }, wobble: 9 },
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('skull', 0, -h * 0.09, { turn: 0, loot: 'chest' });
      put('torch', -w * 0.13, h * 0.14);
      put('torch', w * 0.13, h * 0.14);
      put('bones', w * 0.02, h * 0.23, { turn: 0.4 });
      scatter('bones', 4, 1, 8, { apart: 60 });
      scatter('deadTree', 7, 1, 8, { apart: 50, size: [0.8, 1.2] });
      scatter('boulder', 4, 2, 6, { apart: 50, size: [0.6, 1], loot: 'coins', chance: 0.5 });
      scatter('crab', 4, 0, 9, { apart: 40, where: (x, z) => inside(1, x, z) < 8 });
    },
  },

  /** A long bank, and the ship that found it at night. */
  wreck: {
    width: [580, 680],
    height: [270, 330],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const turf = pick(rng, TURFS);
      return [
        ...shore(rng, [c(-0.72, 0.34, -0.3, -0.04, 0.3, 0.5), c(-0.3, -0.04, 0.3, -0.12, 0.62, 0.6), c(0.3, -0.12, 0.78, 0.3, 0.52, 0.24)], { dune: 18, wobble: 11 }),
        { top: TURF, lip: 5, clay: 'turf', color: turf[2], add: [c(0.36, -0.12, 0.52, 0.02, 0.28, 0.2)], within: { sheet: 0, by: 18 }, wobble: 7 },
      ];
    },
    furnish: ({ put, scatter, w, h }) => {
      put('hulk', -w * 0.08, -h * 0.04, { turn: 0.28, size: 1.15, loot: 'chest' });
      put('crates', w * 0.07, h * 0.12, { loot: 'coins' });
      put('powder', w * 0.13, -h * 0.02);
      put('crates', -w * 0.23, h * 0.09, { loot: 'coins', turn: 0.7 });
      put('campfire', w * 0.2, h * 0.06);
      put('islander', w * 0.215, h * 0.02);
      put('islander', w * 0.18, h * 0.09, { turn: 2 });
      scatter('palm', 6, 1, 10, { apart: 40, size: [0.75, 1.1] });
      scatter('bones', 2, 1, 9, { apart: 60 });
      scatter('starfish', 3, 0, 9, { apart: 60 });
      scatter('crab', 5, 0, 9, { apart: 44 });
    },
  },

  /** A city that the grass took back: a paved floor, columns, and the temple at its end. */
  ruins: {
    width: [500, 600],
    height: [420, 490],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const turf = pick(rng, TURFS);
      const land = [c(-0.36, 0, 0.36, -0.06, 0.74, 0.7), c(0.2, 0.3, 0.52, 0.5, 0.4, 0.24)];
      return [
        ...shore(rng, land, { wobble: 12 }),
        { top: TURF, lip: 5, clay: 'turf', color: turf[0], add: thinner(land, 26), within: { sheet: 0, by: 18 }, wobble: 8 },
        { top: 20, lip: 3, clay: 'stone', color: PAVING[0], add: [], box: { x: -w * 0.02, z: -h * 0.03, hx: w * 0.27, hz: h * 0.2, corner: 12 }, within: { sheet: 2, by: 12 }, wobble: 2 },
        { top: 26, lip: 3, clay: 'stone', color: PAVING[1], add: [], box: { x: -w * 0.13, z: -h * 0.03, hx: w * 0.13, hz: h * 0.16, corner: 8 }, within: { sheet: 3, by: 5 }, wobble: 1.5 },
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('temple', -w * 0.13, -h * 0.03, { turn: 0, loot: 'chest' });
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put('column', w * (0.045 + i * 0.056), h * (-0.03 + s * 0.135), { size: 0.95 + ((i * 7 + s) % 3) * 0.06 });
      put('idol', w * 0.16, -h * 0.03, { turn: Math.PI, loot: 'crate' });
      const off = (x: number, z: number) => inside(3, x, z) < -10;
      scatter('tree', 9, 2, 10, { apart: 34, size: [0.8, 1.15], where: off });
      scatter('boulder', 2, 2, 14, { apart: 60, size: [0.6, 0.9], loot: 'coins', chance: 0.6, where: off });
      scatter('palm', 6, 1, 8, { apart: 44, size: [0.8, 1.05], where: (x, z) => inside(2, x, z) < 4 });
      scatter('bush', 9, 2, 5, { apart: 24, size: [0.7, 1.1], where: off });
      scatter('goat', 2, 2, 12, { apart: 40, where: off });
    },
  },

  /** What the waves left of a mountain: needles, and arches between them. */
  arches: {
    width: [540, 640],
    height: [330, 400],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const [a, b] = [spread(rng, 0.06), spread(rng, 0.06)];
      const spine = [c(-0.7, 0.2 + a, -0.24, -0.18, 0.36, 0.5), c(-0.24, -0.18, 0.28, 0.02 + b, 0.5, 0.52), c(0.28, 0.02 + b, 0.7, -0.26, 0.5, 0.34)];
      return [
        ...shore(rng, [...spine, c(0.16, 0.36, 0.42, 0.48, 0.36, 0.26)], { sand: 0xd9ad7c, wobble: 9 }),
        { top: 15, lip: 5, clay: 'rock', color: RUST[0], add: thinner(spine, 16), within: { sheet: 0, by: 9 }, wobble: 11 },
        { top: 24, lip: 5, clay: 'rock', color: RUST[1], add: thinner(spine, 36), within: { sheet: 2, by: 10 }, wobble: 9 },
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('arch', -w * 0.24, 0, { turn: -0.75, size: 1.15, loot: 'coins' });
      put('arch', w * 0.12, -h * 0.04, { turn: 0.35, size: 1.35, loot: 'crate' });
      put('stack', -w * 0.08, -h * 0.13, { size: 1.05 });
      put('stack', w * 0.29, -h * 0.05, { size: 1.15, loot: 'coins' });
      put('stack', -w * 0.35, h * 0.09, { size: 0.8 });
      scatter('boulder', 4, 2, 4, { apart: 40, size: [0.6, 0.95], loot: 'coins', chance: 0.4 });
      scatter('palm', 3, 1, 6, { apart: 30, size: [0.75, 1], where: (x, z) => inside(2, x, z) < 2 });
      scatter('bush', 6, 2, 5, { apart: 30, size: [0.6, 1] });
      scatter('crab', 3, 0, 8, { apart: 40 });
    },
  },

  /** A gun tower behind its walls. */
  fort: {
    width: [380, 430],
    height: [340, 390],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const land = [c(-0.18, 0, 0.16, -0.06, 0.8, 0.78), c(0.2, 0.3, 0.56, 0.36, 0.44, 0.3)];
      return [
        ...shore(rng, land, { wobble: 10 }),
        { top: 15, lip: 5, clay: 'rock', color: ROCKS[1], add: [c(-0.08, -0.03, 0.08, -0.03, 0.66, 0.66)], within: { sheet: 0, by: 14 }, wobble: 9 },
        { top: 19, lip: 3, clay: 'stone', color: PAVING[0], add: [c(-0.02, -0.03, 0.02, -0.03, 0.54, 0.54)], within: { sheet: 2, by: 9 }, wobble: 4 },
      ];
    },
    furnish: ({ put, scatter, h, rng, inside }) => {
      put('tower', 0, -h * 0.015);
      const turn = rng() * Math.PI * 2;
      // Four pieces of wall with gaps between them: a shot finds the tower through a gap, or makes one.
      for (let i = 0; i < 4; i++) {
        const a = turn + (i * Math.PI) / 2;
        put('wall', Math.cos(a) * 72, -h * 0.015 + Math.sin(a) * 72, { turn: a + Math.PI / 2 });
      }
      const p = turn + Math.PI / 4;
      put('powder', Math.cos(p) * 66, -h * 0.015 + Math.sin(p) * 66);
      put('crates', Math.cos(p + Math.PI) * 68, -h * 0.015 + Math.sin(p + Math.PI) * 68, { loot: 'crate' });
      scatter('palm', 4, 1, 6, { apart: 44, size: [0.75, 1], where: (x, z) => inside(2, x, z) < 4 });
      scatter('boulder', 2, 1, 14, { apart: 60, size: [0.5, 0.7], where: (x, z) => inside(2, x, z) < -6 });
      scatter('crab', 2, 0, 9, { apart: 50 });
    },
  },

  /** A village of people who mend ships and ask no questions. */
  port: {
    width: [470, 560],
    height: [380, 450],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const turf = pick(rng, TURFS);
      const land = [c(-0.3, -0.12, 0.3, -0.1, 0.72, 0.7), c(-0.3, 0.2, -0.66, 0.3, 0.4, 0.24), c(0.2, 0.2, 0.42, 0.5, 0.42, 0.24)];
      return [
        ...shore(rng, land, { wobble: 11 }),
        { top: TURF, lip: 5, clay: 'turf', color: turf[0], add: thinner(land.slice(0, 1), 26), within: { sheet: 0, by: 18 }, wobble: 8 },
        ...terraces(rng, 2, [c(-0.36, -0.42, -0.08, -0.5, 0.3, 0.22)], TURF, 13, 2, 16, 'turf', turf.slice(1), 9),
      ];
    },
    furnish: ({ put, scatter, w, h, inside }) => {
      put('lighthouse', w * 0.25, -h * 0.2, { loot: 'coins' });
      put('hut', -w * 0.06, h * 0.02, { turn: 0.15, size: 1.15 });
      put('hut', -w * 0.21, h * 0.04, { turn: -0.35, loot: 'coins' });
      put('hut', w * 0.1, -h * 0.06, { turn: 0.5 });
      put('hut', w * 0.2, h * 0.06, { turn: 1.2, loot: 'coins' });
      put('stall', w * 0.05, h * 0.14, { turn: 0.1 });
      put('campfire', -w * 0.08, h * 0.15);
      put('crates', w * 0.14, h * 0.17);
      put('boat', -w * 0.23, h * 0.24, { turn: 2.4 });
      put('boat', w * 0.24, h * 0.24, { turn: 0.7 });
      scatter('tree', 5, 2, 10, { apart: 34, size: [0.75, 1.05] });
      scatter('palm', 6, 1, 8, { apart: 44, size: [0.8, 1.1], where: (x, z) => inside(2, x, z) < 4 });
      scatter('islander', 5, 2, 10, { apart: 26 });
      scatter('hen', 4, 2, 10, { apart: 18 });
      scatter('bush', 6, 2, 5, { apart: 26, size: [0.7, 1.1] });
    },
  },

  /** The mountain that throws stones. */
  volcano: {
    width: [500, 580],
    height: [490, 570],
    sheets: (w, h, rng) => {
      const c = sketch(w, h);
      const land = [c(-0.12, -0.08, 0.12, 0.06, 0.8, 0.8), c(0.3, 0.3, 0.52, 0.52, 0.4, 0.26), c(-0.36, 0.3, -0.56, 0.42, 0.36, 0.24)];
      return [
        ...shore(rng, land, { sand: 0x6e6468, dry: 0x857a7a, wobble: 13 }),
        { top: 15, lip: 5, clay: 'rock', color: BASALT[0], add: thinner(land.slice(0, 1), 24), within: { sheet: 0, by: 14 }, wobble: 14 },
        { top: 28, lip: 6, clay: 'rock', color: BASALT[1], add: [c(-0.05, -0.05, 0.05, 0.02, 0.56, 0.56)], within: { sheet: 2, by: 10 }, wobble: 12 },
      ];
    },
    furnish: ({ put, scatter, inside }) => {
      put('cone', 0, 0);
      scatter('deadTree', 6, 1, 7, { apart: 50, size: [0.8, 1.2] });
      scatter('boulder', 7, 2, 6, { apart: 44, size: [0.6, 1.05], loot: 'coins', chance: 0.35, where: (x, z) => Math.hypot(x, z) > 118 });
      scatter('palm', 3, 1, 8, { apart: 50, size: [0.75, 1], where: (x, z) => inside(2, x, z) < 0 });
      scatter('crab', 3, 0, 9, { apart: 60 });
    },
  },

  /** A bare table of rock with straight sides, as large as it is asked to be: the plain island of the tests. */
  mesa: {
    width: [150, 240],
    height: [130, 210],
    sheets: (w, h) => [{ top: 40, lip: 4, clay: 'rock', color: ROCKS[1], add: [], box: { x: 0, z: 0, hx: w / 2, hz: h / 2, corner: Math.min(w, h) * 0.27 } }],
    furnish: () => {},
  },
};
