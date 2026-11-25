import { beforeEach, describe, expect, test } from 'bun:test';
import { compareRanking, type MatchRecord } from '../contracts';
import { insertMatch, queryHistory, queryRanking, resetDb } from '../../mocks/db';

const record = (patch: Partial<MatchRecord>): MatchRecord => ({
  matchId: 'm',
  playerId: 'p',
  playerName: 'Tester',
  endedAt: '2026-11-01T10:00:00.000Z',
  score: 10,
  durationMs: 60_000,
  endReason: 'time_up',
  config: { sessionTimeSec: 90, spawnIntervalSec: 2.5 },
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
});
