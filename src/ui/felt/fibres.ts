import { createRng, type Rng } from '../../game/simulation/random';

/**
 * The wool itself. One seamless tile holds the fibre structure of a felt sheet as three numbers per
 * device pixel: how much warm white is mixed in (light fibres), how much the dye is darkened (deep
 * fibres) and how much an off-hue "heather" strand shows. Any dye colour can be pressed through it.
 *
 * Fibres are colour, never relief: real sheet felt is almost flat, and lighting a fibre heightfield
 * is what used to make the game look like crumpled paper.
 */
export const FIBRE_TILE = 512;
const MASK = FIBRE_TILE - 1;

export interface FibreTile {
  /** 0..255: share of warm white mixed into the dye. */
  light: Uint8Array;
  /** 0..255: brightness multiplier of the dye (255 = unchanged). */
  shade: Uint8Array;
  /** 0..255: share of the off-hue strand. */
  heather: Uint8Array;
}

/** Tileable value noise with `cells` cells across the tile, in [-1, 1]. */
function valueNoise(cells: number, random: Rng) {
  const grid = Float32Array.from({ length: cells * cells }, () => random() * 2 - 1);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x) % cells;
    const y0 = Math.floor(y) % cells;
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const a = ease(x - Math.floor(x));
    const b = ease(y - Math.floor(y));
    const top = grid[y0 * cells + x0]! * (1 - a) + grid[y0 * cells + x1]! * a;
    const bottom = grid[y1 * cells + x0]! * (1 - a) + grid[y1 * cells + x1]! * a;
    return top * (1 - b) + bottom * b;
  };
}

function buildFibreTile(random: Rng): FibreTile {
  const n = FIBRE_TILE * FIBRE_TILE;
  const light = new Float32Array(n);
  const shade = new Float32Array(n).fill(1);
  const heather = new Float32Array(n);

  /** Presses one curved strand into the sheet, about one pixel wide, covering what lies under it. */
  const strand = (x: number, y: number, angle: number, length: number, bend: number, cover: number, l: number, s: number, h: number) => {
    const steps = Math.ceil(length);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const along = t * length;
      const off = 4 * t * (1 - t) * bend;
      const px = x + cos * along - sin * off;
      const py = y + sin * along + cos * off;
      const k = cover * Math.min(1, t * 4 + 0.2, (1 - t) * 4 + 0.2);
      const fx = Math.floor(px);
      const fy = Math.floor(py);
      const u = px - fx;
      const v = py - fy;
      for (let j = 0; j < 4; j++) {
        const dx = j & 1;
        const dy = j >> 1;
        const w = k * (dx ? u : 1 - u) * (dy ? v : 1 - v);
        const o = ((fy + dy) & MASK) * FIBRE_TILE + ((fx + dx) & MASK);
        light[o]! += (l - light[o]!) * w;
        shade[o]! += (s - shade[o]!) * w;
        if (h) heather[o]! += (h - heather[o]!) * w;
      }
    }
  };

  // Strands lie in loose random swirls, so the sheet gets soft tufts instead of an even scribble.
  const swirl = valueNoise(9, random);
  const count = Math.round(n / 7.5);
  for (let i = 0; i < count; i++) {
    const x = random() * FIBRE_TILE;
    const y = random() * FIBRE_TILE;
    const angle = swirl(x / FIBRE_TILE, y / FIBRE_TILE) * 5 + (random() - 0.5) * 4.4;
    const long = random() < 0.16;
    const length = long ? 16 + random() * 16 : 5 + random() * 10;
    const bend = (random() - 0.5) * (long ? 15 : 6);
    const cover = long ? 0.14 + random() * 0.2 : 0.2 + random() * 0.26;
    const isLight = random() < 0.5;
    strand(x, y, angle, length, bend, cover, isLight ? 0.08 + random() * 0.22 : 0, isLight ? 1.02 : 0.76 + random() * 0.17, random() < 0.05 ? 1 : 0);
  }

  const mottleA = valueNoise(5, random);
  const mottleB = valueNoise(23, random);
  const out: FibreTile = { light: new Uint8Array(n), shade: new Uint8Array(n), heather: new Uint8Array(n) };
  for (let y = 0; y < FIBRE_TILE; y++) {
    for (let x = 0; x < FIBRE_TILE; x++) {
      const o = y * FIBRE_TILE + x;
      const u = x / FIBRE_TILE;
      const v = y / FIBRE_TILE;
      const nap = 1 + mottleA(u, v) * 0.008 + mottleB(u, v) * 0.018 + (random() - 0.5) * 0.035;
      out.light[o] = Math.max(0, Math.min(255, light[o]! * 255));
      // Stored at half scale so brighter-than-dye values (up to 2x) survive.
      out.shade[o] = Math.max(0, Math.min(255, shade[o]! * nap * 127.5));
      out.heather[o] = Math.max(0, Math.min(255, heather[o]! * 255));
    }
  }
  return out;
}

let shared: FibreTile | null = null;

/** Seeded, so every load (and every screenshot baseline) gets the same sheet of wool. */
export function getFibreTile(): FibreTile {
  shared ??= buildFibreTile(createRng(0xfe17));
  return shared;
}

export type Rgb = readonly [number, number, number];
export const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const css = (c: Rgb, alpha = 1) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${alpha})`;
/** The colour every light fibre leans to: undyed wool. */
export const UNDYED: Rgb = [255, 249, 236];

/** Side of a dyed sheet in device pixels: twice the fibre tile, so big surfaces do not show a pattern. */
export const SHEET_TILE = FIBRE_TILE * 2;

/**
 * A seamless, opaque sheet of one dye. `nap` scales the fibre contrast (the sea stays calmer than props).
 * Two readings of the fibre tile, one of them turned a quarter, are felted into each other along
 * wandering borders: the swirls of the tile never line up, so no repeat is visible on a wide sea.
 */
export function dyedSheet(color: number, nap = 1): HTMLCanvasElement {
  const { light, shade, heather } = getFibreTile();
  const [r, gr, b] = rgb(color);
  const dyed = new Uint8ClampedArray(light.length * 3);
  for (let i = 0; i < light.length; i++) {
    const l = (light[i]! / 255) * nap;
    const s = 1 + (shade[i]! / 127.5 - 1) * nap;
    const h = (heather[i]! / 255) * 0.16 * nap;
    dyed[i * 3] = (r + (UNDYED[0] - r) * l + (b - r) * h) * s;
    dyed[i * 3 + 1] = (gr + (UNDYED[1] - gr) * l + (r - gr) * h) * s;
    dyed[i * 3 + 2] = (b + (UNDYED[2] - b) * l + (gr - b) * h) * s;
  }

  const size = SHEET_TILE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(size, size);
  const d = image.data;
  const patch = valueNoise(7, createRng(0x5ea));
  // The borders wander slowly: they are read every 8 px and held for two rows.
  const blend = new Float32Array(size / 8);
  for (let y = 0; y < size; y++) {
    if (y % 2 === 0) for (let i = 0; i < blend.length; i++) blend[i] = Math.max(0, Math.min(1, 0.5 + patch((i * 8) / size, y / size) * 2.2));
    const row = (y & MASK) * FIBRE_TILE;
    const column = (77 - y) & MASK;
    for (let x = 0; x < size; x++) {
      const from = blend[x >> 3]!;
      const k = from + ((blend[((x >> 3) + 1) % blend.length]! - from) * (x & 7)) / 8;
      const p = (row + (x & MASK)) * 3;
      const q = (((x + 201) & MASK) * FIBRE_TILE + column) * 3;
      const o = (y * size + x) * 4;
      d[o] = dyed[p]! + (dyed[q]! - dyed[p]!) * k;
      d[o + 1] = dyed[p + 1]! + (dyed[q + 1]! - dyed[p + 1]!) * k;
      d[o + 2] = dyed[p + 2]! + (dyed[q + 2]! - dyed[p + 2]!) * k;
      d[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** The same fibres on a transparent ground: CSS lays it over any swatch colour without blend modes. */
export function fibreOverlay(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FIBRE_TILE;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(FIBRE_TILE, FIBRE_TILE);
  const { light, shade } = getFibreTile();
  const d = image.data;
  for (let i = 0; i < light.length; i++) {
    // Calmer than on props: this one carries text and mostly sits on dark swatches.
    const l = (light[i]! / 255) * 0.72;
    const s = Math.min(1, shade[i]! / 127.5);
    // out = dye*(1-l)*s + white*l*s, written as a normal "source over" pixel.
    const a = 1 - (1 - l) * s;
    const k = a > 0 ? (l * s) / a : 0;
    d[i * 4] = UNDYED[0] * k;
    d[i * 4 + 1] = UNDYED[1] * k;
    d[i * 4 + 2] = UNDYED[2] * k;
    d[i * 4 + 3] = a * 255;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
