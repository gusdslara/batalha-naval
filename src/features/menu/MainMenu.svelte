<script lang="ts">
  import { tick } from 'svelte';
  import { appState } from '../../app/appState.svelte';
  import { rankOf } from '../../game/config/progression';
  import { i18n, fmt, captainLabel } from '../../i18n/index.svelte';
  import { audio } from '../../game/audio/AudioEngine';
  import { icons } from '../../ui/icons.svelte';
  import Button from '../../ui/Button.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import LanguageSwitcher from '../../ui/LanguageSwitcher.svelte';
  import ControlsGuide from './ControlsGuide.svelte';
  import LeaderboardPanel, { type LeaderboardTab } from '../leaderboard/LeaderboardPanel.svelte';
  import { outbox, outboxStore } from '../records/outbox';
  import { focusHeading } from '../../ui/focusHeading';
  import { formatDuration } from '../../ui/format';
  import styles from './MainMenu.module.css';

  let tab = $state<LeaderboardTab | null>(null);
  let labOpen = $state(false);
  let pending = $state(outboxStore.getSnapshot().entries.length);

  $effect(() => {
    pending = outboxStore.getSnapshot().entries.length;
    return outboxStore.subscribe(() => {
      pending = outboxStore.getSnapshot().entries.length;
    });
  });

  let opener: HTMLElement | null = null;

  function toggle(next: LeaderboardTab, event: MouseEvent) {
    if (tab === next) return closeLog();
    audio.play('ui_open', { pitchJitter: 0 });
    opener = event.currentTarget as HTMLElement;
    tab = next;
  }

  function closeLog() {
    audio.play('ui_close', { pitchJitter: 0 });
    tab = null;
    void tick().then(() => opener?.focus());
  }
</script>

<!-- On narrow or short screens the open log takes the place of the menu (MainMenu.module.css). -->
<div class={styles.layout} data-log={tab ? '' : undefined} data-lab={labOpen || undefined}>
  <section class={`clay slap ${styles.panel}`} aria-labelledby="menu-title" {@attach molded('navy', 'panel')}>
    <div class={styles.brand}>
      <h1 id="menu-title" class={styles.title} {@attach focusHeading}>
        <img src={icons.title} alt={i18n.t.meta.title} width="384" height="128" />
      </h1>
      <p class={styles.tagline}><Letters text={fmt(i18n.t.menu.ahoy, { name: captainLabel(appState.player.playerName) })} /></p>
      {#if appState.captainLog.matches > 0}
        <p class={styles.rank} data-testid="captain-rank">{i18n.t.result.ranks[rankOf(appState.captainLog)]}</p>
      {/if}
    </div>
    <div class={styles.commands}>
      <div class={styles.langRow}>
        <LanguageSwitcher />
      </div>
      <div class={styles.actions}>
        <Button class={styles.first} onclick={appState.startAdventure} text={i18n.t.voyage.adventure} />
        <Button variant="secondary" onclick={appState.startBattle} text={i18n.t.voyage.quickBattle} />
        <Button variant="secondary" onclick={() => appState.navigate('options')} text={i18n.t.menu.options} />
      </div>
      <div class={styles.tabs} role="group" aria-label={i18n.t.menu.captainsLog}>
        <Button
          variant="secondary"
          dye={tab === 'ranking' ? 'deep' : undefined}
          aria-expanded={tab === 'ranking'}
          aria-controls={tab ? 'captains-log' : undefined}
          onclick={(event) => toggle('ranking', event)}
          text={i18n.t.menu.ranking}
        />
        <Button
          variant="secondary"
          dye={tab === 'history' ? 'deep' : undefined}
          aria-expanded={tab === 'history'}
          aria-controls={tab ? 'captains-log' : undefined}
          onclick={(event) => toggle('history', event)}
          text={i18n.t.menu.history}
        />
      </div>
      {#if pending > 0}
        <div class={styles.pending} role="status">
          <span>
            {pending === 1
              ? i18n.t.menu.waitingSyncOne
              : fmt(i18n.t.menu.waitingSyncMany, { count: pending })}
          </span>
          <Button variant="small" onclick={() => outbox.retryAll()} text={i18n.t.menu.retryNow} />
        </div>
      {/if}
    </div>
    <div class={styles.extras}>
      {#if appState.lastResult}
        <p class={styles.lastVoyage} data-testid="last-voyage">
          {i18n.t.menu.lastVoyage}
          <strong>{appState.lastResult.record.score}</strong>
          {fmt(i18n.t.menu.sunkIn, {
            score: '',
            time: formatDuration(appState.lastResult.record.durationMs),
            reason:
              appState.lastResult.record.endReason === 'time_up'
                ? i18n.t.menu.reasonTimeUp
                : i18n.t.menu.reasonDestroyed,
          }).trim()}
        </p>
      {/if}
      {#if appState.voyages.last}
        <p class={styles.lastVoyage} data-testid="last-adventure">
          {fmt(i18n.t.voyage.lastAdventure, { score: appState.voyages.last.score, time: formatDuration(appState.voyages.last.durationMs) })}
        </p>
      {/if}
      <ControlsGuide />
      <Button variant="small" class={styles.labButton} onclick={() => (labOpen = true)} text={i18n.t.menu.networkLab} />
    </div>
  </section>
  {#if tab}
    <LeaderboardPanel {tab} onTabChange={(next) => (tab = next)} onClose={closeLog} />
  {/if}
  {#if labOpen}
    <!-- It brings the whole mock backend along: the menu opens without it. -->
    {#await import('../network-lab/NetworkLab.svelte') then { default: NetworkLab }}
      <NetworkLab onClose={() => (labOpen = false)} />
    {/await}
  {/if}
</div>
