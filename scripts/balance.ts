/**
 * Balance report: bots play whole matches headless and the numbers are printed as JSON.
 *   bun scripts/balance.ts [matches=200] [firstSeed=1] [setups=120x3,60x2,180x4] [sea=world|classic] [bots=novice,average,skilled]
 * Nothing here is part of the build.
 */
import { planWorld } from '../src/game/config/arena';
import { createMatchConfig } from '../src/game/config/gameplay';
import { AVERAGE, NOVICE, SKILLED, playMatch, type MatchReport } from '../src/game/simulation/__tests__/bots';
import { createWorld } from '../src/game/simulation/world';

const [matchesArg = '200', firstArg = '1', setupsArg = '120x3', sea = 'world', botsArg = 'novice,average,skilled'] = process.argv.slice(2);
const matches = Number(matchesArg);
const first = Number(firstArg);

const quantile = (values: number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]! : 0;
};
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;
const add = (into: Record<string, number>, from: Record<string, number | undefined>) => {
  for (const [key, value] of Object.entries(from)) into[key] = (into[key] ?? 0) + (value ?? 0);
};

const out: unknown[] = [];
for (const setup of setupsArg.split(',')) {
  const [sessionTimeSec, spawnIntervalSec] = setup.split('x').map(Number) as [number, number];
  for (const skill of [NOVICE, AVERAGE, SKILLED].filter((s) => botsArg.split(',').includes(s.name))) {
    const reports: MatchReport[] = [];
    for (let seed = first; seed < first + matches; seed++) {
      const config = createMatchConfig({ sessionTimeSec, spawnIntervalSec }, sea === 'world' ? { arena: planWorld(seed) } : {});
      reports.push(playMatch(createWorld(config, seed), skill, true));
    }
    const cards: Record<string, number> = {};
    const sunkBy: Record<string, number> = {};
    const wrecks: Record<string, number> = {};
    const pickups: Record<string, number> = {};
    const kills: Record<string, number> = {};
    const events: Record<string, number> = {};
    for (const r of reports) {
      for (const card of r.cards) cards[card] = (cards[card] ?? 0) + 1;
      if (r.sunkBy) sunkBy[r.sunkBy] = (sunkBy[r.sunkBy] ?? 0) + 1;
      add(wrecks, r.wrecks);
      add(pickups, r.tally.pickups);
      add(kills, r.kills);
      add(events, r.events);
    }
    const per = (totals: Record<string, number>) => Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, round(v / reports.length, 2)]));
    const firstCard = reports.map((r) => r.tally.firstCardSec).filter((s) => s >= 0);
    out.push({
      setup,
      sea,
      bot: skill.name,
      matches: reports.length,
      survived: round(mean(reports.map((r) => (r.survived ? 100 : 0)))),
      seconds: { p10: round(quantile(reports.map((r) => r.seconds), 0.1)), median: round(quantile(reports.map((r) => r.seconds), 0.5)), mean: round(mean(reports.map((r) => r.seconds))) },
      sunkBefore: { s20: round(mean(reports.map((r) => (!r.survived && r.seconds < 20 ? 100 : 0)))), s45: round(mean(reports.map((r) => (!r.survived && r.seconds < 45 ? 100 : 0)))) },
      earlyDamage: { mean: round(mean(reports.map((r) => r.earlyDamage))), p90: quantile(reports.map((r) => r.earlyDamage), 0.9) },
      score: { p10: quantile(reports.map((r) => r.score), 0.1), median: quantile(reports.map((r) => r.score), 0.5), p90: quantile(reports.map((r) => r.score), 0.9), max: Math.max(...reports.map((r) => r.score)) },
      level: { median: quantile(reports.map((r) => r.level), 0.5), max: Math.max(...reports.map((r) => r.level)) },
      firstCardSec: { reached: round((100 * firstCard.length) / reports.length), median: round(quantile(firstCard, 0.5)), p90: round(quantile(firstCard, 0.9)) },
      cardsPerMatch: round(mean(reports.map((r) => r.cards.length))),
      bestMultiplier: round(mean(reports.map((r) => r.tally.bestMultiplier)), 2),
      objectives: round(mean(reports.map((r) => r.tally.objectives)), 2),
      boss: round(mean(reports.map((r) => (r.tally.boss ? 100 : 0)))),
      forts: round(mean(reports.map((r) => r.tally.forts)), 2),
      chests: round(mean(reports.map((r) => r.tally.chests)), 2),
      dashes: round(mean(reports.map((r) => r.tally.dashes))),
      healed: round(mean(reports.map((r) => r.tally.healed))),
      damageTaken: round(mean(reports.map((r) => r.tally.damageTaken))),
      killsPerMatch: per(kills),
      enemyWrecksByCause: per(wrecks),
      playerSunkBy: sunkBy,
      cardsTaken: per(cards),
      pickupsPerMatch: per(pickups),
      eventsPerMatch: per(events),
      stepMs: { mean: round(mean(reports.map((r) => r.meanStepMs)), 4), slowest: round(Math.max(...reports.map((r) => r.slowestStepMs)), 3), p99OfSlowest: round(quantile(reports.map((r) => r.slowestStepMs), 0.99), 3) },
    });
  }
}
console.log(JSON.stringify(out, null, 1));
