import { beforeEach, expect, test } from 'bun:test';
import type { MatchRecord } from '../../../api/contracts';
import { outbox, outboxStore, statusOf } from '../outbox';

const record: MatchRecord = {
  matchId: 'match-1', playerId: 'p', playerName: 'T', endedAt: new Date(0).toISOString(), score: 3, durationMs: 1000,
  endReason: 'destroyed', config: { sessionTimeSec: 60, spawnIntervalSec: 1 },
};

beforeEach(() => outbox.clear());

test('a record moves pending → syncing → saved and is never enqueued twice', () => {
  outbox.enqueue(record);
  outbox.enqueue(record);
  expect(outboxStore.getSnapshot().entries).toHaveLength(1);
  expect(statusOf(outboxStore.getSnapshot(), record.matchId)).toBe('pending');
  outbox.markSyncing(record.matchId);
  expect(statusOf(outboxStore.getSnapshot(), record.matchId)).toBe('syncing');
  outbox.markSaved(record.matchId);
  expect(outboxStore.getSnapshot().entries).toHaveLength(0);
  expect(statusOf(outboxStore.getSnapshot(), record.matchId)).toBe('saved');
  outbox.enqueue(record); // a saved match is not resubmitted
  expect(outboxStore.getSnapshot().entries).toHaveLength(0);
});

test('transient failures back off; client errors need a manual retry', () => {
  outbox.enqueue(record);
  outbox.markSyncing(record.matchId);
  const before = Date.now();
  outbox.markFailed(record.matchId, { code: 'timeout' }, true);
  let entry = outboxStore.getSnapshot().entries[0]!;
  expect(entry.status).toBe('pending');
  expect(entry.nextAttemptAt).toBeGreaterThanOrEqual(before + 3000);
  outbox.markSyncing(record.matchId);
  outbox.markFailed(record.matchId, { code: 'server', status: 400 }, false);
  entry = outboxStore.getSnapshot().entries[0]!;
  expect(entry.status).toBe('failed');
  expect(entry.lastError).toEqual({ code: 'server', status: 400 });
  expect(entry.attempts).toBe(2);
  outbox.retry(record.matchId);
  expect(outboxStore.getSnapshot().entries[0]!.status).toBe('pending');
  expect(outboxStore.getSnapshot().entries[0]!.nextAttemptAt).toBe(0);
});
