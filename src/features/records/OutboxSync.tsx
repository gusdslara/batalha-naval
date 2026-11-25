import { useEffect, useRef, useSyncExternalStore } from 'react';
import { isAxiosError } from 'axios';
import { useSubmitMatch } from '../../api/queries';
import { outbox, outboxStore } from './outbox';

const TICK_MS = 1000;

function describe(error: unknown): { message: string; retryable: boolean } {
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return { message: 'The request timed out.', retryable: true };
    if (!error.response) return { message: 'The harbour is unreachable.', retryable: true };
    const status = error.response.status;
    return { message: `The server answered ${status}.`, retryable: status >= 500 || status === 408 || status === 429 };
  }
  return { message: 'Unexpected error.', retryable: true };
}

/**
 * Background worker (renders nothing): sends due outbox entries one at a time through the
 * TanStack Query mutation. Runs for the whole app lifetime, including during matches.
 */
export function OutboxSync() {
  const state = useSyncExternalStore(outboxStore.subscribe, outboxStore.getSnapshot);
  const { mutateAsync } = useSubmitMatch();
  const busy = useRef(false);
  const mutateRef = useRef(mutateAsync);
  useEffect(() => {
    mutateRef.current = mutateAsync;
  }, [mutateAsync]);

  useEffect(() => {
    let cancelled = false;
    const pump = async () => {
      if (busy.current || cancelled) return;
      const due = outboxStore.getSnapshot().entries.find((e) => e.status === 'pending' && e.nextAttemptAt <= Date.now());
      if (!due) return;
      busy.current = true;
      const id = due.record.matchId;
      outbox.markSyncing(id);
      try {
        await mutateRef.current(due.record);
        outbox.markSaved(id);
      } catch (error) {
        const { message, retryable } = describe(error);
        outbox.markFailed(id, message, retryable);
      } finally {
        busy.current = false;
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
  }, [state.entries.length]);

  return null;
}
