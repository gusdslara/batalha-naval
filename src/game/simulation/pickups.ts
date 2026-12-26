import type { CrateKind } from '../config/gameplay';
import { clampToArena, resolveCircleVsIslands } from './collision';
import { dist2 } from './math';
import { gainXp, healPlayer } from './progress';
import { addScore, advanceObjective } from './scoring';
import type { Pickup, PickupKind, World } from './types';

/** Room a floating thing keeps from shores and the limit, so the ship can always sail over it. */
const AFLOAT_ROOM = 30;
/** How far coins are thrown from a wreck. */
const SCATTER = 30;

/** Puts something afloat near (x, y): moved off the beach and inside the arena if need be. */
export function spawnPickup(world: World, kind: PickupKind, x: number, y: number, value = 0, fromX = x, fromY = y): Pickup {
  const { arena, pickups } = world.config;
  const at = { x, y };
  resolveCircleVsIslands(at, AFLOAT_ROOM, arena.islands);
  clampToArena(at, AFLOAT_ROOM, arena.width, arena.height, arena.margin);
  const ttl = kind === 'coin' ? pickups.coinTtl : kind === 'chest' ? pickups.chestTtl : pickups.crateTtl;
  const pickup: Pickup = { id: world.nextId++, kind, x: at.x, y: at.y, value, ttl };
  world.pickups.push(pickup);
  world.events.push({ type: 'pickupSpawned', pickupId: pickup.id, kind, x: at.x, y: at.y, fromX, fromY });
  return pickup;
}

/** Experience as coins around a wreck: three at most, so a big prize is a few fat coins and not a carpet. */
export function dropCoins(world: World, x: number, y: number, xp: number, fromX = x, fromY = y) {
  const coins = Math.min(3, xp);
  const turn = world.rng() * Math.PI * 2;
  for (let i = 0; i < coins; i++) {
    const value = Math.floor(xp / coins) + (i < xp % coins ? 1 : 0);
    const angle = turn + (i * Math.PI * 2) / coins;
    const far = coins === 1 ? 0 : SCATTER;
    spawnPickup(world, 'coin', x + Math.cos(angle) * far, y + Math.sin(angle) * far, value, fromX, fromY);
  }
  // Too many afloat: the oldest coins are poured into the newest, so nothing earned is lost.
  const afloat = world.pickups.filter((p) => p.kind === 'coin' && p.ttl > 0);
  const newest = afloat.at(-1);
  for (let i = 0; newest && afloat.length - i > world.config.pickups.maxAfloat; i++) {
    newest.value += afloat[i]!.value;
    afloat[i]!.ttl = 0;
  }
}

/** A crate of the weighted kinds; a hull below half makes the repair crate likelier. */
export function dropCrate(world: World, x: number, y: number, fromX = x, fromY = y): Pickup {
  const { crateWeights, repairBias } = world.config.pickups;
  const hurt = world.player.hp < world.player.maxHp / 2;
  const kinds = Object.keys(crateWeights) as CrateKind[];
  const weight = (kind: CrateKind) => crateWeights[kind] * (kind === 'repair' && hurt ? repairBias : 1);
  let roll = world.rng() * kinds.reduce((sum, kind) => sum + weight(kind), 0);
  let picked = kinds[0]!;
  for (const kind of kinds) {
    picked = kind;
    roll -= weight(kind);
    if (roll < 0) break;
  }
  return spawnPickup(world, picked, x, y, 0, fromX, fromY);
}

function take(world: World, pickup: Pickup) {
  const { pickups, score } = world.config;
  const { effects, tally } = world;
  tally.pickups[pickup.kind] += 1;
  world.events.push({ type: 'pickupTaken', pickupId: pickup.id, kind: pickup.kind, x: pickup.x, y: pickup.y, value: pickup.value });
  switch (pickup.kind) {
    case 'coin':
      gainXp(world, pickup.value);
      break;
    case 'repair':
      healPlayer(world, pickups.repair, 'crate');
      break;
    case 'rapid':
      effects.rapid = pickups.rapid.duration;
      world.events.push({ type: 'effectStarted', effect: 'rapid', sec: effects.rapid });
      break;
    case 'shield':
      effects.shield = pickups.shield.duration;
      effects.shieldHp = pickups.shield.absorb;
      world.events.push({ type: 'effectStarted', effect: 'shield', sec: effects.shield });
      break;
    case 'magnet':
      effects.magnet = pickups.magnet.duration;
      world.events.push({ type: 'effectStarted', effect: 'magnet', sec: effects.magnet });
      break;
    case 'chest':
      tally.chests += 1;
      addScore(world, score.chest, 'chest', pickup.x, pickup.y, false);
      // A chest is a card that costs no coins.
      world.progress.owed.push('chest');
      advanceObjective(world, 'chest');
      break;
  }
}

/** Coins drift to a ship that is near, everything is taken on touch, and what floats too long sinks. */
export function updatePickups(world: World, dt: number) {
  const p = world.player;
  if (world.pickups.length === 0) return;
  const { pickups } = world.config;
  const reach = world.effects.magnet > 0 ? pickups.magnet.radius : world.build.pickupRadius;
  const touch = p.radius + 12;
  let gone = false;
  for (const pickup of world.pickups) {
    pickup.ttl -= dt;
    if (pickup.ttl <= 0) {
      gone = true;
      continue;
    }
    if (!p.alive) continue;
    const d2 = dist2(pickup.x, pickup.y, p.x, p.y);
    if (d2 <= touch * touch) {
      take(world, pickup);
      pickup.ttl = 0;
      gone = true;
    } else if (pickup.kind === 'coin' && d2 <= reach * reach) {
      // Straight to the ship, over beaches too: a coin that hangs on a shore would be a cheat of the map.
      const d = Math.sqrt(d2);
      const run = Math.min(d, pickups.pullSpeed * dt);
      pickup.x += ((p.x - pickup.x) / d) * run;
      pickup.y += ((p.y - pickup.y) / d) * run;
    }
  }
  if (gone) world.pickups = world.pickups.filter((pickup) => pickup.ttl > 0);
}

export function updateEffects(world: World, dt: number) {
  const { effects } = world;
  for (const effect of ['rapid', 'shield', 'magnet'] as const) {
    if (effects[effect] <= 0) continue;
    effects[effect] = Math.max(0, effects[effect] - dt);
    if (effects[effect] > 0) continue;
    if (effect === 'shield') effects.shieldHp = 0;
    world.events.push({ type: 'effectEnded', effect });
  }
}
