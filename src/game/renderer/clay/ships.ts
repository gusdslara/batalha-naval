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
  sloop: { hull: 0x3f5a48, rim: 0xe6d3a0, deck: 0xdcae70, plank: 0xb98547, sail: 0x2c8a55, sign: 0xf6eccb },
  mortar: { hull: 0x5b4a63, rim: 0x7d6a86, deck: 0xb99470, plank: 0x94714f, sail: 0x8a4fb0, sign: 0xf6e3b0 },
  galleon: { hull: 0x3a2630, rim: 0xc99a3a, deck: 0xa87952, plank: 0x7f563a, sail: 0x211f28, sign: 0xd23a2c },
};

/** Where things stand on each hull, from its middle: guns, stern, and how much of the screen it covers. */
export const HULL: Record<ShipKind, { bow: number; stern: number; side: number; along: number; across: number }> = {
  player: { bow: 76, stern: 54, side: 36, along: 76, across: 36 },
  chaser: { bow: 76, stern: 54, side: 36, along: 76, across: 36 },
  shooter: { bow: 76, stern: 54, side: 36, along: 76, across: 36 },
  sloop: { bow: 52, stern: 44, side: 25, along: 56, across: 27 },
  mortar: { bow: 44, stern: 46, side: 30, along: 52, across: 32 },
  galleon: { bow: 92, stern: 80, side: 44, along: 98, across: 46 },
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

const SIGNS: Record<'player' | 'chaser' | 'shooter', (m: Model, color: number) => void> = {  player: (m, color) => m.part(1, 0.25, 6).star(5, 13, 6.2, 1.7, 1.1, color),
  shooter: (m, color) => m.part(1, 0.25, 6).box([10.5, 1.7, 3.6], 1.2, color).box([3.6, 1.7, 10.5], 1.2, color, { k: 1 }),
  chaser: (m, color) => {
    m.part(0.95, 0.25, 6).ball([9, 3, 9.8], color, { at: [2.4, 0, 0] }).box([4, 2, 5.4], 1.5, color, { at: [-7.8, 0, 0], k: 2 });
    m.carve(() => m.ball([2.9, 5, 3], CHAR, { at: [0.8, 1.5, 4.1], k: 0.6 }).ball([2.9, 5, 3], CHAR, { at: [0.8, 1.5, -4.1], k: 0.6 }));
  },
};

function classicModel(kind: 'player' | 'chaser' | 'shooter', stage: DamageStage, grain: number): Model {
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

/** Small and slender, with one three-cornered sail: it lives on speed and shows you its side. */
function sloopModel(stage: DamageStage, grain: number): Model {
  const c = LIVERY.sloop;
  const m = new Model(grain).damage(DAMAGE[stage]);
  m.part(2.3, 1.5, 17).hull([46, 11, 18], 6, c.hull, { at: [0, 5, 0] });
  m.carve(() => m.hull([40, 8, 13.5], 3, c.hull, { at: [0, 20, 0], k: 2 }));
  m.part(2, 0.7, 12).hull([40, 2.4, 13.6], 2, c.deck, { at: [0, 11.5, 0] });
  m.part(1.8, 0.5, 9);
  for (const [x, w] of [[24, 9], [4, 12.5], [-16, 12]] as const) m.box([3, 1.4, w], 1.2, c.plank, { at: [x, 13.6, 0] });
  m.part(1.8, 0.9, 11).gunwale(47, 18, 2.8, c.rim, { at: [0, 16.5, 0] });
  m.part(1.5, 0.4, 8).coil(12, 2.4, 1.4, MAST, { at: [50, 18, 0], turn: [0, 0, 7] });
  m.part(1.6, 0.4, 8);
  for (const side of [-1, 1]) for (const x of [-8, 8]) m.coil(5.6, 3.5, 2.9, IRON, { at: [x, 17.5, side * 19], turn: [0, -side * 90, 0] });
  // Helmsman's bench and a coil of rope.
  m.part(1.5, 0.5, 8).box([5, 3, 8], 2.2, c.plank, { at: [-31, 16, 0] }).loop(3.4, 3.4, 3.4, 1.7, 0xd9bd85, { at: [-20, 15, 6] });
  m.group([-2, 12, 0], stage === 3 ? [-24, 6, -14] : stage === 2 ? [9, 0, -6] : [0, 0, 0], () => {
    m.part(1.7, 0.4, 9).coil(20, 3, 2.1, MAST, { at: [6, 18, 0], turn: [0, 0, 90] });
    m.group([-3, 28, 0], [0, 0, 17], () => {
      // A triangle is a star with three points whose hollows lie on its sides.
      m.part(1.8, 0.7, 14).star(3, 31, 15.5, 2.4, 2.2, c.sail, { at: [-2, 0, 0] });
      m.part(1.2, 0.3, 8).box([13, 1.4, 2.3], 1.2, c.sign, { at: [-6, 2.2, 0], turn: [0, 90, 0] });
      m.part(1.5, 0.4, 9).coil(26, 1.9, 1.5, MAST, { at: [-17.5, -1, 0], turn: [0, 90, 0] });
    });
    m.part(1.3, 0.2, 6).ball(2.8, 0xe9a930, { at: [6, 40, 0] });
  });
  return m;
}

/** A flat barge around one fat iron pot that looks at the sky. */
function mortarModel(stage: DamageStage, grain: number): Model {
  const c = LIVERY.mortar;
  const m = new Model(grain).damage(DAMAGE[stage]);
  m.part(2.5, 1.7, 18).hull([48, 11, 26], 8, c.hull, { at: [0, 5, 0] });
  m.carve(() => m.hull([42, 8, 21], 4, c.hull, { at: [0, 20, 0], k: 2 }));
  m.part(2.1, 0.8, 12).hull([42, 2.4, 21], 2, c.deck, { at: [0, 11.5, 0] });
  m.part(2, 1, 12).gunwale(49, 26, 3.6, c.rim, { at: [0, 16.5, 0] });
  // Sandbags around the pot.
  m.part(1.9, 0.9, 8);
  for (let i = 0; i < 9; i++) m.ball([6.4, 4.2, 4.6], i % 2 ? 0xc7ab78 : 0xb4976a, { at: [2 + Math.cos(i * 0.698) * 19, 15.5, Math.sin(i * 0.698) * 17.5], turn: [0, 90 - i * 40, 0], k: 0.8 });
  m.group([2, 17, 0], stage === 3 ? [28, 0, 44] : [0, 0, 74], () => {
    m.part(1.9, 0.7, 10).coil(13, 11.5, 10, 0x555966, { at: [9, 0, 0] }).loop(0.1, 0.1, 0.1, 11.6, 0x656a78, { at: [20, 0, 0], k: 2 });
    m.carve(() => m.coil(9, 7, 7, 0x17171c, { at: [21, 0, 0], k: 1 }));
    m.part(1.5, 0.3, 8).loop(0.1, 11, 0.1, 2.1, 0xd8a13c, { at: [3, 0, 0], turn: [90, 0, 0] });
  });
  // Bombs ready at the stern, and a short mast with a purple rag.
  m.part(1.6, 0.4, 7);
  for (const [x, z] of [[-26, 7], [-26, -7], [-34, 0]] as const) m.ball(5.6, 0x2c2c35, { at: [x, 17, z] });
  if (stage < 3) {
    m.part(1.5, 0.4, 8).coil(15, 2.4, 1.8, MAST, { at: [-40, 28, 0], turn: [0, 0, 90] });
    m.part(1.7, 0.7, 11).box([7, 1.8, 13], 1.6, c.sail, { at: [-43, 38, 0], turn: [0, 0, 18], sag: [2, 2] });
    m.part(1, 0.2, 6).ball([3.2, 1.6, 3.2], c.sign, { at: [-43.4, 40.4, 0] });
  }
  return m;
}

/** Three black masts with a red band, a castle at the stern and four guns on each side: the ship of the match. */
function galleonModel(stage: DamageStage, grain: number): Model {
  const c = LIVERY.galleon;
  const wreck = stage === 3;
  const m = new Model(grain).damage(DAMAGE[stage]);
  m.part(2.9, 1.9, 22).hull([82, 17, 34], 9, c.hull, { at: [0, 8, 0] });
  m.carve(() => m.hull([74, 11, 27], 4, c.hull, { at: [0, 31, 0], k: 2 }));
  m.part(2.5, 0.9, 14).hull([74, 3, 27], 2.4, c.deck, { at: [0, 18, 0] });
  m.part(2.1, 0.5, 10);
  for (const [x, w] of [[52, 14], [34, 20], [10, 25], [-14, 26], [-36, 25]] as const) m.box([4, 1.7, w], 1.4, c.plank, { at: [x, 20.8, 0], turn: [0, x % 4, 0] });
  m.part(2.1, 1.1, 13).gunwale(83, 34, 4, c.rim, { at: [0, 25.5, 0] });
  // Castle of two floors with golden railings and lanterns.
  m.part(2.3, 1.2, 14).box([15, 9, 23], 5, c.hull, { at: [-60, 28, 0] }).box([10, 7, 18], 4, c.hull, { at: [-66, 40, 0], k: 2 });
  m.part(1.9, 0.6, 10).box([12, 1.8, 20], 1.6, c.deck, { at: [-58, 37, 0] }).box([8, 1.8, 15], 1.6, c.deck, { at: [-66, 47.5, 0] });
  m.part(1.6, 0.5, 9).loop(8.5, 15.5, 4, 1.9, c.rim, { at: [-66, 50, 0] });
  m.part(1.5, 0.3, 6);
  for (const z of [-12, 12]) m.ball(4, 0xffcf4f, { at: [-77, 53, z] });
  m.part(1.8, 0.4, 8);
  for (const side of [-1, 1]) for (const x of [-30, -10, 10, 30]) m.coil(7, 4.4, 3.6, IRON, { at: [x, 27, side * 35], turn: [0, -side * 90, 0] });
  // A golden figurehead under the bowsprit.
  m.part(1.7, 0.5, 9).coil(16, 3.2, 2, MAST, { at: [88, 30, 0], turn: [0, 0, 10] });
  m.part(1.6, 0.5, 8).ball([7, 6, 5], c.rim, { at: [81, 23, 0] });
  const mast = (x: number, half: number, beam: number, lean: Vec3) =>
    m.group([x, 20, 0], wreck ? [-20 + x * 0.3, 10, -14] : lean, () => {
      m.part(1.9, 0.4, 10).coil(half + 6, 3.7, 2.6, MAST, { at: [half * 0.7, half + 3, 0], turn: [0, 0, 90] });
      m.group([-2, half + 13, 0], [0, 0, 19], () => {
        m.part(2.1, 0.8, 18).box([half, 3.1, beam], 2.8, c.sail, { sag: [5, 5] });
        m.part(1.6, 0.4, 10).box([half * 0.24, 1.6, beam * 0.93], 1.3, c.sign, { at: [-1, 3, 0], sag: [0, 5] });
        m.part(1.8, 0.4, 9).coil(beam + 2, 2.3, 2.3, MAST, { at: [half * 0.94, -2.8, 0], turn: [0, 90, 0] });
      });
      m.part(1.4, 0.2, 6).ball(3.4, 0xe9a930, { at: [half * 0.7, half * 2 + 9, 0] });
    });
  if (!wreck) mast(48, 13, 28, stage === 2 ? [14, 0, -8] : [0, 0, 0]);
  mast(8, 18, 40, [0, 0, 0]);
  mast(-34, 14, 31, stage === 2 ? [-10, 0, 6] : [0, 0, 0]);
  return m;
}

export function shipModel(kind: ShipKind, stage: DamageStage, grain: number): Model {
  if (kind === 'sloop') return sloopModel(stage, grain);
  if (kind === 'mortar') return mortarModel(stage, grain);
  if (kind === 'galleon') return galleonModel(stage, grain);
  return classicModel(kind, stage, grain);
}
