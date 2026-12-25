<script lang="ts">
  import { i18n, fmt } from '../../i18n/index.svelte';
  import { outbox, outboxStore, statusOf, type RecordStatus as Status, type SyncError } from './outbox';
  import Button from '../../ui/Button.svelte';
  import styles from './RecordStatus.module.css';

  let { matchId }: { matchId: string } = $props();

  let snapshot = $state.raw(outboxStore.getSnapshot()); // replaced as a whole, never mutated

  $effect(() => {
    snapshot = outboxStore.getSnapshot();
    return outboxStore.subscribe(() => {
      snapshot = outboxStore.getSnapshot();
    });
  });

  function explain(error: SyncError): string {
    const t = i18n.t.records;
    if (error.code === 'server') return fmt(t.errServer, { status: error.status });
    return { timeout: t.errTimeout, unreachable: t.errUnreachable, unexpected: t.errUnexpected }[error.code];
  }

  const status = $derived(statusOf(snapshot, matchId));
  const entry = $derived(snapshot.entries.find((e) => e.record.matchId === matchId));
  const label = $derived(
    (
      {
        saved: i18n.t.records.saved,
        syncing: i18n.t.records.syncing,
        pending: i18n.t.records.pending,
        failed: i18n.t.records.failed,
        unknown: i18n.t.records.unknown,
      } satisfies Record<Status, string>
    )[status],
  );
</script>

<div class={styles.status} data-status={status}>
  <p role="status" aria-live="polite" data-testid="record-status">
    <span class={styles.dot} aria-hidden="true"></span>
    {label}
    {#if entry?.lastError && status !== 'syncing'}
      <span class={styles.detail}> {explain(entry.lastError)}</span>
    {/if}
  </p>
  {#if status === 'pending' || status === 'failed'}
    <Button variant="secondary" onclick={() => outbox.retry(matchId)}>{i18n.t.records.retryNow}</Button>
  {/if}
</div>
