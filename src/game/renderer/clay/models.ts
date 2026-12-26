import type { IslandConfig } from '../../config/gameplay';
import type { ShipKind } from '../../simulation/types';
import { Model, type Vec3 } from '../../../clay/shape';

/** 0 whole, 1 dented, 2 battered, 3 wreck. */
export type DamageStage = 0 | 1 | 2 | 3;

interface Livery {
  hull: number;
  rim: number;
  deck: number;
  plank: number;
  sail: number;
  sign: number;
}

const LIVERY: Record<ShipKind, Livery> = {
  player: { hull: 0x9a5228, rim: 0xb96a34, deck: 0xe0aa66, plank: 0xc98c4a, sail: 0x1f62d0, sign: 0xfff4d6 },
  chaser: { hull: 0x45313f, rim: 0x5d4152, deck: 0x9a7259, plank: 0x7b5846, sail: 0x26232e, sign: 0xfaeed2 },
  shooter: { hull: 0x7a3c22, rim: 0x93502c, deck: 0xd09a60, plank: 0xb27a45, sail: 0xd52f22, sign: 0xfff4d6 },
};
const IRON = 0x3b3e49;
const MAST = 0x7c4d2b;
const CHAR = 0x2a2326;
const EMBER = 0x4a2a22;

/** Dents, bites and scorch marks: they go through hull, deck and sails alike. */
const DAMAGE: Record<DamageStage, ((m: Model) => void) | null> = {
  0: null,
  1: (m) => {
    m.carve(() => {
      m.ball([9, 8, 7], EMBER, { at: [18, 21, 25], k: 3 });
      m.ball([7, 7, 7], EMBER, { at: [-26, 20, -24], k: 3 });
      m.ball([5, 16, 4], EMBER, { at: [-14, 44, 25], k: 1.5 });
    });
    m.stain(() => m.ball([13, 13, 11], CHAR, { at: [18, 20, 24], k: 0.7 }).ball([11, 12, 10], CHAR, { at: [-26, 19, -23], k: 0.7 }));
  },
  2: (m) => {
    m.carve(() => {
      m.ball([12, 13, 11], EMBER, { at: [17, 21, 25], k: 3 });
      m.ball([10, 11, 11], EMBER, { at: [-27, 20, -25], k: 3 });
      m.ball([8, 9, 8], EMBER, { at: [40, 22, -13], k: 3 });
      m.ball([7, 20, 8], EMBER, { at: [-15, 44, 24], k: 1.5 });
      m.ball([6, 20, 6], EMBER, { at: [-2, 44, -20], k: 1.5 });
      m.ball([7, 20, 9], EMBER, { at: [24, 40, 26], k: 1.5 });
    });
    m.stain(() => {
      m.ball([21, 30, 19], CHAR, { at: [17, 26, 25], k: 0.85 });
      m.ball([19, 30, 18], CHAR, { at: [-27, 26, -24], k: 0.85 });
      m.ball([14, 16, 13], CHAR, { at: [40, 20, -13], k: 0.8 });
    });
  },
  3: (m) => {
    m.carve(() => {
      m.box([3.5, 40, 50], 2, EMBER, { at: [4, 20, 0], turn: [0, 24, 14], k: 3 });
      m.ball([14, 15, 13], EMBER, { at: [22, 21, 24], k: 3 });
      m.ball([13, 13, 13], EMBER, { at: [-30, 20, -24], k: 3 });
      m.ball([10, 24, 12], EMBER, { at: [-16, 44, 20], k: 2 });
    });
    m.stain(() => m.ball([90, 90, 60], CHAR, { at: [0, 20, 0], k: 0.62 }));
  },
};

/** A sail seen from above: a sheet of clay bent over the yard, raked so its face shows. */
function sail(m: Model, at: Vec3, half: number, beam: number, color: number, sign?: () => void) {
  m.group(at, [0, 0, 19], () => {
    m.part(1.9, 0.7, 17).box([half, 2.9, beam], 2.6, color, { sag: [5, 4] });
    // Yard rolled along the upper edge.
    m.part(1.8, 0.4, 9).coil(beam + 2, 2.1, 2.1, MAST, { at: [half * 0.94, -2.6, 0], turn: [0, 90, 0] });
    if (sign) m.group([-3.5, 3, 0], [0, 0, 0], sign);
  });
}

const SIGNS: Record<ShipKind, (m: Model, color: number) => void> = {
  player: (m, color) => m.part(1, 0.25, 6).star(5, 13, 6.2, 1.7, 1.1, color),
  shooter: (m, color) => m.part(1, 0.25, 6).box([10.5, 1.7, 3.6], 1.2, color).box([3.6, 1.7, 10.5], 1.2, color, { k: 1 }),
  chaser: (m, color) => {
    m.part(0.95, 0.25, 6).ball([9, 3, 9.8], color, { at: [2.4, 0, 0] }).box([4, 2, 5.4], 1.5, color, { at: [-7.8, 0, 0], k: 2 });
    m.carve(() => m.ball([2.9, 5, 3], CHAR, { at: [0.8, 1.5, 4.1], k: 0.6 }).ball([2.9, 5, 3], CHAR, { at: [0.8, 1.5, -4.1], k: 0.6 }));
  },
};

export function shipModel(kind: ShipKind, stage: DamageStage, grain: number): Model {
  const c = LIVERY[kind];
  const m = new Model(grain).damage(DAMAGE[stage]);
  const wreck = stage === 3;

  m.part(2.5, 1.7, 19).hull([57, 13, 24], 7, c.hull, { at: [0, 6, 0] });
  m.carve(() => m.hull([51, 9, 18.5], 3, c.hull, { at: [0, 24, 0], k: 2 }));
  m.part(2.2, 0.8, 13).hull([51, 2.6, 18.6], 2, c.deck, { at: [0, 13.5, 0] });
  m.part(1.9, 0.5, 9);
  for (const [x, w] of [[36, 11], [27, 14.5], [3, 17.5], [-24, 16.5]] as const) m.box([3.4, 1.6, w], 1.3, c.plank, { at: [x, 16, 0], turn: [0, x % 5, 0] });
  m.part(1.9, 1, 12).gunwale(58, 24, 3.3, c.rim, { at: [0, 19.5, 0] });

  // Stern castle with a lantern.
  m.part(2.1, 1.1, 14).box([9.5, 7, 15.5], 4.5, c.hull, { at: [-43, 21, 0] });
  m.part(1.8, 0.6, 10).box([8, 2, 13], 1.8, c.deck, { at: [-43, 28, 0] });
  m.part(1.5, 0.3, 6).ball(3.6, 0xf6c445, { at: [-52, 30, 7] });
  // Pennant over the stern.
  if (!wreck) m.part(1.4, 0.5, 8).box([8.5, 1.3, 4], 1.2, c.sail, { at: [-58, 33, -3], turn: [0, 12, 0], sag: [0, 2] });

  // Broadside guns stand where the shots leave.
  m.part(1.7, 0.4, 8);
  const guns = kind === 'player' ? [-16, 0, 16] : [-9, 11];
  for (const side of [-1, 1]) for (const x of guns) m.coil(6.5, 3.8, 3.1, IRON, { at: [x, 20.5, side * 26], turn: [0, -side * 90, 0] });

  if (kind === 'player') {
    m.part(1.6, 0.4, 9).coil(9, 4.3, 3.4, IRON, { at: [50, 25, 0] });
    m.part(1.6, 0.5, 9).coil(11, 2.6, 1.7, MAST, { at: [64, 20, 0], turn: [0, 0, 6] });
  } else if (kind === 'shooter') {
    // The long gun is what the player has to watch.
    m.part(1.7, 0.6, 10).coil(17, 7.6, 6, 0x565b69, { at: [52, 27, 0] }).loop(0.1, 0.1, 0.1, 7.4, 0x565b69, { at: [69, 27, 0], k: 2 });
    m.carve(() => m.coil(5, 3.6, 3.6, 0x17171c, { at: [77, 27, 0], k: 1 }));
    m.part(1.6, 0.3, 8).loop(0.1, 7.6, 0.1, 2, 0xe0a53a, { at: [44, 27, 0], turn: [90, 0, 0] });
  } else {
    // Ram and angry eyes.
    m.part(1.7, 0.6, 10).coil(17, 8.5, 1.4, 0xeee0c2, { at: [58, 17, 0] });
    for (const s of [-1, 1]) {
      m.part(1.2, 0.2, 6).ball([5.2, 5.2, 5.2], 0xfbf4e2, { at: [38, 22, s * 11.5] });
      m.part(0.9, 0, 6).ball(2.4, 0x1c1a22, { at: [41.5, 25.6, s * 10.8] });
      m.part(1.3, 0.3, 6).coil(5.4, 1.9, 1.5, CHAR, { at: [37, 27, s * 12], turn: [0, s * 58, 0] });
    }
  }

  // Masts and rigging. A battered foremast leans; a wreck has lost it.
  const lean: Vec3 = stage >= 2 ? [16, 0, -9] : [0, 0, 0];
  if (!wreck) {
    m.group([25, 14, 0], lean, () => {
      m.part(1.8, 0.4, 9).coil(16, 3, 2.3, MAST, { at: [10.5, 15, 0], turn: [0, 0, 90] });
      sail(m, [0, 24, 0], 11.5, kind === 'player' ? 24 : 22, c.sail);
      m.part(1.4, 0.2, 6).ball(3, 0xe9a930, { at: [10.5, 33, 0] });
    });
  } else {
    m.part(1.8, 0.6, 7).coil(5, 3.2, 2.6, MAST, { at: [25, 18, 0], turn: [0, 0, 84] });
  }
  m.group([-10, 14, 0], wreck ? [-22, 8, -12] : [0, 0, 0], () => {
    m.part(1.8, 0.4, 9).coil(20, 3.3, 2.4, MAST, { at: [15, 19, 0], turn: [0, 0, 90] });
    sail(m, [-1, 30, 0], 17, kind === 'player' ? 33 : 31, c.sail, () => SIGNS[kind](m, c.sign));
    m.part(1.4, 0.2, 6).ball(3.3, 0xe9a930, { at: [15, 40, 0] });
  });
  return m;
}

/* ------------------------------------------------------------------ islands */

const SAND = 0xe8bd7c;
const GRASS = 0x7fa647;
const ROCK = 0x8f8f98;

/** Middle of the palms of an island, relative to its centre, with the size of each. */
export function palmSpots(island: IslandConfig, index: number): Array<{ x: number; z: number; size: number; turn: number }> {
  const { width: w, height: h } = island;
  if (island.look === 'sand') return [{ x: -w * 0.16, z: -h * 0.13, size: 0.72, turn: index }];
  return [{ x: w * 0.17, z: -h * 0.17, size: 1.15, turn: index * 1.7 }, { x: -w * 0.2, z: h * 0.14, size: 0.95, turn: index * 2.9 + 1 }];
}

/** The beach lies inside the collider, so a hull that slides along the shore stays on the water. */
export function islandModel(island: IslandConfig, index: number, grain: number): Model {
  const { width: w, height: h, cornerRadius: r, look } = island;
  const [x, z] = [w / 2, h / 2];
  const m = new Model(grain);
  const hand = (k: number) => Math.sin(index * 5.3 + k * 2.1);
  // Shallow water, then the foam that a thumb rolled along the shore.
  m.part(5, 2.6, 34).slab([x + 20, 14, z + 20], r + 20, 4, 0x63c3d3, { at: [0, -11.5, 0] });
  m.part(2.9, 3.4, 11).loop(x - 9, z - 9, Math.max(8, r - 8), 5.6, 0xf6f1e4, { at: [0, 2.5, 0] });
  m.part(3.8, 4.4, 34).slab([x - 13, 8, z - 13], Math.max(8, r - 12), 7.5, SAND, { at: [0, 3, 0] });
  m.slab([x * 0.72, 8, z * 0.7], r * 0.7, 7.5, SAND, { at: [hand(1) * 5, 8, hand(2) * 5], k: 12 });

  if (look === 'grass') {
    m.part(3.4, 4.2, 26).slab([x * 0.62, 7, z * 0.58], r * 0.6, 6, GRASS, { at: [hand(3) * 6, 15, hand(4) * 5] });
    m.ball([x * 0.36, 13, z * 0.32], 0x91b650, { at: [-w * 0.06, 20, -h * 0.05], k: 9 });
    m.part(2.3, 2.2, 11).ball([15, 13, 12], ROCK, { at: [w * 0.2, 17, h * 0.2] }).ball([9, 8, 9], 0xa2a1a8, { at: [w * 0.2 + 13, 15, h * 0.2 + 7], k: 2 });
    if (index % 2 === 0) {
      // A hut with a palm roof.
      m.group([-w * 0.05, 30, -h * 0.04], [0, 24, 0], () => {
        m.part(1.8, 0.7, 10).box([14, 9, 13], 2.5, 0x9c5f34);
        for (const s of [-1, 1]) {
          // Three rows of thatch on each side, one over the other.
          for (let i = 0; i < 3; i++) m.part(1.6, 0.8, 8).box([5.2, 1.7, 19], 1.5, i % 2 ? 0xc98d34 : 0xe0ac48, { at: [s * (15.5 - i * 5.4), 9 + i * 3.4, 0], turn: [0, 0, s * -30] });
        }
        m.part(1.6, 0.6, 8).coil(20, 2.4, 2.4, 0x9c5f34, { at: [0, 19.5, 0], turn: [0, 90, 0] });
      });
    } else {
      // A pond, pressed with the thumb.
      m.part(2.3, 1, 14).ball([22, 4, 15], 0x58b7cf, { at: [-w * 0.05, 32, -h * 0.05] });
      m.part(1.8, 1.2, 8).loop(23, 16, 15, 3, 0xc9c3b4, { at: [-w * 0.05, 31, -h * 0.05] });
    }
    m.part(1.4, 0.4, 5);
    for (let i = 0; i < 6; i++) m.ball([2.6, 2.4, 2.6], i % 2 ? 0xf3d34a : 0xf08a74, { at: [Math.cos(i * 2.3 + index) * x * 0.42, 21.5, Math.sin(i * 2.3 + index) * z * 0.4] });
  } else {
    if (index % 2 === 0) {
      m.part(2.2, 1.8, 9).ball([11, 10, 10], ROCK, { at: [w * 0.18, 14, h * 0.17] });
      m.part(1.3, 0.5, 6).star(5, 11, 4.6, 2.4, 1.8, 0xe8744a, { at: [w * 0.18, 18, -h * 0.16], turn: [0, 20, 0] });
    } else {
      // X marks the spot, with the footprints that lead there.
      m.part(1.5, 0.5, 7).coil(11, 2.8, 2.8, 0xc9382d, { at: [w * 0.18, 17.5, -h * 0.1], turn: [0, 45, 0] }).coil(11, 2.8, 2.8, 0xc9382d, { at: [w * 0.18, 17.5, -h * 0.1], turn: [0, -45, 0], k: 1 });
      m.part(1.5, 0.3, 6);
      for (let i = 0; i < 4; i++) m.coil(2.6, 1.7, 1.7, 0x9c6a3c, { at: [w * (0.06 - i * 0.075), 17, h * (0.03 + i * 0.05)], turn: [0, -30, 0] });
    }
    m.part(1.4, 0.4, 6).ball([5, 3.4, 4.4], 0xf4d9d0, { at: [-w * 0.05, 16.5, h * 0.25] });
  }
  m.part(1.5, 0.5, 6);
  for (let i = 0; i < 5; i++) m.ball([3.4 - (i % 3) * 0.6, 2.8, 3], i % 2 ? 0xcfc4b2 : ROCK, { at: [Math.cos(i * 1.9 + index * 2) * x * 0.74, 12.5, Math.sin(i * 1.9 + index * 2) * z * 0.72] });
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

/* ------------------------------------------------------------------ effects and signs */

/** Radius of the coils `ring` and `reticle`. */
export const RING_RADIUS = 30;
export const PLAYER_RING_RADIUS = 58;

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
} satisfies Record<string, (grain: number) => Model>;
export type SmallName = keyof typeof SMALL;
