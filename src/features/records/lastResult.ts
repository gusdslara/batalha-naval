import type { MatchRecord } from '../../api/contracts';
import type { MatchFacts } from '../../game/simulation/summary';
import type { MatchNews } from './captainLog';

const KEY = 'pirate-battle:last-result:v1';

export interface LastResult {
  record: MatchRecord;
  seed: number;
  /** Missing in results stored by earlier versions. */
  facts?: MatchFacts;
  news?: MatchNews;
}

export function loadLastResult(): LastResult | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LastResult | null;
    return parsed?.record?.matchId ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastResult(result: LastResult) {
  try {
    localStorage.setItem(KEY, JSON.stringify(result));
  } catch {
    /* storage unavailable */
  }
}
