<script lang="ts">
  import MainMenu from '../features/menu/MainMenu.svelte';
  import MenuBackdrop from '../features/menu/MenuBackdrop.svelte';
  import OptionsScreen from '../features/options/OptionsScreen.svelte';
  import GameScreen from '../features/game/GameScreen.svelte';
  import ResultScreen from '../features/result/ResultScreen.svelte';
  import VoyageResult from '../features/result/VoyageResult.svelte';
  import OutboxSync from '../features/records/OutboxSync.svelte';
  import { audio } from '../game/audio/AudioEngine';
  import { uiScale } from '../game/config/controlLayout';
  import { device } from '../game/input/inputDevice';
  import { appState } from './appState.svelte';
  import styles from './App.module.css';

  /** Menus, dialogs and the HUD grow with a large window (--ui in ui/theme.css). */
  $effect(() => {
    const fit = () => document.documentElement.style.setProperty('--ui', String(uiScale(innerWidth, innerHeight, device.fingerFirst)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  $effect(() => {
    // Browsers differ on which event counts as the gesture that may start sound: listen to all of them.
    const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => audio.unlock();
    const onVisibility = () => (document.visibilityState === 'hidden' ? audio.suspend() : audio.resume());
    for (const type of gestures) window.addEventListener(type, unlock);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const type of gestures) window.removeEventListener(type, unlock);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });
</script>

<div class={styles.app}>
  <OutboxSync />
  {#if appState.screen === 'game'}
    <GameScreen />
  {:else}
    <MenuBackdrop />
    <main class={styles.overlay}>
      {#if appState.screen === 'options'}
        <OptionsScreen />
      {:else if appState.screen === 'result'}
        <ResultScreen />
      {:else if appState.screen === 'voyage'}
        <VoyageResult />
      {:else}
        <MainMenu />
      {/if}
    </main>
  {/if}
  <!-- The corners of the picture are darker, whatever lies there: scene, plates or menus. -->
  <div class={styles.lens} aria-hidden="true"></div>
</div>
