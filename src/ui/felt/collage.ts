import { createRng } from '../../game/simulation/random';
import { css, FIBRE_TILE, getFibreTile, mix, rgb, scale, UNDYED, type Rgb } from './fibres';
import { resample, type Outline, type Sampled } from './shapes';

/** Lamp direction (towards the light, screen space). Matches STAGE_LIGHT in the renderer. */
const LAMP_X = -0.66;
const LAMP_Y = -0.75;
const TILE_MASK = FIBRE_TILE - 1;

export interface PieceOptions {
  color: number;
  seed: number;
  /** Holes and bites cut out of the piece (their rims get fuzz too). */
  cuts?: readonly Outline[];
  /** Distance to the layer below in device pixels; drives the shadow. 0 = no shadow. */
  lift?: number;
  /** Visible thickness of the sheet, in device pixels. */
  thick?: number;
  /** false for pieces that rotate in the game: rim light and shadow stay symmetric. */
  lamp?: boolean;
  /** Length multiplier of the edge fuzz: 1 on big props, less on small ones. */
  fuzz?: number;
  /** Strength of the shadow, 1 by default. */
  shade?: number;
  /** Contrast of the surface fibres. */
  nap?: number;
  /** Another set of loose edge fibres on the same piece (stop-motion boil). */
  take?: number;
  /** Share of fringe fibres that hang out long. 0 for skins that repeat: the eye finds a repeated stray. */
  strays?: number;
  /** Loose wool instead of a pressed sheet: how much cover is lost towards the rim, 0..1. */
  soft?: number;
  /** Extra dye laid over the finished cloth and kept inside the cut (volume, faded hems). In units. */
  paint?: (g: CanvasRenderingContext2D) => void;
}

/** Turns an alpha mask into a cut piece of felt: dyed wool, soft rim, and fibres crossing the edge. */
export function cutFelt(mask: HTMLCanvasElement, o: PieceOptions): HTMLCanvasElement {
  const w = mask.width;
  const h = mask.height;
  const g = mask.getContext('2d', { willReadFrequently: true })!;
  const image = g.getImageData(0, 0, w, h);
  const d = image.data;
  const n = w * h;
  const random = createRng(o.seed * 7919 + 17);
  const fuzz = o.fuzz ?? 1;
  const nap = o.nap ?? 1;
  const lamp = o.lamp !== false;
  const strays = o.strays ?? 0.035;
  const soft = o.soft ?? 0;
  const dye = rgb(o.color);
  const luma = (dye[0] * 0.3 + dye[1] * 0.59 + dye[2] * 0.11) / 255;

  // Distance to the cut, positive inside. Only a narrow band matters, so every edge pixel stamps a
  // small disc of distances instead of sweeping the whole piece.
  const rim = 8 * Math.max(0.55, fuzz);
  const reach = Math.ceil(rim) + 1;
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) dist[i] = d[i * 4 + 3]! >= 128 ? reach : -reach;
  const stampAt: number[] = [];
  const stampBy: number[] = [];
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const away = Math.hypot(x, y);
      if (away >= reach) continue;
      stampAt.push(y * w + x);
      stampBy.push(away);
    }
  }
  const at0 = Int32Array.from(stampAt);
  const by0 = Float32Array.from(stampBy);
  // Pieces are always padded by more than `reach`, so a stamp never leaves the canvas.
  for (let y = reach; y < h - reach; y++) {
    for (let x = reach; x < w - reach; x++) {
      const i = y * w + x;
      if (dist[i]! < 0 || (dist[i - 1]! > 0 && dist[i + 1]! > 0 && dist[i - w]! > 0 && dist[i + w]! > 0)) continue;
      for (let s = 0; s < at0.length; s++) {
        const j = i + at0[s]!;
        const v = dist[j]!;
        const away = by0[s]!;
        if (v > 0) {
          if (away + 0.5 < v) dist[j] = away + 0.5;
        } else if (0.5 - away > v) dist[j] = 0.5 - away;
      }
    }
  }

  const { light, shade, heather } = getFibreTile();
  const ox = Math.floor(random() * FIBRE_TILE);
  const oy = Math.floor(random() * FIBRE_TILE);
  const turned = random() < 0.5;
  const haze = 1.3 * fuzz;
  const loose = createRng(o.seed * 31337 + (o.take ?? 0) * 977 + 5);
  const edge: number[] = [];
  const at = (x: number, y: number) => dist[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]!;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = i * 4;
      const s = dist[i]!;
      if (s < -5) {
        d[k + 3] = 0;
        continue;
      }
      const t = turned ? (((x + oy) & TILE_MASK) * FIBRE_TILE + ((y + ox) & TILE_MASK)) : (((y + oy) & TILE_MASK) * FIBRE_TILE + ((x + ox) & TILE_MASK));
      let l = (light[t]! / 255) * nap * (0.5 + luma * 0.6);
      let m = 1 + (shade[t]! / 127.5 - 1) * nap;
      const q = (heather[t]! / 255) * 0.16 * nap;
      if (s < rim) {
        // The pressed sheet rounds over at the cut: soft wrapped light, never a hard bevel.
        const f = (1 - Math.max(0, s) / rim) ** 2;
        const gx = at(x + 2, y) - at(x - 2, y);
        const gy = at(x, y + 2) - at(x, y - 2);
        const len = Math.hypot(gx, gy) || 1;
        const lit = lamp ? -(gx * LAMP_X + gy * LAMP_Y) / len : 0.35;
        m *= 1 + f * lit * 0.17;
        l += f * (0.05 + (1 - luma) * 0.05);
        if (s > 0 && s < 1.5 && len > 0) edge.push(x, y, -gx / len, -gy / len);
      }
      d[k] = (dye[0] + (UNDYED[0] - dye[0]) * l + (dye[2] - dye[0]) * q) * m;
      d[k + 1] = (dye[1] + (UNDYED[1] - dye[1]) * l + (dye[0] - dye[1]) * q) * m;
      d[k + 2] = (dye[2] + (UNDYED[2] - dye[2]) * l + (dye[1] - dye[2]) * q) * m;
      if (s <= 0) d[k + 3] = Math.max(d[k + 3]!, 105 * Math.exp((s + 0.5) / haze));
      if (soft && s < rim) d[k + 3] = d[k + 3]! * (1 - soft * (1 - Math.max(0, s) / rim));
    }
  }
  g.putImageData(image, 0, 0);

  // Loose fibres: many short ones and a few strays, rooted inside and crossing the cut.
  const tones: Array<{ color: Rgb; alpha: number; path: Path2D }> = [
    { color: scale(dye, 0.66), alpha: 0.42, path: new Path2D() },
    { color: scale(dye, 0.86), alpha: 0.6, path: new Path2D() },
    { color: mix(dye, UNDYED, 0.12), alpha: 0.65, path: new Path2D() },
    { color: mix(dye, UNDYED, 0.38), alpha: 0.6, path: new Path2D() },
  ];
  const root = Math.min(1.5, 2.5 * fuzz);
  for (let i = 0; i < edge.length; i += 4) {
    const x = edge[i]!;
    const y = edge[i + 1]!;
    const nx = edge[i + 2]!;
    const ny = edge[i + 3]!;
    const lit = lamp ? nx * LAMP_X + ny * LAMP_Y : 0.28;
    const tufts = loose() < 0.35 ? 2 : 1;
    for (let j = 0; j < tufts; j++) {
      if (loose() > 0.85) continue;
      const stray = loose() < strays;
      const a = Math.atan2(ny, nx) + (loose() - 0.5) * 2.8;
      const len = (stray ? 6 + loose() * 6 : 1.4 + loose() * loose() * 5) * fuzz + root;
      const bend = (loose() - 0.5) * (stray ? 9 : 3.4) * fuzz;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const rx = x + 0.5 - nx * root;
      const ry = y + 0.5 - ny * root;
      const pick = loose() + lit * 0.45;
      const tone = tones[pick < 0.18 ? 0 : pick < 0.48 ? 1 : pick < 0.86 ? 2 : 3]!;
      tone.path.moveTo(rx, ry);
      tone.path.quadraticCurveTo(rx + cx * len * 0.5 - cy * bend, ry + cy * len * 0.5 + cx * bend, rx + cx * len, ry + cy * len);
    }
  }
  g.lineCap = 'round';
  g.lineWidth = 0.85;
  for (const tone of tones) {
    g.strokeStyle = css(tone.color, tone.alpha);
    g.stroke(tone.path);
  }
  return mask;
}

export interface YarnOptions {
  color: number;
  /** Device pixels. */
  width: number;
  dash: number;
  gap: number;
  seed?: number;
  closed?: boolean;
  /** Leaves a stitch out where the cloth is gone (point in units). */
  skip?: (x: number, y: number) => boolean;
}

/**
 * A little table of felt: pieces are cut, stacked with contact shadows and sewn down. Coordinates are
 * in caller units; `unit` converts them to device pixels, so fibres stay one pixel wide at any size.
 */
export class Collage {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly unit: number,
    private originX = 0,
    private originY = 0,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.max(1, Math.ceil(width * unit));
    this.canvas.height = Math.max(1, Math.ceil(height * unit));
    // Kept in main memory: many small draws, then one upload to WebGL (or one encode for CSS).
    this.g = this.canvas.getContext('2d', { willReadFrequently: true })!;
  }

  /** Moves the origin: what follows is drawn this much further right and down. */
  shift(dx: number, dy: number): this {
    this.originX += dx;
    this.originY += dy;
    return this;
  }

  private x(v: number) {
    return (v + this.originX) * this.unit;
  }
  private y(v: number) {
    return (v + this.originY) * this.unit;
  }

  private path(o: Outline, dx = 0, dy = 0) {
    const p = new Path2D();
    o.forEach(([x, y], i) => (i ? p.lineTo(this.x(x) - dx, this.y(y) - dy) : p.moveTo(this.x(x) - dx, this.y(y) - dy)));
    p.closePath();
    return p;
  }

  /** Cuts one piece (one or more outlines of the same sheet) and lays it on the pile. */
  piece(outlines: Outline | readonly Outline[], o: PieceOptions): this {
    const list = (typeof (outlines[0] as Outline)[0] === 'number' ? [outlines] : outlines) as readonly Outline[];
    const pad = Math.ceil(18 * (o.fuzz ?? 1)) + 3;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const outline of list) {
      for (const [x, y] of outline) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    const left = Math.floor(this.x(x0)) - pad;
    const top = Math.floor(this.y(y0)) - pad;
    const mask = document.createElement('canvas');
    mask.width = Math.ceil(this.x(x1)) + pad - left;
    mask.height = Math.ceil(this.y(y1)) + pad - top;
    const m = mask.getContext('2d', { willReadFrequently: true })!;
    for (const outline of list) m.fill(this.path(outline, left, top));
    if (o.cuts?.length) {
      m.globalCompositeOperation = 'destination-out';
      for (const cut of o.cuts) m.fill(this.path(cut, left, top));
      m.globalCompositeOperation = 'source-over';
    }
    this.dye(cutFelt(mask, o), left, top, o);
    this.lay(mask, left, top, o);
    return this;
  }

  private dye(piece: HTMLCanvasElement, left: number, top: number, o: PieceOptions) {
    if (!o.paint) return;
    const g = piece.getContext('2d', { willReadFrequently: true })!;
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.setTransform(this.unit, 0, 0, this.unit, this.x(0) - left, this.y(0) - top);
    o.paint(g);
    g.restore();
  }

  /** Cuts a piece from anything that can be painted (letters, icons). The box is in units. */
  stencil(x: number, y: number, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, o: PieceOptions): this {
    const pad = Math.ceil(18 * (o.fuzz ?? 1)) + 3;
    const left = Math.floor(this.x(x)) - pad;
    const top = Math.floor(this.y(y)) - pad;
    const mask = document.createElement('canvas');
    mask.width = Math.ceil(w * this.unit) + pad * 2;
    mask.height = Math.ceil(h * this.unit) + pad * 2;
    const m = mask.getContext('2d', { willReadFrequently: true })!;
    m.setTransform(this.unit, 0, 0, this.unit, this.x(0) - left, this.y(0) - top);
    paint(m);
    m.setTransform(1, 0, 0, 1, 0, 0);
    this.dye(cutFelt(mask, o), left, top, o);
    this.lay(mask, left, top, o);
    return this;
  }

  /** Shadow, visible sheet edge, then the face. */
  lay(piece: HTMLCanvasElement, left: number, top: number, o: PieceOptions) {
    const { g } = this;
    const lift = o.lift ?? 0;
    const lamp = o.lamp !== false;
    if (lift > 0) {
      g.save();
      const shade = o.shade ?? 1;
      g.shadowColor = `rgb(10 14 22 / ${0.5 * shade})`;
      g.shadowBlur = Math.max(2, lift * 1.5);
      g.shadowOffsetX = lamp ? lift * 0.62 : 0;
      g.shadowOffsetY = lamp ? lift * 0.9 : 0;
      g.drawImage(piece, left, top);
      g.shadowColor = `rgb(10 14 22 / ${0.42 * shade})`;
      g.shadowBlur = 2.5;
      g.shadowOffsetX = lamp ? 1 : 0;
      g.shadowOffsetY = lamp ? 1.6 : 0;
      g.drawImage(piece, left, top);
      g.restore();
    }
    const thick = o.thick ?? 0;
    if (thick > 0) {
      const side = document.createElement('canvas');
      side.width = piece.width;
      side.height = piece.height;
      // In main memory like everything it meets: one GPU canvas in the pile costs a readback per piece.
      const s = side.getContext('2d', { willReadFrequently: true })!;
      s.drawImage(piece, 0, 0);
      s.globalCompositeOperation = 'source-atop';
      s.fillStyle = 'rgb(18 12 14 / 0.4)';
      s.fillRect(0, 0, side.width, side.height);
      for (let t = Math.ceil(thick); t > 0; t--) g.drawImage(side, left + t * 0.4, top + t);
    }
    g.drawImage(piece, left, top);
  }

  /** Twisted thread, one entry per stitch: device-pixel segments [ax, ay, bx, by]. */
  private thread(segments: ReadonlyArray<readonly [number, number, number, number]>, color: number, width: number, ends = true) {
    const { g } = this;
    const dye = rgb(color);
    const body = new Path2D();
    const crown = new Path2D();
    const ticks = new Path2D();
    const holes = new Path2D();
    for (const [ax, ay, bx, by] of segments) {
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const tx = (bx - ax) / len;
      const ty = (by - ay) / len;
      body.moveTo(ax, ay);
      body.lineTo(bx, by);
      const hx = LAMP_X * width * 0.2;
      const hy = LAMP_Y * width * 0.2;
      crown.moveTo(ax + tx * width * 0.3 + hx, ay + ty * width * 0.3 + hy);
      crown.lineTo(bx - tx * width * 0.3 + hx, by - ty * width * 0.3 + hy);
      if (ends) for (const [x, y] of [[ax, ay], [bx, by]] as const) {
        holes.moveTo(x + width * 0.72, y);
        holes.arc(x, y, width * 0.72, 0, Math.PI * 2);
      }
      if (width >= 2) {
        const half = width * 0.42;
        for (let k = width * 0.4; k < len; k += Math.max(1.7, width * 0.68)) {
          const x = ax + tx * k;
          const y = ay + ty * k;
          ticks.moveTo(x - ty * half - tx * half * 0.6, y + tx * half - ty * half * 0.6);
          ticks.lineTo(x + ty * half + tx * half * 0.6, y - tx * half + ty * half * 0.6);
        }
      }
    }
    g.save();
    g.lineCap = 'round';
    g.fillStyle = 'rgb(16 14 18 / 0.3)';
    g.fill(holes);
    g.translate(width * 0.3, width * 0.5);
    g.strokeStyle = 'rgb(12 14 20 / 0.36)';
    g.lineWidth = width * 1.15;
    g.stroke(body);
    g.translate(-width * 0.3, -width * 0.5);
    g.strokeStyle = css(scale(dye, 0.92));
    g.lineWidth = width;
    g.stroke(body);
    g.strokeStyle = css(mix(dye, UNDYED, 0.6), 0.75);
    g.lineWidth = Math.max(0.6, width * 0.4);
    g.stroke(crown);
    if (width >= 2) {
      g.strokeStyle = css(scale(dye, 0.55), 0.55);
      g.lineWidth = Math.max(0.55, width * 0.2);
      g.lineCap = 'butt';
      g.stroke(ticks);
    }
    g.restore();
  }

  /** Running stitch along an outline. Widths and lengths in device pixels, points in units. */
  sew(line: Outline, o: YarnOptions): this {
    const pts = line.map(([x, y]): [number, number] => [this.x(x), this.y(y)]);
    const samples = resample(pts, o.dash + o.gap, o.closed ?? true);
    const { skip } = o;
    return this.sewAt(skip ? samples.filter((p) => !skip(p.x / this.unit - this.originX, p.y / this.unit - this.originY)) : samples, o);
  }

  /** Running stitch centred on ready-made samples (device pixels). */
  sewAt(samples: readonly Sampled[], o: Omit<YarnOptions, 'gap' | 'closed' | 'skip'>): this {
    const random = createRng((o.seed ?? 1) * 104729);
    this.thread(
      samples.map((p) => {
        const len = (o.dash / 2) * (0.88 + random() * 0.24);
        const drift = (random() - 0.5) * o.width * 0.5;
        const tilt = (random() - 0.5) * 0.14;
        const tx = p.tx - p.ty * tilt;
        const ty = p.ty + p.tx * tilt;
        const x = p.x - p.ty * drift;
        const y = p.y + p.tx * drift;
        return [x - tx * len, y - ty * len, x + tx * len, y + ty * len] as const;
      }),
      o.color,
      o.width,
    );
    return this;
  }

  /** Blanket stitch: the thread that hugs a felt edge, with teeth pointing into the piece. */
  blanket(edge: Outline, o: { color: number; width: number; seed?: number; spacing: number; tooth: number }): this {
    const pts = edge.map(([x, y]): [number, number] => [this.x(x), this.y(y)]);
    const inward = pts.reduce((sum, [x, y], i) => sum + x * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * y, 0) > 0 ? 1 : -1;
    return this.blanketAt(resample(pts, o.spacing), inward, o);
  }

  /** Blanket stitch rooted on ready-made samples; `inward` is the side of the piece (1 = right of travel). */
  blanketAt(roots: readonly Sampled[], inward: number, o: { color: number; width: number; seed?: number; tooth: number; rail?: Outline }): this {
    const random = createRng((o.seed ?? 1) * 15485863);
    const teeth = roots.map((p) => {
      const lean = (random() - 0.5) * 0.22;
      const nx = (-p.ty + p.tx * lean) * inward;
      const ny = (p.tx + p.ty * lean) * inward;
      const len = o.tooth * (0.9 + random() * 0.2);
      return [p.x, p.y, p.x + nx * len, p.y + ny * len] as const;
    });
    const rail = o.rail ? o.rail.map(([x, y]) => ({ x: this.x(x), y: this.y(y) })) : roots;
    this.thread(rail.map((p, i) => {
      const q = rail[(i + 1) % rail.length]!;
      return [p.x, p.y, q.x, q.y] as const;
    }), o.color, o.width * 0.8, false);
    this.thread(teeth, o.color, o.width);
    return this;
  }

  /**
   * Carded wool that was never pressed into a sheet: loose strands combed along a line (points in
   * units, sizes in device pixels). `body` thins it out along the way, t in [0, 1].
   */
  roving(line: Outline, o: { color: number; width: number; count: number; length: number; alpha: number; seed: number; body?: (t: number) => number }): this {
    const { g } = this;
    const random = createRng(o.seed * 6151 + 3);
    const way = resample(line.map(([x, y]): [number, number] => [this.x(x), this.y(y)]), 1, false);
    const dye = rgb(o.color);
    const tones = [scale(dye, 0.8), dye, mix(dye, UNDYED, 0.55)].map((tone) => ({ tone, path: new Path2D() }));
    for (let i = 0; i < o.count; i++) {
      const t = random();
      const body = o.body?.(t) ?? 1;
      if (random() > body) continue;
      const p = way[Math.min(way.length - 1, Math.floor(t * way.length))]!;
      const side = (random() + random() + random() - 1.5) * 0.9 * o.width * (0.35 + 0.65 * body);
      const a = Math.atan2(p.ty, p.tx) + (random() - 0.5) * 0.7;
      const len = o.length * (0.5 + random() * 0.8);
      const bend = (random() - 0.5) * len * 0.5;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const x = p.x - p.ty * side - (cx * len) / 2;
      const y = p.y + p.tx * side - (cy * len) / 2;
      const { path } = tones[Math.floor(random() * 2.99)]!;
      path.moveTo(x, y);
      path.quadraticCurveTo(x + (cx * len) / 2 - cy * bend, y + (cy * len) / 2 + cx * bend, x + cx * len, y + cy * len);
    }
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 0.95;
    for (const { tone, path } of tones) {
      g.strokeStyle = css(tone, o.alpha);
      g.stroke(path);
    }
    g.restore();
    return this;
  }

  /** French knots: seeds, flowers, grit. */
  knots(points: Outline, color: number, radius: number): this {
    this.thread(points.map(([x, y]) => [this.x(x) - 0.3, this.y(y), this.x(x) + 0.3, this.y(y)] as const), color, radius * 2);
    return this;
  }

  /** Singes whatever is already on the pile around a point (shots leave burnt wool). */
  singe(x: number, y: number, radius: number, strength = 0.7): this {
    const { g } = this;
    const r = radius * this.unit;
    const grad = g.createRadialGradient(this.x(x), this.y(y), 0, this.x(x), this.y(y), r);
    grad.addColorStop(0, `rgb(24 15 12 / ${strength})`);
    grad.addColorStop(0.55, `rgb(24 15 12 / ${strength * 0.7})`);
    grad.addColorStop(1, 'rgb(24 15 12 / 0)');
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = grad;
    g.fillRect(this.x(x) - r, this.y(y) - r, r * 2, r * 2);
    g.restore();
    return this;
  }
}

/** Blurred black silhouette of a baked piece: the shadow it drops on the table. */
export function castShadow(source: HTMLCanvasElement, blur: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  // Draw the piece off-canvas so only its shadow lands inside.
  g.shadowColor = 'rgb(8 14 24)';
  g.shadowBlur = blur;
  g.shadowOffsetX = source.width * 2;
  g.drawImage(source, -source.width * 2, 0);
  return canvas;
}
