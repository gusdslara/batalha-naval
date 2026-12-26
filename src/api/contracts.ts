import type { ChoiceId, EnemyKind } from '../game/config/gameplay';

/** Shared REST contracts between the Axios client and the MSW handlers. */
export type EndReason = 'time_up' | 'destroyed';

export interface MatchConfig {
  sessionTimeSec: number;
  spawnIntervalSec: number;
}

/** What the match was made of: enough to check the score against, and to tell the story later. */
export interface MatchStats {
  kills: Record<EnemyKind, number>;
  elites: number;
  forts: number;
  chests: number;
  objectives: number;
  cards: ChoiceId[];
  bestMultiplier: number;
  level: number;
  boss: boolean;
}

export interface MatchRecord {
  matchId: string;
  playerId: string;
  playerName: string;
  /** ISO-8601 timestamp of when the match ended. */
  endedAt: string;
  score: number;
  /** Effective active play time in milliseconds. */
  durationMs: number;
  endReason: EndReason;
  config: MatchConfig;
  /** Rules the score was made under. Records from before it existed count as 1. */
  rulesVersion?: number;
  /** The sea and the draws of the match. */
  seed?: number;
  stats?: MatchStats;
}

export const rulesOf = (record: Pick<MatchRecord, 'rulesVersion'>) => record.rulesVersion ?? 1;

export interface SubmitMatchResponse {
  record: MatchRecord;
  /** True when the server already had this matchId (idempotent replay). */
  duplicate: boolean;
}

export interface RankingEntry {
  rank: number;
  matchId: string;
  playerId: string;
  playerName: string;
  score: number;
  durationMs: number;
  endedAt: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface RankingQuery {
  page: number;
  pageSize: number;
  sessionTimeSec: number;
  spawnIntervalSec: number;
  rulesVersion: number;
}

export interface HistoryQuery {
  playerId: string;
  page: number;
  pageSize: number;
}

export interface ApiError {
  code: string;
  message: string;
}

/**
 * Deterministic ranking order: higher score first, then shorter effective duration,
 * then earlier completion, then matchId as the final tiebreaker.
 */
export function compareRanking(a: MatchRecord, b: MatchRecord): number {
  return (
    b.score - a.score ||
    a.durationMs - b.durationMs ||
    a.endedAt.localeCompare(b.endedAt) ||
    a.matchId.localeCompare(b.matchId)
  );
}

export const sameConfig = (a: MatchConfig, b: MatchConfig) =>
  a.sessionTimeSec === b.sessionTimeSec && a.spawnIntervalSec === b.spawnIntervalSec;
