import type { Graphics } from 'pixi.js';

/** Running-stitch helper: dashed polyline (thread on felt). Points are [x, y] pairs. */
export function stitchPolyline(g: Graphics, points: ReadonlyArray<readonly [number, number]>, dash = 9, gap = 7) {
  let carry = 0;
  let on = true;
  for (let i = 0; i < points.length - 1; i++) {
    let [ax, ay] = points[i]!;
    const [bx, by] = points[i + 1]!;
    let len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    while (len > 0) {
      const segment = Math.min(len, (on ? dash : gap) - carry);
      if (on) g.moveTo(ax, ay).lineTo(ax + ux * segment, ay + uy * segment);
      ax += ux * segment;
      ay += uy * segment;
      len -= segment;
      carry += segment;
      if (carry >= (on ? dash : gap)) {
        carry = 0;
        on = !on;
      }
    }
  }
}

export function roundedRectPoints(x: number, y: number, w: number, h: number, r: number, segments = 10): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  const arc = (cx: number, cy: number, start: number) => {
    for (let i = 0; i <= segments; i++) {
      const a = start + (i / segments) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  arc(x + w - r, y + r, -Math.PI / 2);
  arc(x + w - r, y + h - r, 0);
  arc(x + r, y + h - r, Math.PI / 2);
  arc(x + r, y + r, Math.PI);
  points.push(points[0]!);
  return points;
}

export function circlePoints(cx: number, cy: number, r: number, segments = 24): Array<[number, number]> {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number];
  });
}
