import { UPGRADE_IDS } from '../../config/gameplay';
import { nearestShore } from '../collision';
import { angleTo, wrapAngle } from '../math';
import { hasClearCourse } from '../navigation';
import { createRng, type Rng } from '../random';
import { EMPTY_INPUT, type ChoiceId, type GameEvent, type InputState, type Ship, type World } from '../types';
import { drainEvents, STEP_SEC, stepWorld } from '../world';

/**
 * Simple captains that play whole matches through InputState, the same door a player uses. They are
 * for balance reports and for tests of whole matches, not for the game: none of this ships.
 */
export interface BotSkill {
  name: string;
  /** Steps between two decisions: a slow hand holds its keys longer. */
  reaction: number;
  /** Bow counts as "on target" inside this angle (radians). */
  aim: number;
  broadsides: boolean;
  dash: boolean;
  /** Sidesteps chasers on their run and sails out from under bombs. */
  dodges: boolean;
  /** Goes out of its way for coins and crates this far (units); 0 only takes what it runs over. */
  collects: number;
  port: boolean;
  /** Shoots barrels next to enemies and goes for chests and forts when the sea is quiet. */
  usesSea: boolean;
  cards: 'first' | 'random' | 'smart';
}

export const NOVICE: BotSkill = { name: 'novice', reaction: 18, aim: 0.3, broadsides: false, dash: false, dodges: false, collects: 0, port: false, usesSea: false, cards: 'first' };
export const AVERAGE: BotSkill = { name: 'average', reaction: 9, aim: 0.22, broadsides: true, dash: true, dodges: false, collects: 260, port: true, usesSea: false, cards: 'random' };
export const SKILLED: BotSkill = { name: 'skilled', reaction: 3, aim: 0.16, broadsides: true, dash: true, dodges: true, collects: 420, port: true, usesSea: true, cards: 'smart' };

const CARD_ORDER: readonly ChoiceId[] = ['twinBow', 'fastReload', 'fullBattery', 'hull', 'hotShot', 'sails', 'carpenter', 'ram', 'magnet', 'trailBarrel', 'patchUp', 'bounty'];

const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** A heading near the wanted one that does not run into a shore or the limit just ahead. */
function clearHeading(world: World, wanted: number): number {
  const p = world.player;
  const { arena } = world.config;
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.4, -2.4]) {
    const x = p.x + Math.cos(wanted + off) * 110;
    const y = p.y + Math.sin(wanted + off) * 110;
    if (x < 40 || y < 40 || x > arena.width - 40 || y > arena.height - 40) continue;
    if (hasClearCourse(p.x, p.y, x, y, arena.islands)) return wanted + off;
  }
  return wanted;
}

export function createBot(skill: BotSkill, seed: number) {
  const rng: Rng = createRng(seed ^ 0x5bd1e995);
  let held: InputState = { ...EMPTY_INPUT };
  let wait = 0;
  let side: 1 | -1 = 1;

  function decide(world: World): InputState {
    const p = world.player;
    const keys: InputState = { ...EMPTY_INPUT };
    const enemies = world.enemies.filter((e) => e.alive);
    const nearest = (list: readonly Ship[]) => list.reduce<Ship | null>((best, e) => (!best || far(e, p) < far(best, p) ? e : best), null);
    let heading = p.heading;
    let thrust = 1;

    const target = nearest(enemies);
    const distance = target ? far(target, p) : Infinity;
    const bearing = target ? angleTo(p.x, p.y, target.x, target.y) : 0;
    const off = wrapAngle(bearing - p.heading);

    // What to sail for when nobody is near.
    const quiet = distance > 520;
    const { config } = world;
    const hurt = p.hp < p.maxHp * 0.45;
    const port = skill.port && hurt ? world.sites.filter((s) => s.kind === 'port' && s.stock > 0).map((s) => config.arena.islands[s.island]!.harbour ?? s).sort((a, b) => far(a, p) - far(b, p))[0] : undefined;
    const loot = skill.collects > 0 ? world.pickups.filter((k) => far(k, p) < (k.kind === 'coin' ? skill.collects : skill.collects * 1.6)).sort((a, b) => far(a, p) - far(b, p))[0] : undefined;

    if (target && distance < 700) {
      if (skill.dodges && distance < 330 && target.kind !== 'chaser') {
        // Circle it with the guns of one side on it.
        if (rng() < 0.01) side = side === 1 ? -1 : 1;
        heading = bearing - side * (Math.PI / 2 - (distance > 230 ? 0.5 : -0.1));
      } else {
        heading = bearing;
        // Close in, nobody holds full sail: beginners nearly stop, most players keep some way on.
        if (!skill.dodges) thrust = distance > 170 ? 1 : skill.broadsides ? 0.6 : 0.3;
      }
      keys.fireFront = Math.abs(off) < skill.aim && distance < 470;
      if (skill.broadsides) {
        keys.fireLeft = Math.abs(wrapAngle(off + Math.PI / 2)) < 0.3 && distance < 300;
        keys.fireRight = Math.abs(wrapAngle(off - Math.PI / 2)) < 0.3 && distance < 300;
      }
      if (skill.dash && target.kind === 'chaser' && distance < 120 && Math.abs(off) < 0.45) keys.ability = true;
    } else if (loot) {
      heading = angleTo(p.x, p.y, loot.x, loot.y);
    } else if (skill.usesSea) {
      const chest = world.pickups.filter((k) => k.kind === 'chest').sort((a, b) => far(a, p) - far(b, p))[0];
      if (chest) heading = angleTo(p.x, p.y, chest.x, chest.y);
    } else {
      // Nothing to do: stay around the middle of the sea.
      const home = config.player.spawn;
      if (far(home, p) > 300) heading = angleTo(p.x, p.y, home.x, home.y);
    }

    if (loot && quiet === false && distance > 300 && far(loot, p) < 140) heading = angleTo(p.x, p.y, loot.x, loot.y);

    if (port && (quiet || p.hp < p.maxHp * 0.25)) {
      heading = angleTo(p.x, p.y, port.x, port.y);
      thrust = far(port, p) < config.port.radius * 0.6 ? 0 : 1;
    }

    if (skill.usesSea && target) {
      // A barrel beside an enemy and in front of the bow is worth a ball.
      const barrel = world.barrels.find((b) => !b.trail && far(b, p) < 420 && far(b, p) > 130 && enemies.some((e) => far(e, b) < 80) && Math.abs(wrapAngle(angleTo(p.x, p.y, b.x, b.y) - p.heading)) < 0.12);
      if (barrel) keys.fireFront = true;
    }

    if (skill.dodges) {
      const runner = enemies.find((e) => e.kind === 'chaser' && e.charge?.phase === 'run' && far(e, p) < 260);
      if (runner) {
        // Across its bow, whichever way is nearer to where the ship already points.
        const from = angleTo(runner.x, runner.y, p.x, p.y);
        heading = Math.cos(p.heading - (from + Math.PI / 2)) > 0 ? from + Math.PI / 2 : from - Math.PI / 2;
        thrust = 1;
        if (skill.dash && far(runner, p) < 90) keys.ability = true;
      }
      const bomb = world.shells.find((s) => s.left < 1.1 && far(s, p) < s.radius + 34);
      if (bomb) {
        heading = far(bomb, p) < 4 ? p.heading : angleTo(bomb.x, bomb.y, p.x, p.y);
        thrust = 1;
      }
    }

    keys.steer = { heading: clearHeading(world, heading), thrust };
    return keys;
  }

  function pickCard(world: World): number {
    const options = world.choice?.options ?? [];
    if (skill.cards === 'first' || options.length === 0) return 0;
    if (skill.cards === 'random') return Math.floor(rng() * options.length);
    let best = 0;
    for (let i = 1; i < options.length; i++) if (CARD_ORDER.indexOf(options[i]!) < CARD_ORDER.indexOf(options[best]!)) best = i;
    return best;
  }

  /** Input for the next step. */
  return (world: World): InputState => {
    if (world.phase === 'choosing') return { ...EMPTY_INPUT, choose: pickCard(world) };
    if (wait-- <= 0) {
      held = decide(world);
      wait = skill.reaction;
    }
    return held;
  };
}

export interface MatchReport {
  seed: number;
  score: number;
  seconds: number;
  survived: boolean;
  /** What sank the player, if anything. */
  sunkBy: string;
  kills: World['kills'];
  level: number;
  cards: ChoiceId[];
  tally: World['tally'];
  /** Hull points lost in the first 20 seconds. */
  earlyDamage: number;
  /** Enemy wrecks by cause, the player's or not. */
  wrecks: Record<string, number>;
  events: Record<string, number>;
  /** Longest step, in milliseconds, when timing was asked for. */
  slowestStepMs: number;
  meanStepMs: number;
}

/** Plays one whole match with a bot and adds up what happened. */
export function playMatch(world: World, skill: BotSkill, timed = false): MatchReport {
  const bot = createBot(skill, world.seed);
  const wrecks: Record<string, number> = {};
  const events: Record<string, number> = {};
  let sunkBy = '';
  let earlyDamage = 0;
  let slowest = 0;
  let total = 0;
  let steps = 0;
  const note = (list: GameEvent[]) => {
    for (const e of list) {
      events[e.type] = (events[e.type] ?? 0) + 1;
      if (e.type === 'destroyed' && e.kind === 'player') sunkBy = e.cause;
      if (e.type === 'destroyed' && e.kind !== 'player') wrecks[e.cause] = (wrecks[e.cause] ?? 0) + 1;
      if (e.type === 'shipHit' && e.kind === 'player' && world.tick * STEP_SEC <= 20) earlyDamage += e.damage;
    }
  };
  // The guard only stops a bot that never answers a choice; a real match ends by its clock.
  for (let guard = 0; world.phase !== 'ended' && guard < 60 * 60 * 10; guard++) {
    const input = bot(world);
    if (timed) {
      const before = performance.now();
      stepWorld(world, input);
      const took = performance.now() - before;
      slowest = Math.max(slowest, took);
      total += took;
      steps++;
    } else {
      stepWorld(world, input);
    }
    note(drainEvents(world));
  }
  return {
    seed: world.seed,
    score: world.score,
    seconds: world.tick * STEP_SEC,
    survived: world.endReason === 'time_up',
    sunkBy,
    kills: world.kills,
    level: world.progress.level,
    cards: world.tally.cards,
    tally: world.tally,
    earlyDamage,
    wrecks,
    events,
    slowestStepMs: slowest,
    meanStepMs: steps ? total / steps : 0,
  };
}

export const ALL_UPGRADES = UPGRADE_IDS;
export const shoreAt = nearestShore;
