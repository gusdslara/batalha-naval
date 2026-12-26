<script lang="ts">
  import { audio } from '../../game/audio/AudioEngine';
  import { i18n } from '../../i18n/index.svelte';
  import type { GameSession } from '../../game/GameSession';
  import ChoiceDialog from './ChoiceDialog.svelte';
  import CrewHud from './CrewHud.svelte';
  import Hud from './Hud.svelte';
  import PauseDialog from './PauseDialog.svelte';
  import TouchControls from './TouchControls.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import styles from './GameScreen.module.css';

  let {
    session,
    onRestart,
    onQuit,
  }: { session: GameSession; onRestart: () => void; onQuit: () => void } = $props();

  let snapshot = $state.raw<ReturnType<GameSession['store']['getSnapshot']> | null>(null);
  const hud = $derived(snapshot ?? session.store.getSnapshot());

  $effect(() => {
    const s = session;
    snapshot = s.store.getSnapshot();
    return s.store.subscribe(() => {
      snapshot = s.store.getSnapshot();
    });
  });

  const pause = () => session.pause('manual');
  const resume = () => {
    audio.unlock();
    session.resume();
  };
</script>

<Hud {hud} onPause={pause} />
{#if hud.crew}<CrewHud {session} {hud} />{/if}
<TouchControls {session} {hud} />
{#if hud.phase === 'paused'}
  <PauseDialog reason={hud.pauseReason} orders={hud.orders} upgrades={hud.upgrades} maxLevel={session.world.config.upgrades.maxLevel} onRetire={hud.mode === 'adventure' ? () => session.retire() : undefined} onResume={resume} {onRestart} {onQuit} />
{:else if hud.choice}
  {#key hud.choice}
    <ChoiceDialog choice={hud.choice} onPick={(index) => session.chooseUpgrade(index)} onPause={pause} />
  {/key}
{/if}
{#if hud.phase === 'ended'}
  <div class={styles.endBanner} aria-hidden="true">
    <span class="clay" {@attach molded('brass')}><Letters text={hud.endReason === 'time_up' ? i18n.t.game.endTimeUp : hud.endReason === 'retired' ? i18n.t.voyage.endRetired : i18n.t.game.endSunk} dye="ink" stamped /></span>
  </div>
{/if}
<p class="visually-hidden" aria-live="polite" aria-atomic="true">
  {hud.announcement}
</p>
