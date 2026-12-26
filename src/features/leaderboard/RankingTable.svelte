<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt, captainLabel } from '../../i18n/index.svelte';
  import { createRankingQuery } from '../../api/queries';
  import { sameConfig, type MatchConfig, type RankingEntry } from '../../api/contracts';
  import { formatDuration } from '../../ui/format';
  import LogPage from './LogPage.svelte';
  import { PAGE_SIZE } from './pageSize';
  import styles from './LeaderboardPanel.module.css';

  const PRESETS: readonly MatchConfig[] = [
    { sessionTimeSec: 120, spawnIntervalSec: 3 },
    { sessionTimeSec: 60, spawnIntervalSec: 2 },
    { sessionTimeSec: 180, spawnIntervalSec: 4 },
  ];

  const mine = $derived<MatchConfig>({
    sessionTimeSec: appState.settings.sessionTimeSec,
    spawnIntervalSec: appState.settings.spawnIntervalSec,
  });
  const options = $derived(PRESETS.some((p) => sameConfig(p, mine)) ? PRESETS : [mine, ...PRESETS]);

  let page = $state(1);
  let config = $state.raw<MatchConfig>({
    sessionTimeSec: appState.settings.sessionTimeSec,
    spawnIntervalSec: appState.settings.spawnIntervalSec,
  });

  const query = createRankingQuery(() => ({ page, pageSize: PAGE_SIZE, ...config }));
  const keyOf = (c: MatchConfig) => `${c.sessionTimeSec}/${c.spawnIntervalSec}`;
</script>

{#snippet filter()}
  <label class={styles.filter}>
    <span>{i18n.t.leaderboard.setup}</span>
    <select
      class="clay-field"
      value={keyOf(config)}
      onchange={(event) => {
        config = options.find((o) => keyOf(o) === event.currentTarget.value) ?? config;
        page = 1;
      }}
    >
      {#each options as o (keyOf(o))}
        <option value={keyOf(o)}>
          {fmt(i18n.t.leaderboard.setupOption, { session: o.sessionTimeSec, spawn: o.spawnIntervalSec })}{sameConfig(o, mine) ? ` ${i18n.t.leaderboard.yours}` : ''}
        </option>
      {/each}
    </select>
  </label>
{/snippet}

{#snippet table(items: RankingEntry[])}
  <table class={styles.table} aria-label={i18n.t.leaderboard.ranking}>
    <thead>
      <tr>
        <th scope="col">#</th>
        <th scope="col">{i18n.t.leaderboard.colCaptain}</th>
        <th scope="col" class={styles.number}>{i18n.t.leaderboard.colScore}</th>
        <th scope="col" class={styles.number}>{i18n.t.leaderboard.colTime}</th>
      </tr>
    </thead>
    <tbody>
      {#each items as row (row.matchId)}
        <tr aria-current={row.playerId === appState.player.playerId ? 'true' : undefined}>
          <td>{row.rank}</td>
          <td class={styles.name}>{captainLabel(row.playerName)}</td>
          <td class={styles.number}>{row.score}</td>
          <td class={styles.number}>{formatDuration(row.durationMs)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class={styles.caption}>{i18n.t.leaderboard.caption}</p>
{/snippet}

<LogPage
  {query}
  bind:page
  loading={i18n.t.leaderboard.loadingRanking}
  empty={i18n.t.leaderboard.emptyRanking}
  before={filter}
  {table}
/>
