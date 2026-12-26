import { describe, expect, test } from 'bun:test';
import { summarize, type MatchFacts } from '../../simulation/summary';
import { createWorld } from '../../simulation/world';
import { createMatchConfig } from '../gameplay';
import { emptyLog, FEAT_IDS, FEATS, logMatch, parseLog, rankOf, RANKS, setupKey } from '../progression';

const facts = (patch: Partial<MatchFacts> = {}): MatchFacts => ({ ...summarize(createWorld(createMatchConfig({ sessionTimeSec: 120, spawnIntervalSec: 3 }), 1)), endReason: 'destroyed', ...patch });
const kills = (patch: Partial<MatchFacts['kills']>) => ({ chaser: 0, shooter: 0, sloop: 0, mortar: 0, galleon: 0, ...patch });

describe('the captain\'s log', () => {
  test('starts empty, at the lowest rank', () => {
    const log = emptyLog();
    expect(log).toMatchObject({ version: 1, matches: 0, coins: 0, feats: {}, best: {} });
    expect(rankOf(log)).toBe('cabinBoy');
  });

  test('a match is added up without touching the log that was given', () => {
    const before = emptyLog();
    const { log, newBest } = logMatch(before, facts({ score: 300, coins: 40, kills: kills({ chaser: 4, sloop: 2 }) }));
    expect(before).toEqual(emptyLog());
    expect(log).toMatchObject({ matches: 1, coins: 40, sunk: { chaser: 4, sloop: 2, shooter: 0 }, best: { '120x3': 300 } });
    expect(newBest).toBe(true);
    const next = logMatch(log, facts({ score: 200, coins: 5, kills: kills({ chaser: 1 }) }));
    expect(next.log).toMatchObject({ matches: 2, coins: 45, sunk: { chaser: 5 }, best: { '120x3': 300 } });
    expect(next.newBest).toBe(false);
  });

  test('the best score is kept per setup, like the ranking', () => {
    let log = emptyLog();
    log = logMatch(log, facts({ score: 500 })).log;
    const other = logMatch(log, facts({ score: 100, sessionTimeSec: 60, spawnIntervalSec: 5 }));
    expect(other.newBest).toBe(true);
    expect(other.log.best).toEqual({ '120x3': 500, '60x5': 100 });
    expect(setupKey({ sessionTimeSec: 60, spawnIntervalSec: 5 })).toBe('60x5');
  });

  test('a feat is celebrated once, in the match that did it', () => {
    const first = logMatch(emptyLog(), facts({ kills: kills({ chaser: 1 }), forts: 1 }));
    expect(first.newFeats).toEqual(['firstBlood', 'fortBreaker']);
    expect(first.log.feats).toEqual({ firstBlood: 1, fortBreaker: 1 });
    const second = logMatch(first.log, facts({ kills: kills({ chaser: 1 }), forts: 1, boss: true }));
    expect(second.newFeats).toEqual(['galleonSlayer']);
    expect(second.log.feats).toEqual({ firstBlood: 1, fortBreaker: 1, galleonSlayer: 2 });
  });

  test('every feat can be done, and none by an empty match', () => {
    const nothing = facts();
    for (const id of FEAT_IDS) expect(FEATS[id](nothing, emptyLog())).toBe(false);
    const everything = facts({
      endReason: 'time_up', kills: kills({ chaser: 9 }), sunkBy: { broadside: 5, ram: 3, barrel: 3, crash: 3 }, bestMultiplier: 5, forts: 1, chests: 3,
      boss: true, damageTaken: 10, objectives: 3, objectivesGiven: 3, level: 8,
    });
    const veteran = { ...emptyLog(), matches: 25 };
    for (const id of FEAT_IDS) expect(FEATS[id](everything, veteran)).toBe(true);
  });

  test('the rank grows with the feats and is announced when it changes', () => {
    expect(RANKS.map((r) => r.feats)).toEqual([...RANKS.map((r) => r.feats)].sort((a, b) => a - b));
    expect(RANKS.at(-1)!.feats).toBe(FEAT_IDS.length);
    const first = logMatch(emptyLog(), facts({ kills: kills({ chaser: 1 }), forts: 1 }));
    expect(first.rankUp).toBe('sailor');
    expect(logMatch(first.log, facts({ kills: kills({ chaser: 1 }) })).rankUp).toBeNull();
    const feats = Object.fromEntries(FEAT_IDS.map((id) => [id, 1]));
    expect(rankOf({ ...emptyLog(), feats })).toBe('admiral');
  });

  test('"veteran" counts matches, whatever happened in them', () => {
    let log = emptyLog();
    let got: string[] = [];
    for (let i = 0; i < 25; i++) ({ log, newFeats: got } = logMatch(log, facts()));
    expect(got).toEqual(['veteran']);
    expect(log.feats.veteran).toBe(25);
  });

  test('what is read back from the device is trusted only as far as it is a log', () => {
    expect(parseLog(null)).toEqual(emptyLog());
    expect(parseLog('')).toEqual(emptyLog());
    expect(parseLog('{nonsense')).toEqual(emptyLog());
    expect(parseLog('{"version":7,"matches":3}')).toEqual(emptyLog());
    expect(parseLog('[1,2]')).toEqual(emptyLog());
    const { log } = logMatch(emptyLog(), facts({ score: 300, kills: kills({ chaser: 2 }) }));
    expect(parseLog(JSON.stringify(log))).toEqual(log);
    // A log written before a new kind of ship existed still opens.
    const old = JSON.parse(JSON.stringify(log)) as { sunk: Record<string, number> };
    delete old.sunk.galleon;
    expect(parseLog(JSON.stringify(old)).sunk.galleon).toBe(0);
  });
});
