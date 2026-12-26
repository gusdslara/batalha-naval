import type { EndReason } from '../../api/contracts';
import { DEFAULT_GAMEPLAY, ENEMY_KINDS, RULES_VERSION, type BaseGameplayConfig, type EnemyKind } from '../config/gameplay';
import { STEP_MS } from './clock';
import type { ChoiceId, DamageCause, PickupKind, World } from './types';

/** What a finished match was, as plain numbers: for the result screen, the captain's log and the record sent to the ranking. */
export interface MatchFacts {
  rulesVersion: number;
  seed: number;
  score: number;
  durationMs: number;
  endReason: EndReason | null;
  sessionTimeSec: number;
  spawnIntervalSec: number;
  kills: Record<EnemyKind, number>;
  sunkBy: Partial<Record<DamageCause, number>>;
  elites: number;
  boss: boolean;
  forts: number;
  chests: number;
  coins: number;
  level: number;
  cards: ChoiceId[];
  bestCombo: number;
  bestMultiplier: number;
  /** Orders of the day fulfilled, and how many there were. */
  objectives: number;
  objectivesGiven: number;
  damageTaken: number;
  healed: number;
  dashes: number;
  pickups: Record<PickupKind, number>;
}

export function summarize(world: World): MatchFacts {
  const { tally, config } = world;
  return {
    rulesVersion: RULES_VERSION,
    seed: world.seed,
    score: world.score,
    durationMs: Math.round(world.tick * STEP_MS),
    endReason: world.endReason,
    sessionTimeSec: config.sessionTimeSec,
    spawnIntervalSec: config.spawn.intervalSec,
    kills: { ...world.kills },
    sunkBy: { ...tally.sunkBy },
    elites: tally.elites,
    boss: tally.boss,
    forts: tally.forts,
    chests: tally.chests,
    coins: tally.coins,
    level: world.progress.level,
    cards: [...tally.cards],
    bestCombo: tally.bestCombo,
    bestMultiplier: tally.bestMultiplier,
    objectives: tally.objectives,
    objectivesGiven: world.objectives.length,
    damageTaken: tally.damageTaken,
    healed: tally.healed,
    dashes: tally.dashes,
    pickups: { ...tally.pickups },
  };
}

/**
 * The most points these facts can have earned: every sinking at the top multiplier, every elite at its
 * dearest. A record whose score is above it contradicts itself, whatever happened in the match; the
 * ranking server checks this together with scoreCeiling(), which needs no facts at all.
 */
export function scoreBound(facts: Pick<MatchFacts, 'kills' | 'elites' | 'forts' | 'chests' | 'objectives' | 'cards'>, config: BaseGameplayConfig = DEFAULT_GAMEPLAY): number {
  const { score, elite, upgrades } = config;
  const top = score.combo.maxMultiplier;
  const dearest = Math.max(...ENEMY_KINDS.filter((kind) => kind !== 'galleon').map((kind) => score.values[kind]));
  let bound = 0;
  for (const kind of ENEMY_KINDS) bound += facts.kills[kind] * score.values[kind] * top;
  bound += facts.elites * dearest * (elite.score - 1) * top;
  bound += facts.forts * score.fort * top;
  bound += facts.chests * score.chest;
  bound += facts.objectives * score.objective;
  bound += facts.cards.filter((id) => id === 'bounty').length * upgrades.bounty.score;
  return bound;
}
