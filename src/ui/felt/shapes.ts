import { createRng } from '../../game/simulation/random';

/** Closed or open outlines as plain points: scissors follow them, needles follow them. */
export type Pt = readonly [number, number];
export type Outline = readonly Pt[];

const TAU = Math.PI * 2;

/** Outline through straight and cubic segments: [x, y] or [c1x, c1y, c2x, c2y, x, y]. */
export function trace(start: Pt, segments: ReadonlyArray<readonly number[]>, steps = 14): Pt[] {
  const out: Pt[] = [start];
  let [px, py] = start;
  for (const s of segments) {
    if (s.length === 2) {
      out.push([s[0]!, s[1]!]);
    } else {
      const [ax, ay, bx, by, x, y] = s as [number, number, number, number, number, number];
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const m = 1 - t;
        out.push([
          m * m * m * px + 3 * m * m * t * ax + 3 * m * t * t * bx + t * t * t * x,
          m * m * m * py + 3 * m * m * t * ay + 3 * m * t * t * by + t * t * t * y,
        ]);
      }
    }
    [px, py] = out[out.length - 1]!;
  }
  return out;
}

/** Completes a right-hand half (top to bottom) into a symmetric closed outline. */
export const mirrored = (half: Outline): Pt[] => [...half, ...half.slice().reverse().map(([x, y]): Pt => [-x, y])];

export const move = (o: Outline, dx: number, dy: number, sx = 1, sy = sx, angle = 0): Pt[] => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return o.map(([x, y]): Pt => [dx + (x * sx) * c - (y * sy) * s, dy + (x * sx) * s + (y * sy) * c]);
};

export const circle = (cx: number, cy: number, r: number, steps = 32): Pt[] =>
  Array.from({ length: steps }, (_, i): Pt => [cx + Math.cos((i / steps) * TAU) * r, cy + Math.sin((i / steps) * TAU) * r]);

export const ellipse = (cx: number, cy: number, rx: number, ry: number, angle = 0): Pt[] => move(circle(0, 0, 1), cx, cy, rx, ry, angle);

export function roundRect(x: number, y: number, w: number, h: number, radius: number): Pt[] {
  const r = Math.min(radius, w / 2, h / 2);
  const out: Pt[] = [];
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 10; i++) {
      const a = from + (i / 10) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return out;
}

export function star(cx: number, cy: number, points: number, outer: number, inner: number, angle = -Math.PI / 2, seed = 0): Pt[] {
  const random = createRng(seed);
  return Array.from({ length: points * 2 }, (_, i): Pt => {
    const r = (i % 2 ? inner : outer) * (seed ? 0.86 + random() * 0.28 : 1);
    const a = angle + (i / (points * 2)) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

export interface Sampled {
  x: number;
  y: number;
  /** Unit tangent. */
  tx: number;
  ty: number;
}

/** Evenly spaced samples along an outline (about `step` apart; closed outlines wrap exactly). */
export function resample(o: Outline, step: number, closed = true): Sampled[] {
  const pts = closed ? [...o, o[0]!] : o;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  const count = Math.max(closed ? 6 : 1, Math.round(total / step));
  const gap = total / count;
  const out: Sampled[] = [];
  let walked = 0;
  let next = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    while (next <= walked + len + 1e-6 && out.length < count + (closed ? 0 : 1)) {
      const t = (next - walked) / len;
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: (bx - ax) / len, ty: (by - ay) / len });
      next += gap;
    }
    walked += len;
  }
  return out;
}

const area = (o: Outline) => o.reduce((sum, [x, y], i) => sum + x * o[(i + 1) % o.length]![1] - o[(i + 1) % o.length]![0] * y, 0);

/** Moves every point along the outward normal by `by(s)`, s in [0, 1) along the outline. */
export function offset(o: Outline, step: number, by: (s: number) => number): Pt[] {
  const samples = resample(o, step);
  const side = area(o) > 0 ? 1 : -1;
  return samples.map((p, i): Pt => {
    const d = by(i / samples.length) * side;
    return [p.x + p.ty * d, p.y - p.tx * d];
  });
}

const length = (o: Outline) => o.reduce((sum, [x, y], i) => sum + Math.hypot(o[(i + 1) % o.length]![0] - x, o[(i + 1) % o.length]![1] - y), 0);

/** Scissor wobble: nobody cuts a perfect curve by hand. */
export function handCut(o: Outline, amount: number, wavelength: number, seed: number): Pt[] {
  const random = createRng(seed);
  const turns = Math.max(3, Math.round(length(o) / wavelength));
  const a = random() * TAU;
  const b = random() * TAU;
  const c = random() * TAU;
  return offset(o, Math.min(3, wavelength / 8), (s) =>
    amount * (Math.sin(s * TAU * turns + a) * 0.5 + Math.sin(s * TAU * Math.round(turns * 1.7) + b) * 0.35 + Math.sin(s * TAU * Math.round(turns * 0.5) + c) * 0.4));
}

/** Rounded bumps (foam, bushes): `depth` out, about `width` wide each. */
export function scalloped(o: Outline, depth: number, width: number, seed: number): Pt[] {
  const random = createRng(seed);
  const bumps = Math.max(5, Math.round(length(o) / width));
  const heights = Array.from({ length: bumps }, () => 0.65 + random() * 0.5);
  return offset(o, Math.min(2, width / 9), (s) => depth * heights[Math.floor(s * bumps) % bumps]! * Math.sqrt(Math.abs(Math.sin(s * bumps * Math.PI))));
}

/** A torn or burnt bite: jagged little polygon. */
export function bite(cx: number, cy: number, r: number, seed: number, stretch = 1, angle = 0): Pt[] {
  const random = createRng(seed);
  const pts = Array.from({ length: 11 }, (_, i): Pt => {
    const a = (i / 11) * TAU;
    const k = r * (0.7 + random() * 0.5);
    return [Math.cos(a) * k, Math.sin(a) * k * stretch];
  });
  return move(pts, cx, cy, 1, 1, angle);
}
