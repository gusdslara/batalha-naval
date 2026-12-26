import { describe, expect, test } from 'bun:test';
import type { MatchSummary } from '../../../game/GameSession';
import { addVoyage, EMPTY_VOYAGES } from '../voyageLog';

const summary = (score: number, durationMs: number, endReason: MatchSummary['endReason'], kills: Record<string, number> = {}) =>
  ({ score, durationMs, endReason, mode: 'adventure', facts: { kills, level: 3 } }) as unknown as MatchSummary;

describe('the book of voyages', () => {
  test('counts every voyage, keeps the best score and the longest, and remembers the last', () => {
    const one = addVoyage(EMPTY_VOYAGES, summary(120, 60_000, 'retired', { chaser: 2, sloop: 1 }), 'a');
    expect(one.newBest).toBe(true);
    expect(one.log).toEqual({ count: 1, best: 120, longestMs: 60_000, last: { score: 120, durationMs: 60_000, endReason: 'retired', sunk: 3, level: 3, endedAt: 'a' } });
    const two = addVoyage(one.log, summary(80, 90_000, 'destroyed'), 'b');
    expect(two.newBest).toBe(false);
    expect(two.log).toMatchObject({ count: 2, best: 120, longestMs: 90_000, last: { score: 80, endReason: 'destroyed', sunk: 0 } });
  });

  test('a first voyage without points is no record', () => {
    expect(addVoyage(EMPTY_VOYAGES, summary(0, 5000, 'retired'), 'a').newBest).toBe(false);
  });
});
