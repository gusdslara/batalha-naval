import { ImageSource, Rectangle, Texture } from 'pixi.js';
import { TEXTURE_FILES } from '../../assets/manifest';

export interface GameAssets {
  /** Frames from the ships/effects atlas, keyed by name without ".png" (ship_1, cannon_ball, explosion_1…). */
  frames: Record<string, Texture>;
  /** Cuts from the 64×64 tile sheet, in 1× logical units. */
  tile: (x: number, y: number, w?: number, h?: number) => Texture;
}

export class AssetLoadError extends Error {
  constructor(readonly url: string, cause: unknown) {
    super(`Could not load ${url}`, { cause });
    this.name = 'AssetLoadError';
  }
}

async function fetchOk(url: string, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    throw new AssetLoadError(url, error);
  }
  if (!response.ok) throw new AssetLoadError(url, new Error(`HTTP ${response.status}`));
  return response;
}

async function loadImage(url: string, resolution: number, signal?: AbortSignal): Promise<ImageSource> {
  const blob = await (await fetchOk(url, signal)).blob();
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (error) {
    throw new AssetLoadError(url, error);
  }
  return new ImageSource({ resource: bitmap, resolution, scaleMode: 'linear', label: url });
}

function parseAtlas(xml: string, source: ImageSource): Record<string, Texture> {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid ships atlas XML');
  const frames: Record<string, Texture> = {};
  for (const node of Array.from(doc.querySelectorAll('SubTexture'))) {
    const name = (node.getAttribute('name') ?? '').replace(/\.png$/, '');
    const frame = new Rectangle(Number(node.getAttribute('x')), Number(node.getAttribute('y')), Number(node.getAttribute('width')), Number(node.getAttribute('height')));
    frames[name] = new Texture({ source, frame, label: name });
  }
  return frames;
}

let cached: Promise<GameAssets> | null = null;

/**
 * Loads (once) and reuses the match textures across matches. On failure the cache is cleared so
 * "Try again" performs a real new request. `onProgress` receives values in [0, 1].
 */
export function loadGameAssets(onProgress: (progress: number) => void = () => {}): Promise<GameAssets> {
  if (cached) {
    void cached.then(() => onProgress(1), () => {});
    return cached;
  }
  const retina = (globalThis.devicePixelRatio ?? 1) > 1.25;
  const total = 3;
  let done = 0;
  const tick = <T,>(value: T) => {
    done += 1;
    onProgress(done / total);
    return value;
  };
  onProgress(0);
  cached = Promise.all([
    loadImage(retina ? TEXTURE_FILES.tilesRetina : TEXTURE_FILES.tiles, retina ? 2 : 1).then(tick),
    loadImage(TEXTURE_FILES.ships, 1).then(tick),
    fetchOk(TEXTURE_FILES.shipsAtlas).then((r) => r.text()).then(tick),
  ]).then(([tiles, ships, atlasXml]) => {
    const tileCache = new Map<string, Texture>();
    return {
      frames: parseAtlas(atlasXml, ships),
      tile: (x, y, w = 64, h = 64) => {
        const key = `${x},${y},${w},${h}`;
        let texture = tileCache.get(key);
        if (!texture) {
          texture = new Texture({ source: tiles, frame: new Rectangle(x, y, w, h) });
          tileCache.set(key, texture);
        }
        return texture;
      },
    } satisfies GameAssets;
  });
  cached.catch(() => {
    cached = null;
  });
  return cached;
}
