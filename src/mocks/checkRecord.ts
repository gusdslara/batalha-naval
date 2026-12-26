import { rulesOf, type MatchRecord } from '../api/contracts';
import { ENEMY_KINDS, RULES_VERSION, scoreCeiling } from '../game/config/gameplay';
import { invalidSettings } from '../game/config/settings';
import { scoreBound } from '../game/simulation/summary';

/**
 * Why a record cannot be true, or null. The score is worked out on the player's device, so the server
 * can only refuse what contradicts itself or no match could reach. Records of older rules are kept as
 * they are: they only show up in the player's own history.
 */
export function faultOf(record: MatchRecord): string | null {
  const rules = rulesOf(record);
  if (rules >= 1 && rules < RULES_VERSION) return null;
  if (rules !== RULES_VERSION) return 'unknown_rules';
  const { config, stats, score, durationMs, endReason } = record;
  if (invalidSettings(config).length > 0) return 'bad_config';
  const sessionMs = config.sessionTimeSec * 1000;
  if (!(durationMs >= 0 && durationMs <= sessionMs)) return 'bad_duration';
  if (endReason === 'time_up' && durationMs !== sessionMs) return 'bad_duration';
  if (!Number.isInteger(score) || score < 0 || score > scoreCeiling(config)) return 'bad_score';
  if (!stats || ENEMY_KINDS.some((kind) => !Number.isInteger(stats.kills[kind]) || stats.kills[kind] < 0)) return 'bad_stats';
  if (score > scoreBound(stats)) return 'bad_score';
  return null;
}
