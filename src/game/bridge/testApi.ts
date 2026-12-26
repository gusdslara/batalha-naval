import type { GameSession } from '../GameSession';
import { elapsedMs, remainingMs } from '../simulation/world';

/**
 * Opt-in E2E instrumentation (`?testMode=1`). It can observe the match and control the clock, but
 * never moves ships, applies damage or spawns enemies: tests must drive the real controls.
 */
export const params = new URLSearchParams(globalThis.location?.search ?? '');
export const TEST_MODE = params.has('testMode');
export const FIXED_SEED = params.has('seed') ? Number(params.get('seed')) >>> 0 : null;
/** Start matches with a frozen clock (tick 0 is deterministic; tests advance time explicitly). */
export const START_MANUAL = TEST_MODE && params.has('manualClock');
/**
 * Profiling only (`?playerHp=N`): a sturdier hull so the scripted bot always plays the full session.
 * Enemies, shots, spawns and effects are untouched; it is a gameplay-config value, not a rule bypass.
 */
export const PLAYER_HP_OVERRIDE = TEST_MODE && params.has('playerHp') ? Math.max(1, Number(params.get('playerHp')) || 0) : undefined;

export interface TestApi {
  ready: boolean;
  getState: () => ReturnType<typeof snapshot> | null;
  setManualClock: (manual: boolean) => void;
  advance: (ms: number) => number;
  /** Advances and returns the new state in one call (fewer round trips for long scripted plays). */
  advanceAndGet: (ms: number) => ReturnType<typeof snapshot> | null;
  events: () => unknown[];
}

declare global {
  interface Window {
    __PIRATE_BATTLE_TEST__?: TestApi;
  }
}

function snapshot(session: GameSession) {
  const w = session.world;
  const round = (n: number) => Math.round(n * 100) / 100;
  const ship = (s: typeof w.player) => ({
    id: s.id,
    kind: s.kind,
    x: round(s.x),
    y: round(s.y),
    heading: round(s.heading),
    speed: round(s.speed),
    hp: s.hp,
    maxHp: s.maxHp,
    radius: s.radius,
    alive: s.alive,
    cooldowns: { ...s.cooldowns },
  });
  return {
    phase: session.store.getSnapshot().phase,
    pauseReason: session.store.getSnapshot().pauseReason,
    seed: w.seed,
    tick: w.tick,
    elapsedMs: round(elapsedMs(w)),
    remainingMs: round(remainingMs(w)),
    score: w.score,
    /** Cards on the table: the rules wait, and `advance` moves nothing until one is taken. */
    choice: w.choice ? { reason: w.choice.reason, options: [...w.choice.options], lock: w.choice.lock } : null,
    upgrades: { ...w.upgrades },
    level: w.progress.level,
    multiplier: w.combo.multiplier,
    ability: { cooldown: round(w.ability.cooldown), left: round(w.ability.left) },
    pickups: w.pickups.map((p) => ({ id: p.id, kind: p.kind, x: round(p.x), y: round(p.y) })),
    sites: w.sites.map((s) => ({ kind: s.kind, island: s.island, hp: s.hp })),
    /** What shots have done to each island: holes in the ground, and the stage of everything that no longer stands whole. */
    land: w.land.map((l) => ({
      kind: w.config.arena.islands[l.island]!.kind ?? 'mesa',
      craters: l.craters.length,
      broken: l.things.filter((t) => t.stage > 0).map((t) => ({ type: t.type, stage: t.stage, x: round(t.x), y: round(t.y) })),
    })),
    kills: { ...w.kills },
    endReason: w.endReason,
    player: ship(w.player),
    enemies: w.enemies.map(ship),
    projectiles: w.projectiles.map((p) => ({ id: p.id, owner: p.owner, weapon: p.weapon, x: round(p.x), y: round(p.y), vx: round(p.vx), vy: round(p.vy) })),
    spawnCount: w.spawnCount,
    spawnedByKind: { ...w.spawnedByKind },
    config: {
      sessionTimeSec: w.config.sessionTimeSec,
      spawnIntervalSec: w.config.spawn.intervalSec,
      arena: w.config.arena,
      player: { maxSpeed: w.config.player.maxSpeed, front: w.config.player.front, broadside: w.config.player.broadside },
      chaser: { collisionDamage: w.config.chaser.collisionDamage, maxHp: w.config.chaser.maxHp },
      shooter: { attackRange: w.config.shooter.attackRange, maxHp: w.config.shooter.maxHp, damage: w.config.shooter.weapon.damage },
      minSpawnDistance: w.config.spawn.minDistanceFromPlayer,
    },
    /** The window on the sea: CSS px per unit, and the rectangle of the field it shows. */
    view: session.view(),
    /** Player position on the canvas, in CSS px. */
    playerOnScreen: session.toScreen(w.player.x, w.player.y),
    covered: session.store.getSnapshot().covered,
    stats: session.stats(),
  };
}

export function bindTestApi(session: GameSession | null) {
  if (!TEST_MODE) return;
  window.__PIRATE_BATTLE_TEST__ = {
    ready: session !== null,
    getState: () => (session ? snapshot(session) : null),
    setManualClock: (manual) => session?.setManualClock(manual),
    advance: (ms) => session?.advance(ms) ?? 0,
    advanceAndGet: (ms) => {
      if (!session) return null;
      session.advance(ms);
      return snapshot(session);
    },
    events: () => [...(session?.recentEvents() ?? [])],
  };
}
