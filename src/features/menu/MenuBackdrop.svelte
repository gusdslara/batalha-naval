<script lang="ts">
  import { onMount } from 'svelte';
  import { planArena } from '../../game/config/arena';
  import { readViewport } from '../../game/config/readViewport';
  import { prepareNextSea } from '../../game/nextSea';
  import { clayKit } from '../../game/renderer/clay/ClayKit';
  import { BattleRenderer } from '../../game/renderer/BattleRenderer';
  import { mountClay } from '../../game/renderer/clayHost';
  import { PRESENT_FPS } from '../../game/renderer/stage';
  import { isReducedMotion } from '../../ui/reducedMotion';
  import styles from './MenuBackdrop.module.css';

  /** A window that changes shape by more than this gets new islands, once it has settled. */
  const REPLAN_RATIO = 0.02;
  const REPLAN_DELAY_MS = 150;

  let sceneEl = $state<HTMLDivElement | null>(null);

  // The next match is modelled while the player reads the menu. If it fails, the loading screen tries again and says so.
  onMount(() => void clayKit().finish().then(prepareNextSea).catch(() => {}));

  $effect(() => {
    const host = sceneEl;
    if (!host) return;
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
      // The menu works without a GPU: plain blue clay stays behind it, and the match reports the problem.
      (error) => console.warn('The menu backdrop could not start.', error),
    );
  });
</script>

<div class={styles.backdrop}>
  <div bind:this={sceneEl} class={styles.scene}></div>
</div>
