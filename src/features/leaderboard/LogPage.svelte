<script lang="ts" generics="T">
  import { isAxiosError } from 'axios';
  import type { Snippet } from 'svelte';
  import type { Page } from '../../api/contracts';
  import { i18n, fmt } from '../../i18n/index.svelte';
  import Button from '../../ui/Button.svelte';
  import styles from './LeaderboardPanel.module.css';

  interface PageQuery {
    data: Page<T> | undefined;
    error: Error | null;
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    refetch: () => unknown;
  }

  let {
    query,
    page = $bindable(),
    loading,
    empty,
    before,
    table,
  }: {
    query: PageQuery;
    page: number;
    loading: string;
    empty: string;
    /** Shown above every state, for example a filter. */
    before?: Snippet;
    table: Snippet<[T[]]>;
  } = $props();

  let totalPages = $state(1);
  $effect(() => {
    if (query.data) totalPages = query.data.totalPages;
  });
  const shown = $derived(Math.min(page, totalPages));

  const message = $derived.by(() => {
    const error = query.error;
    if (!isAxiosError(error)) return i18n.t.leaderboard.errGeneric;
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return i18n.t.leaderboard.errTimeout;
    if (error.response) return fmt(i18n.t.leaderboard.errServer, { status: error.response.status });
    return i18n.t.leaderboard.errUnreachable;
  });
</script>

<div class={`felt-scroll ${styles.scroll}`}>
  {@render before?.()}
  {#if query.isPending}
    <p class={styles.state} role="status">{loading}</p>
  {:else if query.isError}
    <div role="alert" class={styles.state}>
      <p>{message}</p>
      <Button variant="secondary" onclick={() => void query.refetch()}>{i18n.t.leaderboard.tryAgain}</Button>
    </div>
  {:else if query.data}
    {#if query.data.items.length === 0}
      <p class={styles.state}>{empty}</p>
    {:else}
      {@render table(query.data.items)}
    {/if}
  {/if}
</div>

<!-- Kept on errors too, so a page that fails to load is not a dead end. -->
{#if !query.isPending && (totalPages > 1 || query.data)}
  <nav class={styles.pager} aria-label={i18n.t.leaderboard.pagination}>
    <Button variant="secondary" disabled={shown <= 1} onclick={() => (page = shown - 1)}>{i18n.t.leaderboard.previous}</Button>
    <span aria-live="polite">
      {fmt(i18n.t.leaderboard.pageOf, { page: shown, total: totalPages })}<span class={styles.updating} data-on={query.isFetching || undefined}>{query.isFetching ? i18n.t.leaderboard.updating : ''}</span>
    </span>
    <Button variant="secondary" disabled={shown >= totalPages} onclick={() => (page = shown + 1)}>{i18n.t.leaderboard.next}</Button>
  </nav>
{/if}
