/**
 * Times every step of the heaviest matches the options allow. Not part of the build.
 *   bun scripts/perf-probe.ts [seeds=12] [runs=5]
 * A match is deterministic, so it is played several times and each step keeps its fastest time: what
 * is left is the work of the rules, without the pauses of the collector and the compiler, which the
 * raw numbers show too.
 */
import { planWorld } from '../src/game/config/arena';
import { createMatchConfig } from '../src/game/config/gameplay';
import { createBot, SKILLED } from '../src/game/simulation/__tests__/bots';
import { createWorld, drainEvents, stepWorld } from '../src/game/simulation/world';

const seeds = Number(process.argv[2] ?? 12);
const runs = Number(process.argv[3] ?? 5);
const raw: number[] = [];
const best: number[] = [];
const creation: number[] = [];
const gen: number[] = [];
let worst = { ms: 0, seed: 0, tick: 0 };
for (let seed = 1; seed <= seeds; seed++) {
  const fastest = new Float64Array(180 * 60 + 8).fill(Infinity);
  let steps = 0;
  for (let run = 0; run < runs; run++) {
    let t0 = performance.now();
    const arena = planWorld(seed);
    gen.push(performance.now() - t0);
    t0 = performance.now();
    // Three minutes with a ship every second, and a hull that never sinks: the fullest sea there can be.
    const world = createWorld(createMatchConfig({ sessionTimeSec: 180, spawnIntervalSec: 1 }, { arena, playerMaxHp: 1e6 }), seed);
    creation.push(performance.now() - t0);
    const bot = createBot(SKILLED, seed);
    while (world.phase !== 'ended') {
      const input = bot(world);
      const choosing = world.phase === 'choosing';
      const before = performance.now();
      stepWorld(world, input);
      const ms = performance.now() - before;
      drainEvents(world);
      if (choosing) continue;
      if (seed > 1) raw.push(ms);
      fastest[world.tick] = Math.min(fastest[world.tick]!, ms);
      steps = Math.max(steps, world.tick);
    }
  }
  if (seed === 1) continue; // warm-up
  for (let tick = 1; tick <= steps; tick++) {
    best.push(fastest[tick]!);
    if (fastest[tick]! > worst.ms) worst = { ms: fastest[tick]!, seed, tick };
  }
}
const stat = (list: number[]) => {
  list.sort((a, b) => a - b);
  const q = (p: number) => Math.round(list[Math.floor(p * (list.length - 1))]! * 10000) / 10000;
  return { steps: list.length, mean: Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10000) / 10000, p50: q(0.5), p99: q(0.99), p999: q(0.999), p9999: q(0.9999), max: q(1), over1ms: list.filter((t) => t > 1).length };
};
const few = (list: number[]) => ({ mean: Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 100) / 100, max: Math.round(Math.max(...list) * 100) / 100 });
console.log(JSON.stringify({ everyStepMs: stat(raw), rulesOnlyMs: stat(best), worstRulesStep: worst, generateMs: few(gen), createWorldMs: few(creation) }, null, 1));
