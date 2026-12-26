<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n } from '../../i18n/index.svelte';
  import { createHistoryQuery } from '../../api/queries';
  import { rulesOf, type MatchRecord } from '../../api/contracts';
  import { RULES_VERSION } from '../../game/config/gameplay';
  import { formatDate, formatDuration } from '../../ui/format';
  import LogPage from './LogPage.svelte';
  import { PAGE_SIZE } from './pageSize';
  import styles from './LeaderboardPanel.module.css';

  let page = $state(1);
  const query = createHistoryQuery(() => ({ playerId: appState.player.playerId, page, pageSize: PAGE_SIZE }));
</script>

{#snippet table(items: MatchRecord[])}
  <table class={styles.table} aria-label={i18n.t.leaderboard.history}>
    <thead>
      <tr>
        <th scope="col">{i18n.t.leaderboard.colDate}</th>
        <th scope="col" class={styles.number}>{i18n.t.leaderboard.colScore}</th>
        <th scope="col" class={styles.number}>{i18n.t.leaderboard.colTime}</th>
        <th scope="col">{i18n.t.leaderboard.colResult}</th>
        <th scope="col">{i18n.t.leaderboard.colSetup}</th>
      </tr>
    </thead>
    <tbody>
      {#each items as row (row.matchId)}
        <tr>
          <td class={styles.whole}>{formatDate(row.endedAt, i18n.intlTag)}</td>
          <td class={styles.number}>{row.score}</td>
          <td class={styles.number}>{formatDuration(row.durationMs)}</td>
          <td>{row.endReason === 'time_up' ? i18n.t.leaderboard.timeUp : i18n.t.leaderboard.sunk}</td>
          <td class={styles.whole}>
            {row.config.sessionTimeSec}s / {row.config.spawnIntervalSec}s
            {#if rulesOf(row) !== RULES_VERSION}<small class={styles.oldRules}>{i18n.t.leaderboard.oldRules}</small>{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

<LogPage
  {query}
  bind:page
  loading={i18n.t.leaderboard.loadingHistory}
  empty={i18n.t.leaderboard.emptyHistory}
  {table}
/>
