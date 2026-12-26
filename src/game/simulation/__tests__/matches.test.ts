import { describe, expect, test } from 'bun:test';
import { planWorld } from '../../config/arena';
import { createMatchConfig, scoreCeiling } from '../../config/gameplay';
import { DEFAULT_SETTINGS, SETTINGS_LIMITS } from '../../config/settings';
import { scoreBound, summarize } from '../summary';
import type { GameEvent } from '../types';
import { createWorld, drainEvents, stepWorld } from '../world';
import { AVERAGE, createBot, NOVICE, playMatch, SKILLED, type BotSkill } from './bots';

/**
 * Whole matches, played by the bots of the balance report through the same door as a player. These
 * are the nets under the numbers of the config: a change that makes the first seconds deadly, or the
 * best captain helpless, fails here before anybody plays it.
 */
const play = (skill: BotSkill, seed: number, settings = DEFAULT_SETTINGS) => playMatch(createWorld(createMatchConfig(settings, { arena: planWorld(seed) }), seed), skill);
const SEEDS = [11, 12, 13, 14, 15, 16];
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

describe('whole matches', () => {
  const reports = { novice: SEEDS.map((seed) => play(NOVICE, seed)), average: SEEDS.map((seed) => play(AVERAGE, seed)), skilled: SEEDS.map((seed) => play(SKILLED, seed)) };

  test('nobody is sunk in the first twenty seconds, not even a beginner', () => {
    for (const report of [...reports.novice, ...reports.average, ...reports.skilled]) {
      expect(report.seconds).toBeGreaterThan(20);
      expect(report.earlyDamage).toBeLessThan(70);
    }
  });

  test('the first card comes early', () => {
    for (const report of [...reports.average, ...reports.skilled]) {
      expect(report.tally.firstCardSec).toBeGreaterThan(0);
      expect(report.tally.firstCardSec).toBeLessThan(30);
    }
  });

  test('skill shows: better captains last longer and score more', () => {
    const score = (list: typeof reports.novice) => mean(list.map((r) => r.score));
    const time = (list: typeof reports.novice) => mean(list.map((r) => r.seconds));
    expect(score(reports.skilled)).toBeGreaterThan(score(reports.average));
    expect(score(reports.average)).toBeGreaterThan(score(reports.novice) * 1.5);
    expect(time(reports.skilled)).toBeGreaterThanOrEqual(time(reports.average));
    expect(time(reports.average)).toBeGreaterThan(time(reports.novice));
    // The match is neither won by showing up nor lost whatever one does.
    expect(reports.skilled.filter((r) => r.survived).length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(reports.novice.filter((r) => r.survived).length).toBeLessThanOrEqual(2);
  });

  test('the new things are used: the dash, cards, crates, the galleon', () => {
    const all = reports.skilled;
    expect(mean(all.map((r) => r.tally.dashes))).toBeGreaterThan(2.5);
    expect(mean(all.map((r) => r.cards.length))).toBeGreaterThan(5);
    expect(mean(all.map((r) => r.events.pickupTaken ?? 0))).toBeGreaterThan(30);
    expect(all.filter((r) => (r.events.warning ?? 0) > 0)).toHaveLength(all.length);
    expect(all.some((r) => r.tally.boss)).toBe(true);
    expect(mean(all.map((r) => r.tally.bestMultiplier))).toBeGreaterThan(2);
  });

  test('a score never exceeds what its own facts allow', () => {
    for (const report of [...reports.novice, ...reports.average, ...reports.skilled]) {
      const bound = scoreBound({ kills: report.kills, elites: report.tally.elites, forts: report.tally.forts, chests: report.tally.chests, objectives: report.tally.objectives, cards: report.cards });
      expect(report.score).toBeLessThanOrEqual(bound);
      // And the bound is not so loose that it says nothing.
      if (report.score > 300) expect(bound).toBeLessThan(report.score * 6);
    }
    expect(scoreBound({ kills: { chaser: 0, shooter: 0, sloop: 0, mortar: 0, galleon: 0 }, elites: 0, forts: 0, chests: 0, objectives: 0, cards: [] })).toBe(0);
  });

  test('no honest score comes near the ceiling the ranking accepts', () => {
    const ceiling = scoreCeiling(DEFAULT_SETTINGS);
    for (const report of [...reports.novice, ...reports.average, ...reports.skilled]) expect(report.score).toBeLessThan(ceiling / 3);
    // Also on the setup that scores most.
    const hard = { sessionTimeSec: SETTINGS_LIMITS.sessionTimeSec.max, spawnIntervalSec: SETTINGS_LIMITS.spawnIntervalSec.min };
    expect(play(SKILLED, 21, hard).score).toBeLessThan(scoreCeiling(hard) / 3);
  });
});

describe('the same seed and the same hands', () => {
  test('give the same match, event for event, in the generated sea', () => {
    const record = (seed: number) => {
      const world = createWorld(createMatchConfig(DEFAULT_SETTINGS, { arena: planWorld(seed) }), seed);
      const bot = createBot(SKILLED, seed);
      const events: GameEvent[] = [];
      while (world.phase !== 'ended') {
        stepWorld(world, bot(world));
        events.push(...drainEvents(world));
      }
      return { facts: summarize(world), events, player: { ...world.player } };
    };
    const first = record(31);
    const second = record(31);
    expect(second.facts).toEqual(first.facts);
    expect(second.player).toEqual(first.player);
    expect(second.events.length).toBe(first.events.length);
    expect(second.events).toEqual(first.events);
    expect(record(32).facts).not.toEqual(first.facts);
  });
});

describe('the cost of a step', () => {
  test('the fullest sea the options allow stays far below a millisecond per step', () => {
    // A deterministic match played three times: each step keeps its fastest time, which leaves the
    // work of the rules and drops the pauses of the collector, the compiler and the test machine.
    const setup = { sessionTimeSec: 120, spawnIntervalSec: 1 };
    const fastest = new Float64Array(120 * 60 + 2).fill(Infinity);
    let total = 0;
    let steps = 0;
    for (let round = 0; round < 3; round++) {
      const world = createWorld(createMatchConfig(setup, { arena: planWorld(5), playerMaxHp: 1e6 }), 5);
      const bot = createBot(SKILLED, 5);
      while (world.phase !== 'ended') {
        const input = bot(world);
        const before = performance.now();
        stepWorld(world, input);
        const took = performance.now() - before;
        drainEvents(world);
        fastest[world.tick] = Math.min(fastest[world.tick]!, took);
        total += took;
        steps++;
      }
    }
    let worst = 0;
    for (let tick = 600; tick <= 120 * 60; tick++) worst = Math.max(worst, fastest[tick]!);
    expect(worst).toBeLessThan(1);
    expect(total / steps).toBeLessThan(0.25);
  }, 30000);
});
