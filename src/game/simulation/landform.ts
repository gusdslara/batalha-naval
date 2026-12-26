import type { IslandConfig } from '../config/gameplay';
import { KINDS, specOf, type Clay, type Coil, type Loot, type SheetPlan, type ThingPlan, type ThingType } from '../config/islandKinds';
import { clamp } from './math';
import { createRng } from './random';

/**
 * The shape of an island, worked out once from its kind and seed: the distance to its shore, the
 * height of its ground and what that ground is made of, on a grid, and the things that stand on it.
 * All of it in the island's own frame, around its middle and before it is turned. Nothing in here
 * changes during a match; what shots do to an island is kept in terrain.ts.
 */

/** Distance between two nodes of the grid. */
export const CELL = 8;
/** Sea around the land that the grid still knows about. */
const APRON = 96;
/** Width of the shallows: the pale rings that a hull scrapes over. */
export const SHALLOWS = 26;

export interface Sheet {
  top: number;
  lip: number;
  clay: SheetPlan['clay'];
  color: number;
  /** The sheet it lies on, or -1. */
  on: number;
  /** Signed distance to its outline at every node, negative on the sheet. */
  d: Float32Array;
}

export interface Form {
  /** The same text always means the same form. */
  readonly key: string;
  cols: number;
  rows: number;
  /** Place of node 0. */
  x0: number;
  z0: number;
  /** Signed distance to the shore, negative on land. */
  shore: Float32Array;
  /** Height of the untouched ground; negative under water. */
  height: Float32Array;
  /** Index of the sheet that shows at every node, or 255 in the water. */
  face: Uint8Array;
  sheets: Sheet[];
  things: ThingPlan[];
  /** Radius of the circle around the middle that holds all the land. */
  reach: number;
  /** Points all along the shore (x, z, x, z…), about a node apart. */
  rim: Float32Array;
}

const forms = new Map<string, Form>();
const byConfig = new WeakMap<IslandConfig, Form>();
/** More than any sea has, times a few seas. */
const KEPT = 160;

export const kindOf = (island: IslandConfig) => island.kind ?? 'mesa';

export function formOf(island: IslandConfig): Form {
  let form = byConfig.get(island);
  if (form) return form;
  const key = kindOf(island) + ':' + (island.seed ?? 0) + ':' + island.width + 'x' + island.height + (island.cornerRadius === undefined ? '' : ':' + island.cornerRadius);
  form = forms.get(key);
  if (!form) {
    form = makeForm(island, key);
    if (forms.size >= KEPT) forms.delete(forms.keys().next().value!);
    forms.set(key, form);
  }
  byConfig.set(island, form);
  return form;
}

/* ------------------------------------------------------------------ outlines */

function hash(x: number, y: number, seed: number): number {
  let h = (seed + Math.imul(x, 0x8da6b343) + Math.imul(y, 0xd8163841)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2147483648 - 1;
}
const fade = (t: number) => t * t * (3 - 2 * t);
/** Smooth noise from -1 to 1. */
function noise(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = fade(x - i);
  const v = fade(y - j);
  const top = hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u;
  const low = hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u;
  return top * (1 - v) + low * v;
}

function toCoil(c: Coil, x: number, z: number): number {
  const dx = c.x2 - c.x1;
  const dz = c.z2 - c.z1;
  const long = dx * dx + dz * dz;
  const t = long === 0 ? 0 : clamp(((x - c.x1) * dx + (z - c.z1) * dz) / long, 0, 1);
  const ex = x - c.x1 - dx * t;
  const ez = z - c.z1 - dz * t;
  return Math.sqrt(ex * ex + ez * ez) - (c.r1 + (c.r2 - c.r1) * t);
}

const roundBox = (x: number, z: number, hx: number, hz: number, corner: number) => {
  const qx = Math.abs(x) - hx + corner;
  const qz = Math.abs(z) - hz + corner;
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  return Math.min(Math.max(qx, qz), 0) + Math.sqrt(ox * ox + oz * oz) - corner;
};

/** Nodes around a sheet that still know their distance to it. */
const NEAR = 5;

/** Pressed together with a soft seam. */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/**
 * Turns values that only have the right sign and slope near zero into true distances. Nodes beside the
 * outline know their nearest point on it; the others take the best of what their neighbours know.
 */
function measure(f: Float32Array, cols: number, rows: number, whole: boolean): Float32Array {
  const n = cols * rows;
  // A sheet in the middle of an island is only asked about near itself: the rest is simply far away.
  let [i0, i1, j0, j1] = [cols, 0, rows, 0];
  for (let k = 0; k < n; k++) {
    if (!whole && f[k]! >= 0) continue;
    const i = k % cols;
    const j = (k - i) / cols;
    if (i < i0) i0 = i;
    if (i > i1) i1 = i;
    if (j < j0) j0 = j;
    if (j > j1) j1 = j;
  }
  [i0, i1, j0, j1] = [Math.max(1, i0 - NEAR), Math.min(cols - 2, i1 + NEAR), Math.max(1, j0 - NEAR), Math.min(rows - 2, j1 + NEAR)];
  const px = new Float32Array(n).fill(1e6);
  const pz = new Float32Array(n).fill(1e6);
  const best = new Float32Array(n).fill(1e12);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * cols + i;
      const v = f[k]!;
      const gx = (f[k + 1]! - f[k - 1]!) / (2 * CELL);
      const gz = (f[k + cols]! - f[k - cols]!) / (2 * CELL);
      const slope = Math.max(0.25, Math.sqrt(gx * gx + gz * gz));
      const near = v / slope;
      if (Math.abs(near) > CELL * 1.5) continue;
      px[k] = i * CELL - (near * gx) / slope;
      pz[k] = j * CELL - (near * gz) / slope;
      best[k] = near * near;
    }
  }
  const look = (k: number, other: number, x: number, z: number) => {
    if (best[other]! >= 1e12) return;
    const ox = px[other]!;
    const oz = pz[other]!;
    const d = (x - ox) * (x - ox) + (z - oz) * (z - oz);
    if (d < best[k]!) {
      best[k] = d;
      px[k] = ox;
      pz[k] = oz;
    }
  };
  for (let j = j0; j <= j1; j++) {
    const z = j * CELL;
    for (let i = i0; i <= i1; i++) {
      const k = j * cols + i;
      look(k, k - 1, i * CELL, z);
      look(k, k - cols, i * CELL, z);
      look(k, k - cols - 1, i * CELL, z);
      look(k, k - cols + 1, i * CELL, z);
    }
    for (let i = i1; i >= i0; i--) look(j * cols + i, j * cols + i + 1, i * CELL, z);
  }
  for (let j = j1; j >= j0; j--) {
    const z = j * CELL;
    for (let i = i1; i >= i0; i--) {
      const k = j * cols + i;
      look(k, k + 1, i * CELL, z);
      look(k, k + cols, i * CELL, z);
      look(k, k + cols - 1, i * CELL, z);
      look(k, k + cols + 1, i * CELL, z);
    }
    for (let i = i0; i <= i1; i++) look(j * cols + i, j * cols + i - 1, i * CELL, z);
  }
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) out[k] = (f[k]! < 0 ? -1 : 1) * Math.min(400, Math.sqrt(best[k]!));
  // The frame of the grid was never swept from outside.
  for (let i = 0; i < cols; i++) {
    out[i] = out[i + cols]! + CELL;
    out[(rows - 1) * cols + i] = out[(rows - 2) * cols + i]! + CELL;
  }
  for (let j = 0; j < rows; j++) {
    out[j * cols] = out[j * cols + 1]! + CELL;
    out[j * cols + cols - 1] = out[j * cols + cols - 2]! + CELL;
  }
  return out;
}

/** Value between the nodes; the edge value outside of the grid. */
export function read(grid: Float32Array, form: { cols: number; rows: number; x0: number; z0: number }, x: number, z: number): number {
  const u = clamp((x - form.x0) / CELL, 0, form.cols - 1.001);
  const v = clamp((z - form.z0) / CELL, 0, form.rows - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fx = u - i;
  const k = j * form.cols + i;
  const top = grid[k]! + (grid[k + 1]! - grid[k]!) * fx;
  const low = grid[k + form.cols]! + (grid[k + form.cols + 1]! - grid[k + form.cols]!) * fx;
  return top + (low - top) * (v - j);
}

/** Height of a sheet at a depth `s` behind its edge: a rounded lip, then flat. */
export const lipped = (top: number, lip: number, s: number) => (s >= lip ? top : top - lip + Math.sqrt(Math.max(0, lip * lip - (lip - s) ** 2)));

/* ------------------------------------------------------------------ the whole island */

function makeForm(island: IslandConfig, key: string): Form {
  const { width: w, height: h } = island;
  const seed = island.seed ?? 0;
  const plan = KINDS[kindOf(island)];
  const plans = plan.sheets(w, h, createRng(seed ^ 0x51ab7));
  if (island.cornerRadius !== undefined && plans[0]!.box) plans[0]!.box.corner = island.cornerRadius;
  const cols = Math.ceil((w + APRON * 2) / CELL) + 1;
  const rows = Math.ceil((h + APRON * 2) / CELL) + 1;
  const frame = { cols, rows, x0: (-(cols - 1) * CELL) / 2, z0: (-(rows - 1) * CELL) / 2 };
  const n = cols * rows;

  const sheets: Sheet[] = [];
  plans.forEach((p, index) => {
    const f = new Float32Array(n);
    const wobble = p.wobble ?? 0;
    const noted = seed * 31 + index * 977;
    const inner = p.within && sheets[p.within.sheet]!.d;
    for (let j = 0; j < rows; j++) {
      const z = frame.z0 + j * CELL;
      for (let i = 0; i < cols; i++) {
        const x = frame.x0 + i * CELL;
        const k = j * cols + i;
        if (inner && inner[k]! > 24) {
          f[k] = inner[k]!; // far off the sheet below: no need to look
          continue;
        }
        let d = p.box ? roundBox(x - p.box.x, z - p.box.z, p.box.hx, p.box.hz, p.box.corner) : 1e3;
        for (const coil of p.add) d = d === 1e3 ? toCoil(coil, x, z) : melt(d, toCoil(coil, x, z), 34);
        // The land never leaves the box it was given.
        if (index === 0 && !p.box) d = Math.max(d, roundBox(x, z, w / 2 - wobble, h / 2 - wobble, Math.min(w, h) * 0.4));
        // Only the outline shows where the hand strayed: far from there the plain shape says enough.
        const near = wobble * 1.2 + 14 - Math.abs(d);
        if (wobble && near > 0) d += wobble * Math.min(1, near / 12) * (0.72 * noise(x / 62, z / 62, noted) + 0.42 * noise(x / 27, z / 27, noted + 5));
        for (const cut of p.cut ?? []) d = -melt(-d, toCoil(cut, x, z), 20);
        if (inner) d = Math.max(d, inner[k]! + p.within!.by);
        f[k] = d;
      }
    }
    sheets.push({ top: p.top, lip: p.lip, clay: p.clay, color: p.color, on: p.within?.sheet ?? -1, d: p.box && !wobble && !inner ? f : measure(f, cols, rows, index === 0) });
  });

  const shore = sheets[0]!.d;
  const height = new Float32Array(n);
  const face = new Uint8Array(n).fill(255);
  const rim: number[] = [];
  let reach = 0;
  for (let k = 0; k < n; k++) {
    // The bottom falls away slowly in the shallows and is gone behind them.
    let top = shore[k]! < 0 ? 0 : -Math.min(30, shore[k]! * 0.55);
    sheets.forEach((sheet, index) => {
      if (sheet.d[k]! >= 0) return;
      const at = lipped(sheet.top, sheet.lip, -sheet.d[k]!);
      if (at < top) return;
      top = at;
      face[k] = index;
    });
    height[k] = top;
    const [i, j] = [k % cols, Math.floor(k / cols)];
    const [x, z] = [frame.x0 + i * CELL, frame.z0 + j * CELL];
    const cross = (other: number, dx: number, dz: number) => {
      const [a, b] = [shore[k]!, shore[other]!];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      const [px, pz] = [x + dx * t, z + dz * t];
      rim.push(px, pz);
      reach = Math.max(reach, Math.hypot(px, pz));
    };
    if (i < cols - 1) cross(k + 1, CELL, 0);
    if (j < rows - 1) cross(k + cols, 0, CELL);
  }

  const things: ThingPlan[] = [];
  const rng = createRng(seed ^ 0x2f6e2b1);
  const inside = (sheet: number, x: number, z: number) => (sheet < sheets.length ? -read(sheets[sheet]!.d, frame, x, z) : -1e3);
  const footprint = (type: ThingType, size: number) => {
    const spec = specOf(type);
    return ((spec.radius || 8) + (spec.long ?? 0)) * size;
  };
  const free = (type: ThingType, x: number, z: number, size: number, apart: number) =>
    things.every((other) => {
      const both = footprint(type, size) + footprint(other.type, other.size);
      return Math.hypot(other.x - x, other.z - z) > (other.type === type ? Math.max(both, apart) : both + 3);
    });
  const put = (type: ThingType, x: number, z: number, more: { turn?: number; size?: number; loot?: Loot; force?: boolean } = {}) => {
    const size = more.size ?? 1;
    const solid = specOf(type).radius > 0;
    // Nothing that ships could bump into: solid things keep their feet dry.
    if (!more.force && inside(0, x, z) < (solid ? Math.min(20, specOf(type).radius * size * 0.8) : 5)) return false;
    things.push({ type, x, z, turn: more.turn ?? rng() * Math.PI * 2, size, ...(more.loot ? { loot: more.loot } : {}) });
    return true;
  };
  plan.furnish({
    w,
    h,
    rng,
    inside,
    put,
    scatter: (type, count, sheet, by, more = {}) => {
      let placed = 0;
      for (let tries = 0; tries < count * 14 && placed < count; tries++) {
        const x = (rng() - 0.5) * w;
        const z = (rng() - 0.5) * h;
        const roll = rng();
        const size = more.size ? more.size[0] + rng() * (more.size[1] - more.size[0]) : 1;
        if (inside(sheet, x, z) < by || (more.where && !more.where(x, z)) || !free(type, x, z, size, more.apart ?? 0)) continue;
        if (put(type, x, z, { size, ...(more.loot && roll < (more.chance ?? 1) ? { loot: more.loot } : {}) })) placed++;
      }
      return placed;
    },
  });

  return { key, ...frame, shore, height, face, sheets, things, reach, rim: new Float32Array(rim) };
}

/** What the untouched ground is made of at a spot of the island's own frame, or null in the water. */
export function clayAt(form: Form, x: number, z: number): Exclude<Clay, 'wood' | 'leaf' | 'cloth'> | null {
  const i = Math.round(clamp((x - form.x0) / CELL, 0, form.cols - 1));
  const j = Math.round(clamp((z - form.z0) / CELL, 0, form.rows - 1));
  const face = form.face[j * form.cols + i]!;
  return face === 255 ? null : form.sheets[face]!.clay;
}
