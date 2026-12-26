<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { FEAT_IDS, rankOf } from '../../game/config/progression';
  import { icons } from '../../ui/icons.svelte';
  import { scrollCue } from '../../ui/scrollCue';
  import styles from './LeaderboardPanel.module.css';

  const log = $derived(appState.captainLog);
  const done = $derived(FEAT_IDS.filter((id) => log.feats[id] !== undefined).length);
</script>

<div class={`clay-scroll ${styles.scroll}`} {@attach scrollCue}>
  <p class={styles.caption} data-testid="feats-note">{fmt(i18n.t.leaderboard.featsNote, { done, all: FEAT_IDS.length, rank: i18n.t.result.ranks[rankOf(log)] })}</p>
  <ul class={styles.feats}>
    {#each FEAT_IDS as id (id)}
      {@render feat(i18n.t.result.feats[id], log.feats[id] !== undefined)}
    {/each}
  </ul>
</div>

{#snippet feat(text: string, achieved: boolean)}
  <li data-done={achieved || undefined}>
    <span class={styles.mark} aria-hidden="true">{#if achieved}<img src={icons.iconCheck} alt="" width="18" height="18" />{/if}</span>
    <span>{text}</span>
    {#if achieved}<span class="visually-hidden">({i18n.t.leaderboard.featDone})</span>{/if}
  </li>
{/snippet}
