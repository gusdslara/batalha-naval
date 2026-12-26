import { ENEMY_KINDS, type EnemyKind } from './gameplay';
import type { MatchFacts } from '../simulation/summary';

/**
 * What stays between matches: the captain's log. It lives on the device, is never bought and never
 * makes the ship stronger, so every match of the ranking starts equal. It gives reasons to come back:
 * feats to collect, a rank that grows with them, and a best score for each setup.
 * Pure: the caller reads and writes the storage (suggested key: 'pirate-battle:captain-log:v1').
 */
export const FEAT_IDS = [
  'firstBlood', 'survivor', 'broadsider', 'rammer', 'powderMonkey', 'matador', 'chain',
  'fortBreaker', 'treasureHunter', 'galleonSlayer', 'untouchable', 'orders', 'oldSalt', 'veteran',
] as const;
export type FeatId = (typeof FEAT_IDS)[number];

/** Each feat is one thing done in one match (the last two count over all of them). All numbers of the log's balance are here. */
export const FEATS: Record<FeatId, (match: MatchFacts, log: CaptainLog) => boolean> = {
  firstBlood: (m) => ENEMY_KINDS.some((kind) => m.kills[kind] > 0),
  survivor: (m) => m.endReason === 'time_up',
  broadsider: (m) => (m.sunkBy.broadside ?? 0) >= 3,
  rammer: (m) => (m.sunkBy.ram ?? 0) >= 2,
  powderMonkey: (m) => (m.sunkBy.barrel ?? 0) >= 2,
  matador: (m) => (m.sunkBy.crash ?? 0) >= 2,
  chain: (m) => m.bestMultiplier >= 5,
  fortBreaker: (m) => m.forts >= 1,
  treasureHunter: (m) => m.chests >= 3,
  galleonSlayer: (m) => m.boss,
  untouchable: (m) => m.endReason === 'time_up' && m.damageTaken <= 20,
  orders: (m) => m.objectivesGiven >= 3 && m.objectives >= m.objectivesGiven,
  oldSalt: (m) => m.level >= 8,
  veteran: (_m, log) => log.matches >= 25,
};

export const RANKS = [
  { id: 'cabinBoy', feats: 0 },
  { id: 'sailor', feats: 2 },
  { id: 'boatswain', feats: 5 },
  { id: 'captain', feats: 8 },
  { id: 'commodore', feats: 11 },
  { id: 'admiral', feats: 14 },
] as const;
export type RankId = (typeof RANKS)[number]['id'];

export interface CaptainLog {
  version: 1;
  matches: number;
  sunk: Record<EnemyKind, number>;
  coins: number;
  /** Feat → number of the match (1, 2, 3…) in which it was done. */
  feats: Partial<Record<FeatId, number>>;
  /** Best score for each setup, under the key of setupKey(). */
  best: Record<string, number>;
}

export const emptyLog = (): CaptainLog => ({
  version: 1,
  matches: 0,
  sunk: Object.fromEntries(ENEMY_KINDS.map((kind) => [kind, 0])) as Record<EnemyKind, number>,
  coins: 0,
  feats: {},
  best: {},
});

export const setupKey = (match: { sessionTimeSec: number; spawnIntervalSec: number }) => match.sessionTimeSec + 'x' + match.spawnIntervalSec;

export const rankOf = (log: CaptainLog): RankId => RANKS.findLast((rank) => Object.keys(log.feats).length >= rank.feats)!.id;

/** The log read back from storage: anything that is not a log of this version starts a new one. */
export function parseLog(raw: string | null): CaptainLog {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<CaptainLog>) : null;
    if (!value || value.version !== 1 || typeof value.matches !== 'number') return emptyLog();
    const fresh = emptyLog();
    return { ...fresh, ...value, sunk: { ...fresh.sunk, ...value.sunk }, feats: { ...value.feats }, best: { ...value.best } };
  } catch {
    return emptyLog();
  }
}

/** Writes one finished match into the log. Returns the new log and what the result screen should celebrate. */
export function logMatch(log: CaptainLog, match: MatchFacts): { log: CaptainLog; newFeats: FeatId[]; rankUp: RankId | null; newBest: boolean } {
  const next: CaptainLog = { ...log, matches: log.matches + 1, sunk: { ...log.sunk }, coins: log.coins + match.coins, feats: { ...log.feats }, best: { ...log.best } };
  for (const kind of ENEMY_KINDS) next.sunk[kind] += match.kills[kind];
  const newFeats = FEAT_IDS.filter((id) => next.feats[id] === undefined && FEATS[id](match, next));
  for (const id of newFeats) next.feats[id] = next.matches;
  const key = setupKey(match);
  const newBest = match.score > (log.best[key] ?? 0);
  if (newBest) next.best[key] = match.score;
  const rank = rankOf(next);
  return { log: next, newFeats, rankUp: rank === rankOf(log) ? null : rank, newBest };
}
