import { strainHull } from './crew/hull';
import { dist2 } from './math';
import { dropCoins, dropCrate, spawnPickup } from './pickups';
import { addScore, advanceObjective, breakCombo, growCombo } from './scoring';
import { GUN_HEIGHT } from './terrain';
import type { DamageCause, EnemyKind, Projectile, Ship, World } from './types';

export function spawnProjectile(
  world: World,
  owner: Projectile['owner'],
  weapon: Projectile['weapon'],
  ownerId: number,
  x: number,
  y: number,
  angle: number,
  speed: number,
  lifetime: number,
  damage: number,
  burn = 0,
  /** Height of the muzzle over the water. */
  from = GUN_HEIGHT,
) {
  world.projectiles.push({
    id: world.nextId++,
    owner,
    weapon,
    ownerId,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    ...(burn > 0 ? { burn } : {}),
    from,
    flown: 0,
    reach: speed * lifetime,
    ttl: lifetime,
    alive: true,
  });
}

export function damagePlayer(world: World, amount: number, x: number, y: number, cause: DamageCause) {
  const p = world.player;
  if (!p.alive || amount <= 0) return;
  const { effects } = world;
  if (effects.shield > 0 && effects.shieldHp > 0) {
    const absorbed = Math.min(amount, effects.shieldHp);
    effects.shieldHp -= absorbed;
    amount -= absorbed;
    world.events.push({ type: 'shieldHit', x, y, absorbed, left: effects.shieldHp });
    if (effects.shieldHp <= 0) {
      effects.shield = 0;
      world.events.push({ type: 'effectEnded', effect: 'shield' });
    }
    if (amount <= 0) return; // the plates took all of it: no damage, and the chain of sinkings holds
  }
  p.hp = Math.max(0, p.hp - amount);
  strainHull(world, amount);
  world.tally.damageTaken += amount;
  world.lastHurtTick = world.tick;
  breakCombo(world, 'hit');
  world.events.push({ type: 'shipHit', shipId: p.id, kind: 'player', x, y, damage: amount, hp: p.hp, cause });
  if (!world.warnings.lowHealth && p.hp > 0 && p.hp <= p.maxHp * world.config.lowHealthRatio) {
    world.warnings.lowHealth = true;
    world.events.push({ type: 'lowHealth' });
  }
  if (p.hp > 0) return;
  p.alive = false;
  p.sinkingFor = 0;
  world.events.push({ type: 'destroyed', shipId: p.id, kind: 'player', x: p.x, y: p.y, byPlayer: false, cause, elite: false });
}

/**
 * Sinks an enemy. Points, the chain and the orders of the day only move when the player did it.
 * Coins fall from every wreck except a chaser that reached its target: a hit on the hull pays nothing.
 */
export function destroyEnemy(world: World, ship: Ship, byPlayer: boolean, cause: DamageCause) {
  if (!ship.alive) return;
  ship.alive = false;
  ship.sinkingFor = 0;
  // (On a voyage a lens may stand on a deck near by: there a wreck loses its way quickly instead of at once, see stepWrecks.)
  if (!world.crew) ship.speed *= 0.3;
  ship.charge = undefined;
  ship.aimSide = 0;
  const kind = ship.kind as EnemyKind;
  const elite = ship.elite === true;
  const { config, tally } = world;
  world.events.push({ type: 'destroyed', shipId: ship.id, kind, x: ship.x, y: ship.y, byPlayer, cause, elite });
  if (byPlayer) {
    world.kills[kind] += 1;
    tally.sunkBy[cause] = (tally.sunkBy[cause] ?? 0) + 1;
    if (elite) tally.elites += 1;
    growCombo(world);
    addScore(world, config.score.values[kind] * (elite ? config.elite.score : 1), kind, ship.x, ship.y, true);
    advanceObjective(world, 'sink');
    if (cause === 'broadside') advanceObjective(world, 'broadside');
    if (cause === 'ram') advanceObjective(world, 'ram');
    if (cause === 'barrel') advanceObjective(world, 'barrel');
  }
  if (kind === 'galleon') {
    world.director.boss = 'done';
    world.events.push({ type: 'bossDefeated', x: ship.x, y: ship.y });
    if (byPlayer) {
      tally.boss = true;
      advanceObjective(world, 'boss');
    }
  }
  if (cause === 'collision') return;
  dropCoins(world, ship.x, ship.y, config.xp.values[kind] + (elite ? config.elite.coins : 0));
  if (kind === 'galleon') spawnPickup(world, 'chest', ship.x, ship.y);
  else if (elite || (byPlayer && world.rng() < config.pickups.crateChance)) dropCrate(world, ship.x, ship.y);
}

export function damageEnemy(world: World, ship: Ship, amount: number, x: number, y: number, cause: DamageCause, byPlayer: boolean) {
  if (!ship.alive || amount <= 0) return;
  ship.hp = Math.max(0, ship.hp - amount);
  world.events.push({ type: 'shipHit', shipId: ship.id, kind: ship.kind, x, y, damage: amount, hp: ship.hp, cause });
  if (ship.hp <= 0) destroyEnemy(world, ship, byPlayer, cause);
}

/**
 * Everything afloat inside a circle is hit: enemy hulls, the player (when `toPlayer` is not 0) and barrels,
 * which go off a moment later with the same credit. `except` is the ship that blew up itself.
 */
export function blast(world: World, x: number, y: number, radius: number, toEnemies: number, toPlayer: number, byPlayer: boolean, cause: DamageCause, chain = 0, except = -1): number {
  let hits = 0;
  for (const ship of world.enemies) {
    if (!ship.alive || ship.id === except) continue;
    if (dist2(x, y, ship.x, ship.y) > (radius + ship.radius * 0.5) ** 2) continue;
    damageEnemy(world, ship, toEnemies, ship.x, ship.y, cause, byPlayer);
    hits++;
  }
  const p = world.player;
  if (toPlayer > 0 && p.alive && dist2(x, y, p.x, p.y) <= radius * radius) {
    damagePlayer(world, toPlayer, p.x, p.y, cause);
    hits++;
  }
  const { chainDelay } = world.config.barrel;
  for (const barrel of world.barrels) {
    if (barrel.ttl <= 0 || barrel.fuse >= 0 || dist2(x, y, barrel.x, barrel.y) > radius * radius) continue;
    barrel.fuse = chainDelay;
    barrel.chain = chain + 1;
    barrel.byPlayer = byPlayer || barrel.trail;
  }
  return hits;
}
