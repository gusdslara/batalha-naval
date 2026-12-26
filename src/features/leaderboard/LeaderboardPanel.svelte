<script lang="ts">
  import { i18n } from '../../i18n/index.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import FeatsList from './FeatsList.svelte';
  import RankingTable from './RankingTable.svelte';
  import HistoryTable from './HistoryTable.svelte';
  import styles from './LeaderboardPanel.module.css';

  export type LeaderboardTab = 'ranking' | 'history' | 'feats';
  const TABS: readonly LeaderboardTab[] = ['ranking', 'history', 'feats'];

  let {
    tab,
    onTabChange,
    onClose,
  }: { tab: LeaderboardTab; onTabChange: (tab: LeaderboardTab) => void; onClose: () => void } = $props();

  let panelEl = $state<HTMLElement | null>(null);

  const focusTab = (name: LeaderboardTab) => panelEl?.querySelector<HTMLElement>(`#tab-${name}`)?.focus({ preventScroll: true });

  // Opening the log moves focus into it; MainMenu gives it back to the opener on close.
  $effect(() => {
    panelEl?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  });

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  }

  function handleTabKeydown(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? tab;
    onTabChange(next);
    focusTab(next);
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<section
  bind:this={panelEl}
  id="captains-log"
  class={`clay slap ${styles.panel}`}
  aria-label={i18n.t.leaderboard.captainsLog}
  {@attach molded('navy', 'panel')}
>
  <div class={styles.head}>
    <div role="tablist" class={styles.tablist} aria-label={i18n.t.leaderboard.captainsLog}>
      {#each TABS as t (t)}
        <button
          id={`tab-${t}`}
          role="tab"
          type="button"
          aria-selected={tab === t}
          aria-controls={tab === t ? `panel-${t}` : undefined}
          tabindex={tab === t ? 0 : -1}
          class={`clay ${styles.tab}`}
          onclick={() => onTabChange(t)}
          onkeydown={handleTabKeydown}
          {@attach molded(tab === t ? 'brass' : 'deep', 'plate')}
        >
          <Letters text={i18n.t.leaderboard[t]} dye={tab === t ? 'ink' : 'cream'} stamped={tab === t} />
        </button>
      {/each}
    </div>
    <button type="button" class={`clay-disc ${styles.close}`} aria-label={i18n.t.leaderboard.close} data-back onclick={onClose}>
      <!-- Lucide "x" -->
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" aria-hidden="true">
        <path d="M18 6 6 18" /><path d="m6 6 12 12" />
      </svg>
    </button>
  </div>

  <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} class={styles.tabpanel}>
    <!-- Each table owns its query, so showing a tab again refreshes it and only the open tab hits the API. -->
    {#if tab === 'ranking'}<RankingTable />{:else if tab === 'history'}<HistoryTable />{:else}<FeatsList />{/if}
  </div>
</section>
