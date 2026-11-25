import { Application } from 'pixi.js';
import { useEffect, useRef, type RefObject } from 'react';

export type PixiSetup = (app: Application, host: HTMLElement) => { resize?: (w: number, h: number) => void; destroy: () => void } | void;

/**
 * Owns a PixiJS Application bound to `hostRef`. Strict Mode safe: when React tears the effect down
 * while `init()` is still pending, the instance is destroyed as soon as it settles and setup never
 * runs, so no ticker, listener or GPU resource leaks. The canvas follows its host via ResizeObserver
 * and the renderer resolution follows devicePixelRatio (capped at 2).
 */
export function usePixiApp(hostRef: RefObject<HTMLElement | null>, setup: PixiSetup, onError?: (error: unknown) => void) {
  const setupRef = useRef(setup);
  const errorRef = useRef(onError);
  useEffect(() => {
    setupRef.current = setup;
    errorRef.current = onError;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let app: Application | null = null;
    let scene: ReturnType<PixiSetup> | undefined;
    let observer: ResizeObserver | null = null;
    const instance = new Application();

    instance
      .init({
        width: Math.max(1, host.clientWidth),
        height: Math.max(1, host.clientHeight),
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        preference: 'webgl',
      })
      .then(() => {
        if (disposed) {
          instance.destroy(true, { children: true, texture: false });
          return;
        }
        app = instance;
        instance.canvas.setAttribute('aria-hidden', 'true');
        host.appendChild(instance.canvas);
        scene = setupRef.current(instance, host);
        observer = new ResizeObserver(([entry]) => {
          if (!entry || !app) return;
          const width = Math.max(1, Math.round(entry.contentRect.width));
          const height = Math.max(1, Math.round(entry.contentRect.height));
          app.renderer.resolution = Math.min(window.devicePixelRatio || 1, 2);
          app.renderer.resize(width, height);
          scene?.resize?.(app.screen.width, app.screen.height);
        });
        observer.observe(host);
      })
      .catch((error: unknown) => {
        if (!disposed) errorRef.current?.(error);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      scene?.destroy();
      // Shared atlas textures are owned by the asset cache and reused by the next match.
      app?.destroy(true, { children: true, texture: false });
      app = null;
    };
  }, [hostRef]);
}
