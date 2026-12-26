import { logMatch, parseLog, type CaptainLog, type FeatId, type RankId } from '../../game/config/progression';
import type { MatchFacts } from '../../game/simulation/summary';

/** Feats, rank and best scores: kept on this device only (rules in game/config/progression.ts). */
const KEY = 'pirate-battle:captain-log:v1';

/** What the result screen has to celebrate. */
export interface MatchNews {
  newFeats: FeatId[];
  rankUp: RankId | null;
  newBest: boolean;
}

export function loadCaptainLog(): CaptainLog {
  try {
    return parseLog(localStorage.getItem(KEY));
  } catch {
    return parseLog(null);
  }
}

/** Writes the match into the log and tells what was new in it. */
export function recordFacts(before: CaptainLog, facts: MatchFacts): { log: CaptainLog; news: MatchNews } {
  const { log, ...news } = logMatch(before, facts);
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    /* storage unavailable: the log lives for this session only */
  }
  return { log, news };
}
