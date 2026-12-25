import { Application } from 'pixi.js';
import { FELT } from './palette';

/** Pixels drawn per frame, at most: a large high-density screen drops resolution before it drops frames. */
const MAX_PIXELS = 3_000_000;

/** Device pixels per CSS pixel for a canvas of this size. */
export const canvasResolution = (width: number, height: number, ratio = window.devicePixelRatio || 1) =>
  Math.max(1, Math.min(ratio, 2, Math.sqrt(MAX_PIXELS / (width * height))));

const sizeOf = (host: HTMLElement) => ({ width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight) });

export type PixiSetup = (
  app: Application,
  host: HTMLElement,
) => { resize?: (w: number, h: number) => void; destroy: () => void } | void;

/**
 * Owns a PixiJS Application bound to `host`. Safe when torn down while `init()` is still pending:
 * the instance is destroyed as soon as it settles and setup never runs, so no ticker, listener or
 * GPU resource leaks.
 */
export function mountPixiApp(
  host: HTMLElement,
  setup: PixiSetup,
  onError?: (error: unknown) => void,
): () => void {
  let disposed = false;
  let app: Application | null = null;
  let scene: ReturnType<PixiSetup> | undefined;
  let observer: ResizeObserver | null = null;
  const instance = new Application();

  /** Fits the canvas to the host; false when nothing changed. */
  const fit = (app: Application) => {
    const { width, height } = sizeOf(host);
    const resolution = canvasResolution(width, height);
    if (width === app.screen.width && height === app.screen.height && resolution === app.renderer.resolution) return false;
    app.renderer.resize(width, height, resolution);
    return true;
  };

  const { width, height } = sizeOf(host);
  instance
    .init({
      width,
      height,
      // Sea from the first frame on: no table, no empty canvas.
      background: FELT.ocean,
      antialias: true,
      autoDensity: true,
      resolution: canvasResolution(width, height),
      preference: 'webgl',
    })
    .then(() => {
      if (disposed) {
        instance.destroy(true, { children: true, texture: false });
        return;
      }
      app = instance;
      instance.canvas.setAttribute('aria-hidden', 'true');
      // The device may have turned while the renderer started: the scene must see the size of now.
      fit(instance);
      scene = setup(instance, host);
      // An undrawn canvas is opaque black: it is shown only once it has its first picture.
      instance.render();
      host.appendChild(instance.canvas);
      observer = new ResizeObserver(() => {
        if (!app || !fit(app)) return;
        scene?.resize?.(app.screen.width, app.screen.height);
        // Resizing clears the canvas: draw at once instead of showing an empty frame.
        app.render();
      });
      observer.observe(host);
    })
    .catch((error: unknown) => {
      if (!disposed) onError?.(error);
    });

  return () => {
    disposed = true;
    observer?.disconnect();
    scene?.destroy();
    // Felt textures are owned by the kit and reused by the next scene.
    app?.destroy(true, { children: true, texture: false });
    app = null;
  };
}
