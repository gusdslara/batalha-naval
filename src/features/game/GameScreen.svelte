<script lang="ts">
  import { untrack } from 'svelte';
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { loadGameAssets } from '../../game/assets/loadGameAssets';
  import { audio, GAME_SOUNDS } from '../../game/audio/AudioEngine';
  import Button from '../../ui/Button.svelte';
  import { clayReady } from '../../ui/clay/skins';
  import Battle from './Battle.svelte';
  import styles from './GameScreen.module.css';

  type LoadState = { status: 'loading'; progress: number } | { status: 'error'; message: string } | { status: 'ready' };

  let loadState = $state.raw<LoadState>({ status: 'loading', progress: 0 });
  let attempt = $state(0);

  /** Models the clay for this screen. */
  function load() {
    let active = true;
    loadState = { status: 'loading', progress: 0 };
    audio.preload(GAME_SOUNDS);
    const models = loadGameAssets((progress) => {
      if (active) loadState = { status: 'loading', progress };
    });
    // clayReady never rejects: a skin that fails falls back to its flat colour.
    Promise.all([models, clayReady()])
      .then(() => {
        if (active) loadState = { status: 'ready' };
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
    return untrack(load);
  });
</script>

{#if loadState.status === 'ready'}
  {#key appState.matchNonce}
    <Battle />
  {/key}
{:else}
  <div class={styles.loading}>
    <section class={`clay ${styles.loadingPanel}`} aria-labelledby="loading-title">
      <h1 id="loading-title" class={styles.loadingTitle}>
        {loadState.status === 'error' ? i18n.t.game.errorTitle : i18n.t.game.loadingTitle}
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
          <span style={`width: ${Math.round(loadState.progress * 100)}%`}></span>
        </div>
        <p class={styles.loadingText}>{fmt(i18n.t.game.loadingProgress, { pct: Math.round(loadState.progress * 100) })}</p>
      {:else}
        <div role="alert" class={styles.loadingError}>
          <p>{loadState.message}</p>
          <Button onclick={() => (attempt += 1)} autofocus>{i18n.t.game.tryAgain}</Button>
          <Button variant="secondary" onclick={() => appState.navigate('menu')}>{i18n.t.game.mainMenu}</Button>
        </div>
      {/if}
    </section>
  </div>
{/if}
