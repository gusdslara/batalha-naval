import { beforeEach, describe, expect, test } from 'bun:test';
import { compareRanking, type MatchRecord, type MatchStats } from '../contracts';
import { DEFAULT_GAMEPLAY, RULES_VERSION, scoreCeiling } from '../../game/config/gameplay';
import { faultOf } from '../../mocks/checkRecord';
import { buildFixtures, insertMatch, queryHistory, queryRanking, resetDb } from '../../mocks/db';

const record = (patch: Partial<MatchRecord>): MatchRecord => ({
  matchId: 'm',
  playerId: 'p',
  playerName: 'Tester',
  endedAt: '2026-11-01T10:00:00.000Z',
  score: 10,
  durationMs: 60_000,
  endReason: 'time_up',
  config: { sessionTimeSec: 90, spawnIntervalSec: 2.5 },
  rulesVersion: RULES_VERSION,
  ...patch,
});

describe('ranking order', () => {
  test('score, then shorter duration, then earlier finish, then matchId', () => {
    const list = [
      record({ matchId: 'd', score: 9 }),
      record({ matchId: 'c', score: 10, durationMs: 70_000 }),
      record({ matchId: 'b', score: 10, endedAt: '2026-11-02T00:00:00.000Z' }),
      record({ matchId: 'a2', score: 10 }),
      record({ matchId: 'a1', score: 10 }),
    ];
    expect([...list].sort(compareRanking).map((r) => r.matchId)).toEqual(['a1', 'a2', 'b', 'c', 'd']);
    expect([...list].reverse().sort(compareRanking).map((r) => r.matchId)).toEqual(['a1', 'a2', 'b', 'c', 'd']);
  });
});

describe('mock server', () => {
  beforeEach(() => resetDb());

  test('submissions are idempotent by matchId', () => {
    const first = insertMatch(record({ matchId: 'same', playerId: 'me' }));
    const again = insertMatch(record({ matchId: 'same', playerId: 'me', score: 99 }));
    expect(first.duplicate).toBe(false);
    expect(again.duplicate).toBe(true);
    expect(again.record.score).toBe(10);
    expect(queryHistory('me', 1, 10).totalItems).toBe(1);
  });

  test('the ranking only compares matches with the same setup', () => {
    insertMatch(record({ matchId: 'mine', playerId: 'me', score: 999 }));
    const sameSetup = queryRanking({ sessionTimeSec: 90, spawnIntervalSec: 2.5 }, 1, 10);
    expect(sameSetup.items.map((e) => e.matchId)).toEqual(['mine']);
    const otherSetup = queryRanking({ sessionTimeSec: 120, spawnIntervalSec: 3 }, 1, 10);
    expect(otherSetup.items.some((e) => e.matchId === 'mine')).toBe(false);
    expect(otherSetup.totalPages).toBeGreaterThan(1);
    expect(otherSetup.items.map((e) => e.rank)).toEqual(otherSetup.items.map((_, i) => i + 1));
  });

  test('scores made under older rules stay in the history, out of the ranking', () => {
    insertMatch(record({ matchId: 'old', playerId: 'me', score: 14, rulesVersion: undefined }));
    insertMatch(record({ matchId: 'second', playerId: 'me', score: 1400, rulesVersion: 2 }));
    insertMatch(record({ matchId: 'new', playerId: 'me', score: 900 }));
    const config = { sessionTimeSec: 90, spawnIntervalSec: 2.5 };
    expect(queryRanking(config, 1, 10).items.map((e) => e.matchId)).toEqual(['new']);
    expect(queryRanking(config, 1, 10, 1).items.map((e) => e.matchId)).toEqual(['old']);
    expect(queryRanking(config, 1, 10, 2).items.map((e) => e.matchId)).toEqual(['second']);
    expect(queryHistory('me', 1, 10).totalItems).toBe(3);
  });

  test('the made-up captains have scores a match can reach', () => {
    for (const r of buildFixtures()) {
      expect(r.score).toBeGreaterThan(0);
      expect(r.score).toBeLessThan(scoreCeiling(r.config));
    }
  });
});

describe('what the server refuses', () => {
  const stats: MatchStats = { kills: { chaser: 4, shooter: 2, sloop: 0, mortar: 0, galleon: 0 }, elites: 0, forts: 0, chests: 1, objectives: 1, cards: ['hull'], bestMultiplier: 3, level: 2, boss: false };
  const honest = record({ score: 200, durationMs: 90_000, stats });

  test('a record that adds up is taken, and one of the old rules is left alone', () => {
    expect(faultOf(honest)).toBeNull();
    expect(faultOf({ ...honest, score: 21, rulesVersion: undefined, stats: undefined })).toBeNull();
    // Version 2 had more ships and other prices: its scores are not held against the ones of today.
    expect(faultOf({ ...honest, score: 48_000, rulesVersion: 2 })).toBeNull();
  });

  test('records that contradict themselves are not', () => {
    expect(faultOf({ ...honest, rulesVersion: 99 })).toBe('unknown_rules');
    expect(faultOf({ ...honest, config: { sessionTimeSec: 9000, spawnIntervalSec: 3 } })).toBe('bad_config');
    expect(faultOf({ ...honest, durationMs: 91_000 })).toBe('bad_duration');
    expect(faultOf({ ...honest, durationMs: 40_000 })).toBe('bad_duration'); // the bell rang early?
    expect(faultOf({ ...honest, endReason: 'destroyed', durationMs: 40_000 })).toBeNull();
    expect(faultOf({ ...honest, score: 1.5 })).toBe('bad_score');
    expect(faultOf({ ...honest, score: scoreCeiling(honest.config) + 1 })).toBe('bad_score');
    const all = stats.kills.chaser * DEFAULT_GAMEPLAY.score.values.chaser + stats.kills.shooter * DEFAULT_GAMEPLAY.score.values.shooter;
    expect(faultOf({ ...honest, score: all * DEFAULT_GAMEPLAY.score.combo.maxMultiplier + 5000 })).toBe('bad_score');
    expect(faultOf({ ...honest, stats: undefined })).toBe('bad_stats');
  });
});
