<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import { icons } from '../../ui/icons.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import styles from './MainMenu.module.css';

  let gamepadConnected = $state(false);

  $effect(() => {
    const refresh = () => {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
        gamepadConnected = false;
        return;
      }
      try {
        gamepadConnected = navigator.getGamepads().some((p) => p && p.connected);
      } catch {
        gamepadConnected = false;
      }
    };
    refresh();
    window.addEventListener('gamepadconnected', refresh);
    window.addEventListener('gamepaddisconnected', refresh);
    return () => {
      window.removeEventListener('gamepadconnected', refresh);
      window.removeEventListener('gamepaddisconnected', refresh);
    };
  });

  const keys = $derived([
    { keys: ['W', '↑'], action: i18n.t.controls.sailForward },
    { keys: ['A', 'D'], action: i18n.t.controls.turnPortStarboard },
    { keys: [i18n.t.controls.keySpace], action: i18n.t.controls.bowCannon },
    { keys: ['Q', 'E'], action: i18n.t.controls.broadsides },
    { keys: [i18n.t.controls.keyShift, 'K'], action: i18n.t.controls.dash },
    { keys: ['P', 'Esc'], action: i18n.t.controls.pause },
  ]);

  const touch = $derived([
    { art: [icons.iconTurnLeft, icons.iconForward, icons.iconTurnRight], action: i18n.t.controls.touchHelm },
    { art: [icons.iconFireLeft, icons.iconFireFront, icons.iconFireRight, icons.iconDash], action: i18n.t.controls.touchCannons },
  ]);
</script>

<section class={styles.controls} aria-labelledby="controls-title">
  <h2 id="controls-title" class={styles.controlsTitle}>
    <Letters text={i18n.t.controls.title} />
    {#if gamepadConnected}
      <span class={styles.gamepadBadge}>{i18n.t.controls.gamepadConnected}</span>
    {/if}
  </h2>
  <dl class={styles.keyboardOnly}>
    {#each keys as { keys: klist, action } (action)}
      <div class={styles.controlRow}>
        <dt>
          {#each klist as k (k)}
            <kbd class="clay" {@attach molded('brass', 'key')}>{k}</kbd>
          {/each}
        </dt>
        <dd>{action}</dd>
      </div>
    {/each}
  </dl>
  <p class={`${styles.extraHint} ${styles.keyboardOnly}`} data-testid="guide-adventure"><strong class={styles.guideHead}>{i18n.t.voyage.guideTitle}:</strong> {i18n.t.voyage.guide.keys}</p>
  <dl class={styles.touchOnly}>
    {#each touch as { art, action } (action)}
      <div class={styles.controlRow}>
        <dt>
          {#each art as src, i (i)}
            <img {src} alt="" width="22" height="22" />
          {/each}
        </dt>
        <dd>{action}</dd>
      </div>
    {/each}
  </dl>
  <p class={`${styles.extraHint} ${styles.mouseOnly}`}>{i18n.t.controls.mouseHint}</p>
  {#if gamepadConnected}
    <ul class={styles.padOnly}>
      {#each [i18n.t.controls.gamepadMove, i18n.t.controls.gamepadBow, i18n.t.controls.gamepadBroadsides, i18n.t.controls.gamepadDash, i18n.t.controls.gamepadPause] as line (line)}
        <li>{line}</li>
      {/each}
    </ul>
  {/if}
  {#if gamepadConnected}<p class={`${styles.extraHint} ${styles.padOnly}`}>{i18n.t.voyage.guide.pad}</p>{/if}
  <p class={`${styles.extraHint} ${styles.touchHint}`}>{i18n.t.controls.touchHint} {i18n.t.voyage.guide.touch}</p>
</section>
