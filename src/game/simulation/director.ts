import { inAnyFairView, isOpenSea } from '../config/arena';
import type { WaveKind } from '../config/gameplay';
import { stepsIn, STEP_SEC } from './clock';
import { circleOverlapsIslands } from './collision';
import { armEnemy } from './enemies';
import { angleTo, clamp, dist2 } from './math';
import { isOpenWater } from './navigation';
import { spawnPickup } from './pickups';
import { hullOf, makeEnemy } from './ships';
import type { DirectorPhase, EnemyKind, World } from './types';

/**
 * Decides what arrives and when. The player's spawn interval stays the beat of the match; the
 * director only says how many ships a beat brings (a few calm beats, a peak, a breather), which kinds
 * are sailing by now, and when the announced ones come: elites and the galleon.
 */

function pickKind(world: World): WaveKind {
  const { openingSequence, tiers } = world.config.spawn;
  // Ships already on their way count, or a pair would repeat the same place in the opening order.
  const scripted = openingSequence[world.spawnCount + world.director.pending.length];
  if (scripted) return scripted;
  const sec = world.tick * STEP_SEC;
  const tier = tiers.findLast((t) => sec >= t.fromSec) ?? tiers[0]!;
  const kinds = Object.keys(tier.weights) as WaveKind[];
  let roll = world.rng() * kinds.reduce((sum, kind) => sum + (tier.weights[kind] ?? 0), 0);
  let picked = kinds[0]!;
  for (const kind of kinds) {
    picked = kind;
    roll -= tier.weights[kind] ?? 0;
    if (roll < 0) break;
  }
  return picked;
}

/** A ship is wider than its collider: masts and sails must be out of the picture too. */
const SAILS = 48;

function isFree(world: World, x: number, y: number, radius: number): boolean {
  const pad = radius + 24;
  if (circleOverlapsIslands(x, y, pad, world.config.arena.islands)) return false;
  return !world.enemies.some((e) => e.sinkingFor < 0 && dist2(x, y, e.x, e.y) < (e.radius + radius + 30) ** 2);
}

/**
 * Picks a free water position far enough from the player. In a sea larger than the screen that is a
 * ring beyond the corner of every allowed view, so nobody sees a ship appear; in a small arena, and
 * when the ring has no room, it is the rim. Returns null when nothing fits this step.
 */
export function findSpawnPoint(world: World, radius: number): { x: number; y: number } | null {
  const { arena, spawn } = world.config;
  const p = world.player;
  const pad = radius + 24;
  const wide = isOpenSea(arena);
  if (wide) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = world.rng() * Math.PI * 2;
      const far = spawn.ring.min + world.rng() * (spawn.ring.max - spawn.ring.min);
      const x = clamp(p.x + Math.cos(angle) * far, pad, arena.width - pad);
      const y = clamp(p.y + Math.sin(angle) * far, pad, arena.height - pad);
      // Brought back inside the limit, a point can end up close or in view: only the ones nobody can see count here.
      if (dist2(x, y, p.x, p.y) < spawn.ring.min ** 2 || inAnyFairView(arena, p, x, y, SAILS)) continue;
      if (isFree(world, x, y, radius) && isOpenWater(arena, x, y)) return { x, y };
    }
  }
  const min2 = spawn.minDistanceFromPlayer ** 2;
  for (let attempt = 0; attempt < 40; attempt++) {
    // Bias towards the arena rim so enemies sail in from the open sea.
    const edge = Math.floor(world.rng() * 4);
    const t = world.rng();
    const inset = pad + world.rng() * 80;
    const x = edge === 0 ? inset : edge === 1 ? arena.width - inset : pad + t * (arena.width - pad * 2);
    const y = edge === 2 ? inset : edge === 3 ? arena.height - inset : pad + t * (arena.height - pad * 2);
    if (dist2(x, y, p.x, p.y) < min2 || (wide && inAnyFairView(arena, p, x, y, SAILS))) continue;
    if (isFree(world, x, y, radius)) return { x, y };
  }
  return null;
}

function launch(world: World, kind: EnemyKind, elite: boolean, x: number, y: number) {
  const ship = makeEnemy(world, kind, x, y, angleTo(x, y, world.player.x, world.player.y), elite);
  armEnemy(world, ship);
  world.enemies.push(ship);
  world.spawnCount += 1;
  world.spawnedByKind[kind] += 1;
  if (kind === 'galleon') world.director.boss = 'afloat';
  world.events.push({ type: 'spawned', shipId: ship.id, kind, x, y, elite });
}

/** Ships that were announced, or that follow the first of their group, arrive when their step comes. */
function arrive(world: World) {
  const { pending } = world.director;
  for (let i = 0; i < pending.length; i++) {
    const due = pending[i]!;
    if (world.tick < due.tick) continue;
    const radius = hullOf(world, due.kind).radius * (due.elite ? world.config.elite.radius : 1);
    // The announced place if it is still free, far enough and, in a wide sea, out of sight; otherwise a new one.
    const { arena, spawn } = world.config;
    const wide = isOpenSea(arena);
    const kept =
      due.warned &&
      isFree(world, due.x, due.y, radius) &&
      dist2(due.x, due.y, world.player.x, world.player.y) >= spawn.minDistanceFromPlayer ** 2 &&
      !(wide && inAnyFairView(arena, world.player, due.x, due.y, SAILS));
    const point = kept ? due : findSpawnPoint(world, radius);
    if (!point) continue; // try again next step
    pending.splice(i--, 1);
    launch(world, due.kind, due.elite, point.x, point.y);
  }
}

function setPhase(world: World, phase: DirectorPhase) {
  if (world.director.phase === phase) return;
  world.director.phase = phase;
  world.events.push({ type: 'wave', phase, beat: world.director.beat });
}

/** A repair crate near a hull in trouble: a few per match, never two in a row. */
function mercy(world: World) {
  const { director, player: p } = world;
  const { mercyRatio, mercyEverySec } = world.config.director;
  if (director.mercyLeft <= 0 || world.tick < director.mercyTick || !p.alive || p.hp > p.maxHp * mercyRatio || world.pickups.some((k) => k.kind === 'repair')) return;
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = world.rng() * Math.PI * 2;
    const far = 150 + world.rng() * 100;
    const x = p.x + Math.cos(angle) * far;
    const y = p.y + Math.sin(angle) * far;
    if (!isOpenWater(world.config.arena, x, y)) continue;
    director.mercyLeft -= 1;
    director.mercyTick = world.tick + stepsIn(mercyEverySec);
    spawnPickup(world, 'repair', x, y);
    return;
  }
}

function beat(world: World) {
  const { director } = world;
  const { escalateSec, eliteFromSec, eliteWarningSec, stagger } = world.config.director;
  const sec = world.tick * STEP_SEC;
  const cycle = sec >= escalateSec ? world.config.director.lateCycle : world.config.director.cycle;
  const at = director.beat % cycle.length;
  // While the galleon is afloat it is the peak: the beats around it bring one ship each.
  const planned = director.boss === 'afloat' ? Math.min(1, cycle[at]!) : cycle[at]!;
  const peak = planned >= 2;
  mercy(world);
  if (planned === 0) {
    director.beat += 1;
    // A quiet beat on the way up is no breather: that one comes after a peak.
    if (director.phase !== 'build') setPhase(world, 'relief');
    return true;
  }
  const kind = pickKind(world);
  // Only the first ship of a peak is an elite, and never during the opening order.
  const elite = peak && sec >= eliteFromSec && cycle[(at + cycle.length - 1) % cycle.length]! < 2;
  const radius = hullOf(world, kind).radius * (elite ? world.config.elite.radius : 1);
  const point = findSpawnPoint(world, radius);
  if (!point) return false; // try again next step: the beat is not spent
  director.beat += 1;
  setPhase(world, peak ? 'peak' : 'build');
  if (elite) {
    director.pending.push({ kind, elite, tick: world.tick + stepsIn(eliteWarningSec), x: point.x, y: point.y, warned: true });
    world.events.push({ type: 'warning', what: 'elite', kind, x: point.x, y: point.y, sec: eliteWarningSec });
  } else {
    launch(world, kind, false, point.x, point.y);
  }
  for (let i = 1; i < planned; i++) director.pending.push({ kind: pickKind(world), elite: false, tick: world.tick + stepsIn(stagger * i), x: 0, y: 0, warned: false });
  return true;
}

function boss(world: World) {
  const { director } = world;
  if (director.boss !== 'waiting') return;
  const { bossAt, bossWarningSec } = world.config.director;
  const warnAt = world.config.mode === 'adventure' ? director.bossTick : stepsIn(world.config.sessionTimeSec * bossAt - bossWarningSec);
  if (world.tick < warnAt) return;
  const point = findSpawnPoint(world, world.config.galleon.radius);
  if (!point) return;
  director.boss = 'warned';
  director.pending.push({ kind: 'galleon', elite: false, tick: world.tick + stepsIn(bossWarningSec), x: point.x, y: point.y, warned: true });
  world.events.push({ type: 'warning', what: 'boss', kind: 'galleon', x: point.x, y: point.y, sec: bossWarningSec });
}

/** Enemies left far behind give up; the next beat sends others to where the player is now. */
function leash(world: World, dt: number) {
  const { leash: far, leashSec } = world.config.spawn;
  const p = world.player;
  let left = false;
  for (const ship of world.enemies) {
    if (!ship.alive || ship.kind === 'galleon') continue;
    ship.astern = dist2(ship.x, ship.y, p.x, p.y) > far * far ? (ship.astern ?? 0) + dt : 0;
    if (ship.astern < leashSec) continue;
    ship.alive = false;
    left = true;
    world.events.push({ type: 'left', shipId: ship.id, kind: ship.kind as EnemyKind });
  }
  // Gone without a wreck: nobody was there to see it.
  if (left) world.enemies = world.enemies.filter((e) => e.alive || e.sinkingFor >= 0);
}

/** Ships the sea holds at a second of the match, without the galleon. */
export const mostAfloat = (config: World['config'], sec: number) => (config.spawn.afloat.findLast((step) => sec >= step.fromSec) ?? config.spawn.afloat[0]!).ships;

export function updateDirector(world: World, dt: number) {
  // A voyage has no last galleon: some minutes after one is gone the next is on its way.
  if (world.config.mode === 'adventure' && world.director.boss === 'done') {
    world.director.boss = 'waiting';
    world.director.bossTick = world.tick + stepsIn(world.config.voyage.bossEverySec);
  }
  leash(world, dt);
  arrive(world);
  boss(world);
  const interval = stepsIn(world.config.spawn.intervalSec);
  let alive = 0;
  for (const e of world.enemies) if (e.alive && e.kind !== 'galleon') alive++;
  if (alive >= mostAfloat(world.config, world.tick * STEP_SEC)) {
    // Full sea: the wait starts again, so sinking a ship always buys one whole interval.
    world.nextSpawnTick = world.tick + interval;
    return;
  }
  if (world.tick < world.nextSpawnTick) return;
  if (beat(world)) world.nextSpawnTick = world.tick + interval;
}
