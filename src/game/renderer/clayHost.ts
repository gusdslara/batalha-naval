import { TEST_MODE } from '../bridge/testApi';
import { Studio } from './clay/Studio';
import { Ticker } from './Ticker';

/** What a scene gets to work with. */
export interface ClayApp {
  readonly studio: Studio;
  readonly ticker: Ticker;
  /** Size of the canvas in CSS pixels. */
  readonly screen: { readonly width: number; readonly height: number };
  render: () => void;
}

export type ClaySetup = (app: ClayApp, host: HTMLElement) => { resize?: (w: number, h: number) => void; destroy: () => void } | void;

let studio: Promise<Studio> | null = null;
/** Tells the scene on the table that its device is gone. */
let onLost: (() => void) | null = null;

function openStudio(): Promise<Studio> {
  studio ??= Studio.open(() => {
    const lost = studio;
    studio = null;
    void lost?.then((s) => s.dispose()).catch(() => {});
    onLost?.();
  }).catch((error: unknown) => {
    studio = null;
    throw error;
  });
  return studio;
}

const sizeOf = (host: HTMLElement) => ({ width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight) });

/** Frames looked at before the picture gets smaller, and the average that is too slow (ms). */
const SAMPLE = 75;
const TOO_SLOW = 21.5;

/** Watches the pace of a match and gives up pixels, step by step, until the game runs freely. */
function watchPace(app: ClayApp) {
  let frames = 0;
  let sum = 0;
  return (ticker: Ticker) => {
    if (ticker.maxFPS || document.hidden || ticker.deltaMS > 250) {
      frames = sum = 0;
      return;
    }
    sum += ticker.deltaMS;
    if (++frames < SAMPLE) return;
    const slow = sum / frames > TOO_SLOW;
    frames = sum = 0;
    if (slow) app.studio.economise();
  };
}

/**
 * Puts a scene on the table inside `host`. Safe when torn down while the studio is still opening:
 * then setup never runs. The canvas joins the page only with its first picture on it.
 */
export function mountClay(host: HTMLElement, setup: ClaySetup, onError?: (error: unknown) => void, onShown?: () => void): () => void {
  let disposed = false;
  let scene: ReturnType<ClaySetup>;
  let ticker: Ticker | null = null;
  let observer: ResizeObserver | null = null;
  let canvas: HTMLCanvasElement | null = null;

  const teardown = () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    ticker?.destroy();
    scene?.destroy();
    canvas?.remove();
    if (onLost === lost) onLost = null;
  };
  const lost = () => {
    teardown();
    onError?.(new Error('The graphics device was lost'));
  };

  openStudio()
    .then(async (studio) => {
      if (disposed) return;
      const { width, height } = sizeOf(host);
      studio.resize(width, height);
      const screen = { get width() { return studio.clientWidth; }, get height() { return studio.clientHeight; } };
      const app: ClayApp = { studio, screen, ticker: new Ticker(() => app.render()), render: () => studio.film.render() };
      ticker = app.ticker;
      onLost = lost;
      scene = setup(app, host);
      // Shaders are built off the main thread, before the first picture asks for them.
      await studio.film.compile();
      if (disposed) return;
      const fit = () => {
        const size = sizeOf(host);
        if (!studio.resize(size.width, size.height)) return;
        scene?.resize?.(size.width, size.height);
        // Resizing clears the canvas: draw at once instead of showing an empty frame.
        app.render();
      };
      fit(); // the device may have turned meanwhile
      app.render();
      canvas = studio.canvas;
      host.appendChild(canvas);
      onShown?.();
      observer = new ResizeObserver(fit);
      observer.observe(host);
      if (!TEST_MODE) app.ticker.add(watchPace(app));
      app.ticker.release();
    })
    .catch((error: unknown) => {
      if (disposed) return;
      teardown();
      onError?.(error);
    });

  return teardown;
}
