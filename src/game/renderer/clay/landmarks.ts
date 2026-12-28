import { Model, type Vec3 } from '../../../clay/shape';

/**
 * What stands on the islands, whole and broken. Every model stands on y = 0, looks along x and has the
 * radius and the heights that config/islandKinds.ts gives its thing, so a ball stops where the clay is.
 * They are made to be walked around: they have a back, a door and an underside worth looking at.
 *
 * Rocks are modelled in pale neutral clay and take the colour of their island as a tint.
 */

const TAU = Math.PI * 2;
const DEG = 180 / Math.PI;
const BARK = [0x9a6238, 0x865230, 0xa87044] as const;
const PLANK = [0xb07a45, 0x9c683a, 0xc08c55, 0x8a5a31] as const;
const THATCH = [0xdda944, 0xc88f36, 0xe8bd60, 0xb87f2e] as const;
const PALE = [0xe4dfd6, 0xd2ccc2, 0xf0ebe2, 0xc2bcb3] as const;
const MARBLE = [0xe9dcc0, 0xd9c9a8, 0xf3ead4, 0xc9b896] as const;
const MOSS = 0x86a84c;
const DARK = 0x2a2326;
const IRON = 0x474b57;
const CREAM = 0xfaf0d8;
const RED = 0xd23f30;
const UP: Vec3 = [0, 0, 90];

const of = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;
/** Small repeatable hash from 0 to 1. */
const chance = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Calls `make` for `n` places around a circle; `turn` in degrees points outwards. */
const around = (n: number, r: number, make: (x: number, z: number, turn: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * TAU;
    make(Math.cos(a) * r, Math.sin(a) * r, -a * DEG, i);
  }
};

/* ------------------------------------------------------------------ plants */

const LEAF = [0x4f9a48, 0x3f8a42, 0x64ab4c] as const;

function palm(take: number, grain: number): Model {
  const m = new Model(grain);
  // A trunk of rings, each pressed onto the one below.
  m.part(2.4, 0.8, 9);
  for (let i = 0; i < 9; i++) m.ball([5.6 - i * 0.3, 3.6, 5.6 - i * 0.3], of(BARK, i), { at: [i * i * 0.13, 1 + i * 5.4, 0], turn: [0, i * 40, -i], k: 0.8 });
  m.part(2, 0.9, 8).ball([8, 3, 7.4], BARK[1], { at: [0, 0.5, 0] });
  m.group([10, 48, 0], [0, 0, 0], () => {
    for (let i = 0; i < 8; i++) {
      const droop = -10 - ((i * 5 + take * 3) % 4) * 4;
      const green = of([0x3f8f47, 0x4da455, 0x5cb050], i);
      m.group([0, (i % 2) * 1.6, 0], [0, i * 45 + ((i + take) % 3) * 5, 0], () => {
        m.part(2.8, 0.9, 10).ball([13, 3, 6.6], green, { at: [12, 0.6, 0], turn: [0, 0, droop * 0.3] });
        m.ball([12, 2.8, 5.2], green, { at: [25, -3.4, 0], turn: [0, 0, droop * 1.5], k: 4 });
        m.ball([5, 2.5, 3], green, { at: [35, -9.4, 0], turn: [0, 0, droop * 2.4], k: 3 });
        // The grooves of the modelling tool: one along the leaf, and notches at its edge.
        m.carve(() => {
          m.coil(17, 0.9, 0.7, 0x2f7038, { at: [19, 1.9, 0], turn: [0, 0, droop * 0.7], k: 1.6 });
          for (const s of [-1, 1]) for (const x of [13, 21, 28]) m.ball([1.5, 4, 3.4], 0x2f7038, { at: [x, -1.4 - (x - 13) * 0.16, s * 6.4], turn: [0, s * 34, 0], k: 1 });
        });
      });
    }
    m.part(1.5, 0.3, 6);
    around(3, 4.6, (x, z) => m.ball(3.7, 0x6b3f25, { at: [x, -1.6, z] }));
  });
  return m;
}

/** A round tree: lumps of green, each covered with leaves pressed on with a thumb. */
function tree(g: number, take: 0 | 1): Model {
  const m = new Model(g);
  m.part(2, 1, 8).coil(12, 5.6, 3.6, BARK[1], { at: [0, 11, 0], turn: UP });
  around(4, 5, (x, z, turn) => m.coil(3.6, 2.8, 1.4, BARK[1], { at: [x, 1.2, z], turn: [0, turn, -16], k: 3 }), 0.4);
  if (take === 0) {
    const lumps: Array<[number, number, number, number]> = [[0, 35, 0, 12.5], [10, 30, 3, 10.4], [-7, 30, 9, 10.4], [-7, 30, -8, 10.8], [6, 29, -10, 9.6]];
    m.part(3.2, 1.7, 9);
    lumps.forEach(([x, y, z, r], i) => m.ball([r, r * 0.86, r], of(LEAF, i), { at: [x, y, z], k: 3 }));
    m.part(2.4, 0.5, 6);
    lumps.forEach(([x, y, z, r], n) => {
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + n;
        const lift = 0.12 + (i / 8) * 0.86;
        const flat = Math.sqrt(1 - lift * lift);
        m.ball([5, 2.1, 3.7], of([0x73b84f, 0x5aa648, 0x86c558], i + n), { at: [x + Math.cos(a) * r * flat, y + r * 0.86 * lift, z + Math.sin(a) * r * flat], turn: [0, -a * DEG, -(1 - lift) * 62] });
      }
    });
    return m;
  }
  // An umbrella tree: three flat plates of leaves on bent arms.
  for (const [x, y, z, r, i] of [[0, 40, 0, 15, 0], [11, 30, 8, 12, 1], [-10, 33, -8, 12.5, 2]] as const) {
    m.part(1.8, 0.7, 7).coil(Math.max(3, Math.hypot(x, z) * 0.55), 2.6, 2.2, BARK[0], { at: [x * 0.5, y - 9, z * 0.5], turn: [0, -Math.atan2(z, x) * DEG, 34], k: 1 });
    m.part(3, 1.6, 9).ball([r, 5.4, r], of(LEAF, i + 1), { at: [x, y, z] });
    m.part(2.3, 0.5, 6);
    around(9, r * 0.8, (dx, dz, turn, k) => m.ball([5.4, 2.1, 3.9], of([0x86c558, 0x6cb34c], k + i), { at: [x + dx, y + 2, z + dz], turn: [0, turn, -26] }), i);
    around(5, r * 0.36, (dx, dz, turn, k) => m.ball([5, 2.1, 3.8], of([0x9ad062, 0x7cbf52], k), { at: [x + dx, y + 5, z + dz], turn: [0, turn, -8] }), i * 2);
  }
  return m;
}

/* ------------------------------------------------------------------ houses */

const window = (m: Model, at: Vec3, turn: number) =>
  m.group(at, [0, turn, 0], () => {
    m.part(1.3, 0.3, 6).box([3, 3, 1], 0.8, 0x3b2519).box([4, 0.9, 1.6], 0.7, 0xdcb679, { at: [0, -3.6, 0.4] }).box([0.7, 3, 1.4], 0.5, 0xdcb679, { at: [0, 0, 0.2] });
  });

/** A hut of planks under a roof of thatch. `left` is how much of it still stands. */
function hut(g: number, left: 'whole' | 'torn'): Model {
  const m = new Model(g);
  const whole = left === 'whole';
  m.part(2, 1, 10).box([15.5, 2.4, 14], 2, 0x9a8f80, { at: [0, 0.6, 0] });
  // Walls plank by plank, every one a little off.
  m.part(2.2, 0.7, 8);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 4.7;
    for (const s of [-1, 1]) {
      const top = whole ? 18 : 9 + chance(i, s) * 10;
      m.box([2.5, top / 2, 2.1], 1.1, of(PLANK, i + (s > 0 ? 1 : 0)), { at: [x, 2 + top / 2, s * 11.6], turn: [0, chance(i, s + 3) * 6 - 3, chance(s, i) * 4 - 2] });
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 4.7;
    for (const s of [-1, 1]) {
      const top = whole ? 18 + (2 - Math.abs(i - 2)) * 3.4 : 7 + chance(i + 9, s) * 13;
      m.box([2.1, top / 2, 2.5], 1.1, of(PLANK, i + (s > 0 ? 2 : 3)), { at: [s * 13.4, 2 + top / 2, z], turn: [chance(i, s + 7) * 5 - 2.5, 0, 0] });
    }
  }
  // Corner posts and the door.
  m.part(1.7, 0.6, 8);
  for (const x of [-13, 13]) for (const z of [-11.4, 11.4]) m.coil(whole ? 9.5 : 6 + chance(x, z) * 4, 2.3, 2, BARK[1], { at: [x, whole ? 11 : 8, z], turn: UP });
  m.part(1.5, 0.5, 7).box([4.4, 7.4, 1.4], 1.2, 0x6d4226, { at: [-1, 9, 13] }).ball(1, 0xf2b632, { at: [2, 9, 14.6] }).box([5.6, 1.4, 3], 1.1, 0xa79b8b, { at: [-1, 1.4, 16] });
  window(m, [8.4, 12, 13], 0);
  window(m, [-15, 12, 1], -90);
  if (whole) {
    // Rows of thatch, the lowest first, with frayed ends.
    for (const s of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        m.part(2.2, 1, 6).box([17.6 - row * 0.3, 2.1, 4.8], 1.7, [0xc48b36, 0xd09a40, 0xdca84a, 0xe6b658][row]!, { at: [0, 19 + row * 3.7, s * (15 - row * 4.1)], turn: [s * 40, 0, 0] });
        for (let i = 0; i < 7; i++) m.ball([2.4, 2, 3], [0xc48b36, 0xd09a40, 0xdca84a, 0xe6b658][row]!, { at: [(i - 3) * 5.4 + chance(i, row) * 2, 16.6 + row * 3.7, s * (17.6 - row * 4.1)], turn: [s * 46, 0, 0], k: 1 });
      }
    }
    m.part(1.6, 0.7, 7).coil(18.4, 2.7, 2.7, THATCH[3], { at: [0, 32.6, 0] });
    for (const x of [-10, 0, 10]) m.loop(0.1, 3.4, 0.1, 1, BARK[1], { at: [x, 32.4, 0], turn: [90, 0, 90] });
    // A stove pipe that somebody bent.
    m.part(1.4, 0.4, 7).coil(4, 2.4, 2.4, IRON, { at: [9, 33, -6], turn: [0, 0, 84] }).loop(0.1, 0.1, 0.1, 3.2, IRON, { at: [9.4, 37, -6], k: 0.6 });
  } else {
    // Half of the roof fell in; the beams still hang there.
    for (let row = 0; row < 3; row++) m.part(1.7, 0.9, 6).box([9 - row * 2, 1.7, 4.6], 1.5, of(THATCH, row), { at: [-6 + row, 17 + row * 3, -13 + row * 4.2], turn: [-38, 6, 5] });
    m.part(1.6, 0.6, 7).coil(15, 1.9, 1.7, BARK[0], { at: [2, 19, 2], turn: [0, 14, -17] }).coil(10, 1.8, 1.6, BARK[1], { at: [4, 14, 0], turn: [0, 78, 32] });
    m.part(1.7, 0.9, 6);
    for (let i = 0; i < 7; i++) m.box([5, 1.4, 2.6], 1.2, of(THATCH, i), { at: [chance(i, 1) * 20 - 8, 5 + chance(i, 2) * 5, chance(i, 3) * 16 - 7], turn: [i * 23, i * 57, i * 11] });
    m.stain(() => m.ball([12, 14, 12], DARK, { at: [8, 14, 4], k: 0.7 }));
  }
  return m;
}

/** What is left of anything made of wood. */
function timber(g: number): Model {
  const m = new Model(g).part(1.6, 0.6, 8);
  for (let i = 0; i < 13; i++) m.box([5 + chance(i, 1) * 5, 1.4, 2.2], 1, of(PLANK, i), { at: [chance(i, 2) * 24 - 12, 1.4 + chance(i, 3) * 3.6, chance(i, 4) * 24 - 12], turn: [chance(i, 5) * 30 - 15, i * 47, chance(i, 6) * 26 - 13] });
  m.part(1.7, 0.6, 8);
  for (let i = 0; i < 3; i++) m.coil(8 - i, 2, 1.6, of(BARK, i), { at: [i * 5 - 6, 3 + i, 5 - i * 5], turn: [0, 30 + i * 62, 7] });
  m.stain(() => m.ball([12, 9, 12], DARK, { at: [2, 3, 1], k: 0.55 }));
  return m;
}

function watchtower(g: number): Model {
  const m = new Model(g);
  m.part(1.7, 0.6, 9);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.coil(19, 2.4, 2, of(BARK, x + z + 2), { at: [x * 9.4, 18, z * 9.4], turn: [z * -7, 0, 90 + x * 7] });
  for (const s of [-1, 1]) {
    m.part(1.5, 0.5, 8).coil(12, 1.5, 1.3, PLANK[1], { at: [0, 13, s * 10.4], turn: [0, 0, 30] }).coil(12, 1.5, 1.3, PLANK[2], { at: [0, 24, s * 9.6], turn: [0, 0, -30] });
    m.part(1.5, 0.5, 8).coil(12, 1.5, 1.3, PLANK[1], { at: [s * 10.4, 20, 0], turn: [0, 90, 30] });
  }
  m.part(1.7, 0.6, 8);
  for (let i = 0; i < 5; i++) m.box([2.6, 1.5, 13], 1.2, of(PLANK, i), { at: [(i - 2) * 5.2, 37, 0], turn: [0, chance(i, 8) * 5 - 2.5, 0] });
  // Railing, a post at every corner, and a roof like a hat.
  m.part(1.5, 0.5, 8);
  for (const s of [-1, 1]) m.coil(12.5, 1.4, 1.4, PLANK[2], { at: [0, 44, s * 12] }).coil(12.5, 1.4, 1.4, PLANK[2], { at: [s * 12, 44, 0], turn: [0, 90, 0] });
  for (const x of [-11.4, 11.4]) for (const z of [-11.4, 11.4]) m.coil(7, 1.8, 1.6, BARK[0], { at: [x, 45, z], turn: UP });
  for (let row = 0; row < 3; row++) {
    const r = 15.4 - row * 5;
    m.part(1.7, 0.9, 6).slab([r, 1.9, r], r, 1.7, of(THATCH, row), { at: [0, 51 + row * 3, 0] });
    around(12 - row * 3, r, (x, z, turn, i) => m.ball([2.8, 1.4, 2.1], of(THATCH, i + row), { at: [x, 49.8 + row * 3, z], turn: [0, turn, -34], k: 0.8 }), row);
  }
  m.part(1.4, 0.3, 6).ball(2.2, RED, { at: [0, 60, 0] });
  // Ladder.
  m.part(1.4, 0.4, 7);
  for (const z of [-3, 3]) m.coil(18, 1.2, 1.2, PLANK[3], { at: [14.5, 18, z], turn: [0, 0, 82] });
  for (let i = 0; i < 6; i++) m.coil(3, 1, 1, PLANK[2], { at: [16.6 - i * 0.85, 5 + i * 5.6, 0], turn: [0, 90, 0] });
  return m;
}

function lighthouse(g: number, whole: boolean): Model {
  const m = new Model(g);
  const rings = whole ? 7 : 4;
  m.part(2.2, 1.6, 9);
  around(9, 14, (x, z, turn, i) => m.box([4, 4, 5.4], 2.4, of(PALE, i), { at: [x, 2, z], turn: [i * 9, turn, 0], k: 0.6 }));
  for (let i = 0; i < rings; i++) m.part(2, 0.9, 9).slab([13.6 - i * 0.95, 5.2, 13.6 - i * 0.95], 13.6 - i * 0.95, 2.2, i % 2 ? 0xf5ecd6 : RED, { at: [chance(i, 3) - 0.5, 7 + i * 9.2, chance(i, 4) - 0.5] });
  m.part(1.5, 0.5, 7).box([1.4, 6, 4], 1.1, 0x6d4226, { at: [13.2, 8, 0] });
  for (let i = 1; i < rings - 1; i += 2) m.part(1.3, 0.3, 6).ball([1.8, 2.6, 2], 0x3b2519, { at: [Math.cos(i) * (13 - i * 0.95), 8 + i * 9.2, Math.sin(i) * (13 - i * 0.95)] });
  if (!whole) {
    m.part(2, 1.3, 8);
    around(7, 9.4, (x, z, turn, i) => i % 3 && m.box([3, 3 + (i % 4) * 1.6, 3.6], 1.7, i % 2 ? RED : 0xf5ecd6, { at: [x, 41, z], turn: [i * 7, turn, i * 6 - 12] }));
    return m.stain(() => m.ball([14, 9, 14], DARK, { at: [3, 42, 2], k: 0.75 }));
  }
  // Gallery, lamp and hat.
  m.part(1.8, 0.7, 8).slab([12, 1.6, 12], 12, 1.5, 0x5b606e, { at: [0, 67.4, 0] });
  m.part(1.3, 0.3, 6).loop(10.8, 10.8, 10.8, 1, IRON, { at: [0, 72, 0] });
  around(8, 10.8, (x, z) => m.coil(2.4, 0.9, 0.9, IRON, { at: [x, 69.6, z], turn: UP }));
  m.part(1.5, 0.4, 7).ball([5.4, 6, 5.4], 0xffe07a, { at: [0, 74, 0] });
  around(5, 5.8, (x, z) => m.coil(4.6, 0.9, 0.9, IRON, { at: [x, 74, z], turn: UP }));
  m.part(1.7, 0.7, 8).coil(3, 9, 2, 0xb23327, { at: [0, 80, 0], turn: UP }).ball(2, 0xf2b632, { at: [0, 86, 0], k: 0.5 });
  return m;
}

function stall(g: number): Model {
  const m = new Model(g);
  m.part(1.6, 0.5, 8);
  for (const x of [-11, 11]) for (const z of [-7, 7]) m.coil(z < 0 ? 11 : 9, 1.6, 1.4, BARK[0], { at: [x, z < 0 ? 11 : 9, z], turn: UP });
  for (let i = 0; i < 6; i++) m.part(1.6, 0.7, 9).box([2.6, 1.3, 10.6], 1.1, i % 2 ? 0xf5ecd6 : 0x2f78c4, { at: [(i - 2.5) * 4.7, 20.4, 0], turn: [13, 0, chance(i, 2) * 4 - 2], sag: [1.4, 0] });
  m.part(1.6, 0.6, 8).box([12, 1.5, 5], 1.2, PLANK[0], { at: [0, 9, 4] }).box([11, 3.6, 1.2], 1, PLANK[1], { at: [0, 4.6, 7.6] });
  m.part(1.2, 0.4, 5);
  for (let i = 0; i < 9; i++) m.ball(2.1, of([0xe86a2f, 0xf3c63c, 0x7db544, 0xd8463a], i), { at: [-8.4 + (i % 5) * 4.2, 11.8, 2.6 + Math.floor(i / 5) * 3.6] });
  return m;
}

/* ------------------------------------------------------------------ rocks */

/** Lumps of stone that lean on each other; cut faces catch the lamp. */
function boulder(g: number, split: boolean): Model {
  const m = new Model(g).part(2.4, 2.2, 10);
  const lumps: Array<[number, number, number, number, number]> = split
    ? [[-7, 7, 2, 11, 1], [9, 5, -4, 9, 2], [3, 4, 11, 7.5, 3]]
    : [[0, 13, 0, 16, 0], [8, 8, 7, 11, 1], [-9, 7, 6, 10.5, 2], [2, 7, -10, 10, 3]];
  for (const [x, y, z, r, i] of lumps) m.box([r, r * (split ? 0.9 : 1.02), r * 0.86], r * 0.5, of(PALE, i), { at: [x, y, z], turn: [i * 23 - 12, i * 61 + 15, i * 17 - 14], k: 1.6 });
  if (split) {
    m.part(1.7, 0.8, 6);
    for (let i = 0; i < 8; i++) m.box([3, 2.2, 2.6], 1.2, of(PALE, i), { at: [chance(i, 1) * 34 - 17, 1.6, chance(i, 2) * 34 - 17], turn: [i * 31, i * 53, 0] });
    return m;
  }
  m.part(1.8, 1, 6).ball([8, 2.4, 6.6], MOSS, { at: [-3, 28, -2], turn: [8, 0, 10] }).ball([4.6, 2, 4], 0x9dbb58, { at: [10, 18, 9], turn: [18, 0, -20] });
  return m;
}

/** Any heap of broken stone, 20 wide and 7 high. */
function rubble(g: number): Model {
  const m = new Model(g).part(2, 1.2, 7);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const far = Math.sqrt(i / 17) * 20;
    const r = 6.4 - far * 0.17;
    m.box([r, r * 0.72, r * 0.86], r * 0.5, of(PALE, i), { at: [Math.cos(a) * far, 1.4, Math.sin(a) * far], turn: [i * 29, i * 47, i * 13], k: 0.6 });
  }
  return m;
}

/** A needle of rock in slabs, with grass where only gulls can reach it. */
function stack(g: number, whole: boolean): Model {
  const m = new Model(g);
  const slabs = whole ? 8 : 5;
  for (let i = 0; i < slabs; i++) {
    const r = 23 - i * 1.7 - (i % 2) * 2.4;
    m.part(2.7, 2.4, 11).slab([r, 6.4, r * 0.88], r * 0.66, 3.4, of(PALE, i), { at: [Math.sin(i * 1.7) * 2.6, 4 + i * 9.7, Math.cos(i * 2.1) * 2.6], turn: [chance(i, 1) * 8 - 4, i * 38, chance(i, 2) * 8 - 4] });
  }
  if (whole) {
    m.part(2, 1.2, 7).ball([10, 3, 8.6], MOSS, { at: [0, 78, 1] });
    m.part(1.4, 0.6, 5).loop(3.4, 3.4, 3.4, 1.5, 0xb08a4c, { at: [2, 81, 2] }).ball([1.7, 2, 1.7], CREAM, { at: [2, 81, 2] });
  } else {
    m.part(2.2, 1.6, 8);
    for (let i = 0; i < 5; i++) m.box([5.4, 4.4, 5], 2.4, of(PALE, i), { at: [Math.cos(i * 1.4) * 11, 45, Math.sin(i * 1.4) * 9], turn: [i * 27, i * 44, i * 21], k: 0.8 });
    around(6, 25, (x, z, _, i) => m.box([5, 3.6, 4.4], 2, of(PALE, i), { at: [x, 2, z], turn: [i * 31, i * 50, 0] }), 0.5);
  }
  return m;
}

/** A wall of rock that the sea bored through. The sill of the hole is higher than a gun. */
function arch(g: number, whole: boolean): Model {
  const m = new Model(g);
  m.part(3, 3, 12);
  if (!whole) {
    for (const [x, h, i] of [[-36, 32, 0], [36, 24, 1]] as const) for (let k = 0; k * 9 < h; k++) m.slab([15 - k * 1.3, 6, 14 - k], 9, 3.4, of(PALE, k + i), { at: [x - Math.sign(x) * k * 1.4, 4 + k * 9, chance(k, i) * 3], turn: [0, k * 24, chance(k, 5) * 8 - 4], k: 1.6 });
    m.box([13, 9, 12], 5, PALE[1], { at: [-6, 7, 2], turn: [8, 24, 28], k: 2 }).box([12, 8, 11], 5, PALE[3], { at: [13, 6, -3], turn: [-14, 60, -16], k: 2 });
    return m;
  }
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) m.slab([16 - k * 0.9, 6.4, 15 - k * 0.6], 9, 3.4, of(PALE, k + (s > 0 ? 1 : 0)), { at: [s * (34 - k * 1.8), 4 + k * 10, chance(k, s) * 3], turn: [0, k * 21, chance(k, 5) * 6 - 3], k: 2 });
  for (let i = 0; i < 6; i++) m.box([10, 8.4, 13.4], 4.6, of(PALE, i), { at: [-30 + i * 12, 53 + Math.sin((i / 5) * Math.PI) * 7, chance(i, 9) * 3], turn: [chance(i, 3) * 14 - 7, 0, (2.5 - i) * 7], k: 2.4 });
  for (let i = 0; i < 4; i++) m.box([9, 13, 12.4], 5, of(PALE, i + 2), { at: [-20 + i * 13.4, 10, chance(i, 6) * 4 - 2], turn: [0, i * 31, i * 6 - 9], k: 2 });
  m.part(1.9, 1.1, 7).ball([15, 3, 8], MOSS, { at: [4, 68, 0], turn: [0, 6, 0] }).ball([6, 2.4, 6], 0x9dbb58, { at: [-31, 58, 3], turn: [0, 0, 24] });
  return m;
}

/** A rock that looks up. Ivy hangs where hair would. */
function skullRock(g: number, whole: boolean): Model {
  const m = new Model(g);
  const bone = [0xf0e8d6, 0xe2d8c2, 0xf8f1e2] as const;
  // The head leans back so that its face looks at whoever comes from above, and at the sea.
  m.group([0, whole ? 30 : 23, -2], [-38, 0, 0], () => {
    m.part(3.2, 3, 17).ball([49, whole ? 48 : 37, 45], bone[0], { at: [0, 4, -4] });
    m.ball([31, 20, 20], bone[1], { at: [0, -11, 29], k: 10 });
    for (const s of [-1, 1]) m.ball([15, 10, 10], bone[2], { at: [s * 29, 4, 31], turn: [0, s * -28, 0], k: 6 }).ball([17, 7, 9], bone[2], { at: [s * 17, 27, 27], turn: [-24, s * -14, s * -12], k: 6 });
    m.carve(() => {
      for (const s of [-1, 1]) m.ball([13, 15, 17], 0x3a2d30, { at: [s * 17.5, 16, 41], turn: [-32, 0, s * 9], k: 4 });
      for (const s of [-1, 1]) m.ball([3.6, 7, 9], 0x3a2d30, { at: [s * 4.4, 1, 51], turn: [-20, 0, s * 15], k: 1.5 });
      // A crack that was there before anybody shot at it.
      m.box([1.7, 26, 9], 1, 0x5b4a45, { at: [-22, 42, 4], turn: [10, 20, 24], k: 1 });
      if (!whole) m.box([34, 26, 34], 9, 0x8d7a6c, { at: [24, 47, -22], turn: [14, 24, -26], k: 3 }).ball([15, 13, 14], 0x8d7a6c, { at: [-36, 26, 14], k: 3 });
    });
    // Teeth, one gone and one of gold.
    m.part(2, 0.9, 8);
    for (let i = 0; i < 7; i++) if (i !== 4 && (whole || i % 3)) m.box([3.7, 6.4, 4], 1.9, i === 2 ? 0xf2b632 : CREAM, { at: [(i - 3) * 8, -18 + Math.abs(i - 3) * 0.8, 50 - (i - 3) ** 2 * 1.2], turn: [-10, (i - 3) * -9, 0] });
    if (whole) {
      m.part(2, 1.4, 7);
      for (let i = 0; i < 11; i++) m.ball([7.4, 4, 6.4], i % 2 ? 0x6f9a45 : MOSS, { at: [(i - 5) * 6.4, 47 - (i - 5) ** 2 * 0.72, -14 + Math.sin(i * 2.2) * 8], turn: [0, i * 33, (5 - i) * 7], k: 1.6 });
    }
  });
  // It stands on the stones of its own jaw.
  m.part(2.6, 2, 10);
  around(11, 45, (x, z, turn, i) => z < 36 && m.box([9, 8, 9.4], 4.4, of(bone, i), { at: [x, 4, z], turn: [i * 13, turn, i * 9 - 30] }), 0.2);
  if (!whole) for (let i = 0; i < 6; i++) m.box([7, 6, 6.4], 3, of(bone, i), { at: [26 + chance(i, 1) * 24, 5, chance(i, 2) * 70 - 40], turn: [i * 33, i * 51, 0] });
  return m;
}

/* ------------------------------------------------------------------ old stones */

/** A stepped pyramid with a shrine on top, laid block by block. */
function temple(g: number, whole: boolean): Model {
  const m = new Model(g);
  const steps = whole ? 4 : 3;
  for (let s = 0; s < steps; s++) {
    const half = 41 - s * 9;
    m.part(2.8, 1.6, 12).slab([half - 2, 5.4, half - 2], 9, 1.8, of(MARBLE, s + 1), { at: [0, 4 + s * 9.4, 0] });
    // Blocks along the edge of every step: some stick out, some are missing.
    m.part(2.7, 1, 8);
    const n = Math.max(3, Math.round(half / 6.4));
    for (let side = 0; side < 4; side++) {
      const turn = side * 90;
      const [c, d] = [Math.cos((side * Math.PI) / 2), Math.sin((side * Math.PI) / 2)];
      for (let i = 0; i < n; i++) {
        if (chance(side * 7 + s, i) < (whole ? 0.05 : 0.34)) continue;
        const along = ((i + 0.5) / n - 0.5) * 2 * (half - 5);
        const out = half - 3 + (whole ? 0.8 : 2) * chance(i, side + s);
        m.box([4.4, 5, (half - 5) / n - 0.4], 1.5, [0xdccdab, 0xd2c19c, 0xe6d9ba][(i * 7 + side + s) % 3]!, { at: [c * out - d * along, 4.4 + s * 9.4, d * out + c * along], turn: [0, -turn, whole ? chance(i, s) * 2 - 1 : chance(i, s) * 8 - 4] });
      }
    }
  }
  // Stairs towards +x, with a snake of stone on each side.
  m.part(1.9, 0.8, 9);
  for (let i = 0; i < steps * 3; i++) m.box([4, 2.4, 8], 1.2, of(MARBLE, i), { at: [47 - i * 3.05, 1.4 + i * 3.15, 0] });
  for (const z of [-10.4, 10.4]) for (let s = 0; s < steps; s++) m.box([5.2, 5.4, 2.4], 1.8, 0xa9b184, { at: [45 - s * 9.2, 5 + s * 9.4, z] });
  m.stain(() => m.ball([30, 30, 26], 0x8fa85a, { at: [-26, 22, -24], k: 0.75 }));
  if (whole) {
    m.group([-3, 38, 0], [0, 0, 0], () => {
      m.part(2, 0.9, 9).box([10, 7, 11], 2.2, MARBLE[0], { at: [0, 6, 0] });
      m.carve(() => m.box([5, 5.4, 4.4], 1.4, 0x33261f, { at: [9, 4.4, 0], k: 0.8 }));
      m.part(2, 0.9, 9).box([12.6, 2.6, 13.4], 1.8, MARBLE[3], { at: [0, 14, 0] }).box([8, 2, 8.4], 1.5, MARBLE[1], { at: [0, 17.6, 0] });
      m.part(1.6, 0.5, 6).ball([3.4, 3, 3.4], 0xf2b632, { at: [0, 20, 0] });
    });
  } else {
    m.part(2.2, 1.4, 8);
    for (let i = 0; i < 12; i++) m.box([5.4, 4, 4.6], 1.8, of(MARBLE, i), { at: [chance(i, 1) * 44 - 24, 31 + chance(i, 2) * 6, chance(i, 3) * 44 - 22], turn: [i * 29, i * 47, i * 13] });
    m.stain(() => m.ball([26, 14, 26], DARK, { at: [4, 36, 4], k: 0.5 }));
  }
  // Vines that climb the back.
  m.part(1.7, 0.8, 7);
  for (let i = 0; i < 9; i++) m.ball([5, 2.6, 4.4], i % 2 ? 0x5f9a45 : MOSS, { at: [-44 + i * 3.4, 6 + i * 3.6, -20 + Math.sin(i * 1.3) * 9], turn: [0, i * 40, 40], k: 2 });
  return m;
}

function column(g: number): Model {
  const m = new Model(g);
  m.part(1.9, 0.8, 9).box([8, 2.2, 8], 1.4, MARBLE[1], { at: [0, 1.4, 0] });
  for (let i = 0; i < 4; i++) m.part(1.8, 0.8, 8).slab([5.8 - i * 0.2, 4.2, 5.8 - i * 0.2], 5.8 - i * 0.2, 1, of(MARBLE, i), { at: [chance(i, 1) - 0.5, 7.4 + i * 7.6, chance(i, 2) - 0.5], turn: [0, i * 25, chance(i, 3) * 3 - 1.5] });
  m.part(1.8, 0.8, 8).box([7.8, 2.6, 7.8], 1.6, MARBLE[0], { at: [0, 35.4, 0], turn: [0, 6, 2] });
  return m.stain(() => m.ball([8, 14, 6], 0x8fa85a, { at: [-4, 6, -5], k: 0.8 }));
}
function columnDown(g: number): Model {
  const m = new Model(g);
  m.part(1.9, 0.8, 9).box([8, 2.2, 8], 1.4, MARBLE[1], { at: [0, 1.4, 0] }).slab([5.8, 3, 5.8], 5.8, 1.4, MARBLE[2], { at: [0, 5.6, 0], turn: [5, 0, 8] });
  for (let i = 0; i < 3; i++) m.part(1.8, 0.8, 8).slab([5.4, 3.8, 5.4], 5.4, 1, of(MARBLE, i), { at: [14 + i * 10, 4.6, chance(i, 4) * 6 - 3], turn: [chance(i, 5) * 30, 0, 82 + i * 7] });
  return m;
}

/** A head as high as three men, with a jaw to match. */
function idol(g: number): Model {
  const m = new Model(g);
  const stone = [0xb9ab98, 0xa79985, 0xcabca8] as const;
  m.part(2, 1, 9).box([13, 3, 13], 2.2, stone[1], { at: [0, 1.6, 0] });
  m.part(2.2, 1.3, 10).box([8.6, 18, 10], 5, stone[0], { at: [0, 23, 0], turn: [0, 0, 3] });
  // Brow, nose, lips and long ears.
  m.box([4, 3, 10.4], 2.4, stone[2], { at: [7, 34, 0], k: 2 }).box([5, 6.6, 2.8], 2, stone[2], { at: [8.6, 26, 0], turn: [0, 0, 14], k: 2 }).box([3.4, 1.7, 6], 1.4, stone[1], { at: [9, 15.4, 0], k: 1 }).box([3.4, 1.5, 5.4], 1.3, stone[2], { at: [9, 12, 0], k: 0.8 });
  for (const s of [-1, 1]) m.box([3, 8.4, 2], 1.6, stone[1], { at: [0, 26, s * 11], k: 1.4 });
  m.carve(() => {
    for (const s of [-1, 1]) m.ball([4, 2.7, 3.2], 0x4a3f38, { at: [9.6, 29.4, s * 5], k: 1 });
  });
  m.part(1.9, 1, 7).slab([8, 4, 8.6], 7.6, 2, 0xa4553a, { at: [-0.6, 44, 0], turn: [0, 0, 4] });
  return m.stain(() => m.ball([9, 13, 9], MOSS, { at: [-7, 8, 6], k: 0.8 }));
}

function wall(g: number, whole: boolean): Model {
  const m = new Model(g);
  m.part(2.1, 1.1, 9);
  const rows = whole ? 3 : 1;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < 6; i++) {
      if (!whole && i % 3 === 1) continue;
      m.box([5.6, 4.7, 7.4], 2.2, of([0x9d9a9a, 0xb2aea9, 0x888790], i + row), { at: [(i - 2.5 + (row % 2 ? 0.4 : 0)) * 10, 4.4 + row * 8.8, chance(i, row) * 2 - 1], turn: [0, chance(row, i) * 8 - 4, 0], k: 0.6 });
    }
  }
  if (whole) for (let i = 0; i < 4; i++) m.box([4, 3.8, 6.6], 1.9, of([0xb2aea9, 0x9d9a9a], i), { at: [(i - 1.5) * 15, 29, 0], turn: [0, chance(i, 6) * 10 - 5, 0], k: 0.4 });
  else for (let i = 0; i < 9; i++) m.box([4.6, 3.4, 4], 1.8, of([0x9d9a9a, 0xb2aea9, 0x888790], i), { at: [chance(i, 1) * 56 - 28, 2.4, chance(i, 2) * 30 - 15], turn: [i * 31, i * 57, 0] });
  return m;
}

/* ------------------------------------------------------------------ the ship on the beach */

function hulk(g: number, whole: boolean): Model {
  const m = new Model(g);
  const tar = [0x6b4330, 0x7a4f38, 0x5d3a2a] as const;
  m.group([0, whole ? 3 : 0, 0], [whole ? 15 : 24, 0, 4], () => {
    m.damage((cut) => {
      cut.carve(() => {
        cut.ball([17, 15, 16], DARK, { at: [24, 10, 25], k: 3 }).ball([10, 9, 12], DARK, { at: [-20, 4, 26], k: 2 });
        if (!whole) cut.box([38, 22, 34], 8, 0x3a2620, { at: [14, 30, -4], turn: [6, 12, -10], k: 3 }).ball([22, 18, 20], 0x3a2620, { at: [-42, 26, -12], k: 3 });
      });
    });
    m.part(2.7, 1.8, 16).hull([66, 15, 23], 7, tar[0], { at: [0, 6, 0] });
    m.carve(() => m.hull([59, 12, 17], 4, 0x4a2f24, { at: [0, 20, 0], k: 2 }));
    m.part(2.1, 0.9, 11).gunwale(67, 23, 3.2, tar[1], { at: [0, 21, 0] });
    // Ribs and what is left of the deck.
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) m.part(1.8, 0.7, 8).coil(8, 2.4, 1.8, tar[1], { at: [(i - 3) * 14, 16, s * (16.4 - Math.abs(i - 3) * 1.6)], turn: [0, s * -90, 62] });
    m.part(1.9, 0.7, 9);
    for (let i = 0; i < 6; i++) if (i !== 3) m.box([4.4, 1.5, 15.4 - Math.abs(i - 2) * 1.4], 1.2, of([0xb08a5a, 0x9c754a], i), { at: [-38 + i * 14, 17, 0], turn: [chance(i, 1) * 12 - 6, chance(i, 2) * 12 - 6, 0] });
    if (whole) {
      m.part(2.2, 1.1, 12).box([12, 9, 16.4], 4.4, tar[2], { at: [-50, 25, 0] });
      m.part(1.9, 0.7, 9).box([10.4, 1.9, 14.4], 1.6, 0xb08a5a, { at: [-50, 34.4, 0] });
      // The mast broke, and the sail has been drying ever since.
      m.part(2, 0.7, 9).coil(9, 4, 3.4, BARK[0], { at: [4, 24, 0], turn: [0, 0, 86] }).coil(24, 3.2, 2, BARK[1], { at: [25, 29, 8], turn: [0, -18, -7] });
      m.part(2, 1.3, 9).box([15, 1.7, 13], 1.5, 0xe9dcc0, { at: [29, 30, 12], turn: [10, -18, -8], sag: [6, 4] });
    }
    m.part(1.7, 0.6, 8).coil(13, 2.8, 1.8, BARK[1], { at: [74, 23, 0], turn: [0, 0, 14] });
  });
  // The sand has been climbing up the hull.
  m.damage(null).part(2.8, 1.8, 12).ball([36, 8, 13], 0xecc88e, { at: [-14, 0, -19] }).ball([30, 7, 13], 0xecc88e, { at: [26, 0, 19] }).ball([13, 7, 17], 0xecc88e, { at: [-60, 0, 0] });
  return m;
}

function crates(g: number): Model {
  const m = new Model(g);
  for (const [x, y, z, r, turn, i] of [[-6, 5.6, 3, 6.4, 8, 0], [7, 5, -3, 5.6, -16, 1], [-3, 17, 1, 5.4, 32, 2]] as const) {
    m.group([x, y, z], [0, turn, 0], () => {
      m.part(1.7, 0.6, 9).box([r, r, r], 1.6, of(PLANK, i));
      m.part(1.4, 0.4, 7);
      for (const s of [-1, 1]) for (const q of [-1, 1]) m.box([1.2, r + 0.6, 1.2], 0.8, PLANK[3], { at: [s * (r - 0.4), 0, q * (r - 0.4)] });
      for (const s of [-1, 1]) m.box([r, 1.2, 1], 0.7, PLANK[2], { at: [0, s * (r - 1.4), r] }).box([r, 1.2, 1], 0.7, PLANK[2], { at: [0, s * (r - 1.4), -r] });
      m.box([r + 0.4, 0.9, 1.4], 0.7, PLANK[2], { at: [0, r, 0], turn: [0, 40, 0] });
    });
  }
  m.part(1.5, 0.5, 7).ball([4.6, 5.4, 4.6], 0xc9a368, { at: [5, 4, 9] }).coil(1.4, 1.8, 2.4, 0xc9a368, { at: [5, 9.4, 9], turn: UP, k: 1 });
  return m;
}

/* ------------------------------------------------------------------ small things */

function fern(g: number): Model {
  const m = new Model(g).part(2, 0.5, 6);
  around(7, 0, (_x, _z, _t, i) => {
    m.group([0, 1, 0], [0, i * 51.4, 0], () => m.ball([7, 1.8, 3], of([0x3f8a42, 0x57a04a], i), { at: [6, 5 - (i % 2), 0], turn: [0, 0, 26] }).ball([5, 1.7, 2.3], of([0x3f8a42, 0x57a04a], i), { at: [14, 5.4 - (i % 2), 0], turn: [0, 0, -24], k: 2 }));
  });
  return m;
}

function boat(g: number): Model {
  const m = new Model(g).damage((cut) => cut.carve(() => cut.hull([18, 6, 6.6], 2, 0x7b4c2c, { at: [0, 9, 0], k: 1 })));
  m.part(1.8, 0.8, 10).hull([21, 5.4, 9], 3, 0xb5452f, { at: [0, 4, 0] });
  m.damage(null).part(1.5, 0.5, 8).gunwale(21, 9, 1.5, 0xf1e2c0, { at: [0, 9, 0] });
  m.part(1.5, 0.5, 8);
  for (const x of [-9, 4]) m.box([2.2, 1, 7.4], 0.8, PLANK[2], { at: [x, 7.4, 0] });
  for (const s of [-1, 1]) m.part(1.4, 0.3, 7).coil(14, 1.1, 1.1, PLANK[0], { at: [-1, 10, s * 3], turn: [0, s * 9, 3] }).box([4, 0.9, 2.2], 0.7, PLANK[0], { at: [14, 10.6, s * 5], turn: [0, s * 9, 3], k: 0.6 });
  return m;
}

function campfire(g: number): Model {
  const m = new Model(g).part(1.5, 0.6, 7);
  around(8, 8, (x, z, turn, i) => m.ball([2.8, 2.3, 2.4], of([0x9a9790, 0xb4b0a8], i), { at: [x, 1, z], turn: [0, turn, 0] }));
  for (const t of [20, 80, 140]) m.part(1.5, 0.5, 6).coil(6.4, 1.7, 1.5, 0x5b3522, { at: [0, 2.6, 0], turn: [0, t, 10] });
  // A pot on three sticks.
  m.part(1.3, 0.3, 6);
  around(3, 5, (x, z, turn) => m.coil(9.4, 0.9, 0.9, BARK[1], { at: [x, 8, z], turn: [0, turn + 180, 62] }));
  m.part(1.4, 0.4, 7).ball([4, 3.6, 4], IRON, { at: [0, 9, 0] });
  return m;
}

function bones(g: number): Model {
  const m = new Model(g).part(1.4, 0.4, 6).ball([5, 4.4, 4.6], CREAM, { at: [-9, 3.4, 0] }).box([2.6, 2, 3], 1.2, CREAM, { at: [-4.6, 1.6, 0], k: 1.4 });
  m.carve(() => m.ball(1.4, DARK, { at: [-5.6, 4.6, 2], k: 0.3 }).ball(1.4, DARK, { at: [-5.6, 4.6, -2], k: 0.3 }));
  m.part(1.3, 0.3, 6).coil(9, 1.1, 0.8, 0xeadfc6, { at: [6, 1.6, 0] });
  for (let i = 0; i < 4; i++) m.loop(0.1, 5 - i * 0.6, 4, 0.9, 0xf3ead6, { at: [3 + i * 4, 2, 0], turn: [0, 0, 90] });
  return m;
}

/** X marks the spot, with the shovel still in it. */
function cross(g: number): Model {
  const m = new Model(g).part(1.7, 1, 8).ball([13, 3.4, 11], 0xd9a866, { at: [0, 0, 0] });
  m.part(1.5, 0.5, 7).coil(9, 2.3, 2.1, 0xc9382d, { at: [0, 3.6, 0], turn: [0, 45, 0] }).coil(9, 2.3, 2.1, 0xc9382d, { at: [0, 3.6, 0], turn: [0, -45, 0], k: 1 });
  m.part(1.4, 0.3, 7).coil(8, 1.2, 1.2, PLANK[2], { at: [13, 9, -5], turn: [0, 30, 72] }).coil(2.4, 1.1, 1.1, PLANK[3], { at: [15.2, 17, -6.2], turn: [0, 120, 0] });
  return m;
}

function starfish(g: number): Model {
  return new Model(g).part(1.2, 0.5, 6).star(5, 8, 3.4, 1.7, 1.3, 0xe8744a, { at: [0, 1, 0] }).ball([3, 2.2, 2.6], 0xf4d9d0, { at: [-13, 0.6, 5] }).ball([2.2, 1.7, 2], 0xf0b8a4, { at: [11, 0.6, 8] });
}

function torch(g: number): Model {
  return new Model(g).part(1.5, 0.6, 7).coil(12, 2, 1.7, BARK[1], { at: [0, 11, 0], turn: UP }).part(1.5, 0.6, 6).ball([3.4, 3.4, 3.4], 0x4b3a33, { at: [0, 23, 0] }).loop(2.6, 2.6, 2.6, 1, 0xd8a13c, { at: [0, 21, 0] });
}

/* ------------------------------------------------------------------ who lives here */

/** Coat, beard, a bell, and the look of somebody who has eaten a sail. */
function goat(g: number): Model {
  const [COAT, SADDLE, HORN, HOOF] = [0xf4efe2, 0xa9825c, 0xb9a98c, 0x4a3c36];
  const m = new Model(g).part(0.75, 0.35, 3).ball([7.2, 4.4, 4], COAT, { at: [-0.4, 8.8, 0] }).ball([4, 4.4, 3.8], COAT, { at: [3.8, 9.4, 0], k: 2 }).ball([3.6, 3.8, 3.7], COAT, { at: [-5, 8.6, 0], k: 2 });
  m.rod([5, 10.4, 0], [8.6, 14.6, 0], 2.7, 1.9, COAT, 1.6);
  m.stain(() => m.ball([4.6, 2.6, 4.4], SADDLE, { at: [-2.4, 12.4, 0], k: 1 }));
  // A ragged hem of wool all along the flank, each lock pinched out with two fingers and combed back.
  m.part(0.5, 0.2, 2.2);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) m.rod([-5.2 + i * 1.25, 7.8, s * 3.1], [-6.1 + i * 1.25, 5.5 - (i % 3) * 0.35, s * 3.35], 0.95, 0.3, COAT, 0.35);
  for (const [x, lean] of [[4.6, 0.3], [-5, -0.5]] as const) for (const s of [-1, 1]) {
    m.part(0.6, 0.12, 2.5).rod([x, 7.4, s * 2.2], [x + lean, 4, s * 2.3], 1.35, 0.85, COAT).ball(0.95, COAT, { at: [x + lean, 3.9, s * 2.3], k: 0.3 }).rod([x + lean, 3.9, s * 2.3], [x, 1.2, s * 2.3], 0.78, 0.7, COAT, 0.2).rod([x, 1.2, s * 2.3], [x + 0.2, 0.55, s * 2.3], 0.85, 1.0, HOOF);
  }
  m.part(0.55, 0.12, 2).ball([2.5, 2.2, 2.1], COAT, { at: [9.6, 15.4, 0] }).taper([2.0, 1.35, 1.4], 0.9, [0.95, 0.9], COAT, { at: [11.7, 14.2, 0], turn: [0, 0, -24], k: 0.8 }).ball([0.95, 0.9, 1.15], 0xd9a392, { at: [13.5, 13.4, 0], k: 0.3 });
  m.cut(() => m.bow(1, 0.16, 0.12, 40, 0x6a4038, { at: [13.6, 12.7, 0], along: [0, 0, 1], up: [-0.4, 1, 0], k: 0.1 }));
  m.part(0.5, 0.1, 1.6).rod([12, 12.7, 0], [11.7, 9.8, 0], 0.7, 0.2, COAT, 0.2);
  for (const s of [-1, 1]) {
    m.part(0.45, 0.06, 1.6).bow(3, 0.85, 0.32, 105, HORN, { at: [7.4, 18.9, s * 1.35], along: [-0.8, 0.55, s * 0.24], up: [-0.6, -0.8, 0] });
    m.ball([0.5, 0.75, 1.5], COAT, { at: [8.6, 15.6, s * 3], turn: [s * 24, s * 14, 0] });
    m.part(0.32, 0.02, 1.4).ball(0.72, CREAM, { at: [10.9, 15.9, s * 1.6] }).ball([0.36, 0.3, 0.42], DARK, { at: [11.4, 16, s * 1.95] });
  }
  m.part(0.45, 0.06, 1.6).loop(1.9, 2, 1.9, 0.42, RED, { at: [7.6, 12.7, 0], turn: [0, 0, -42] }).ball([0.7, 0.85, 0.7], 0xe3ac35, { at: [9.4, 10.7, 0] });
  return m.part(0.55, 0.1, 2).rod([-8, 10.6, 0], [-10.2, 13, 0], 1, 0.4, COAT);
}

/** Stalks on its head, and one claw it is proud of. */
function crab(g: number): Model {
  const [SHELL, BELLY, CLAW] = [0xe0482f, 0xf3b08a, 0xef6a42];
  const m = new Model(g).part(0.55, 0.16, 2.4).ball([4.3, 2.3, 5.8], SHELL, { at: [0, 3.5, 0] }).ball([3.7, 1.4, 5], BELLY, { at: [0.3, 2.5, 0], k: 0.2 });
  m.stain(() => {
    for (const [x, z] of [[-1.2, -2], [-1.6, 1.4], [0.6, 0.2], [-0.4, 3.2], [0.2, -3.6]] as const) m.ball(0.62, 0xf7c9a0, { at: [x, 5.7, z], k: 0.8 });
  });
  for (const s of [-1, 1]) {
    for (const [i, x] of [-2.7, -0.7, 1.3].entries()) m.part(0.42, 0.05, 1.8).rod([x * 0.8, 3.2, s * 4.6], [x * 1.3, 4.3, s * 7.4], 0.72, 0.58, SHELL).rod([x * 1.3, 4.3, s * 7.4], [x * 1.7, 0.4, s * (9.2 - i * 0.3)], 0.58, 0.24, CLAW, 0.2);
    const big = s > 0 ? 1.35 : 0.95;
    m.part(0.45, 0.06, 1.8).rod([3, 3.4, s * 4], [5.6, 4.2, s * 5.8], 0.8, 0.85, SHELL).ball([1.7 * big, 1.25 * big, 1.35 * big], CLAW, { at: [7.6, 4.8, s * 5], turn: [0, s * 26, 12], k: 0.3 });
    // Two fingers that close on each other, the upper one bent like a beak.
    m.bow(3.3 * big, 1.0 * big, 0.26, 62, CLAW, { at: [8.6, 5.3 + 0.3 * big, s * 4.6], along: [0.8, 0.62, -s * 0.42], up: [-0.45, 0.8, 0], k: 0.35 });
    m.bow(2.9 * big, 0.72 * big, 0.2, -48, CLAW, { at: [8.7, 4.8 - 0.35 * big, s * 4.6], along: [0.9, -0.12, -s * 0.42], up: [0, 1, 0], k: 0.3 });
    m.part(0.32, 0.02, 1.2).rod([3.2, 4.6, s * 1.4], [3.9, 6.9, s * 1.7], 0.42, 0.36, SHELL).ball(1.05, CREAM, { at: [4, 7.6, s * 1.75] });
    m.part(0.2, 0.02, 1).ball([0.3, 0.48, 0.48], DARK, { at: [4.95, 7.7, s * 1.8] });
  }
  return m;
}

/** A hen with opinions: feathers laid on one by one. */
function hen(g: number): Model {
  const [FEATHER, WING, TAIL, COMB, LEG] = [0xc9713a, 0xa85428, 0x6a3a26, 0xd8402f, 0xe8a63a];
  const m = new Model(g).part(0.5, 0.16, 2).ball([3.7, 3, 3], FEATHER, { at: [0, 5, 0] }).ball([2.6, 2.7, 2.5], FEATHER, { at: [2, 5.6, 0], k: 1 }).rod([2.6, 6.6, 0], [3.7, 9.2, 0], 1.9, 1.35, 0xd98a4c, 0.8);
  for (let i = 0; i < 5; i++) m.part(0.42, 0.06, 1.6).bow(1.9, 0.72, 0.4, 50, i % 2 ? TAIL : WING, { at: [-3.9 - Math.abs(i - 2) * 0.1, 7.6, (i - 2) * 0.72], along: [-0.75, 0.85, (i - 2) * 0.16], up: [1, 0.6, 0] });
  for (const s of [-1, 1]) {
    m.part(0.42, 0.06, 1.6);
    for (let i = 0; i < 3; i++) m.ball([2.2 - i * 0.35, 1.05, 0.55], i % 2 ? FEATHER : WING, { at: [-0.5 - i * 0.75, 5.9 - i * 0.85, s * (2.85 + i * 0.05)], turn: [s * 8, 0, 14], k: 0.05 });
    m.part(0.36, 0.03, 1.4).rod([0.5, 2.6, s * 1.1], [0.6, 0.5, s * 1.2], 0.42, 0.36, LEG);
    for (const a of [-0.5, 0, 0.5]) m.rod([0.6, 0.45, s * 1.2], [2, 0.35, s * 1.2 + a * 1.6], 0.36, 0.26, LEG);
    m.part(0.28, 0.02, 1.2).ball(0.46, CREAM, { at: [4.4, 9.8, s * 0.98] }).ball([0.22, 0.26, 0.2], DARK, { at: [4.6, 9.85, s * 1.36] });
  }
  m.part(0.36, 0.04, 1.4).rod([4.8, 9.3, 0], [6.1, 8.9, 0], 0.62, 0.18, LEG).ball([0.36, 0.7, 0.36], COMB, { at: [5, 8.2, 0] });
  for (const [x, y, r] of [[4.3, 10.7, 0.55], [3.6, 11.1, 0.66], [2.9, 10.7, 0.52]] as const) m.ball([r, r * 1.15, 0.4], COMB, { at: [x, y, 0], k: 0.15 });
  return m;
}

/* ------------------------------------------------------------------ strewn over the ground */

export const LANDMARKS = {
  palm0: (g) => palm(0, g),
  palm1: (g) => palm(1, g),
  tree0: (g) => tree(g, 0),
  tree1: (g) => tree(g, 1),
  /** Splintered trunk with a few leaves left around it. */
  stump: (g) => {
    const m = new Model(g).part(1.8, 1, 7).coil(3, 5.6, 5, BARK[1], { at: [0, 3, 0], turn: UP });
    around(4, 6, (x, z, turn) => m.coil(3.4, 2.6, 1.2, BARK[1], { at: [x, 1, z], turn: [0, turn, -14], k: 2 }), 0.4);
    m.part(1.4, 0.4, 5);
    around(6, 3.4, (x, z, turn, i) => m.coil(2 + chance(i, 1) * 1.6, 1.3, 0.4, 0xe0b67c, { at: [x, 7, z], turn: [0, turn, 78] }));
    m.part(1.5, 0.5, 6);
    for (let i = 0; i < 7; i++) m.ball([4, 1.3, 2.8], of(LEAF, i), { at: [Math.cos(i * 2.4) * (9 + i), 1, Math.sin(i * 2.4) * (9 + i)], turn: [0, i * 51, 6] });
    return m;
  },
  deadTree: (g) => {
    const m = new Model(g).part(1.8, 1, 8).coil(15, 5, 2.8, 0x75675e, { at: [0, 15, 0], turn: [0, 0, 86] });
    for (const [y, turn, tilt, long] of [[18, 20, 44, 9], [24, 150, 38, 9], [29, 262, 50, 7], [31, 60, 62, 7]] as const) {
      const [c, s] = [Math.cos(turn / DEG), -Math.sin(turn / DEG)];
      m.coil(long, 2.4, 0.9, 0x85766b, { at: [c * long * 0.7, y + long * 0.6, s * long * 0.7], turn: [0, turn, tilt], k: 2 });
    }
    around(4, 5, (x, z, turn) => m.coil(3.4, 2.4, 1, 0x75675e, { at: [x, 1, z], turn: [0, turn, -14], k: 2 }));
    // One bird sits there and waits.
    return m.part(1.3, 0.3, 5).ball([3.4, 2.6, 2.4], 0x2c2a33, { at: [10, 34, -4], turn: [0, 0, 28] }).ball(1.7, 0x2c2a33, { at: [12.4, 37, -4] }).coil(1.1, 0.8, 0.3, 0xe0a53a, { at: [14.6, 37, -4] });
  },
  hut0: (g) => hut(g, 'whole'),
  hut1: (g) => hut(g, 'torn'),
  timber,
  watchtower,
  lighthouse0: (g) => lighthouse(g, true),
  lighthouse1: (g) => lighthouse(g, false),
  stall,
  boulder0: (g) => boulder(g, false),
  boulder1: (g) => boulder(g, true),
  rubble,
  stack0: (g) => stack(g, true),
  stack1: (g) => stack(g, false),
  arch0: (g) => arch(g, true),
  arch1: (g) => arch(g, false),
  skullRock0: (g) => skullRock(g, true),
  skullRock1: (g) => skullRock(g, false),
  temple0: (g) => temple(g, true),
  temple1: (g) => temple(g, false),
  column0: column,
  column1: columnDown,
  idol,
  wall0: (g) => wall(g, true),
  wall1: (g) => wall(g, false),
  hulk0: (g) => hulk(g, true),
  hulk1: (g) => hulk(g, false),
  crates,
  fern,
  boat,
  campfire,
  bones,
  cross,
  starfish,
  torch,
  /** Flames that stand up, two takes. */
  fire0: (g) => new Model(g).part(1.3, 0.7, 6).coil(6, 4.6, 0.7, 0xf06a26, { at: [0, 6, -1.6], turn: [0, 90, 62] }).coil(3.4, 3, 0.6, 0xe2532a, { at: [3.4, 3.6, 0], turn: [0, 30, 58], k: 1.4 }).part(1.2, 0.4, 5).coil(3.8, 3, 0.6, 0xffd55a, { at: [0, 6.4, 1.2], turn: [0, 90, 66] }),
  fire1: (g) => new Model(g).part(1.3, 0.7, 6).coil(6.6, 4.2, 0.7, 0xf3812a, { at: [0.6, 6.4, -1], turn: [0, 70, 70] }).coil(3.6, 3, 0.6, 0xe2532a, { at: [-3.4, 3.8, 0.4], turn: [0, 160, 56], k: 1.4 }).part(1.2, 0.4, 5).coil(4, 2.7, 0.6, 0xffd55a, { at: [0.4, 6.4, 1.4], turn: [0, 78, 70] }),
  goat,
  crab,
  hen,
  /** One slab of an old floor. */
  flagstone: (g) => new Model(g).part(2.4, 0.9, 9).slab([10.8, 1.8, 10.8], 3, 1.5, 0xffffff),
  /** Stones, tufts and flowers that nobody asked for and every beach has. */
  pebble: (g) => new Model(g).part(1.2, 0.6, 4).ball([4, 2.7, 3.3], 0xffffff, { at: [0, 1, 0] }),
  tuft: (g) => {
    const m = new Model(g).part(1.1, 0.2, 5);
    for (let i = 0; i < 5; i++) m.coil(3.2, 1.3, 0.4, 0xffffff, { at: [Math.cos(i * 1.3) * 1.7, 3, Math.sin(i * 1.3) * 1.7], turn: [0, i * -74, 62 + (i % 3) * 9] });
    return m;
  },
  flower: (g) => {
    const m = new Model(g).part(1, 0.2, 4);
    around(5, 2.4, (x, z, turn) => m.ball([1.9, 0.8, 1.4], 0xffffff, { at: [x, 3.4, z], turn: [0, turn, 14] }));
    return m.ball(1.3, 0xf6c445, { at: [0, 4.2, 0] });
  },
} satisfies Record<string, (grain: number) => Model>;
export type LandmarkName = keyof typeof LANDMARKS;
