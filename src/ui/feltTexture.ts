import { createRng, type Rng } from '../game/simulation/random';

/**
 * Procedural felt swatch: neutral grey, tileable, meant to be blended with `soft-light`
 * so every colour keeps its hue. Shared by CSS (menus) and PixiJS (water).
 * Seeded, so the texture is identical on every load (stable visual-regression baselines).
 */
export function createFeltCanvas(size = 256, random: Rng = createRng(0xfe17)): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  // CPU-backed canvas: the grain pass reads pixels back, which would stall a GPU-backed one.
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return canvas;
  const r = random;
  /** Offsets needed so a mark of `reach` px near an edge also appears on the opposite side (tileable). */
  const offsets = (x: number, y: number, reach: number) => {
    const xs = [0], ys = [0];
    if (x < reach) xs.push(size); else if (x > size - reach) xs.push(-size);
    if (y < reach) ys.push(size); else if (y > size - reach) ys.push(-size);
    return xs.flatMap((ox) => ys.map((oy) => [ox, oy] as const));
  };

  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);

  // 1. Mottling: pressed wool has soft density clouds.
  for (let i = 0; i < 70; i++) {
    const x = r() * size, y = r() * size, radius = 18 + r() * 46, light = r() < 0.5;
    for (const [ox, oy] of offsets(x, y, radius)) {
      const gradient = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, radius);
      gradient.addColorStop(0, light ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.09)');
      gradient.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = gradient;
      g.fillRect(x + ox - radius, y + oy - radius, radius * 2, radius * 2);
    }
  }

  // 2. Matted fibres in every direction, plus a few stray lit hairs.
  //    Fibres are bucketed by tone so each bucket is a single path + one stroke() call.
  const fibres = (count: number, minLen: number, maxLen: number, minA: number, maxA: number, lightRatio: number, width: number) => {
    const BUCKETS = 4;
    const paths = Array.from({ length: BUCKETS * 2 }, () => new Path2D());
    for (let i = 0; i < count; i++) {
      const x = r() * size, y = r() * size, angle = r() * Math.PI * 2, len = minLen + r() * (maxLen - minLen);
      const bend = (r() - 0.5) * 1.6;
      const bucket = Math.min(BUCKETS - 1, Math.floor(r() * BUCKETS)) + (r() < lightRatio ? BUCKETS : 0);
      const path = paths[bucket];
      if (!path) continue;
      for (const [ox, oy] of offsets(x, y, len)) {
        path.moveTo(x + ox, y + oy);
        path.quadraticCurveTo(
          x + ox + Math.cos(angle + bend) * len * 0.5, y + oy + Math.sin(angle + bend) * len * 0.5,
          x + ox + Math.cos(angle) * len, y + oy + Math.sin(angle) * len,
        );
      }
    }
    g.lineWidth = width;
    paths.forEach((path, i) => {
      const alpha = minA + ((i % BUCKETS) + 0.5) / BUCKETS * (maxA - minA);
      g.strokeStyle = i >= BUCKETS ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      g.stroke(path);
    });
  };
  fibres(9000, 3, 9, 0.05, 0.14, 0.42, 0.55);
  fibres(500, 8, 16, 0.1, 0.22, 0.8, 0.7);

  // 3. Fine fuzz grain.
  const image = g.getImageData(0, 0, size, size);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (r() - 0.5) * 22;
    d[i] = (d[i] ?? 0) + v;
    d[i + 1] = (d[i + 1] ?? 0) + v;
    d[i + 2] = (d[i + 2] ?? 0) + v;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

let shared: HTMLCanvasElement | null = null;

/** Lazily creates the shared swatch and exposes it to CSS as `--felt-tex`. */
export function getSharedFelt(): HTMLCanvasElement {
  if (!shared) {
    shared = createFeltCanvas(256);
    document.documentElement.style.setProperty('--felt-tex', `url(${shared.toDataURL()})`);
  }
  return shared;
}
