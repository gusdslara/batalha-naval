import type { Cut } from '../../../clay/kiln';
import { Model } from '../../../clay/shape';
import type { Clay } from '../../config/islandKinds';
import { CELL, clayAt, read, SHALLOWS, type Form } from '../../simulation/landform';
import type { Crater } from '../../simulation/terrain';
import type { LandmarkName } from './landmarks';

/**
 * The ground of an island in clay: the same sheets the simulation uses, rolled out by the kiln, with
 * the same bites taken out of them. A large island is modelled in tiles that join without a seam, so
 * a shot only costs one tile, made in a worker while the old one is still on the table.
 */

const SHALLOW = 0x63c3d3;
const PALE = 0x93dbdc;
const FOAM = 0xf6f1e4;
/** What the inside of each clay looks like. */
const INSIDE: Record<Clay, number> = { sand: 0xc48f52, turf: 0x7d5233, rock: 0x5f5a60, stone: 0x8b7a63, wood: 0x6b4330, leaf: 0x3f7f45, cloth: 0xdccba6 };
/** How far under the sea the clay goes on. */
const BED = 9;
/** Side of a tile, roughly. */
const TILE = 290;
/** The kiln shades what lies this close beyond the edge of a tile, too. */
const MARGIN = 16;

/** Small repeatable hash from 0 to 1. */
const chance = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const shade = (color: number, by: number) => [16, 8, 0].reduce((out, s) => out | (Math.max(0, Math.min(255, Math.round(((color >> s) & 255) * by))) << s), 0);
/** Rock is the same clay all the way through, only darker where the air has not been. */
const insideOf = (form: Form, clay: Clay) => {
  const rock = clay === 'rock' ? form.sheets.find((s) => s.clay === 'rock') : undefined;
  return rock ? shade(rock.color, 0.7) : INSIDE[clay];
};

export interface Tile {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Rectangles that cover an island and its shallows, in its own frame. */
export function tilesOf(form: Form): Tile[] {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < form.rim.length; i += 2) {
    [x0, x1] = [Math.min(x0, form.rim[i]!), Math.max(x1, form.rim[i]!)];
    [z0, z1] = [Math.min(z0, form.rim[i + 1]!), Math.max(z1, form.rim[i + 1]!)];
  }
  const room = SHALLOWS + 6;
  [x0, x1, z0, z1] = [x0 - room, x1 + room, z0 - room, z1 + room];
  const [across, down] = [Math.max(1, Math.round((x1 - x0) / TILE)), Math.max(1, Math.round((z1 - z0) / TILE))];
  const [w, h] = [(x1 - x0) / across, (z1 - z0) / down];
  return Array.from({ length: across * down }, (_, k) => {
    const [i, j] = [k % across, Math.floor(k / across)];
    return { x0: x0 + i * w, z0: z0 + j * h, x1: x0 + (i + 1) * w, z1: z0 + (j + 1) * h };
  }).filter((tile) => nearest(form, 0, tile) < SHALLOWS);
}

/** Smallest distance to a sheet found on a tile: above zero the sheet does not reach it. */
function nearest(form: Form, sheet: number, { x0, z0, x1, z1 }: Tile): number {
  const { d } = form.sheets[sheet]!;
  let least = Infinity;
  const [i0, i1] = [Math.max(0, Math.floor((x0 - form.x0) / CELL)), Math.min(form.cols - 1, Math.ceil((x1 - form.x0) / CELL))];
  const [j0, j1] = [Math.max(0, Math.floor((z0 - form.z0) / CELL)), Math.min(form.rows - 1, Math.ceil((z1 - form.z0) / CELL))];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) least = Math.min(least, d[j * form.cols + i]!);
  return least;
}

export const touches = (tile: Tile, c: Crater) => {
  const far = c.r + MARGIN;
  return c.x + far > tile.x0 && c.x - far < tile.x1 && c.z + far > tile.z0 && c.z - far < tile.z1;
};

/** One tile with everything that has been shot out of it. */
export function tileModel(form: Form, tile: Tile, craters: readonly Crater[], height: Float32Array, grain: number): { model: Model; cut: Cut } {
  const m = new Model(grain);
  const half = { x: -form.x0, z: -form.z0 };
  const wide = { x0: tile.x0 - MARGIN, z0: tile.z0 - MARGIN, x1: tile.x1 + MARGIN, z1: tile.z1 + MARGIN };
  const seed = form.sheets[0]!.color * 0.0001 + form.reach;
  const inTile = (x: number, z: number, by: number) => x > tile.x0 - by && x < tile.x1 + by && z > tile.z0 - by && z < tile.z1 + by;
  const bites = craters.filter((c) => touches(tile, c));

  /** Nobody rolls out clay that ends up under another sheet: the middle is left out. */
  const hollow = (under: number, by: number) => m.carve(() => m.sheet(under, [half.x, 90, half.z], 1, -by, 0));

  // Shallow water in two blues, then the foam that a thumb pushed along the shore, then the land.
  if (nearest(form, 0, wide) < SHALLOWS) {
    m.part(5.6, 2.4, 30).sheet(0, [half.x, 9, half.z], 6, SHALLOWS - 1, SHALLOW, { at: [0, -8.4, 0] });
    hollow(0, 12);
    m.part(5, 2, 22).sheet(0, [half.x, 8, half.z], 5, SHALLOWS * 0.55, PALE, { at: [0, -5.8, 0] });
    hollow(0, 12);
    m.part(4.1, 1.9, 12).sheet(0, [half.x, 6, half.z], 4, 6, FOAM, { at: [0, -2.4, 0] });
    hollow(0, 12);
  }

  if (bites.length) {
    m.damage((cut) => {
      cut.carve(() => {
        for (const c of bites) {
          const inside = insideOf(form, c.clay);
          cut.ball([c.r, c.r * 0.6, c.r], inside, { at: [c.x, c.floor + c.r * 0.6, c.z], k: 1.4 });
          cut.slab([c.r, 60, c.r], c.r, 2, inside, { at: [c.x, c.floor + c.r * 0.6 + 60, c.z], k: 1.4 });
        }
      });
      // Soot, and the marks of what flew out.
      cut.stain(() => {
        for (const c of bites) cut.ball([c.r * 0.5, c.r * 0.42, c.r * 0.5], shade(insideOf(form, c.clay), 0.48), { at: [c.x, c.floor, c.z], k: 0.55 });
      });
    });
  }

  form.sheets.forEach((sheet, index) => {
    if (nearest(form, index, wide) >= 0) return;
    const { top, clay, color } = sheet;
    // Every sheet reaches down to the sea bed, so a hole in it shows more of the same clay.
    const tall = (top + BED) / 2;
    const steep = clay === 'rock' && top > 20;
    const [cell, lump, spacing] = clay === 'sand' ? [4.6, 2.1, 27] : clay === 'turf' ? [4.1, 2.6, 19] : clay === 'stone' ? [4, 1.2, 14] : [3.8, 3, 13];
    m.part(cell, lump, spacing).sheet(index, [half.x, tall, half.z], Math.min(sheet.lip, tall), 0, color, { at: [0, top - tall, 0] });
    form.sheets.forEach((other, above) => {
      if (other.on === index && nearest(form, above, wide) < -14) hollow(above, 14);
    });
    m.stain(() => {
      // Another batch of the same clay was kneaded in here and there.
      const spots = 5 + Math.round((form.reach / 330) * 7);
      for (let i = 0; i < spots; i++) {
        const a = chance(seed + index, i) * Math.PI * 2;
        const far = Math.sqrt(chance(seed + index, i + 50)) * form.reach * 0.92;
        const [x, z, r] = [Math.cos(a) * far, Math.sin(a) * far, 20 + chance(i, seed + index) * 34];
        if (inTile(x, z, r + 4)) m.ball([r, 200, r * (0.5 + chance(i, 3) * 0.5)], shade(color, i % 2 ? 1.13 : 0.87), { at: [x, top, z], turn: [0, i * 47, 0], k: 0.55 });
      }
      // Layers show where the rock is cut.
      if (steep) {
        for (let y = 9, i = 0; y < top - 3; y += 8 + chance(i, index) * 4, i++) {
          m.box([half.x, 1.5 + chance(i, 5) * 1.6, half.z], 1, shade(color, i % 2 ? 1.16 : 0.74), { at: [0, y, 0], turn: [chance(i, 1) * 2 - 1, 0, chance(i, 2) * 2 - 1], k: 0.8 });
        }
      }
    });
  });
  m.damage(null);

  // Clods that a hit threw up around the hole. Each belongs to one tile only.
  const mine = bites.filter((c) => c.x >= tile.x0 && c.x < tile.x1 && c.z >= tile.z0 && c.z < tile.z1);
  for (const c of mine) {
    m.part(1.9, 0.9, 6);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + chance(c.x, i);
      const [x, z] = [c.x + Math.cos(a) * c.r * (1 + chance(c.z, i) * 0.3), c.z + Math.sin(a) * c.r * (1 + chance(c.z, i) * 0.3)];
      const y = read(height, form, x, z);
      const r = 2.2 + chance(i, c.x) * 2;
      if (y > 3) m.ball([r, r * 0.7, r * 0.9], shade(insideOf(form, c.clay), 1.15), { at: [x, y + 0.6, z], turn: [0, i * 60, 0] });
    }
  }
  return { model: m, cut: { sheets: form.sheets.map(({ d }) => ({ cols: form.cols, rows: form.rows, d })), clip: [tile.x0, tile.z0, tile.x1, tile.z1] } };
}

export interface Strewn {
  piece: LandmarkName;
  x: number;
  z: number;
  turn: number;
  size: number;
  tint: number;
}

/** Width of a slab with its joint. */
const PAVED = 23;
const PEBBLES = [0xcfc4b2, 0x9f9a94, 0xe9dcc6, 0xb98f6c] as const;
const PETALS = [0xf08a74, 0xf6efe0, 0xf3d34a, 0xc79be0] as const;

/** Pebbles on the beach, tufts and flowers in the grass, stones at the foot of every cliff: only to look at. */
export function strewnOver(form: Form): Strewn[] {
  const out: Strewn[] = [];
  const seed = form.reach + form.sheets[0]!.color * 0.001;
  const count = Math.round((form.reach / 100) ** 2 * 21);
  for (let i = 0; i < count; i++) {
    const [u, v, w] = [chance(seed, i), chance(seed + 1, i), chance(seed + 2, i)];
    const [x, z] = [(u - 0.5) * 2 * form.reach, (v - 0.5) * 2 * form.reach];
    if (read(form.shore, form, x, z) > -7) continue;
    if (form.things.some((t) => Math.hypot(t.x - x, t.z - z) < 17 * t.size)) continue;
    const clay = clayAt(form, x, z);
    const turn = w * 6.28;
    if (clay === 'turf') {
      const flower = w < 0.3;
      out.push({ piece: flower ? 'flower' : 'tuft', x, z, turn, size: 0.9 + u * 0.6, tint: flower ? PETALS[Math.floor(v * 997) % PETALS.length]! : w > 0.65 ? 0x9ccc58 : 0x6fa844 });
    } else if (w < 0.62) {
      const rock = clay === 'rock';
      out.push({ piece: 'pebble', x, z, turn, size: (rock ? 0.9 : 0.55) + v * 0.7, tint: rock ? shade(form.sheets[form.face[Math.round((z - form.z0) / CELL) * form.cols + Math.round((x - form.x0) / CELL)]!]?.color ?? 0x999999, 0.8 + u * 0.45) : PEBBLES[Math.floor(u * 997) % PEBBLES.length]! });
    }
  }
  // Slabs on every floor that people laid. Some are gone.
  form.sheets.forEach((sheet, index) => {
    if (sheet.clay !== 'stone') return;
    for (let j = 1; j * PAVED < form.rows * CELL; j++) {
      for (let i = 1; i * PAVED < form.cols * CELL; i++) {
        const [x, z] = [form.x0 + i * PAVED, form.z0 + j * PAVED];
        if (form.face[Math.round((z - form.z0) / CELL) * form.cols + Math.round((x - form.x0) / CELL)] !== index || read(sheet.d, form, x, z) > -13) continue;
        if (form.sheets.some((s) => s.on === index && read(s.d, form, x, z) < 11) || chance(x + seed, z) < 0.1) continue;
        out.push({ piece: 'flagstone', x, z, turn: (chance(x, z) - 0.5) * 0.12, size: 1, tint: shade(sheet.color, 0.94 + chance(z, x) * 0.2) });
      }
    }
  });
  return out;
}
