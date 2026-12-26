import type { Kiln, Mask } from '../../clay/kiln';

export type Draw = (g: CanvasRenderingContext2D) => void;

export interface PieceOptions {
  color: number;
  seed: number;
  /** Radius of the rounded edge, in units. */
  edge: number;
  /** Depth of prints and of slow lumps, in units. */
  skin?: number;
  lump?: number;
  spacing?: number;
  /** Size of the fingerprint tile, and of the pattern when it must repeat. */
  tile?: number;
  period?: readonly [number, number];
  /** How high the piece lies: length of its shadow. 0 has none. */
  lift?: number;
  /** Negative presses the piece in. */
  swell?: number;
}

/**
 * A small modelling board for flat pieces: an outline is drawn, the kiln swells and lights it, and it
 * is laid on the pieces below with a shadow. Coordinates are CSS pixels, `unit` device pixels each.
 */
export class Board {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;

  constructor(
    private readonly kiln: Kiln,
    readonly width: number,
    readonly height: number,
    readonly unit: number,
    private readonly originX = 0,
    private readonly originY = 0,
  ) {
    this.canvas = canvas(width * unit, height * unit);
    this.g = context(this.canvas);
  }

  /** `draw` fills the outline in any opaque colour. */
  press(draw: Draw, o: PieceOptions) {
    const { unit, canvas: { width, height } } = this;
    const stencil = canvas(width, height);
    const s = context(stencil);
    s.scale(unit, unit);
    s.translate(this.originX, this.originY);
    s.lineJoin = s.lineCap = 'round';
    draw(s);
    const tile = (o.tile ?? 160) * unit;
    const period = o.period ?? [width / unit + 64, height / unit + 64];
    const lit = this.kiln.relief(alphaOf(s, width, height), {
      color: o.color,
      edge: o.edge * unit,
      skin: (o.skin ?? 2.4) * unit,
      tile,
      shift: [(o.seed * 0.371) % 1, (o.seed * 0.617) % 1],
      lump: (o.lump ?? 1) * unit,
      spacing: (o.spacing ?? 30) * unit,
      period: [period[0] * unit, period[1] * unit],
      swell: o.swell ?? 1,
      seed: o.seed,
    });
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.putImageData(new ImageData(lit, width, height), 0, 0);
    const { g } = this;
    g.save();
    if (o.lift) {
      g.shadowColor = 'rgb(24 12 20 / 0.5)';
      g.shadowBlur = o.lift * 1.5 * unit;
      g.shadowOffsetX = o.lift * 0.65 * unit;
      g.shadowOffsetY = o.lift * 0.92 * unit;
    }
    g.drawImage(stencil, 0, 0);
    g.restore();
    return this;
  }
}

function canvas(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

function context(c: HTMLCanvasElement) {
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('No 2D canvas for the clay of the interface');
  return g;
}

function alphaOf(g: CanvasRenderingContext2D, width: number, height: number): Mask {
  const { data } = g.getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3]!;
  return { width, height, data: mask };
}

/** Filled outline through points. */
export const fill = (g: CanvasRenderingContext2D, points: ReadonlyArray<readonly [number, number]>) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};

/** Circle that a hand rolled: never quite round. */
export const lump = (x: number, y: number, r: number, uneven: number, seed: number): Array<[number, number]> =>
  Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const k = r + uneven * (0.6 * Math.sin(a * 3 + seed) + 0.4 * Math.sin(a * 5 + seed * 2.3));
    return [x + Math.cos(a) * k, y + Math.sin(a) * k];
  });

/**
 * Rounded rectangle whose sides bulge a little. The bulges start and end at the slice borders
 * (`corner` from each end), so nine-slice edges join without a step.
 */
export function slab(x: number, y: number, w: number, h: number, r: number, corner: number, uneven: number, hand = 0): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const bulge = (at: number, from: number, to: number, k: number) => {
    const t = (at - from) / (to - from);
    return t <= 0 || t >= 1 ? 0 : uneven * (0.6 * Math.sin(t * Math.PI * 2) * Math.cos(k + hand) + 0.4 * Math.sin(t * Math.PI * (hand ? 3 + (Math.round(hand + k) % 3) : 4)) * (hand ? Math.sin(hand * 1.3 + k * 2) : 1));
  };
  const arc = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 14; i++) {
      const a = from + (i / 14) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  const steps = 60;
  arc(x + r, y + r, Math.PI);
  for (let i = 1; i < steps; i++) {
    const at = x + r + ((w - r * 2) * i) / steps;
    out.push([at, y + bulge(at, corner, x * 2 + w - corner, 1)]);
  }
  arc(x + w - r, y + r, -Math.PI / 2);
  for (let i = 1; i < steps; i++) {
    const at = y + r + ((h - r * 2) * i) / steps;
    out.push([x + w + bulge(at, corner, y * 2 + h - corner, 2), at]);
  }
  arc(x + w - r, y + h - r, 0);
  for (let i = 1; i < steps; i++) {
    const at = x + w - r - ((w - r * 2) * i) / steps;
    out.push([at, y + h + bulge(at, corner, x * 2 + w - corner, 0.3)]);
  }
  arc(x + r, y + h - r, Math.PI / 2);
  for (let i = 1; i < steps; i++) {
    const at = y + h - r - ((h - r * 2) * i) / steps;
    out.push([x + bulge(at, corner, y * 2 + h - corner, 4), at]);
  }
  return out;
}

/** The kiln's skin as a see-through tile: laid over any flat colour, it turns into clay. */
export function skinOverlay(kiln: Kiln, size: number, unit: number): HTMLCanvasElement {
  const c = canvas(size * unit, size * unit);
  const g = context(c);
  const n = c.width;
  const pixels = kiln.relief({ width: n, height: n, data: new Uint8Array(n * n).fill(255) }, {
    color: 0x808080, edge: 0.01, skin: 0, tile: n, lump: 1.5 * unit, spacing: 32 * unit, period: [n, n], seed: 4,
  });
  let mean = 0;
  for (let i = 0; i < pixels.length; i += 4) mean += pixels[i + 1]!;
  mean /= pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const off = pixels[i + 1]! - mean;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = off > 0 ? 255 : 12;
    pixels[i + 3] = Math.min(150, Math.abs(off) * (off > 0 ? 1.1 : 2.1));
  }
  g.putImageData(new ImageData(pixels, n, n), 0, 0);
  return c;
}
