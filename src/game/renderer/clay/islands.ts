import type { IslandConfig } from '../../config/gameplay';
import { Model, type Vec3 } from '../../../clay/shape';

const SANDS = [0xe8bd7c, 0xe3b06a, 0xedc98f];
const GREENS = [[0x7fa647, 0x91b650], [0x6d9c4c, 0x86b04a], [0x8fa83f, 0xa9bd52]] as const;
const ROCK = 0x8f8f98;
const PALE_ROCK = 0xa9a8b0;
const DARK_ROCK = 0x57505a;
const WOOD = 0x9c5f34;
const SHALLOWS = 0x63c3d3;
const FOAM = 0xf6f1e4;

/** Small repeatable hash in [0, 1): the same island always gets the same shape and the same story. */
const chance = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Number that stands for an island wherever it is modelled. */
const own = (island: IslandConfig, index: number) => index * 3.1 + island.width * 0.73 + island.height * 0.19;

/** Distance from the middle to the collider in this direction. */
export function shoreAt(island: IslandConfig, angle: number): number {
  const r = island.cornerRadius;
  const [bx, bz] = [island.width / 2 - r, island.height / 2 - r];
  const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  let [lo, hi] = [0, Math.hypot(island.width, island.height) / 2];
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const [qx, qz] = [mid * c - bx, mid * s - bz];
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
    if (outside < 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

interface Lobe { x: number; z: number; r: number }

/**
 * Coves and capes: lumps of clay pressed against each other along the shore. All of them stay inside the
 * collider, so a hull that slides along the island keeps to the shallows.
 */
export function shoreLobes(island: IslandConfig, index: number): Lobe[] {
  const seed = own(island, index);
  const short = Math.min(island.width, island.height) / 2;
  const count = Math.max(7, Math.round((island.width + island.height) / 38));
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + (chance(seed, i) - 0.5) * 0.7) / count) * Math.PI * 2;
    const reach = shoreAt(island, angle) * (0.83 + chance(seed, i + 40) * 0.15);
    const r = Math.min(reach * 0.8, short * (0.34 + chance(seed, i + 80) * 0.24));
    return { x: Math.cos(angle) * (reach - r), z: Math.sin(angle) * (reach - r), r };
  });
}

/** One sheet of the island: the body and its lobes, `grow` wider than the beach. */
function sheet(m: Model, island: IslandConfig, lobes: readonly Lobe[], grow: number, y: number, thick: number, color: number, share = 1, soft = 12) {
  const [x, z] = [(island.width / 2) * 0.74 * share, (island.height / 2) * 0.74 * share];
  m.slab([x + grow, thick, z + grow], Math.min(island.cornerRadius * 0.9 * share + grow, Math.min(x, z) + grow), Math.min(thick * 0.9, 7), color, { at: [0, y, 0] });
  for (const l of lobes) m.slab([l.r * share + grow, thick, l.r * share + grow], l.r * share + grow, Math.min(thick * 0.9, 7), color, { at: [l.x * share, y, l.z * share], k: soft });
  return m;
}

type Story = (m: Model, at: { x: number; z: number; top: number; turn: number; seed: number }) => void;

const hut: Story = (m, { x, z, top, turn }) => {
  m.group([x, top + 8, z], [0, turn, 0], () => {
    m.part(1.8, 0.7, 10).box([14, 9, 13], 2.5, WOOD).box([1.6, 5.4, 3.6], 1, 0x4a2c1d, { at: [0, -2, 13] });
    // Three rows of thatch on each side, one over the other.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.part(1.6, 0.8, 8).box([5.2, 1.7, 19], 1.5, i % 2 ? 0xc98d34 : 0xe0ac48, { at: [s * (15.5 - i * 5.4), 9 + i * 3.4, 0], turn: [0, 0, s * -30] });
    m.part(1.6, 0.6, 8).coil(20, 2.4, 2.4, WOOD, { at: [0, 19.5, 0], turn: [0, 90, 0] });
  });
};
/** A pond, pressed with the thumb, with a ring of pebbles. */
const pond: Story = (m, { x, z, top }) => {
  m.part(2.2, 1, 14).ball([21, 3.6, 14], 0x58b7cf, { at: [x, top + 1, z] });
  m.part(1.8, 1.2, 8).loop(22, 15, 14, 3, 0xc9c3b4, { at: [x, top, z] });
};
const camp: Story = (m, { x, z, top, turn }) => {
  m.group([x, top, z], [0, turn, 0], () => {
    m.part(1.5, 0.6, 7);
    for (let i = 0; i < 7; i++) m.ball([3, 2.4, 2.6], i % 2 ? ROCK : PALE_ROCK, { at: [Math.cos(i * 0.9) * 9, 1, Math.sin(i * 0.9) * 9] });
    for (const t of [20, 80, 140]) m.coil(7, 1.8, 1.8, 0x5b3522, { at: [0, 2.4, 0], turn: [0, t, 0], k: 0.6 });
    m.part(1.3, 0.8, 6).coil(4.4, 4, 0.6, 0xf28a26, { at: [0, 7, 0], turn: [0, 0, 90] });
    // A tent of sailcloth.
    m.group([25, 0, 2], [0, 30, 0], () => {
      for (const s of [-1, 1]) m.part(1.7, 0.7, 11).box([13, 1.6, 9.5], 1.4, 0xefe0bd, { at: [0, 8, s * 5.6], turn: [s * 50, 0, 0], sag: [0, 1] });
      m.part(1.4, 0.3, 7).coil(14.5, 1.5, 1.5, WOOD, { at: [0, 15.2, 0] });
    });
  });
};
/** Ribs of a ship that did not make it. */
const wreck: Story = (m, { x, z, top, turn }) => {
  m.group([x, top - 2, z], [8, turn, 5], () => {
    m.part(1.8, 0.8, 10).coil(29, 3.2, 2.2, 0x5d3c28);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if ((i * 3 + s) % 7 !== 1) m.part(1.6, 0.6, 8).coil(9 - Math.abs(i - 2) * 1.2, 2.5, 1.6, 0x7a5236, { at: [(i - 2) * 11, 5, s * 8.5], turn: [s * 18, s * -90, 52] });
    m.part(1.6, 0.6, 8).box([9, 1.4, 3], 1.1, 0x8c623f, { at: [20, 1, 17], turn: [0, 35, 0] });
  });
};
/** X marks the spot, with the footprints that lead there. */
const treasure: Story = (m, { x, z, top, turn }) => {
  m.group([x, top, z], [0, turn, 0], () => {
    m.part(1.5, 0.5, 7).coil(11, 2.8, 2.8, 0xc9382d, { turn: [0, 45, 0] }).coil(11, 2.8, 2.8, 0xc9382d, { turn: [0, -45, 0], k: 1 });
    m.part(1.5, 0.3, 6);
    for (let i = 0; i < 4; i++) m.coil(2.6, 1.7, 1.7, 0x9c6a3c, { at: [-19 - i * 9, -0.6, (i % 2 ? 3 : -3) + i * 2], turn: [0, -14, 0] });
  });
};
const starfish: Story = (m, { x, z, top, turn }) => {
  m.part(1.3, 0.5, 6).star(5, 11, 4.6, 2.4, 1.8, 0xe8744a, { at: [x, top, z], turn: [0, turn, 0] });
  m.part(1.3, 0.4, 6).ball([5, 3.4, 4.4], 0xf4d9d0, { at: [x - 21, top - 1, z + 9] }).ball([3.4, 2.6, 3], 0xf0b8a4, { at: [x + 17, top - 1, z + 13] });
};
/** Three stones somebody stood on end, with moss. */
const stones: Story = (m, { x, z, top, turn }) => {
  m.group([x, top, z], [0, turn, 0], () => {
    for (const [i, a] of [0, 2.1, 4.2].entries()) m.part(1.9, 1.2, 9).box([5, 12 - i * 2, 6.4], 3.4, i % 2 ? PALE_ROCK : ROCK, { at: [Math.cos(a) * 13, 8, Math.sin(a) * 13], turn: [i * 5 - 5, a * 57, i * 6 - 6] }).ball([4.6, 2.4, 5], 0x7fa647, { at: [Math.cos(a) * 13, 19 - i * 2, Math.sin(a) * 13], k: 2 });
  });
};

const INLAND: readonly Story[] = [hut, pond, camp, stones];
const ASHORE: readonly Story[] = [starfish, treasure, wreck];

export interface Plant { palm: boolean; x: number; z: number; size: number; turn: number }

/** Palms and bushes of an island, relative to its middle before it is turned. */
export function plantsOf(island: IslandConfig, index: number): Plant[] {
  if (island.look === 'rock') return [];
  const seed = own(island, index);
  const { width: w, height: h } = island;
  const plants: Plant[] = [];
  // Leaves must not hide what people built, or what the tide brought.
  const clear = island.kind === 'port' ? [[0.23, -0.21], [-0.21, 0.17], [-0.06, -0.05]] : island.look === 'sand' ? [[0.13, 0.1]] : [[0, 0]];
  const put = (palm: boolean, angle: number, far: number, size: number) => {
    const [x, z] = [Math.cos(angle) * w * far, Math.sin(angle) * h * far];
    if (plants.length && clear.some(([cx, cz]) => Math.hypot(x - cx! * w, z - cz! * h) < (palm ? 46 : 24) * size)) return;
    plants.push({ palm, x, z, size, turn: seed + angle * 3 });
  };
  const area = (w * h) / 10000;
  if (island.kind === 'fort') return [];
  if (island.look === 'sand') {
    const count = 1 + Math.round(area / 3.2);
    for (let i = 0; i < count; i++) put(true, 3.7 + i * 1.7 + chance(seed, i), 0.22 + chance(seed, i + 9) * 0.07, 0.62 + chance(seed, i + 5) * 0.24);
    return plants;
  }
  const count = 2 + Math.round(area / 2.6);
  for (let i = 0; i < count; i++) {
    const angle = seed + (i / count) * Math.PI * 2 + (chance(seed, i) - 0.5) * 0.7;
    put(chance(seed, i + 30) < 0.68 || i === 0, angle, 0.23 + chance(seed, i + 60) * 0.06, 0.8 + chance(seed, i + 90) * 0.4);
  }
  return plants;
}

/** Height of the ground where people build. */
export const GROUND = { sand: 16, grass: 25, rock: 22 } as const;

export function islandModel(island: IslandConfig, index: number, grain: number): Model {
  const { width: w, height: h, look } = island;
  const kind = island.kind ?? 'plain';
  const seed = own(island, index);
  const pick = <T>(list: readonly T[], salt: number) => list[Math.floor(chance(seed, salt) * list.length)]!;
  const [x, z] = [w / 2, h / 2];
  const m = new Model(grain);
  const lobes = shoreLobes(island, index);
  const wide = Math.max(w, h) > 200;

  // Shallow water, then the foam that a thumb pushed along the shore, then the land.
  sheet(m.part(wide ? 5.4 : 4.4, 2.6, 34), island, lobes, 21, -9, 10, SHALLOWS, 1, 4);
  sheet(m.part(wide ? 3.6 : 3, 2.8, 13), island, lobes, 7, 0, 6.6, FOAM, 1, 3);

  if (look === 'rock') {
    const stone = kind === 'volcano' ? DARK_ROCK : ROCK;
    sheet(m.part(wide ? 4 : 3, 5, 24), island, lobes, 0, 3, kind === 'volcano' ? 13 : 11, stone, 0.97, 7);
    m.part(2.8, 3.2, 14);
    const steps = kind === 'volcano' ? 9 : 5;
    for (let i = 0; i < steps; i++) {
      const a = i * (6.283 / steps) + seed;
      const far = kind === 'volcano' ? 0.8 : 0.32 + chance(seed, i) * 0.26;
      const size = (kind === 'volcano' ? 15 : Math.min(x, z) * 0.36) * (0.75 + chance(seed, i + 7) * 0.5);
      m.box([size, size * (0.9 + chance(seed, i + 3) * 0.7), size * (0.7 + chance(seed, i + 5) * 0.4)], size * 0.62, i % 2 ? stone : kind === 'volcano' ? 0x6b626b : PALE_ROCK, { at: [Math.cos(a) * x * far, 13, Math.sin(a) * z * far], turn: [i * 13 - 20, i * 47, i * 9 - 16], k: 2.5 });
    }
    if (kind === 'volcano') return m;
    // Moss on the side of the lamp, and gulls were here.
    m.stain(() => m.ball([x * 0.5, 30, z * 0.45], 0x7c9c4a, { at: [-x * 0.25, 30, -z * 0.25], k: 0.7 }));
    m.part(1.7, 0.8, 7).ball([6, 3, 5.4], 0x86a84c, { at: [x * 0.28, 22, z * 0.2] }).ball([4, 2.4, 4], 0xefe9dc, { at: [-x * 0.1, 30, z * 0.05] });
    return m;
  }

  const sand = pick(SANDS, 1);
  sheet(m.part(wide ? 4 : 3.4, 4, 32), island, lobes, 0, 3, 8.6, sand, 0.965, 13);
  m.slab([x * 0.6, 7.6, z * 0.58], Math.min(x, z) * 0.5, 7, sand, { at: [(chance(seed, 2) - 0.5) * 9, 8, (chance(seed, 3) - 0.5) * 9], k: 12 });

  const place = { x: (chance(seed, 4) - 0.5) * w * 0.12, z: (chance(seed, 5) - 0.5) * h * 0.1, turn: chance(seed, 6) * 90 - 45, seed };
  if (kind === 'fort') {
    // The yard: a floor of flat stones and what the garrison left lying around.
    m.part(2.6, 1.8, 12).slab([44, 5, 44], 30, 4, 0xa59d92, { at: [0, 15, 0] });
    m.part(2, 1.2, 9);
    for (let i = 0; i < 10; i++) m.box([8, 5, 5.4], 2.4, i % 2 ? ROCK : PALE_ROCK, { at: [Math.cos(i * 0.628) * 45, 19, Math.sin(i * 0.628) * 45], turn: [0, 90 - i * 36, 0] });
    m.part(1.6, 0.6, 8).box([6, 6, 6], 1.8, 0xb07a42, { at: [x * 0.62, 18, z * 0.3], turn: [0, 20, 0] }).box([5, 5, 5], 1.6, 0x9c683a, { at: [x * 0.55, 17, z * 0.5], turn: [0, -14, 0] });
    m.part(1.6, 0.3, 7);
    for (const [px, pz, py] of [[0, 0, 0], [8.6, 0, 0], [4.3, 7.4, 0], [4.3, 2.6, 7]] as const) m.ball(4.6, 0x33343d, { at: [-x * 0.62 + px, 17 + py, z * 0.3 + pz] });
  } else if (look === 'grass') {
    const [green, light] = pick(GREENS, 8);
    const grove = lobes.filter((_, i) => i % 2 === 0);
    sheet(m.part(wide ? 3.5 : 3, 4.2, 24), island, grove, 0, 14.5, 7.6, green, 0.68, 11);
    m.ball([x * 0.4, 10, z * 0.38], light, { at: [-w * 0.05, 17, -h * 0.05], k: 10 });
    if (kind === 'port') {
      hut(m, { ...place, x: -w * 0.06, z: -h * 0.05, top: 25 });
      // Lighthouse in rings of red and white, and a stall with a striped roof.
      m.group([w * 0.23, 20, -h * 0.21], [0, 0, 0], () => {
        for (let i = 0; i < 4; i++) m.part(1.8, 0.6, 9).coil(5.5, 10.5 - i * 1.4, 9.4 - i * 1.4, i % 2 ? 0xf5ecd6 : 0xd23f30, { at: [0, 4 + i * 9.4, 0], turn: [0, 0, 90] });
        m.part(1.6, 0.4, 8).ball(5.6, 0xffd95c, { at: [0, 42, 0] }).coil(3.4, 7, 1.4, 0xb23327, { at: [0, 49, 0], turn: [0, 0, 90] });
      });
      m.group([-w * 0.21, 27, h * 0.17], [0, 18, 0], () => {
        for (let i = 0; i < 5; i++) m.part(1.6, 0.6, 8).box([2.8, 1.6, 10], 1.3, i % 2 ? 0xf5ecd6 : 0x2f78c4, { at: [(i - 2) * 5.4, 9, 0], turn: [14, 0, 0] });
        m.part(1.6, 0.5, 8).box([12, 3, 6], 1.8, WOOD, { at: [0, 0, 3] });
        m.part(1.2, 0.4, 5).ball(2.6, 0xe86a2f, { at: [-6, 4, 7] }).ball(2.6, 0xf3c63c, { at: [0, 4, 7.6] }).ball(2.6, 0x7db544, { at: [6, 4, 7] });
      });
    } else {
      pick(INLAND, 11)(m, { ...place, top: 25 });
      if (w > 310) pick(INLAND, 12)(m, { ...place, x: place.x + w * 0.27, top: 21 });
    }
    m.part(2.2, 2.2, 11).ball([14, 12, 11], ROCK, { at: [w * 0.27, 17, h * 0.2] }).ball([8, 7.6, 8], PALE_ROCK, { at: [w * 0.27 + 13, 15, h * 0.2 + 6], k: 2 });
    m.part(1.4, 0.4, 5);
    for (let i = 0; i < 8; i++) m.ball([2.6, 2.4, 2.6], [0xf3d34a, 0xf08a74, 0xf6efe0][i % 3]!, { at: [Math.cos(i * 2.3 + seed) * x * 0.44, 22, Math.sin(i * 2.3 + seed) * z * 0.42] });
  } else {
    pick(ASHORE, 13)(m, { ...place, x: w * 0.13, z: h * 0.1, top: 16.5 });
    if (w > 250) pick(ASHORE, 14)(m, { ...place, x: -w * 0.27, z: h * 0.06, top: 15.5 });
    m.part(2, 1.8, 9).ball([10, 8, 9], ROCK, { at: [w * 0.05, 14, -h * 0.24] });
  }
  // Pebbles along the beach.
  m.part(1.5, 0.5, 6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed;
    const far = shoreAt(island, a) * 0.76;
    m.ball([3.4 - (i % 3) * 0.6, 2.8, 3], i % 2 ? 0xcfc4b2 : ROCK, { at: [Math.cos(a) * far, 11.5, Math.sin(a) * far] });
  }
  return m;
}

export function palmModel(take: number, grain: number): Model {
  const m = new Model(grain);
  m.part(2, 0.8, 9);
  for (let i = 0; i < 6; i++) m.ball([5.4 - i * 0.35, 5.6, 5.4 - i * 0.35], i % 2 ? 0x9a6238 : 0x865230, { at: [i * i * 0.35, 12 + i * 7, 0], k: 1.2 });
  const top: Vec3 = [9, 50, 0];
  m.group(top, [0, 0, 0], () => {
    for (let i = 0; i < 7; i++) {
      const droop = -12 - ((i * 5 + take * 3) % 4) * 4;
      m.group([0, i % 2, 0], [0, (i * 360) / 7 + ((i + take) % 3) * 4, 0], () => {
        m.part(1.7, 0.7, 10).ball([14, 2.7, 6.2], i % 2 ? 0x3f8f47 : 0x4da455, { at: [13, 0, 0], turn: [0, 0, droop * 0.4] });
        m.ball([13, 2.4, 4.6], i % 2 ? 0x3f8f47 : 0x4da455, { at: [28, -4, 0], turn: [0, 0, droop * 1.6], k: 4 });
        // The groove of the modelling tool.
        m.carve(() => m.coil(18, 0.9, 0.7, 0x2f7038, { at: [20, 1.9, 0], turn: [0, 0, droop * 0.7], k: 1 }));
      });
    }
    m.part(1.5, 0.3, 6);
    for (let i = 0; i < 3; i++) m.ball(3.7, 0x6b3f25, { at: [Math.cos(i * 2.1) * 4.6, 2.6, Math.sin(i * 2.1) * 4.6] });
  });
  return m;
}

