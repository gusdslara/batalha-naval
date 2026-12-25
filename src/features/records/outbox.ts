import type { MatchRecord } from '../../api/contracts';
import { Store } from '../../game/bridge/store';

/**
 * Persistent outbox for completed matches. A record stays here until the API confirms it, survives
 * refreshes, and never blocks starting another match. The server deduplicates by matchId, so a
 * resend after an ambiguous failure (e.g. timeout after the write) recovers the same record.
 */
export type OutboxStatus = 'pending' | 'syncing' | 'failed';
export type RecordStatus = OutboxStatus | 'saved' | 'unknown';

/** Why the last attempt failed: a code, so the screen can say it in the language chosen now. */
export type SyncError = { code: 'timeout' | 'unreachable' | 'unexpected' } | { code: 'server'; status: number };

export interface OutboxEntry {
  record: MatchRecord;
  status: OutboxStatus;
  attempts: number;
  /** Epoch ms of the next automatic attempt (pending only). */
  nextAttemptAt: number;
  lastError: SyncError | null;
}

interface OutboxState {
  entries: OutboxEntry[];
  /** Recently confirmed matchIds (bounded), to show "Saved" after the entry leaves the outbox. */
  saved: string[];
}

const KEY = 'pirate-battle:outbox:v1';
const SAVED_LIMIT = 50;
/** Backoff for automatic retries, in seconds. */
const BACKOFF = [3, 8, 20, 45, 60];

function load(): OutboxState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as OutboxState | null;
    if (!parsed) return { entries: [], saved: [] };
    return {
      entries: parsed.entries.map((e) => ({
        ...e,
        // A request that was in flight when the page closed is simply pending again.
        ...(e.status === 'syncing' ? { status: 'pending' as const, nextAttemptAt: 0 } : {}),
        // Earlier versions stored a finished sentence here.
        lastError: typeof e.lastError === 'object' ? e.lastError : null,
      })),
      saved: parsed.saved ?? [],
    };
  } catch {
    return { entries: [], saved: [] };
  }
}

export const outboxStore = new Store<OutboxState>(load());

function commit(next: OutboxState) {
  outboxStore.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the outbox lives for this session */
  }
}

const update = (matchId: string, patch: Partial<OutboxEntry>) => {
  const state = outboxStore.getSnapshot();
  commit({ ...state, entries: state.entries.map((e) => (e.record.matchId === matchId ? { ...e, ...patch } : e)) });
};

export const outbox = {
  enqueue(record: MatchRecord) {
    const state = outboxStore.getSnapshot();
    if (state.entries.some((e) => e.record.matchId === record.matchId) || state.saved.includes(record.matchId)) return;
    commit({ ...state, entries: [...state.entries, { record, status: 'pending', attempts: 0, nextAttemptAt: 0, lastError: null }] });
  },
  markSyncing(matchId: string) {
    const entry = outboxStore.getSnapshot().entries.find((e) => e.record.matchId === matchId);
    update(matchId, { status: 'syncing', attempts: (entry?.attempts ?? 0) + 1 });
  },
  markSaved(matchId: string) {
    const state = outboxStore.getSnapshot();
    commit({
      entries: state.entries.filter((e) => e.record.matchId !== matchId),
      saved: [matchId, ...state.saved.filter((id) => id !== matchId)].slice(0, SAVED_LIMIT),
    });
  },
  markFailed(matchId: string, error: SyncError, retryable: boolean) {
    const entry = outboxStore.getSnapshot().entries.find((e) => e.record.matchId === matchId);
    const attempts = entry?.attempts ?? 1;
    const delay = BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)]! * 1000;
    update(matchId, { status: retryable ? 'pending' : 'failed', lastError: error, nextAttemptAt: retryable ? Date.now() + delay : Infinity });
  },
  /** Manual retry: due immediately. */
  retry(matchId: string) {
    update(matchId, { status: 'pending', nextAttemptAt: 0 });
  },
  retryAll() {
    const state = outboxStore.getSnapshot();
    commit({ ...state, entries: state.entries.map((e) => (e.status === 'syncing' ? e : { ...e, status: 'pending', nextAttemptAt: 0 })) });
  },
  clear() {
    commit({ entries: [], saved: [] });
  },
};

export function statusOf(state: OutboxState, matchId: string): RecordStatus {
  const entry = state.entries.find((e) => e.record.matchId === matchId);
  if (entry) return entry.status;
  return state.saved.includes(matchId) ? 'saved' : 'unknown';
}
