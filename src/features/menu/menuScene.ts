import { planArena } from '../../game/config/arena';
import { readViewport } from '../../game/config/readViewport';
import { prepareNextSea } from '../../game/nextSea';
import { clayKit } from '../../game/renderer/clay/ClayKit';
import { BattleRenderer } from '../../game/renderer/BattleRenderer';
import { mountClay } from '../../game/renderer/clayHost';
import { PRESENT_FPS } from '../../game/renderer/stage';
import { isReducedMotion } from '../../ui/reducedMotion';

/** A window that changes shape by more than this gets new islands, once it has settled. */
const REPLAN_RATIO = 0.02;
const REPLAN_DELAY_MS = 150;

/**
 * The sea behind the menu. It brings Three.js and the whole renderer along, so it is a file of its own:
 * the menu does not wait for it (MenuBackdrop.svelte). Returns the teardown.
 */
export function mountMenuSea(host: HTMLElement, onShown: () => void, onError: (error: unknown) => void): () => void {
  // The next match is modelled while the player reads the menu. If it fails, the loading screen tries again and says so.
  void clayKit().finish().then(prepareNextSea).catch(() => {});
  const plan = (width: number, height: number) => planArena(readViewport(width, height));
  return mountClay(
    host,
    (app) => {
      const { width, height } = app.screen;
      const renderer = new BattleRenderer(app, {
        reducedMotion: isReducedMotion(),
        arena: plan(width, height),
        showLimit: false,
      });
      let aspect = width / height;
      let replan: ReturnType<typeof setTimeout> | undefined;
      app.ticker.maxFPS = PRESENT_FPS;
      const tick = () => renderer.render(1, app.ticker.deltaMS);
      app.ticker.add(tick);
      renderer.render(1, 0); // the first picture must not wait for the slow ticker
      return {
        resize: (w, h) => {
          renderer.resize(w, h);
          clearTimeout(replan);
          if (Math.abs(w / h / aspect - 1) <= REPLAN_RATIO) return;
          replan = setTimeout(() => {
            aspect = w / h;
            renderer.setArena(plan(w, h));
            app.render();
          }, REPLAN_DELAY_MS);
        },
        destroy: () => {
          clearTimeout(replan);
          app.ticker.remove(tick);
          renderer.destroy();
        },
      };
    },
    onError,
    onShown,
  );
}
