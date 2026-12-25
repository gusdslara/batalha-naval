<script lang="ts">
  import { isAxiosError } from 'axios';
  import { createSubmitMatchMutation } from '../../api/queries';
  import { outbox, outboxStore, type SyncError } from './outbox';

  const TICK_MS = 1000;

  function describe(error: unknown): { reason: SyncError; retryable: boolean } {
    if (!isAxiosError(error)) return { reason: { code: 'unexpected' }, retryable: true };
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return { reason: { code: 'timeout' }, retryable: true };
    if (!error.response) return { reason: { code: 'unreachable' }, retryable: true };
    const { status } = error.response;
    return { reason: { code: 'server', status }, retryable: status >= 500 || status === 408 || status === 429 };
  }

  const submitMutation = createSubmitMatchMutation();
  let busy = false;
  let entryCount = $state(outboxStore.getSnapshot().entries.length);

  $effect(() => {
    entryCount = outboxStore.getSnapshot().entries.length;
    return outboxStore.subscribe(() => {
      entryCount = outboxStore.getSnapshot().entries.length;
    });
  });

  $effect(() => {
    void entryCount;
    let cancelled = false;
    const pump = async () => {
      if (busy || cancelled) return;
      const due = outboxStore.getSnapshot().entries.find((e) => e.status === 'pending' && e.nextAttemptAt <= Date.now());
      if (!due) return;
      busy = true;
      const id = due.record.matchId;
      outbox.markSyncing(id);
      try {
        await submitMutation.mutateAsync(due.record);
        outbox.markSaved(id);
      } catch (error) {
        const { reason, retryable } = describe(error);
        outbox.markFailed(id, reason, retryable);
      } finally {
        busy = false;
      }
      if (!cancelled) void pump();
    };
    void pump();
    const interval = window.setInterval(() => void pump(), TICK_MS);
    const online = () => {
      outbox.retryAll();
      void pump();
    };
    window.addEventListener('online', online);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('online', online);
    };
  });
</script>
