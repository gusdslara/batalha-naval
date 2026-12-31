<script lang="ts">
  import { untrack, type Component } from 'svelte';
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { audio, GAME_SOUNDS } from '../../game/audio/AudioEngine';
  import Button from '../../ui/Button.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import MenuBackdrop from '../menu/MenuBackdrop.svelte';
  import { clayReady } from '../../ui/clay/skins';
  import styles from './GameScreen.module.css';

  type LoadState = { status: 'loading'; progress: number } | { status: 'error'; message: string } | { status: 'ready'; match: number; Battle: Component };

  let loadState = $state.raw<LoadState>({ status: 'loading', progress: 0 });
  let attempt = $state(0);
  /** Cannonballs laid out one by one while the models are made. */
  const SHOTS = Array.from({ length: 10 }, (_, i) => i);

  /** Models the clay for this match: every one has a sea of its own. */
  function load(match: number) {
    let active = true;
    loadState = { status: 'loading', progress: 0 };
    audio.preload(GAME_SOUNDS);
    // The match and its renderer are files of their own, so the menu opens without them.
    const models = import('../../game/assets/loadGameAssets').then(({ loadGameAssets }) => loadGameAssets((progress) => {
      if (active) loadState = { status: 'loading', progress };
    }));
    // clayReady never rejects: a skin that fails falls back to its flat colour.
    Promise.all([import('./Battle.svelte'), models, clayReady()])
      .then(([{ default: Battle }]) => {
        if (active) loadState = { status: 'ready', match, Battle };
      })
      .catch((error: unknown) => {
        console.warn('Asset loading failed', error);
        if (active) loadState = { status: 'error', message: i18n.t.game.loadingErrorMessage };
      });
    return () => {
      active = false;
    };
  }

  $effect(() => {
    void attempt;
    const match = appState.matchNonce;
    return untrack(() => load(match));
  });
</script>

{#if loadState.status === 'ready' && loadState.match === appState.matchNonce}
  <loadState.Battle />
{:else}
  <!-- The same sea as in the menu goes on behind the board. -->
  <MenuBackdrop />
  <div class={styles.loading}>
    <section class={`clay slap ${styles.loadingPanel}`} aria-labelledby="loading-title" {@attach molded('navy', 'panel')}>
      <h1 id="loading-title" class={styles.loadingTitle}>
        <Letters text={loadState.status === 'error' ? i18n.t.game.errorTitle : i18n.t.game.loadingTitle} />
      </h1>
      {#if loadState.status === 'loading'}
        <div
          class={styles.progress}
          role="progressbar"
          aria-label={i18n.t.game.loadingTitle}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(loadState.progress * 100)}
        >
          {#each SHOTS as shot (shot)}
            <span data-on={loadState.progress * SHOTS.length > shot || undefined}></span>
          {/each}
        </div>
        <p class={styles.loadingText}>{fmt(i18n.t.game.loadingProgress, { pct: Math.round(loadState.progress * 100) })}</p>
      {:else if loadState.status === 'error'}
        <div role="alert" class={styles.loadingError}>
          <p>{loadState.message}</p>
          <Button onclick={() => (attempt += 1)} autofocus text={i18n.t.game.tryAgain} />
          <Button variant="secondary" onclick={() => appState.navigate('menu')} text={i18n.t.game.mainMenu} />
        </div>
      {/if}
    </section>
  </div>
{/if}
