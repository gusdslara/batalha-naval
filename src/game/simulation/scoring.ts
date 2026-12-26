import type { GameplayConfig, ObjectiveId } from '../config/gameplay';
import { clamp } from './math';
import type { Rng } from './random';
import type { Objective, ScoreReason, World } from './types';

/** Seconds a chain of sinkings stays alive: longer when ships come rarely, so slow setups can chain too. */
export const comboWindow = (config: GameplayConfig) => {
  const { min, max, perInterval } = config.score.combo;
  return clamp(config.spawn.intervalSec * perInterval, min, max);
};

/** Adds points. Sinkings are paid at the running multiplier; chests, orders and filler cards are flat. */
export function addScore(world: World, points: number, reason: ScoreReason, x: number, y: number, multiplied: boolean) {
  const multiplier = multiplied ? world.combo.multiplier : 1;
  const gained = Math.round(points * multiplier);
  world.score += gained;
  world.events.push({ type: 'scored', score: world.score, points: gained, multiplier, reason, x, y });
}

function setMultiplier(world: World): boolean {
  const { perStep, maxMultiplier } = world.config.score.combo;
  const multiplier = Math.min(maxMultiplier, 1 + Math.floor(Math.max(0, world.combo.count - 1) / perStep));
  if (multiplier === world.combo.multiplier) return false;
  world.combo.multiplier = multiplier;
  return true;
}

/** One more link: call before the points are added, so the sinking that raises the multiplier is paid at the new one. */
export function growCombo(world: World) {
  const { combo, tally } = world;
  combo.count += 1;
  combo.left = comboWindow(world.config);
  if (setMultiplier(world)) world.events.push({ type: 'combo', count: combo.count, multiplier: combo.multiplier });
  tally.bestCombo = Math.max(tally.bestCombo, combo.count);
  tally.bestMultiplier = Math.max(tally.bestMultiplier, combo.multiplier);
  advanceObjective(world, 'combo', combo.multiplier, true);
}

/** Time ran out: the chain is gone. A hit on the hull: half of it is gone. */
export function breakCombo(world: World, why: 'time' | 'hit') {
  const { combo } = world;
  if (combo.count === 0) return;
  const before = combo.multiplier;
  combo.count = why === 'time' ? 0 : Math.floor(combo.count / 2);
  if (combo.count === 0) combo.left = 0;
  if (setMultiplier(world)) world.events.push({ type: 'comboLost', multiplier: before, why });
}

export function updateCombo(world: World, dt: number) {
  if (world.combo.count === 0) return;
  world.combo.left -= dt;
  if (world.combo.left <= 0) breakCombo(world, 'time');
}

/* ------------------------------------------------------------------ orders of the day */

const GROUPS: readonly ObjectiveId[][] = [
  ['sink', 'broadside', 'level'],
  ['fort', 'chest', 'barrel'],
  ['combo', 'ram', 'untouched', 'boss'],
];

/** Seconds an ordinary captain needs for one ship, sailing up to it included. */
const SECONDS_PER_SHIP = 5;
/** Ships a match can be expected to bring: a full sea waits for a sinking and then one interval, a slow one only for its beats. */
export function expectedShips(config: GameplayConfig): number {
  const { cycle } = config.director;
  const perBeat = cycle.reduce((sum, n) => sum + n, 0) / cycle.length;
  return config.sessionTimeSec / Math.max(config.spawn.intervalSec / perBeat, SECONDS_PER_SHIP);
}

function targetOf(id: ObjectiveId, config: GameplayConfig): number {
  const time = config.sessionTimeSec;
  const ships = expectedShips(config);
  switch (id) {
    case 'sink':
      return Math.max(3, Math.round(ships * 0.45));
    case 'broadside':
      return Math.max(2, Math.round(ships / 6));
    case 'level':
      return time >= 150 ? 5 : time >= 90 ? 4 : 3;
    case 'chest':
      return time >= 120 ? 2 : 1;
    case 'barrel':
    case 'ram':
      return 2;
    case 'combo':
      return config.spawn.intervalSec <= 4 ? 4 : 3;
    case 'untouched':
      return time >= 90 ? 25 : 20;
    default:
      return 1; // fort, boss
  }
}

/** Three short orders, one of each kind (fight, sea, skill), only among those this sea allows. */
export function pickObjectives(config: GameplayConfig, rng: Rng): Objective[] {
  const { islands, props = [] } = config.arena;
  const possible = (id: ObjectiveId) =>
    id === 'fort' ? islands.some((i) => i.kind === 'fort') : id === 'chest' ? props.some((p) => p.kind === 'chest') : id === 'barrel' ? props.some((p) => p.kind === 'barrel') : true;
  return GROUPS.flatMap((group) => {
    const open = group.filter(possible);
    if (open.length === 0) return [];
    const id = open[Math.floor(rng() * open.length)]!;
    return [{ id, target: targetOf(id, config), progress: 0, done: false }];
  });
}

/** Counts towards an order; `absolute` sets the best value reached instead of adding. */
export function advanceObjective(world: World, id: ObjectiveId, amount = 1, absolute = false) {
  const index = world.objectives.findIndex((o) => o.id === id);
  const objective = world.objectives[index];
  if (!objective || objective.done) return;
  objective.progress = Math.min(objective.target, absolute ? Math.max(objective.progress, amount) : objective.progress + amount);
  if (objective.progress < objective.target) return;
  objective.done = true;
  world.tally.objectives += 1;
  const bonus = world.config.score.objective;
  world.events.push({ type: 'objectiveDone', index, id, bonus });
  addScore(world, bonus, 'objective', world.player.x, world.player.y, false);
}
