import { useSyncExternalStore } from 'react';
import { outbox, outboxStore, statusOf, type RecordStatus as Status } from './outbox';
import { Button } from '../../ui/Button';
import styles from './RecordStatus.module.css';

const COPY: Record<Status, string> = {
  saved: 'Saved to the captain’s log',
  syncing: 'Saving to the captain’s log…',
  pending: 'Not saved yet — will retry automatically',
  failed: 'Could not be saved',
  unknown: 'Not recorded',
};

/** Shows where a completed match stands in the outbox, with a manual retry. */
export function RecordStatus({ matchId }: { matchId: string }) {
  const state = useSyncExternalStore(outboxStore.subscribe, outboxStore.getSnapshot);
  const status = statusOf(state, matchId);
  const entry = state.entries.find((e) => e.record.matchId === matchId);
  return (
    <div className={styles.status} data-status={status}>
      <p role="status" aria-live="polite" data-testid="record-status">
        <span className={styles.dot} aria-hidden="true" />
        {COPY[status]}
        {entry?.lastError && status !== 'syncing' ? <span className={styles.detail}> {entry.lastError}</span> : null}
      </p>
      {(status === 'pending' || status === 'failed') && (
        <Button variant="secondary" onClick={() => outbox.retry(matchId)}>Retry now</Button>
      )}
    </div>
  );
}
