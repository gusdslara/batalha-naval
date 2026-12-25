import { Collage } from '../../../ui/felt/collage';
import { circle, handCut, roundRect, type Pt, type Sampled } from '../../../ui/felt/shapes';
import { FELT } from '../palette';

/**
 * Felt and thread for everything that marks the game rather than the sea: health strips, aim
 * threads, digits and the rope around the arena. Coordinates are world units, like props.ts.
 */
const detail = (unit: number) => Math.max(0.62, Math.min(1.25, unit / 1.35));

/* ------------------------------------------------------------------ health bars */

/** Room for fringe around a strip, in world units, and its height with that room. */
export const STRIP = { pad: 4, height: 16 } as const;

/** The full strip of one colour, laid on `bakeBarBacking`; the renderer crops it to the health left. */
export function bakeBarStrip(width: number, color: number, unit: number): HTMLCanvasElement {
  const { pad, height } = STRIP;
  const c = new Collage(width + pad * 2, height, unit, pad, height / 2);
  const k = detail(unit);
  c.piece(roundRect(0, -3.4, width, 6.8, 3), { color, seed: 781, thick: 0.8 * k, fuzz: 0.32 * k });
  return c.canvas;
}

/* ------------------------------------------------------------------ threads */

/** One seamless tile of red running stitch, drawn along x. Its width is a whole number of pixels. */
export const AIM_THREAD_HEIGHT = 10;
export function bakeAimThread(unit: number): HTMLCanvasElement {
  const period = Math.max(5, Math.round(11 * unit));
  const stitches = 10;
  const c = new Collage((period * stitches - 0.01) / unit, AIM_THREAD_HEIGHT, unit, 0, AIM_THREAD_HEIGHT / 2);
  const k = detail(unit);
  const y = (AIM_THREAD_HEIGHT / 2) * unit;
  c.sewAt(Array.from({ length: stitches }, (_, i): Sampled => ({ x: (i + 0.5) * period, y, tx: 1, ty: 0 })), { color: 0xd8483c, width: 2.3 * k, dash: period * 0.5, seed: 12 });
  return c.canvas;
}

/** Ring of red stitches that closes around the player while a shooter aims. */
export const RETICLE_RADIUS = 39;
export function bakeReticle(unit: number): HTMLCanvasElement {
  const half = RETICLE_RADIUS + 6;
  const c = new Collage(half * 2, half * 2, unit, half, half);
  const k = detail(unit);
  c.sew(circle(0, 0, RETICLE_RADIUS, 60), { color: 0xd8483c, width: 2.4 * k, dash: 7 * k, gap: 7 * k, seed: 13 });
  return c.canvas;
}

/* ------------------------------------------------------------------ arena limit */

/** Rope with sewn floats that marks the arena limit where open sea continues past it. */
export const ROPE_THICKNESS = 30;
export function bakeRope(axis: 'x' | 'y', unit: number): HTMLCanvasElement {
  const twist = Math.max(4, Math.round(9 * unit));
  const twists = 16;
  const tile = (twist * twists) / unit;
  const along = (twist * twists - 0.01) / unit;
  const half = ROPE_THICKNESS / 2;
  const c = axis === 'x' ? new Collage(along, ROPE_THICKNESS, unit, 0, half) : new Collage(ROPE_THICKNESS, along, unit, half, 0);
  const k = detail(unit);
  c.sewAt(
    Array.from({ length: twists }, (_, i): Sampled => {
      const at = (i + 0.5) * twist;
      return axis === 'x' ? { x: at, y: half * unit, tx: 1, ty: 0 } : { x: half * unit, y: at, tx: 0, ty: 1 };
    }),
    { color: FELT.thread, width: 3.4 * unit * 0.8, dash: twist * 0.82, seed: 14 },
  );
  const box = (a: number, b: number, w: number, h: number, r: number): Pt[] => (axis === 'x' ? roundRect(a, b, w, h, r) : roundRect(b, a, h, w, r));
  const mid = tile / 2;
  c.piece(handCut(box(mid - 13, -6.5, 26, 13, 6), 0.4, 18, 31), { color: FELT.red, seed: 793, lift: 3 * k, thick: 1.8 * k, fuzz: 0.55 * k });
  c.piece(box(mid - 4, -6.4, 8, 12.8, 1.5), { color: 0xf0e2c2, seed: 794, thick: 0.6 * k, fuzz: 0.35 * k });
  return c.canvas;
}

/** Buoy where two ropes meet. */
export function bakeBuoy(unit: number): HTMLCanvasElement {
  const c = new Collage(44, 44, unit, 22, 22);
  const k = detail(unit);
  c.piece(handCut(circle(0, 0, 12, 48), 0.5, 20, 32), { color: FELT.red, seed: 795, lift: 4 * k, thick: 2.4 * k, fuzz: 0.6 * k });
  c.piece(circle(0, 0, 6.2, 32), { color: 0xf0e2c2, seed: 796, lift: 1.5 * k, thick: k, fuzz: 0.4 * k });
  return c.canvas;
}

/* ------------------------------------------------------------------ digits and signs */

export const GLYPHS = '0123456789+-';
/** The medium weight: the holes of 8, 6 and 0 stay open once the dark sheet runs around them. */
export const GLYPH_FONT = '500 31px Fredoka';
const GLYPH_PAD = 9;

/** One character cut twice: cream (tinted by the renderer) on a dark sheet that keeps it readable. */
export function bakeGlyph(char: string, unit: number): { canvas: HTMLCanvasElement; advance: number } {
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = GLYPH_FONT;
  const advance = Math.max(8, probe.measureText(char).width);
  const w = advance + GLYPH_PAD * 2;
  const h = 28 + GLYPH_PAD * 2;
  const c = new Collage(w, h, unit, w / 2, h / 2);
  const k = detail(unit);
  const paint = (extra: number) => (g: CanvasRenderingContext2D) => {
    g.font = GLYPH_FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = extra;
    g.fillText(char, 0, 1.5);
    g.strokeText(char, 0, 1.5);
  };
  const seed = 800 + char.charCodeAt(0);
  c.stencil(-w / 2, -h / 2, w, h, paint(6), { color: FELT.threadDark, seed, lift: 1.6 * k, fuzz: 0.35 * k });
  c.stencil(-w / 2, -h / 2, w, h, paint(0.6), { color: 0xfff6e2, seed: seed + 1, thick: 0.9 * k, fuzz: 0.28 * k, nap: 0.7 });
  return { canvas: c.canvas, advance: advance + 1.5 };
}
