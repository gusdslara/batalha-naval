import type { IslandConfig } from '../../config/gameplay';
import type { ShipKind } from '../../simulation/types';
import { Collage } from '../../../ui/felt/collage';
import { bite, circle, ellipse, handCut, mirrored, move, roundRect, scalloped, star, trace, type Outline, type Pt } from '../../../ui/felt/shapes';
import { FELT } from '../palette';

/**
 * Every prop of the arena, cut from flat dyed felt. Coordinates are world units; stitches and fuzz
 * are device pixels, so the wool keeps its scale on every screen. All seeds are fixed.
 */
export type DamageStage = 0 | 1 | 2 | 3;

/** Small bakes get finer thread and shorter fuzz so shapes stay readable on phones. */
const detail = (unit: number) => Math.max(0.62, Math.min(1.25, unit / 1.35));
const fine = (unit: number) => Math.max(0.3, Math.min(0.85, unit * 0.52));

/* ------------------------------------------------------------------ islands */

/** How far an island's cloth reaches beyond its collider. */
export const ISLAND_PAD = 52;

function palm(c: Collage, x: number, y: number, r: number, seed: number) {
  const k = detail(c.unit);
  const leaves = 7;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < leaves - ring * 2; i++) {
      const a = (i / (leaves - ring * 2)) * Math.PI * 2 + seed + ring * 0.45;
      const reach = r * (ring ? 0.68 : 1) * (0.92 + ((i * 37 + seed * 11) % 10) / 60);
      const leaf = trace([0, 0], [[reach * 0.25, -reach * 0.26, reach * 0.7, -reach * 0.24, reach, 0], [reach * 0.7, reach * 0.24, reach * 0.25, reach * 0.26, 0, 0]], 9);
      // Snips along the frond.
      const snips = [0.38, 0.6, 0.8].flatMap((t): Outline[] =>
        [-1, 1].map((s): Pt[] => [[reach * t, s * reach * 0.06], [reach * (t + 0.13), s * reach * 0.3], [reach * (t + 0.03), s * reach * 0.3]]));
      c.piece(move(leaf, x, y, 1, 1, a), {
        color: ring ? 0x5da04f : i % 2 ? 0x2f7341 : 0x3d8747,
        seed: Math.round(seed * 100) + i + ring * 20,
        cuts: snips.map((s) => move(s, x, y, 1, 1, a)),
        lift: (ring ? 2.5 : 5) * k,
        thick: k,
        fuzz: 0.5 * k,
      });
      c.sew(move([[reach * 0.14, 0], [reach * 0.86, 0]], x, y, 1, 1, a), { color: ring ? 0x9ccc7e : 0x6fae62, width: 1.3 * k, dash: 3.6 * k, gap: 2.6 * k, closed: false, seed: i });
    }
  }
  c.piece(circle(x, y, r * 0.17), { color: 0x7a4a2a, seed: 5, lift: 2 * k, fuzz: 0.4 * k });
  c.knots([[x - r * 0.1, y + r * 0.13], [x + r * 0.13, y + r * 0.05]], 0x8f5c35, 2.6 * k);
}

function rock(c: Collage, x: number, y: number, r: number, seed: number) {
  const k = detail(c.unit);
  const base = handCut(ellipse(x, y, r, r * 0.8, 0.3), r * 0.1, r * 1.3, seed);
  c.piece(base, { color: 0x83878c, seed, lift: 5 * k, thick: 3 * k, fuzz: 0.6 * k });
  c.piece(handCut(ellipse(x - r * 0.14, y - r * 0.16, r * 0.6, r * 0.45, 0.3), r * 0.08, r, seed + 1), { color: 0xaeb1b2, seed: seed + 1, lift: 2 * k, thick: k, fuzz: 0.5 * k });
  c.sew([[x + r * 0.32, y + r * 0.42], [x + r * 0.68, y + r * 0.12]], { color: 0xd8d9d4, width: 1.5 * k, dash: 4 * k, gap: 3 * k, closed: false });
}

function sprout(c: Collage, x: number, y: number, r: number, seed: number) {
  const k = detail(c.unit);
  [-0.95, 0, 0.95].forEach((lean, i) => {
    const leaf = trace([0, 0], [[r * 0.42, -r * 0.3, r * 0.34, -r * 0.85, 0, -r], [-r * 0.34, -r * 0.85, -r * 0.42, -r * 0.3, 0, 0]], 9);
    c.piece(move(leaf, x, y, i === 1 ? 1.1 : 0.92, i === 1 ? 1.1 : 0.92, lean), { color: i === 1 ? 0x5da04f : 0x3d8747, seed: seed + i, lift: 3 * k, thick: k, fuzz: 0.5 * k });
    c.sew(move([[0, -r * 0.18], [0, -r * 0.85]], x, y, 1, 1, lean), { color: 0xa6d18a, width: 1.2 * k, dash: 3.4 * k, gap: 2.6 * k, closed: false });
  });
}

/** Sand-dwellers for the cays: small scraps of felt, sewn down. */
function starfish(c: Collage, x: number, y: number, r: number, turn: number, seed: number) {
  const k = detail(c.unit);
  const arms = Array.from({ length: 60 }, (_, i): Pt => {
    const a = (i / 60) * Math.PI * 2;
    const reach = r * (0.42 + 0.58 * (0.5 + 0.5 * Math.cos(a * 5)) ** 1.5);
    return [x + Math.cos(a + turn) * reach, y + Math.sin(a + turn) * reach];
  });
  c.piece(arms, { color: 0xe0793f, seed, lift: 2.4 * k, thick: 1.3 * k, fuzz: 0.45 * k, strays: 0 });
  c.knots([[x, y], ...Array.from({ length: 5 }, (_, i): Pt => {
    const a = turn + (i / 5) * Math.PI * 2;
    return [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5];
  })], 0xf8d9ae, 1.25 * k);
}

function pebbles(c: Collage, x: number, y: number, r: number, seed: number) {
  const k = detail(c.unit);
  ([[0, 0, 1, 0xb9b4aa], [1.5, 0.5, 0.72, 0x8d8a86], [0.5, 1.25, 0.6, 0xe9e2d2]] as const).forEach(([dx, dy, size, color], i) =>
    c.piece(ellipse(x + dx * r, y + dy * r, r * size, r * size * 0.76, 0.4 + i), { color, seed: seed + i, lift: 2 * k, thick: 1.2 * k, fuzz: 0.35 * k, strays: 0 }));
}

/** Fan shell with its ribs stitched on. */
function shell(c: Collage, x: number, y: number, r: number, turn: number, seed: number) {
  const k = detail(c.unit);
  const fan = Array.from({ length: 41 }, (_, i): Pt => {
    const a = -Math.PI * 0.92 + (i / 40) * Math.PI * 0.84;
    const reach = r * (1 + 0.07 * Math.abs(Math.sin(i * Math.PI / 8)));
    return [Math.cos(a) * reach, Math.sin(a) * reach + r * 0.4];
  });
  c.piece(move([[-r * 0.24, r * 0.62], ...fan, [r * 0.24, r * 0.62]], x, y, 1, 1, turn), { color: 0xf3cdbf, seed, lift: 2.2 * k, thick: 1.2 * k, fuzz: 0.35 * k, strays: 0 });
  for (const a of [-0.55, 0, 0.55]) c.sew(move([[Math.sin(a) * r * 0.2, r * 0.26], [Math.sin(a) * r * 1.05, r * 0.4 - Math.cos(a) * r * 1.02]], x, y, 1, 1, turn), { color: 0xcf8878, width: 1.1 * k, dash: 3.2 * k, gap: 2 * k, closed: false });
}

/** Thatched hut from above: four roof panels around a ridge. */
function hut(c: Collage, x: number, y: number, r: number, seed: number) {
  const k = detail(c.unit);
  const at = (o: Outline) => move(o, x, y, r, r, -0.22);
  c.piece(at(handCut(roundRect(-1.12, -0.86, 2.24, 1.72, 0.16), 0.03, 0.8, seed)), { color: 0xb98238, seed, lift: 6 * k, thick: 3 * k, fuzz: 0.8 * k });
  c.piece(at([[-1.1, 0.84], [-0.5, 0.06], [0.5, 0.06], [1.1, 0.84]]), { color: 0x9a6829, seed: seed + 1, fuzz: 0.4 * k, strays: 0 });
  c.piece(at([[1.12, -0.84], [1.12, 0.84], [0.5, 0]]), { color: 0xa9742f, seed: seed + 2, fuzz: 0.4 * k, strays: 0 });
  const yarn = { width: 1.5 * k, dash: 4.4 * k, gap: 3 * k, closed: false } as const;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) c.sew(at([[sx * 0.52, 0], [sx * 1.02, sy * 0.76]]), { ...yarn, color: 0xf0d592 });
  c.piece(at(roundRect(-0.62, -0.11, 1.24, 0.22, 0.1)), { color: 0x74432a, seed: seed + 3, lift: 1.5 * k, thick: k, fuzz: 0.4 * k, strays: 0 });
}

/**
 * How far the land lies inside its collider. A hull reaches well past its collision circle, so a ship
 * that touches the collider lies over the shallows here, not over the sand.
 */
const shoreOf = (w: number, h: number) => Math.min(28, Math.min(w, h) * 0.18);

export function bakeIsland(island: IslandConfig, index: number, unit: number): HTMLCanvasElement {
  let { width: w, height: h, cornerRadius: r } = island;
  const c = new Collage(w + ISLAND_PAD * 2, h + ISLAND_PAD * 2, unit, ISLAND_PAD, ISLAND_PAD);
  const k = detail(unit);
  // On small screens the fringe and the blanket stitch shrink with the island, or they fence it in.
  const e = Math.max(0.42, Math.min(1.25, unit / 1.3));
  const seed = 100 + index * 31;

  const shallows = handCut(roundRect(-33, -33, w + 66, h + 66, r + 33), 3, 95, seed);
  c.piece(shallows, { color: FELT.shallows, seed, lift: 5 * k, thick: 2 * k, nap: 0.8, fuzz: e });
  c.blanket(shallows.map(([x, y]): Pt => [x + (w / 2 - x) * 0.012, y + (h / 2 - y) * 0.012]), { color: FELT.thread, width: 1.2 + 1.3 * e, spacing: 5 + 11 * e, tooth: 10 * e, seed });

  // From here on everything is land, or water that is hardly deep enough for a keel.
  const shore = shoreOf(w, h);
  c.shift(shore, shore);
  w -= shore * 2;
  h -= shore * 2;
  r = Math.max(r - shore * 0.4, 24);
  const bank = handCut(roundRect(-9 - shore * 0.55, -9 - shore * 0.55, w + 18 + shore * 1.1, h + 18 + shore * 1.1, r + 8 + shore * 0.55), 4, 80, seed + 40);
  c.piece(bank, { color: FELT.bank, seed: seed + 40, lift: 2.5 * k, thick: 1.5 * k, nap: 0.75, fuzz: 0.8 * e });

  c.piece(scalloped(roundRect(-9, -9, w + 18, h + 18, r + 8), 6.5, 21, seed + 1), { color: FELT.foam, seed: seed + 1, lift: 3 * k, thick: 1.5 * k, nap: 0.7, fuzz: 0.8 * e });
  const beach = handCut(roundRect(-3, -3, w + 6, h + 6, r + 2), 3.4, 70, seed + 2);
  c.piece(beach, { color: 0xe3bf83, seed: seed + 2, lift: 5 * k, thick: 3 * k, fuzz: e });

  // Islands come in several sizes: what stands on them shrinks along, and every second one is mirrored.
  const z = Math.min(1.1, island.look === 'grass' ? Math.min(w / 236, h / 208) : Math.min(w / 150, h / 128));
  const odd = index % 2 === 1;
  const at = (fx: number, fy: number): Pt => [w * (odd ? 1 - fx : fx), h * fy];
  if (island.look === 'grass') {
    const lawn = scalloped(handCut(roundRect(30 * z, 27 * z, w - 60 * z, h - 56 * z, r * 0.86), 5 * z, 80, seed + 3), 4.5, 26, seed + 3);
    c.piece(lawn, { color: 0x6a9f45, seed: seed + 3, lift: 6 * k, thick: 3.5 * k, fuzz: k });
    const [mx, my] = at(0.42, 0.45);
    const meadow = handCut(ellipse(mx, my, w * 0.21, h * 0.17, odd ? 0.2 : -0.2), 4 * z, 55, seed + 4);
    c.piece(meadow, { color: 0x86b554, seed: seed + 4, lift: 2.5 * k, thick: 1.5 * k, fuzz: 0.9 * k });
    c.sew(meadow.map(([x, y]): Pt => [mx + (x - mx) * 0.86, my + (y - my) * 0.84]), { color: 0xd5e3a0, width: 1.7 * k, dash: 6 * k, gap: 5 * k, seed });
    if (odd) {
      hut(c, mx, my, 19 * z, seed + 9);
      c.knots([at(0.56, 0.7), at(0.5, 0.74), at(0.62, 0.52), at(0.27, 0.6)], FELT.thread, 2 * k);
      c.knots([at(0.53, 0.78), at(0.6, 0.46)], 0xd9654f, 2.2 * k);
    } else {
      c.knots([at(0.36, 0.41), at(0.41, 0.5), at(0.47, 0.4), at(0.52, 0.48), at(0.52, 0.72), at(0.27, 0.4), at(0.55, 0.28)], FELT.thread, 2 * k);
      c.knots([at(0.385, 0.455), at(0.495, 0.435), at(0.47, 0.77)], 0xd9654f, 2.2 * k);
    }
    rock(c, ...at(0.71, 0.73), 22 * z, seed + 5);
    palm(c, ...at(0.77, 0.24), 37 * z, 0.4 + index);
    palm(c, ...at(0.23, 0.76), 29 * z, 1.3 + index);
    pebbles(c, ...at(0.935, 0.55), 4 * z, seed + 20);
  } else {
    c.sew(beach.map(([x, y]): Pt => [w / 2 + (x - w / 2) * 0.86, h / 2 + (y - h / 2) * 0.84]), { color: 0xb98a4e, width: 1.6 * k, dash: 6 * k, gap: 6 * k, seed });
    c.knots([at(0.5, 0.3), at(0.53, 0.33), at(0.22, 0.62), at(0.46, 0.77), at(0.78, 0.46)], 0xc99a5c, 1.4 * k);
    if (odd) {
      // X marks the spot: two strips of red felt at the end of a stitched trail.
      const [tx, ty] = at(0.3, 0.34);
      const [fx, fy] = at(0.68, 0.66);
      c.sew(trace([fx, fy], [[fx + (tx - fx) * 0.2, fy - 26 * z, fx + (tx - fx) * 0.55, ty + 26 * z, tx + (fx - tx) * 0.26, ty + 5 * z]]), { color: 0x8f5a30, width: 2 * k, dash: 5 * k, gap: 5 * k, closed: false });
      for (const a of [0.72, -0.78]) {
        c.piece(move(handCut(roundRect(-14, -3.6, 28, 7.2, 2.5), 0.5, 14, seed + 7), tx, ty, z, z, a), { color: FELT.red, seed: seed + 6, lift: 2 * k, thick: k, fuzz: 0.5 * k, strays: 0 });
        c.sew(move([[-10.5, 0], [10.5, 0]], tx, ty, z, z, a), { color: FELT.thread, width: 1.4 * k, dash: 3.6 * k, gap: 3 * k, closed: false });
      }
      sprout(c, ...at(0.73, 0.74), 25 * z, seed + 8);
      shell(c, ...at(0.71, 0.27), 9 * z, 0.5, seed + 30);
      pebbles(c, ...at(0.34, 0.74), 4.6 * z, seed + 20);
    } else {
      rock(c, ...at(0.7, 0.71), 18 * z, seed + 5);
      sprout(c, ...at(0.33, 0.5), 27 * z, seed + 8);
      starfish(c, ...at(0.68, 0.32), 13.5 * z, 0.35, seed + 30);
      shell(c, ...at(0.42, 0.75), 7.5 * z, -0.5, seed + 31);
      pebbles(c, ...at(0.5, 0.5), 4.2 * z, seed + 20);
    }
  }
  return c.canvas;
}

/* ------------------------------------------------------------------ ships (bow towards -y) */

export const SHIP_BOX = { width: 104, height: 150, x: 52, y: 78 } as const;

/** Sharp bow, widest a little ahead of the middle, tapering to a flat transom. */
const HULL = mirrored(trace([0, -65], [[8, -55, 22, -37, 26, -9], [28, 8, 26.5, 34, 20, 53.5], [13, 57.5, 6, 58.5, 0, 58.5]]));
const DECK = mirrored(trace([0, -52], [[6, -45, 16, -31, 19.6, -8], [21.4, 8, 20.2, 30, 15, 48], [10, 51, 4, 51.8, 0, 51.8]]));

interface Rig {
  y: number;
  half: number;
  depth: number;
  belly: number;
}
/** A small foresail and a big mainsail: with the bowsprit they make an arrow that points where the ship goes. */
const MAIN: Rig = { y: 9, half: 34, depth: 21, belly: 8 };
const FORE: Rig = { y: -24, half: 19.5, depth: 11.5, belly: 5.5 };
/** Square sail seen from above: hangs from its yard at the back and bellies towards the bow. */
const sail = ({ y, half, depth, belly }: Rig): Pt[] =>
  mirrored(trace([0, y - depth / 2 - belly], [
    [half * 0.45, y - depth / 2 - belly, half * 0.78, y - depth / 2 - belly * 0.55, half * 0.94, y - depth / 2],
    [half * 1.01, y - depth * 0.15, half * 1.03, y + depth * 0.2, half, y + depth / 2],
    [half * 0.75, y + depth / 2 - belly * 0.5, half * 0.4, y + depth / 2 - belly * 0.8, 0, y + depth / 2 - belly * 0.8],
  ]));
const MAINSAIL = sail(MAIN);
const FORESAIL = sail(FORE);
/** The yard a sail hangs from, peeking out behind it. */
const yard = (s: Rig): Pt[] => {
  const y = s.y + s.depth / 2;
  const w = s.half + 3.5;
  const mid = y - s.belly * 0.72;
  return trace([-w, y + 1], [[-w * 0.6, y - s.belly * 0.6, -w * 0.3, mid, 0, mid], [w * 0.3, mid, w * 0.6, y - s.belly * 0.6, w, y + 1], [w - 1, y + 5], [w * 0.6, y - s.belly * 0.6 + 4.6, w * 0.3, mid + 4.6, 0, mid + 4.6], [-w * 0.3, mid + 4.6, -w * 0.6, y - s.belly * 0.6 + 4.6, -w + 1, y + 5]]);
};

const DYES = {
  player: { hull: 0x83492b, deck: 0xdcab69, sail: 0x2f62b8, trim: 0xf0e4c8, emblem: 0xf6ecd4, patch: 0xe6b04a },
  chaser: { hull: 0x57342a, deck: 0xb98854, sail: 0x3b3842, trim: 0xd24c40, emblem: 0xefe7d6, patch: 0x9a9690 },
  shooter: { hull: 0x83492b, deck: 0xd6a25f, sail: 0xcb3f36, trim: 0xf0e4c8, emblem: 0xf6ecd4, patch: 0xe0b878 },
} as const satisfies Record<ShipKind, Record<string, number>>;
/** Scorched, not black: the renderer darkens a wreck further while it goes under. */
const CHARRED = { hull: 0x5a504a, deck: 0x857868, sail: 0x64636a, trim: 0xb0a898, emblem: 0xb3ab9d, patch: 0x8c8172 } as const;

/** [x, y, radius, seed, stretch, angle] of every hole, by damage stage. Later stages add to the earlier ones. */
type Hole = readonly [number, number, number, number, number?, number?];
const SAIL_HOLES: readonly (readonly Hole[])[] = [
  [],
  // One corner of the mainsail is gone.
  [[-35, -1, 15, 1, 1.25, 0.5]],
  // Half the foresail is gone (its yard stays), and the mainsail is shot through.
  [[14, -29, 13.5, 21, 1.1, 0.3], [27, 24, 8.5, 22, 1.2], [-17, 11, 5, 3, 1.4, 0.4]],
  [[8, -6, 7, 7], [-12, -5, 6, 8, 1.4, 0.8], [33, 0, 9, 9], [-28, 22, 8, 10], [-17, -24, 7, 11]],
];
const HULL_HOLES: readonly (readonly Hole[])[] = [
  [],
  [[24, 37, 6, 11]],
  [[-25, 34, 9, 12], [18, -41, 6.5, 14]],
  [[10, 58, 9, 13], [-14, -44, 7, 15], [24, 6, 8, 16]],
];
const upTo = (list: readonly (readonly Hole[])[], stage: DamageStage) => list.slice(0, stage + 1).flat();
const goneAt = (holes: readonly Hole[]) => (x: number, y: number) => holes.some(([hx, hy, r]) => Math.hypot(x - hx, y - hy) < r * 1.05);
const cutHoles = (holes: readonly Hole[]) => holes.map(([x, y, r, seed, stretch, angle]) => bite(x, y, r, seed, stretch, angle));

/** Wind in the cloth: light on the belly, dark at the yard and at both ends. Symmetric, because ships turn. */
const billow = (s: Rig, strength: number) => (g: CanvasRenderingContext2D) => {
  const top = s.y - s.depth / 2 - s.belly;
  const down = g.createLinearGradient(0, top, 0, s.y + s.depth / 2);
  down.addColorStop(0, `rgb(8 8 24 / ${0.2 * strength})`);
  down.addColorStop(0.16, 'rgb(8 8 24 / 0)');
  down.addColorStop(0.2, 'rgb(255 250 236 / 0)');
  down.addColorStop(0.4, `rgb(255 250 236 / ${0.27 * strength})`);
  down.addColorStop(0.6, 'rgb(255 250 236 / 0)');
  down.addColorStop(0.62, 'rgb(8 8 24 / 0)');
  down.addColorStop(1, `rgb(8 8 24 / ${0.42 * strength})`);
  g.fillStyle = down;
  g.fillRect(-60, top - 10, 120, s.depth + s.belly + 30);
  const across = g.createLinearGradient(-s.half, 0, s.half, 0);
  across.addColorStop(0, `rgb(8 8 24 / ${0.4 * strength})`);
  across.addColorStop(0.24, 'rgb(8 8 24 / 0)');
  across.addColorStop(0.76, 'rgb(8 8 24 / 0)');
  across.addColorStop(1, `rgb(8 8 24 / ${0.4 * strength})`);
  g.fillStyle = across;
  g.fillRect(-60, top - 10, 120, s.depth + s.belly + 30);
};

export interface ShipBake {
  hull: HTMLCanvasElement;
  sails: HTMLCanvasElement;
  /** Everything stacked, for the shadow on the sea. */
  pile: HTMLCanvasElement;
}

/**
 * Hull and sails are separate sheets: the renderer stacks them with world-space offsets, so the
 * thickness and shadows keep following the lamp while the ship turns. `take` picks another set of
 * loose fibres for the stop-motion boil.
 */
export function bakeShip(kind: ShipKind, stage: DamageStage, take: number, unit: number): ShipBake {
  const k = detail(unit);
  const f = fine(unit);
  /** Under this density planks, hatch and second hems are only noise: shapes and colours do the work. */
  const close = unit >= 1.1;
  const wreck = stage === 3;
  const dye = wreck ? CHARRED : DYES[kind];
  const seed = { player: 300, chaser: 400, shooter: 500 }[kind];
  const flat = { lamp: false, fuzz: f, take } as const;
  const sheet = () => new Collage(SHIP_BOX.width, SHIP_BOX.height, unit, SHIP_BOX.x, SHIP_BOX.y);

  const hull = sheet();
  const hullHoles = cutHoles(upTo(HULL_HOLES, stage));
  const iron = wreck ? 0x45454a : 0x474a52;
  const pole = wreck ? 0x7a6a58 : 0xc08a4c;
  if (kind === 'player') {
    // Three guns a side, where the broadside leaves the hull.
    for (const y of [-15, 5, 28]) for (const s of [-1, 1]) hull.piece(roundRect(s * 28 - 8.5, y - 3.4, 17, 6.8, 2.4), { color: iron, seed: seed + y + s, ...flat });
  }
  if (kind === 'chaser') {
    // The chaser wears its ram: a pale spike on the bow.
    hull.piece(trace([0, -78], [[8.5, -48], [-8.5, -48]]), { color: wreck ? 0x6b6864 : 0xd9d3c4, seed, ...flat });
  } else if (kind === 'player') {
    hull.piece(roundRect(-2.6, -77, 5.2, 40, 2.2), { color: pole, seed, ...flat });
  }
  // Swallowtail flag over the stern.
  if (stage < 2) hull.piece([[-5.5, 52], [5.5, 52], [7, 70], [0, 63.5], [-7, 70]], { color: dye.sail, seed: seed + 2, ...flat });
  hull.piece(handCut(HULL, 0.5, 40, 7), { color: dye.hull, seed: seed + 5, cuts: hullHoles, ...flat });
  if (close) hull.sew(HULL.map(([x, y]): Pt => [x * 0.88, y * 0.925 + 0.5]), { color: dye.trim, width: 1.25 * k, dash: 3.6 * k, gap: 3.4 * k, seed: 4, skip: goneAt(upTo(HULL_HOLES, stage)) });
  hull.piece(handCut(DECK, 0.4, 34, 8), {
    color: dye.deck, seed: seed + 6, cuts: hullHoles, lift: 1.6 * k, nap: 0.8, ...flat,
    // The deck sits inside the rail: darker planks towards the sides.
    paint: (g) => {
      const well = g.createLinearGradient(-20, 0, 20, 0);
      well.addColorStop(0, 'rgb(66 34 14 / 0.42)');
      well.addColorStop(0.34, 'rgb(66 34 14 / 0)');
      well.addColorStop(0.66, 'rgb(66 34 14 / 0)');
      well.addColorStop(1, 'rgb(66 34 14 / 0.42)');
      g.fillStyle = well;
      g.fillRect(-30, -60, 60, 120);
    },
  });
  if (close) {
    const planks = { color: wreck ? 0x4a423c : 0x8d5c33, width: 1.1 * k, dash: 5.5 * k, gap: 3 * k, closed: false };
    for (const x of [-6, 6]) hull.sew([[x, -24], [x, 34]], planks);
  }
  if (kind === 'shooter') {
    // One long bow gun instead of a bowsprit.
    hull.piece(roundRect(-4.6, -75, 9.2, 40, 3), { color: iron, seed, lift: 1.4 * k, ...flat });
    hull.piece(roundRect(-6.4, -76.5, 12.8, 7, 2.6), { color: iron, seed: seed + 1, ...flat });
  } else if (kind === 'player' && !wreck) {
    hull.piece(roundRect(-2.6, -62, 5.2, 24, 2.2), { color: pole, seed: seed + 1, lift: 1.2 * k, ...flat });
  }
  // Raised quarterdeck at the stern.
  hull.piece(mirrored(trace([0, 32], [[17.2, 32], [17, 38, 15.4, 44, 13.8, 47.6], [9, 50, 4, 50.6, 0, 50.6]])), { color: wreck ? 0x6e6154 : 0xb97c45, seed: seed + 8, cuts: hullHoles, lift: 2.2 * k, ...flat });
  if (close) hull.sew(trace([-14, 36.4], [[14, 36.4]]), { color: dye.trim, width: 1.35 * k, dash: 3.8 * k, gap: 3 * k, closed: false });
  for (const [x, y, r] of upTo(HULL_HOLES, stage)) hull.singe(x, y, r * 1.9, wreck ? 0.5 : 0.75);

  const sails = sheet();
  const holes = cutHoles(upTo(SAIL_HOLES, stage));
  const hem = (o: Outline, y: number, sx: number, sy: number): Pt[] => o.map(([px, py]): Pt => [px * sx, y + (py - y) * sy]);
  for (const [s, cloth, n] of [[FORE, FORESAIL, 0], [MAIN, MAINSAIL, 1]] as const) {
    sails.piece(yard(s), { color: dye.hull, seed: seed + 9 + n, ...flat, fuzz: f * 0.6 });
    sails.piece(handCut(cloth, 0.5, 30, 9 + n), { color: dye.sail, seed: seed + 11 + n, cuts: holes, lift: 1.8 * k, ...flat, paint: billow(s, wreck ? 0.6 : 1) });
    if (n || close) sails.sew(hem(cloth, s.y - s.belly / 2, 0.88, n ? 0.76 : 0.7), { color: dye.trim, width: 1.45 * k, dash: 4.6 * k, gap: 3.6 * k, seed: 3 + n, skip: goneAt(upTo(SAIL_HOLES, stage)) });
  }

  const my = 2.5;
  const badge = { color: dye.emblem, lift: 1.2 * k, lamp: false, take, fuzz: f * 0.6, nap: 0.7 } as const;
  if (kind === 'player') {
    sails.piece(star(0, my, 5, 11.6, 5.3), { ...badge, seed: seed + 13 });
  } else if (kind === 'shooter') {
    const [a, b] = [3.5, 10];
    sails.piece([[-a, my - b], [a, my - b], [a, my - a], [b, my - a], [b, my + a], [a, my + a], [a, my + b], [-a, my + b], [-a, my + a], [-b, my + a], [-b, my - a], [-a, my - a]], { ...badge, seed: seed + 13 });
  } else {
    const jaw = roundRect(-5.2, my + 2, 10.4, 7.8, 2.2);
    const eyes = [ellipse(-4.5, my - 1.8, 3.1, 3.4), ellipse(4.5, my - 1.8, 3.1, 3.4), [[0, my + 2], [1.9, my + 5.4], [-1.9, my + 5.4]] as Outline];
    sails.piece([ellipse(0, my - 2.2, 10.4, 8.4), jaw], { ...badge, fuzz: f * 0.35, seed: seed + 13, cuts: eyes });
  }
  if (stage > 0) {
    // Mended in a hurry with whatever cloth was at hand.
    const patch = move(roundRect(-6.2, -5.6, 12.4, 11.2, 1), 22, 5, 1, 1, 0.24);
    sails.piece(patch, { color: dye.patch, seed: seed + 15, lift: 1.2 * k, cuts: holes, ...flat, fuzz: f * 0.7 });
    if (close) sails.sew(move(roundRect(-5.6, -5, 11.2, 10, 0.6), 22, 5, 1, 1, 0.24), { color: 0x3a2a22, width: 1.2 * k, dash: 2.6 * k, gap: 2.8 * k, seed: 8 });
  }
  for (const [x, y, r] of upTo(SAIL_HOLES, stage)) sails.singe(x, y, r > 12 ? r * 1.35 : r * 1.7, wreck ? 0.5 : 0.75);
  // Mast heads: round scraps sewn through the yards.
  for (const [y, r] of [[FORE.y + 4.2, 3.2], [MAIN.y + 8.8, 3.8]] as const) sails.piece(circle(0, y, r), { color: pole, seed: seed + 14, lift: 1.2 * k, ...flat, fuzz: f * 0.6 });

  const both = document.createElement('canvas');
  both.width = hull.canvas.width;
  both.height = hull.canvas.height;
  const g = both.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(hull.canvas, 0, 0);
  g.drawImage(sails.canvas, 0, 0);
  return { hull: hull.canvas, sails: sails.canvas, pile: both };
}

/* ------------------------------------------------------------------ small things */

const square = (half: number, unit: number) => new Collage(half * 2, half * 2, unit, half, half);

/**
 * A tuft of loose wool (smoke, foam): one lobed cloud that thins out towards the rim, with carded
 * strands curling over it. Near white, so it can be tinted. No lamp: particles spin.
 */
export function bakeTuft(take: number, unit: number): HTMLCanvasElement {
  const c = square(16, unit);
  const k = detail(unit);
  const turn = take * 2.1;
  const lobes = Array.from({ length: 7 }, (_, i) => {
    const a = turn + (i / 7) * Math.PI * 2 + Math.sin(i * 2.7 + take) * 0.12;
    const reach = 6.4 + Math.sin(i * 1.9 + take * 1.7) * 0.35;
    return { x: Math.cos(a) * reach, y: Math.sin(a) * reach, r: 3.9 + Math.sin(i * 3.1 + take * 2.3) * 0.55 };
  });
  c.piece([circle(0, 0, 6.5), ...lobes.map(({ x, y, r }) => circle(x, y, r, 24))], {
    color: 0xc6c2ba, seed: 700 + take * 10, lamp: false, fuzz: 0.62 * k, nap: 0.5, soft: 0.55, strays: 0,
    // Every lobe is a soft ball of light; the folds between them are simply where no light falls.
    paint: (g) => {
      for (const { x, y, r } of [...lobes, { x: 0, y: 0, r: 5 }]) {
        const puff = g.createRadialGradient(x, y, 0, x, y, r);
        puff.addColorStop(0, 'rgb(255 255 253 / 0.92)');
        puff.addColorStop(0.55, 'rgb(255 255 253 / 0.45)');
        puff.addColorStop(1, 'rgb(255 255 253 / 0)');
        g.fillStyle = puff;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
  });
  lobes.forEach(({ x, y, r }, i) => {
    const curl = Array.from({ length: 9 }, (_, n): Pt => [x + Math.cos(turn + i + n * 0.55) * r * 0.72, y + Math.sin(turn + i + n * 0.55) * r * 0.72]);
    c.roving(curl, { color: 0xf7f5f0, width: 1.6 * unit, count: Math.round(12 * k), length: 5 * k, alpha: 0.38, seed: 7 + i + take * 11 });
  });
  return c.canvas;
}

/** Where a shot trail hangs: the ball sits at (x, y) of the box and the wool streams towards -x. */
export const TRAIL_BOX = { width: 54, height: 14, x: 50, y: 7 } as const;

/** Wisp of cream wool pulled along behind a cannonball that flies towards +x. Two takes. */
export function bakeTrail(take: number, unit: number): HTMLCanvasElement {
  const c = new Collage(TRAIL_BOX.width, TRAIL_BOX.height, unit, TRAIL_BOX.x, TRAIL_BOX.y);
  const line = Array.from({ length: 16 }, (_, i): Pt => [-i * 2.85, Math.sin(i * 0.62 + take * 2.4) * (0.3 + i * 0.07)]);
  const body = (t: number) => (1 - t) ** 0.85;
  c.roving(line, { color: 0xc4cdc8, width: 7.6 * unit, count: Math.round(90 * unit), length: 12 * unit ** 0.6, alpha: 0.4, seed: 31 + take, body });
  c.roving(line, { color: FELT.thread, width: 5.4 * unit, count: Math.round(170 * unit), length: 11 * unit ** 0.6, alpha: 0.7, seed: 41 + take, body });
  return c.canvas;
}

/** A scalloped ring of foam felt. */
export function bakeRing(unit: number): HTMLCanvasElement {
  const c = square(25, unit);
  const outer = scalloped(circle(0, 0, 17.5, 60), 3.2, 10, 41);
  c.piece(outer, { color: 0xf6f8f6, seed: 720, cuts: [handCut(circle(0, 0, 13.6, 60), 0.8, 14, 42)], fuzz: 0.75 * detail(unit), nap: 0.8 });
  return c.canvas;
}

/** The ring of an explosion, cut at the size it is seen: two scalloped bands of foam felt, sewn together. */
export const SHOCK_RADIUS = 60;
export function bakeShock(unit: number): HTMLCanvasElement {
  const c = square(SHOCK_RADIUS + 9, unit);
  const k = detail(unit);
  const band = (radius: number, width: number, seed: number) => ({
    cut: scalloped(circle(0, 0, radius, 120), 3.4, 15, seed),
    hole: handCut(circle(0, 0, radius - width, 120), 1.6, 22, seed + 1),
  });
  const low = band(SHOCK_RADIUS, 13, 43);
  c.piece(low.cut, { color: 0xc3dfe8, seed: 722, cuts: [low.hole], thick: 1.6 * k, fuzz: 0.7 * k, nap: 0.8, lamp: false });
  const high = band(SHOCK_RADIUS - 3.5, 6.5, 45);
  c.piece(high.cut, { color: 0xf6f8f6, seed: 723, cuts: [high.hole], lift: 2 * k, thick: 1.4 * k, fuzz: 0.6 * k, nap: 0.8, lamp: false });
  c.sew(circle(0, 0, SHOCK_RADIUS - 7, 120), { color: 0x7fb9cc, width: 1.5 * k, dash: 5 * k, gap: 5 * k, seed: 724 });
  return c.canvas;
}

/** Wool ball, needle-felted: charcoal for the player, dark red for enemies. */
export function bakeBall(color: number, unit: number): HTMLCanvasElement {
  const c = square(12, unit);
  const k = detail(unit);
  c.piece(circle(0, 0, 6.6), { color, seed: 730, lift: 2.4 * k, thick: 0.8 * k, fuzz: 0.45 * k, strays: 0 });
  const g = c.g;
  const grad = g.createRadialGradient(9.6 * unit, 9.2 * unit, 0, 12 * unit, 12 * unit, 7 * unit);
  grad.addColorStop(0, 'rgb(255 244 224 / 0.34)');
  grad.addColorStop(0.5, 'rgb(255 244 224 / 0.06)');
  grad.addColorStop(1, 'rgb(0 0 0 / 0.25)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = grad;
  g.fillRect(0, 0, c.canvas.width, c.canvas.height);
  return c.canvas;
}

/** Explosion flipbook: stacked cut-out bursts, red under orange under yellow. */
export function bakeBlast(frame: number, unit: number): HTMLCanvasElement {
  const c = square(50, unit);
  const k = detail(unit);
  const o = { lift: 3 * k, thick: 1.6 * k, fuzz: 0.75 * k };
  const size = [0.62, 1, 1.08][frame]!;
  const turn = frame * 0.33;
  if (frame === 2) c.piece(scalloped(circle(0, 0, 32, 60), 7, 21, 51), { color: 0x5d5752, seed: 740, ...o });
  c.piece(star(0, 0, 11, 40 * size, 25 * size, turn, 61 + frame), { color: 0xc8402f, seed: 741 + frame, ...o });
  c.piece(star(0, 0, 10, 30 * size, 17 * size, turn + 0.3, 64 + frame), { color: 0xe9812c, seed: 744 + frame, ...o });
  if (frame < 2) c.piece(star(0, 0, 9, 20 * size, 11 * size, turn + 0.1, 67 + frame), { color: 0xf6c84a, seed: 747 + frame, ...o });
  if (frame === 0) c.piece(circle(0, 0, 6), { color: 0xfff1c9, seed: 750, ...o });
  return c.canvas;
}

export function bakeFlame(take: number, unit: number): HTMLCanvasElement {
  const c = square(18, unit);
  const k = detail(unit);
  const s = take ? 1 : -1;
  const flame = trace([s * 3, -14], [[s * 3, -6, 10, -4, 9, 5], [8, 12, -8, 12, -9, 5], [-10, -2, -3, -3, -s * 4, -9], [0, -8, s * 1, -10, s * 3, -14]]);
  c.piece(flame, { color: 0xd4482e, seed: 760 + take, lift: 2 * k, thick: k, fuzz: 0.55 * k });
  c.piece(move(flame, 0, 3, 0.62), { color: 0xf0a431, seed: 762 + take, lift: k, fuzz: 0.5 * k });
  c.piece(move(flame, 0, 5, 0.3), { color: 0xffe08a, seed: 764 + take, fuzz: 0.4 * k });
  return c.canvas;
}

export function bakePlank(take: number, unit: number): HTMLCanvasElement {
  const c = square(16, unit);
  const k = detail(unit);
  const len = [22, 16, 19, 12][take]!;
  c.piece(handCut([[-len / 2, -3.4], [len / 2 - 3, -3.4], [len / 2, 0], [len / 2 - 4, 3.4], [-len / 2 + 2, 3.4]], 0.5, 9, take + 3), { color: take % 2 ? 0x74432a : 0xb07a42, seed: 770 + take, lift: 1.5 * k, fuzz: 0.5 * k, lamp: false });
  c.sew([[-len / 2 + 4, 0], [len / 2 - 4, 0]], { color: 0x4f2e1c, width: 1.2 * k, dash: 3.5 * k, gap: 2.5 * k, closed: false });
  return c.canvas;
}

/** Wave: a few embroidered foam stitches on the sea. */
export function bakeWave(take: number, unit: number): HTMLCanvasElement {
  const c = new Collage(78, 26, unit, 39, 15);
  const k = detail(unit);
  const w = [30, 24, 18][take]!;
  const crest = trace([-w, 3], [[-w * 0.75, -5, -w * 0.35, -5, 0, 1], [w * 0.35, -5, w * 0.75, -5, w, 3]]);
  c.sew(crest, { color: 0xd3ecee, width: 2.3 * k, dash: 8 * k, gap: 4.5 * k, closed: false, seed: take + 1 });
  if (take < 2) c.sew(move(crest, 5, 7, 0.45), { color: 0x9fd3dc, width: 1.9 * k, dash: 6 * k, gap: 4 * k, closed: false, seed: take + 5 });
  return c.canvas;
}

/** Radius of the player ring in world units, drawn at scale 1: it clears the hull on both sides. */
export const PLAYER_RING_RADIUS = 50;

/** Dashed ring of thread that marks the player. */
export function bakePlayerRing(unit: number): HTMLCanvasElement {
  const c = square(58, unit);
  const k = detail(unit);
  c.sew(circle(0, 0, PLAYER_RING_RADIUS, 72), { color: FELT.thread, width: 2.7 * k, dash: 9 * k, gap: 7 * k, seed: 9 });
  return c.canvas;
}

/** "!" over a ship that is about to ram: red felt on a cream backing. */
export const ALERT_BOX = { width: 34, height: 48 } as const;
export function bakeAlert(unit: number): HTMLCanvasElement {
  const { width, height } = ALERT_BOX;
  const c = new Collage(width, height, unit, width / 2, height / 2);
  const k = detail(unit);
  const mark = (grow: number): Outline[] => [
    trace([-4.6 - grow, -15 - grow], [[-4 - grow, -18.5 - grow, 4 + grow, -18.5 - grow, 4.6 + grow, -15 - grow], [2.7 + grow, 4 + grow], [1.8 + grow, 6.4 + grow, -1.8 - grow, 6.4 + grow, -2.7 - grow, 4 + grow]]),
    circle(0, 13, 4.5 + grow),
  ];
  c.piece([...mark(3.4), roundRect(-5, 2, 10, 10, 3)], { color: 0xf3e4c4, seed: 830, lift: 2.6 * k, thick: 1.4 * k, fuzz: 0.45 * k, strays: 0 });
  c.piece(mark(0), { color: FELT.red, seed: 831, lift: 1.2 * k, thick: 0.9 * k, fuzz: 0.35 * k, strays: 0 });
  return c.canvas;
}

/** Health is shown in sixteenths of a bar. */
export const BAR_STEPS = 16;
/** Dark felt behind the coloured strip of a health bar (see `bakeBarStrip`). */
export function bakeBarBacking(width: number, unit: number): HTMLCanvasElement {
  const c = new Collage(width + 20, 28, unit, width / 2 + 10, 13);
  const k = detail(unit);
  c.piece(handCut(roundRect(-width / 2 - 3, -6, width + 6, 12, 5), 0.4, 24, 3), { color: 0x33241d, seed: 780, lift: 2.4 * k, thick: 1.4 * k, fuzz: 0.45 * k });
  return c.canvas;
}

/** The sea is several sheets: this is the scalloped lower edge of one, hanging over the next. Tiles in x. */
export const SEAM = { height: 44, drop: 22 } as const;
export function bakeSeam(color: number, nap: number, tile: number, unit: number): HTMLCanvasElement {
  const width = tile / unit;
  const c = new Collage(width, SEAM.height, unit, 0, 0);
  const k = detail(unit);
  const waves = Math.max(2, Math.round(width / 150));
  // Every swell has its own height, and a long one runs under them: cloth, not a border.
  const swell = [15, 8, 12, 6, 14, 9];
  const edge: Pt[] = [];
  for (let i = 240; i >= -40; i--) {
    const s = i / 200;
    const at = (s + 1) * waves;
    edge.push([s * width, SEAM.drop + Math.sin((at % 1) * Math.PI) ** 0.8 * swell[Math.floor(at) % waves % swell.length]! + Math.sin(s * Math.PI * 2 + 1) * 4 - 3]);
  }
  c.piece([[-0.2 * width, -40], [1.2 * width, -40], ...edge], { color, nap, seed: 790, lift: 1.6 * k, shade: 0.42, fuzz: 0.7 * k, strays: 0.01 });
  return c.canvas;
}
