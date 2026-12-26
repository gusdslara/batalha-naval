import type { CrateKind } from '../../config/gameplay';
import { Model } from '../../../clay/shape';

const IRON = 0x3b3e49;
const WOOD = 0x9a6236;
const GOLD = 0xf2b632;
const CREAM = 0xfaf0d8;
const STONE = [0x9d9a9a, 0xb2aea9, 0x888790] as const;

/** Radius of the coils `ring` and `reticle`. */
export const RING_RADIUS = 30;
export const PLAYER_RING_RADIUS = 58;

/** Radius the volcano's cone is modelled for, and the size of the island under it. */
export const VOLCANO_ISLAND = 270;
/** Height of the gun over the yard of a fort. */
export const FORT_TOP = 62;

/** Round tower built stone by stone; a ruin has lost its upper rows. */
function tower(g: number, rows: number, broken: boolean): Model {
  const m = new Model(g);
  for (let row = 0; row < rows; row++) {
    const r = 27 - row * 0.9;
    const stones = 10;
    m.part(2.4, 1.3, 11);
    for (let i = 0; i < stones; i++) {
      if (broken && row === rows - 1 && i % 5 < 3) continue;
      const a = ((i + (row % 2) / 2) / stones) * Math.PI * 2;
      m.box([5.4, 5.7, 8.6], 2.8, STONE[(i + row) % 3]!, { at: [Math.cos(a) * r, 6 + row * 10.4, Math.sin(a) * r], turn: [0, (-a * 180) / Math.PI, 0], k: 0.8 });
    }
  }
  return m;
}

/** A box of planks with a symbol pressed out of its lid: what is inside must be read from above. */
function crate(g: number, paint: number, symbol: (m: Model) => void): Model {
  const m = new Model(g);
  m.part(2, 0.9, 11).box([14, 10, 14], 3.4, WOOD, { at: [0, 6, 0] });
  m.part(1.6, 0.6, 9);
  for (const s of [-1, 1]) m.box([14.6, 2, 2.6], 1.6, 0xb97c47, { at: [0, 16, s * 11.6] }).box([2.6, 2, 14.6], 1.6, 0xb97c47, { at: [s * 11.6, 16, 0], k: 0.6 });
  m.part(1.6, 0.5, 9).slab([9.6, 1.8, 9.6], 3.4, 1.6, paint, { at: [0, 15.8, 0] });
  m.part(1.3, 0.3, 7);
  symbol(m);
  return m;
}

const horseshoe = (m: Model, y: number, s: number) => {
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.02 + i / 6.2);
    m.ball([2.7 * s, 2.3 * s, 2.7 * s], 0xd93a2e, { at: [Math.cos(a) * 5.6 * s, y, 1 - Math.sin(a) * 5.6 * s], k: 1.6 * s });
  }
  for (const side of [-1, 1]) m.box([2.5 * s, 2.2 * s, 2.6 * s], 0.9 * s, 0xf4f1ea, { at: [side * 5.6 * s, y, 4 * s], k: 0.3 });
};

/** Balls that make the mountain: radius, height of the middle, half height. */
const CONE = [[98, 4, 34], [70, 26, 38], [49, 50, 38], [38, 72, 34]] as const;
/** Height of its slope this far from the middle. */
const coneAt = (far: number) => Math.min(94, Math.max(...CONE.map(([r, y, half]) => y + half * Math.sqrt(Math.max(0, 1 - (far / r) ** 2)))));

/** Cone in lumps, darker towards the foot. `heat` opens the crater and lets lava run. */
function volcano(g: number, heat: 0 | 1 | 2): Model {
  const m = new Model(g);
  const lean = heat === 1 ? 2.5 : 0;
  m.part(4, 4.4, 26);
  CONE.forEach(([r, y, half], i) => m.ball([r, half, r], [0x5a5059, 0x65585f, 0x716166, 0x7d6a6c][i]!, { at: [lean * i * 0.6, y, 0], k: 16 }));
  m.carve(() => m.box([60, 30, 60], 6, 0x4a3a3e, { at: [0, 124, 0], k: 3 }).ball([23, 20, 23], 0x3a2c30, { at: [lean * 2, 96, 0], k: 5 }));
  m.part(2.4, 2, 12);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698;
    m.ball([9.5, 6.5, 8], i % 2 ? 0x8c7776 : 0x75656a, { at: [lean * 2 + Math.cos(a) * 28, 92, Math.sin(a) * 28], turn: [0, i * 40, 0], k: 3 });
  }
  const lava = heat === 0 ? 0xb8402a : 0xff8a2a;
  m.part(2.2, 1.8, 10).ball([22, heat === 2 ? 15 : 8, 22], lava, { at: [lean * 2, heat === 0 ? 78 : 84, 0] });
  if (heat > 0) m.ball([11, 7, 10], 0xffd24a, { at: [lean * 2 + 3, heat === 2 ? 96 : 89, 2], k: 2 });
  for (const [turn, length] of [[25, 3], [150, 4], [268, 3]] as const) {
    const a = (turn * Math.PI) / 180;
    m.part(2.1, 1.6, 9);
    for (let i = 0; i < length + heat * 2; i++) {
      const far = 25 + i * 8.5;
      m.ball([8.4 - i * 0.45, 5.4, 7 - i * 0.3], i % 2 ? lava : heat ? 0xf26a26 : 0x9c3626, { at: [Math.cos(a) * far, coneAt(far) + 1, Math.sin(a) * far], turn: [0, -turn, -40], k: 4 });
    }
  }
  return m;
}

export const SMALL = {
  /** Foam, smoke, crumbs and shots: tinted per piece. */
  ball: (g) => new Model(g).part(0.24, 0.16, 0.9).ball(1, 0xffffff),
  shot: (g) => new Model(g).part(1.1, 0.35, 5).ball(7.4, 0xffffff),
  /** Replacement shapes of an explosion, one per take. */
  blast0: (g) => {
    const m = new Model(g);
    m.part(1.8, 1.5, 9).star(7, 24, 13, 6, 4, 0xffb52e, { at: [0, 6, 0] });
    return m.part(1.6, 1.4, 8).ball([13, 11, 13], 0xfff3c4, { at: [0, 10, 0] });
  },
  blast1: (g) => {
    const m = new Model(g);
    m.part(2.1, 1.8, 10).star(9, 42, 19, 6, 4, 0xf2622a, { at: [0, 5, 0] });
    m.part(1.9, 1.5, 9).star(8, 29, 14, 6, 4, 0xffa928, { at: [0, 12, 0], turn: [4, 17, 0] });
    return m.part(1.6, 1.3, 8).ball([12, 10, 12], 0xffefae, { at: [0, 17, 0] });
  },
  blast2: (g) => {
    const m = new Model(g);
    m.part(2.4, 2.2, 11).star(11, 54, 27, 6, 4, 0xd63a26, { at: [0, 4, 0], turn: [0, 9, 0] });
    m.part(2.1, 1.8, 10).star(9, 40, 20, 6, 4, 0xf47a27, { at: [0, 11, 0], turn: [-4, 0, 3] });
    m.part(1.9, 1.5, 9).star(7, 26, 13, 6, 4, 0xffd04f, { at: [0, 18, 0], turn: [0, 20, 0] });
    return m;
  },
  blast3: (g) => {
    const m = new Model(g);
    m.part(2.4, 2.2, 10);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + (i % 2) * 0.2;
      m.ball([15, 11, 13], i % 3 ? 0x6d625f : 0x857a74, { at: [Math.cos(a) * 33, 8 + (i % 3) * 3, Math.sin(a) * 33], turn: [0, i * 40, 0], k: 5 });
    }
    m.part(2, 1.6, 8);
    for (let i = 0; i < 5; i++) m.ball([8, 7, 7], i % 2 ? 0xe2532a : 0xf59331, { at: [Math.cos(i * 1.26) * 15, 7, Math.sin(i * 1.26) * 15], k: 3 });
    return m;
  },
  /** Flames lick towards the top of the screen. */
  flame0: (g) => new Model(g).part(1.4, 0.9, 7).coil(8, 7, 1, 0xf06a26, { at: [0, 8, -6], turn: [0, 90, 28] }).part(1.2, 0.6, 6).coil(5, 4.4, 0.8, 0xffd55a, { at: [0, 14, -3], turn: [0, 90, 28] }),
  flame1: (g) => new Model(g).part(1.4, 0.9, 7).coil(9, 6.4, 1, 0xf3812a, { at: [2, 8, -7], turn: [0, 70, 30] }).coil(5, 4.6, 1, 0xe2532a, { at: [-5, 7, -2], turn: [0, 112, 24], k: 2 }).part(1.2, 0.6, 6).coil(5, 3.8, 0.8, 0xffd55a, { at: [1, 14, -3], turn: [0, 78, 30] }),
  plank: (g) => new Model(g).part(1.2, 0.6, 6).box([9, 1.8, 3], 1.2, 0xa86b3a, { sag: [0, 1] }),
  ring: (g) => new Model(g).part(1.7, 1.5, 9).loop(RING_RADIUS, RING_RADIUS, RING_RADIUS, 3.6, 0xffffff),
  playerRing: (g) => {
    const m = new Model(g).part(1.4, 0.4, 7);
    for (let i = 0; i < 18; i++) m.coil(5.4, 1.7, 1.7, 0xfaf0d8, { at: [Math.cos(i * 0.349) * PLAYER_RING_RADIUS, 0, Math.sin(i * 0.349) * PLAYER_RING_RADIUS], turn: [0, 90 - i * 20, 0] });
    return m;
  },
  reticle: (g) => {
    const m = new Model(g).part(1.3, 0.5, 8).loop(RING_RADIUS, RING_RADIUS, RING_RADIUS, 2.3, 0xe03c2c);
    for (let i = 0; i < 4; i++) m.coil(6, 2.4, 1.6, 0xe03c2c, { at: [Math.cos(i * 1.571) * 26, 0, Math.sin(i * 1.571) * 26], turn: [0, 180 - i * 90, 0], k: 1.5 });
    return m;
  },
  buoy: (g) => new Model(g).part(1.5, 0.6, 9).ball([10, 9, 10], 0xd23a2c, { at: [0, 5, 0] }).part(1.3, 0.3, 7).loop(8.5, 8.5, 8.5, 2.4, 0xfaf0d8, { at: [0, 7, 0] }),
  /** Link of the rope at the arena limit, 24 units long. */
  rope: (g) => new Model(g).part(1.4, 0.5, 8).coil(10.5, 3.2, 3.2, 0xe9d3a0, { at: [0, 3, 0], turn: [0, 9, 0] }),
  barPlayer: (g) => new Model(g).part(1.4, 0.5, 11).slab([35, 2.4, 7.4], 7.2, 2, 0x3a2a2a),
  barEnemy: (g) => new Model(g).part(1.4, 0.5, 11).slab([27, 2.4, 7.4], 7.2, 2, 0x3a2a2a),
  /** Fillings, 60 and 44 units long at full health. */
  fillPlayer: (g) => new Model(g).part(1.1, 0.4, 9).slab([30, 2.6, 4.5], 4.4, 2.2, 0xffffff),
  fillEnemy: (g) => new Model(g).part(1.1, 0.4, 9).slab([22, 2.6, 4.5], 4.4, 2.2, 0xffffff),
  /** Wider bars for the galleon and the forts, 92 units long at full health. */
  barBig: (g) => new Model(g).part(1.5, 0.6, 12).slab([52, 2.6, 8.8], 8.4, 2.2, 0x3a2a2a),
  fillBig: (g) => new Model(g).part(1.2, 0.5, 10).slab([46, 2.8, 5.8], 5.6, 2.4, 0xffffff),

  /* ---- afloat */
  barrel: (g) => {
    const m = new Model(g);
    m.part(1.9, 0.9, 10).ball([14.6, 17, 14.6], 0xb4632f, { at: [0, 7, 0] });
    m.carve(() => m.box([20, 8, 20], 2, 0x8d4a24, { at: [0, 25, 0], k: 1.5 }));
    m.part(1.5, 0.4, 8).loop(12.6, 12.6, 12.6, 1.9, IRON, { at: [0, 15.4, 0] }).loop(13.6, 13.6, 13.6, 1.8, IRON, { at: [0, 5, 0] });
    m.part(1.5, 0.5, 8).slab([10, 1.8, 10], 9.8, 1.6, 0xd98a4a, { at: [0, 17.4, 0] });
    // A skull on the lid.
    m.part(1.1, 0.2, 5).ball([5.4, 2.4, 6], CREAM, { at: [1.6, 20, 0] }).box([2.6, 1.8, 3.4], 1.1, CREAM, { at: [-4.4, 20, 0], k: 1 });
    m.carve(() => m.ball([1.8, 3.6, 1.8], 0x2a2326, { at: [0.8, 22, 2.5], k: 0.3 }).ball([1.8, 3.6, 1.8], 0x2a2326, { at: [0.8, 22, -2.5], k: 0.3 }));
    return m;
  },
  chest: (g) => {
    const m = new Model(g);
    m.part(2, 1, 11).box([19, 9, 13], 3.6, 0x8a4f2a, { at: [0, 7, 0] });
    m.part(1.7, 1.2, 7);
    for (let i = 0; i < 11; i++) m.ball([4.4, 3, 4.4], i % 3 ? GOLD : 0xffd766, { at: [-13 + (i % 5) * 6.4, 16 + (i % 2) * 2, -5 + Math.floor(i / 5) * 6], k: 0.5 });
    m.part(1.3, 0.3, 6).ball(3.2, 0xd8463a, { at: [8, 20, 1] }).ball(2.8, 0x49a4d8, { at: [-6, 20, 3] });
    m.group([0, 21, -12], [-52, 0, 0], () => m.part(1.9, 0.9, 11).box([19.4, 3.6, 10], 3, 0xa0602f, { at: [0, 0, -3], sag: [3, 0] }));
    m.part(1.6, 0.4, 8);
    for (const x of [-12, 12]) m.box([2.3, 9.8, 13.8], 1.6, GOLD, { at: [x, 7, 0] });
    m.part(1.4, 0.3, 7).box([4, 4.4, 1.8], 1.4, GOLD, { at: [0, 9, 13.6] });
    return m;
  },
  coin: (g) => {
    const m = new Model(g).part(1.3, 0.5, 7).slab([8, 1.9, 8], 7.8, 1.6, GOLD);
    m.part(1.2, 0.3, 6).loop(6, 6, 6, 1.2, 0xffd766, { at: [0, 1.7, 0] }).star(5, 4, 1.9, 1.3, 0.7, 0xffe08a, { at: [0, 2, 0] });
    return m;
  },
  crateRepair: (g) => crate(g, 0x5fae45, (m) => m.box([7, 1.8, 1.7], 1, 0xf5e6c4, { at: [-1, 18.4, 0], turn: [0, 40, 0] }).box([2.9, 2.4, 5.4], 1.2, 0x5b606e, { at: [3.6, 18.8, -3], turn: [0, 40, 0] })),
  crateRapid: (g) => crate(g, 0xe28a2a, (m) => m.coil(6, 4, 1.2, CREAM, { at: [1, 18.6, 0], turn: [0, -30, 0] }).ball([3.9, 2.4, 3.9], 0x33343d, { at: [-4.4, 18.6, 3], k: 0.6 })),
  crateShield: (g) => crate(g, 0x3d78c8, (m) => {
    m.slab([5.8, 1.8, 5.8], 2, 1.4, 0xc9ced8, { at: [0, 18.4, 0], turn: [0, 45, 0] });
    for (let i = 0; i < 4; i++) m.ball(1.2, 0x5b606e, { at: [Math.cos(i * 1.571) * 5, 20.2, Math.sin(i * 1.571) * 5] });
  }),
  crateMagnet: (g) => crate(g, 0xf0dba6, (m) => horseshoe(m, 18.6, 1)),
  bomb: (g) => new Model(g).part(1.4, 0.4, 7).ball(8.4, 0x2b2b34, { at: [0, 0, 0] }).part(1.2, 0.3, 5).coil(3, 2.6, 2.2, 0xd9a441, { at: [2, 9, 0], turn: [0, 0, 70] }),
  lava: (g) => {
    const m = new Model(g).part(1.8, 1.4, 8).ball(11.5, 0xff7a26);
    m.part(1.6, 1.4, 7);
    for (let i = 0; i < 6; i++) m.ball([5.4, 3.6, 5], 0x4a3436, { at: [Math.cos(i * 1.05) * 8.6, 4 + (i % 2) * 4, Math.sin(i * 1.05) * 8.6], k: 1.5 });
    return m;
  },
  /** Where a bomb comes down: a ring of red pebbles that stays, while a coil closes inside it. */
  mark: (g) => {
    const m = new Model(g).part(1.3, 0.6, 6);
    for (let i = 0; i < 14; i++) m.ball([3.1, 2, 2.3], i % 2 ? 0xe8402c : 0xffd9c4, { at: [Math.cos(i * 0.4488) * RING_RADIUS, 0, Math.sin(i * 0.4488) * RING_RADIUS], turn: [0, 90 - i * 25.7, 0] });
    return m;
  },

  /* ---- forts, ports and the volcano */
  fortTower: (g) => {
    const m = tower(g, 4, false);
    m.part(2, 1, 11).slab([24, 3, 24], 23, 2.6, 0xc4ab86, { at: [0, 45, 0] });
    m.part(2, 1, 9);
    for (let i = 0; i < 8; i++) m.box([4.6, 5.6, 6], 2.4, STONE[i % 3]!, { at: [Math.cos(i * 0.785) * 26, 51, Math.sin(i * 0.785) * 26], turn: [0, -i * 45, 0] });
    return m;
  },
  fortCracked: (g) => {
    const m = tower(g, 4, true);
    return m.part(2, 1.6, 10).slab([22, 3, 22], 20, 2.6, 0xa48f70, { at: [2, 40, 0], turn: [6, 0, -8] }).box([7, 6, 6], 2.8, STONE[1], { at: [31, 6, 18], turn: [20, 30, 0] });
  },
  fortRuin: (g) => {
    const m = tower(g, 2, true);
    m.part(2.1, 1.4, 10);
    for (let i = 0; i < 7; i++) m.box([6.4, 5, 5.6], 2.6, STONE[i % 3]!, { at: [Math.cos(i * 1.9) * (12 + i * 4), 5, Math.sin(i * 1.9) * (12 + i * 4)], turn: [i * 23, i * 51, i * 12] });
    m.part(1.7, 0.6, 9).coil(17, 7.4, 5.8, 0x484c57, { at: [6, 17, -4], turn: [0, 36, -24] });
    m.stain(() => m.ball([44, 40, 44], 0x2a2326, { at: [0, 10, 0], k: 0.45 }));
    return m;
  },
  fortGun: (g) => {
    const m = new Model(g).part(1.9, 0.8, 9).box([10, 5, 9], 3, 0x8a5730, { at: [-3, 0, 0] });
    m.part(1.8, 0.6, 9).coil(19, 8.4, 6.6, 0x4a4e5a, { at: [12, 6, 0], turn: [0, 0, 3] }).loop(0.1, 0.1, 0.1, 8, 0x5c6170, { at: [30, 7, 0], k: 2 });
    m.carve(() => m.coil(5, 4, 4, 0x17171c, { at: [37, 7, 0], k: 1 }));
    m.part(1.5, 0.3, 8).loop(0.1, 8, 0.1, 2, 0xd8a13c, { at: [3, 6, 0], turn: [90, 0, 0] });
    return m;
  },
  volcano0: (g) => volcano(g, 0),
  volcano1: (g) => volcano(g, 1),
  volcano2: (g) => volcano(g, 2),
  /** Jetty of a port, from the beach out to sea along x. */
  pier: (g) => {
    const m = new Model(g).part(1.9, 0.8, 9);
    for (let i = 0; i < 9; i++) m.box([3.6, 1.9, 13 + (i % 3)], 1.5, i % 2 ? 0xb98049 : 0xa56f3d, { at: [i * 7.6, 10, (i % 2) * 1.2], turn: [0, (i % 3) * 2 - 2, 0] });
    m.part(1.7, 0.6, 8);
    for (const x of [12, 36, 60]) for (const s of [-1, 1]) m.coil(9, 3.4, 3, 0x70472a, { at: [x, 7, s * 14], turn: [0, 0, 90] });
    m.part(1.4, 0.4, 7).loop(4, 4, 4, 1.9, 0xe2c78f, { at: [59, 13, 5] }).box([5, 5, 5], 1.6, 0x8d5a31, { at: [27, 16, -6], turn: [0, 14, 0] });
    return m;
  },
  flag0: (g) => new Model(g).part(1.5, 0.4, 8).coil(16, 1.9, 1.6, 0x7c4d2b, { at: [0, 16, 0], turn: [0, 0, 90] }).part(1.6, 0.7, 10).box([11, 1.6, 7.4], 1.4, 0xffffff, { at: [12, 30, 0], turn: [18, 6, 0], sag: [1, 3] }),
  flag1: (g) => new Model(g).part(1.5, 0.4, 8).coil(16, 1.9, 1.6, 0x7c4d2b, { at: [0, 16, 0], turn: [0, 0, 90] }).part(1.6, 0.7, 10).box([10.4, 1.6, 7.4], 1.4, 0xffffff, { at: [11.4, 29, 1], turn: [26, -12, 0], sag: [3, 1] }),
  bush: (g) => {
    const m = new Model(g).part(2.2, 1.8, 9);
    for (const [i, a] of [0, 1.4, 2.7, 4.1, 5.3].entries()) m.ball([8, 7, 7.4], i % 2 ? 0x4e8f3f : 0x5fa348, { at: [Math.cos(a) * 7, 5 + (i % 2) * 3, Math.sin(a) * 7], k: 3 });
    m.part(1.3, 0.3, 5);
    for (let i = 0; i < 4; i++) m.ball(1.9, 0xe9543f, { at: [Math.cos(i * 1.7) * 6, 13, Math.sin(i * 1.7) * 6] });
    return m;
  },

  /* ---- fitted to a ship */
  gun: (g) => new Model(g).part(1.5, 0.4, 8).coil(8, 4.2, 3.4, IRON),
  prow: (g) => new Model(g).part(1.7, 0.6, 9).coil(15, 9, 1.6, 0xb9bfcb, { at: [12, 0, 0] }).loop(0.1, 9, 0.1, 2.2, GOLD, { at: [-2, 0, 0], turn: [90, 0, 0] }),
  band: (g) => new Model(g).part(1.5, 0.5, 9).box([2.4, 2.6, 25], 1.6, 0x8d93a2).ball([2, 2, 2], 0xd8dce4, { at: [0, 2.4, 14] }).ball([2, 2, 2], 0xd8dce4, { at: [0, 2.4, -14] }),
  plate: (g) => {
    const m = new Model(g).part(1.7, 0.8, 10).slab([13, 2.4, 8.4], 3, 2, 0xb6bdca);
    for (const x of [-9, 9]) for (const z of [-5, 5]) m.ball(1.7, 0x6b7180, { at: [x, 2.4, z], k: 0.3 });
    return m;
  },
  horseshoe: (g) => {
    const m = new Model(g).part(1.3, 0.3, 7);
    horseshoe(m, 0, 1.2);
    return m;
  },
  /** One of the crew with a hammer. */
  sailor: (g) => {
    const m = new Model(g).part(1.4, 0.5, 6).ball([4.4, 5, 4.4], 0x2f78c4, { at: [0, 4, 0] }).ball(3.6, 0xe9b48a, { at: [0, 10.6, 0], k: 0.4 });
    m.part(1.2, 0.3, 6).ball([4, 2, 4], 0xd23f30, { at: [0, 13, 0] }).coil(4, 1.2, 1.2, WOOD, { at: [5, 9, 3], turn: [0, -30, 40] }).box([1.8, 1.8, 3], 0.8, IRON, { at: [8.4, 12, 4.8] });
    return m;
  },
  /** Gold rag on the mast of an elite. */
  pennant: (g) => new Model(g).part(1.5, 0.5, 9).box([15, 1.5, 4.4], 1.3, 0xffc93a, { at: [-15, 0, 0], sag: [2, 1] }).part(1.4, 0.3, 6).ball(3.8, 0xffe08a),
  star: (g) => new Model(g).part(1.2, 0.3, 6).star(5, 8, 3.6, 2, 1.2, 0xffd84f),

  /* ---- signs at the edge of the picture */
  arrow: (g) => new Model(g).part(1.5, 0.6, 9).star(3, 17, 8.6, 2.8, 2.2, 0xffffff),
  sign: (g) => new Model(g).part(1.7, 0.7, 11).slab([18, 2.6, 18], 17, 2.2, 0xffffff),
  anchor: (g) => {
    const m = new Model(g).part(1.3, 0.3, 7).coil(9, 2, 2, CREAM, { turn: [0, 90, 0] }).coil(5, 1.9, 1.9, CREAM, { at: [0, 0, -5], k: 0.8 }).loop(2.6, 2.6, 2.6, 1.4, CREAM, { at: [0, 0, -11], k: 0.6 });
    for (let i = 0; i < 7; i++) m.ball([2.2, 2, 2.2], CREAM, { at: [Math.cos((i / 6) * Math.PI) * 9, 0, 2 + Math.sin((i / 6) * Math.PI) * 7], k: 1.5 });
    return m;
  },
  skull: (g) => {
    const m = new Model(g).part(1.4, 0.3, 7).ball([9.4, 3.4, 8.4], CREAM, { at: [0, 0, -2] }).box([5.4, 2.4, 4], 1.6, CREAM, { at: [0, 0, 7], k: 2 });
    m.carve(() => m.ball([2.7, 5, 3], 0x2a2326, { at: [3.8, 2, -0.6], k: 0.5 }).ball([2.7, 5, 3], 0x2a2326, { at: [-3.8, 2, -0.6], k: 0.5 }));
    return m;
  },
  flame: (g) => new Model(g).part(1.4, 0.6, 7).coil(8, 6.4, 1, 0xf28a26, { at: [0, 0, 0], turn: [0, 90, 0] }).part(1.2, 0.4, 6).coil(5, 3.8, 0.8, 0xffd55a, { at: [0, 3, 2], turn: [0, 90, 0] }),

  /* ---- who else lives here */
  gull0: (g) => gull(g, 16),
  gull1: (g) => gull(g, -14),
  fish: (g) => new Model(g).part(1.2, 0.3, 6).ball([6, 2, 2.6], 0xf39a3c).star(3, 3.8, 1.9, 1, 0.7, 0xe2702a, { at: [-7, 0, 0], k: 1 }),
  fin: (g) => new Model(g).part(1.5, 0.6, 8).coil(9, 7, 0.8, 0x66717f, { at: [-2, 6, 0], turn: [0, 0, 118] }).part(1.4, 0.5, 7).ball([17, 3, 6], 0x57626f, { at: [0, 0, 0] }),
  bottle: (g) => new Model(g).part(1.4, 0.4, 8).coil(7, 5, 4.6, 0x57a06a).coil(4, 2.6, 2, 0x57a06a, { at: [9, 0, 0], k: 2 }).part(1.2, 0.3, 6).ball(2.2, 0xc58f55, { at: [13.4, 0, 0] }).coil(4, 2.6, 2.6, CREAM, { at: [-1, 3.4, 0] }),
  whale: (g) => {
    const m = new Model(g).part(3, 2.2, 18).ball([64, 20, 27], 0x3f6e98, { at: [0, -4, 0] }).ball([30, 13, 17], 0x3f6e98, { at: [-54, -5, 0], k: 14 });
    m.part(2, 1.2, 10).ball([5, 3, 4], 0x284a69, { at: [30, 15, 0] }).ball([4.4, 4.4, 4.4], CREAM, { at: [44, 5, 20] }).ball([4.4, 4.4, 4.4], CREAM, { at: [44, 5, -20] });
    m.part(1.2, 0, 5).ball(2.2, 0x1c1a22, { at: [46, 8, 22] }).ball(2.2, 0x1c1a22, { at: [46, 8, -22] });
    for (const s of [-1, 1]) m.part(2.2, 1.2, 12).ball([18, 3.4, 9], 0x35608a, { at: [2, 0, s * 33], turn: [s * 12, s * 32, 0] });
    return m;
  },
  fluke: (g) => {
    const m = new Model(g).part(2.4, 1.4, 12).coil(15, 9, 5, 0x3f6e98, { at: [0, 8, 0], turn: [0, 0, 100] });
    for (const s of [-1, 1]) m.ball([9, 4, 18], 0x35608a, { at: [-4, 24, s * 15], turn: [s * 16, s * 28, 14], k: 5 });
    return m;
  },
} satisfies Record<string, (grain: number) => Model>;
export type SmallName = keyof typeof SMALL;

function gull(g: number, lift: number): Model {
  const m = new Model(g).part(1.4, 0.5, 7).ball([9, 3.8, 4], 0xfbf7ee).ball(3.4, 0xfbf7ee, { at: [9, 2, 0], k: 1 }).coil(2.6, 1.5, 0.6, 0xf0982c, { at: [13.6, 1.6, 0] });
  for (const s of [-1, 1]) m.part(1.4, 0.5, 9).box([4, 1.3, 9], 1.1, 0xf3eee2, { at: [0, 1.5, s * 10], turn: [-s * lift, s * 14, 0] }).ball([3, 1.2, 3.4], 0x4a4c57, { at: [-4, 1.5 + lift * 0.17, s * 19], k: 1 });
  return m;
}

/** Model of the crate for each power. */
export const CRATE: Record<CrateKind, SmallName> = { repair: 'crateRepair', rapid: 'crateRapid', shield: 'crateShield', magnet: 'crateMagnet' };
