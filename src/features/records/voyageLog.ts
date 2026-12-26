import type { MatchSummary } from '../../game/GameSession';

/** Adventures keep their own book: nothing of it goes to the ranking of the quick battles. */
const KEY = 'pirate-battle:voyages:v1';

export interface VoyageEntry {
  score: number;
  durationMs: number;
  endReason: 'retired' | 'destroyed';
  /** The ship went down full of water, not shot to pieces. Missing in older books. */
  flooded?: boolean;
  sunk: number;
  level: number;
  endedAt: string;
}

export interface VoyageLog {
  count: number;
  best: number;
  longestMs: number;
  last: VoyageEntry | null;
}

export const EMPTY_VOYAGES: VoyageLog = { count: 0, best: 0, longestMs: 0, last: null };

export function loadVoyages(): VoyageLog {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<VoyageLog> | null;
    if (!parsed || typeof parsed.count !== 'number') return EMPTY_VOYAGES;
    return { count: parsed.count, best: Number(parsed.best) || 0, longestMs: Number(parsed.longestMs) || 0, last: parsed.last ?? null };
  } catch {
    return EMPTY_VOYAGES;
  }
}

/** The book after one more voyage, and whether it was the best so far. */
export function addVoyage(log: VoyageLog, summary: MatchSummary, endedAt: string): { log: VoyageLog; newBest: boolean } {
  const sunk = Object.values(summary.facts.kills).reduce((sum, n) => sum + n, 0);
  const last: VoyageEntry = {
    score: summary.score,
    durationMs: summary.durationMs,
    endReason: summary.endReason === 'destroyed' ? 'destroyed' : 'retired',
    flooded: summary.flooded,
    sunk,
    level: summary.facts.level,
    endedAt,
  };
  const newBest = summary.score > log.best;
  return { log: { count: log.count + 1, best: Math.max(log.best, summary.score), longestMs: Math.max(log.longestMs, summary.durationMs), last }, newBest };
}

export function saveVoyages(log: VoyageLog) {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    /* storage unavailable */
  }
}
