import { UPGRADE_IDS, type GameplayConfig } from '../config/gameplay';
import { STEP_SEC } from './clock';
import { addScore, advanceObjective } from './scoring';
import type { Build, ChoiceId, InputState, UpgradeId, World } from './types';

export const xpForLevel = (config: GameplayConfig, level: number) => config.xp.base + config.xp.perLevel * level;

export const noUpgrades = (): Record<UpgradeId, number> => Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;

/** The ship that these upgrades make of the one in the config. */
export function buildOf(config: GameplayConfig, upgrades: Record<UpgradeId, number>): Build {
  const { player, upgrades: u } = config;
  const reload = u.fastReload.cooldown[upgrades.fastReload]!;
  return {
    hull: {
      ...player,
      maxHp: player.maxHp + u.hull.maxHp[upgrades.hull]!,
      maxSpeed: player.maxSpeed * u.sails.speed[upgrades.sails]!,
      turnRate: player.turnRate * u.sails.turn[upgrades.sails]!,
    },
    frontShots: u.twinBow.shots[upgrades.twinBow]!,
    frontDamage: player.front.damage * u.twinBow.damage[upgrades.twinBow]!,
    frontCooldown: player.front.cooldown * reload,
    sideShots: player.broadside.count + u.fullBattery.extra[upgrades.fullBattery]!,
    sideCooldown: player.broadside.cooldown * reload,
    burnDps: u.hotShot.dps[upgrades.hotShot]!,
    dashCooldown: player.dash.cooldown * u.ram.cooldown[upgrades.ram]!,
    ramDamage: player.dash.ramDamage + u.ram.damage[upgrades.ram]!,
    trailBarrels: u.trailBarrel.barrels[upgrades.trailBarrel]!,
    blastScale: u.trailBarrel.blast[upgrades.trailBarrel]!,
    pickupRadius: player.pickupRadius * u.magnet.radius[upgrades.magnet]!,
    regenPerSec: u.carpenter.perSec[upgrades.carpenter]!,
  };
}

/** Whole hull points back, never above the maximum. Returns what was really mended. */
export function healPlayer(world: World, amount: number, source: 'crate' | 'card' | 'port' | 'quiet'): number {
  const p = world.player;
  if (!p.alive) return 0;
  const mended = Math.min(amount, p.maxHp - p.hp);
  if (mended <= 0) return 0;
  p.hp += mended;
  world.tally.healed += mended;
  // The port and the carpenter mend point by point: the HUD shows that, an event for each would be noise.
  if (source === 'crate' || source === 'card') world.events.push({ type: 'healed', amount: mended, hp: p.hp, source });
  if (p.hp > p.maxHp * world.config.lowHealthRatio) world.warnings.lowHealth = false;
  return mended;
}

export function gainXp(world: World, amount: number) {
  const { progress } = world;
  progress.xp += amount;
  world.tally.coins += amount;
  while (progress.xp >= progress.toNext) {
    progress.xp -= progress.toNext;
    progress.level += 1;
    progress.toNext = xpForLevel(world.config, progress.level);
    progress.owed.push('level');
    world.events.push({ type: 'levelUp', level: progress.level });
    healPlayer(world, world.config.xp.healOnLevel, 'card');
    advanceObjective(world, 'level', progress.level, true);
  }
}

/** Three different cards among the upgrades that can still grow; the fillers stand in for the ones that cannot. */
function drawCards(world: World): ChoiceId[] {
  const pool: ChoiceId[] = UPGRADE_IDS.filter((id) => world.upgrades[id] < world.config.upgrades.maxLevel);
  const cards: ChoiceId[] = [];
  while (cards.length < 3 && pool.length > 0) cards.push(pool.splice(Math.floor(world.rng() * pool.length), 1)[0]!);
  for (const filler of ['patchUp', 'bounty'] as const) if (cards.length < 3) cards.push(filler);
  return cards;
}

/** Lays the next owed cards on the table and stops the clock. Called at the end of a step, never inside one. */
export function openChoiceIfOwed(world: World) {
  if (world.phase !== 'running' || !world.player.alive) return;
  const reason = world.progress.owed.shift();
  if (!reason) return;
  const options = drawCards(world);
  world.choice = { reason, options, lock: world.config.xp.choiceLockSteps };
  world.phase = 'choosing';
  world.events.push({ type: 'choiceOpened', reason, options });
}

function takeCard(world: World, id: ChoiceId) {
  const { config, player } = world;
  let level = 0;
  if (id === 'patchUp') {
    healPlayer(world, config.upgrades.patchUp.heal, 'card');
  } else if (id === 'bounty') {
    addScore(world, config.upgrades.bounty.score, 'bounty', player.x, player.y, false);
  } else {
    level = world.upgrades[id] += 1;
    world.build = buildOf(config, world.upgrades);
    if (id === 'hull') {
      player.maxHp = world.build.hull.maxHp;
      healPlayer(world, config.upgrades.hull.heal, 'card');
    }
    // A shorter reload or dash applies to the wait that is already running, too.
    player.cooldowns.front = Math.min(player.cooldowns.front, world.build.frontCooldown);
    player.cooldowns.left = Math.min(player.cooldowns.left, world.build.sideCooldown);
    player.cooldowns.right = Math.min(player.cooldowns.right, world.build.sideCooldown);
    world.ability.cooldown = Math.min(world.ability.cooldown, world.build.dashCooldown);
  }
  world.tally.cards.push(id);
  if (world.tally.firstCardSec < 0) world.tally.firstCardSec = Math.round(world.tick * STEP_SEC * 10) / 10;
  world.events.push({ type: 'upgradeChosen', id, level });
}

/** One step while the cards are on the table: nothing moves, only the answer is read. */
export function stepChoice(world: World, input: InputState) {
  const choice = world.choice;
  if (!choice) {
    world.phase = 'running';
    return;
  }
  if (choice.lock > 0) {
    choice.lock -= 1;
    return;
  }
  const picked = input.choose;
  if (picked === null || picked === undefined || !Number.isInteger(picked)) return;
  const id = choice.options[picked];
  if (!id) return;
  world.choice = null;
  world.phase = 'running';
  takeCard(world, id);
  // Two levels at once, or a chest on the same step: the next cards follow at once.
  openChoiceIfOwed(world);
}
