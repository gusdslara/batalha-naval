import type { GameSession } from '../GameSession';
import { placeOf } from '../simulation/crew';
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

/** Pictures only (`?mates=N`): how many crewmates sail along, so that the whole cast can be photographed on one deck. */
export const MATES_OVERRIDE = TEST_MODE && params.has('mates') ? Math.max(0, Math.min(7, Number(params.get('mates')) || 0)) : undefined;

export interface TestApi {
  ready: boolean;
  getState: () => ReturnType<typeof snapshot> | null;
  setManualClock: (manual: boolean) => void;
  advance: (ms: number) => number;
  /** Advances and returns the new state in one call (fewer round trips for long scripted plays). */
  advanceAndGet: (ms: number) => ReturnType<typeof snapshot> | null;
  events: () => unknown[];
  /** Pictures only: turns the deck camera (radians) and sets its distance (1 is the usual). Moves nobody. */
  frameCrew: (dYaw: number, dPitch: number, zoom: number) => void;
  /** A hit on the player's hull that no enemy fired: the tests of leaks need one at a known moment. */
  strike: (amount: number) => void;
  /** Plays frames of these lengths (ms) as the ticker would and returns what the lens saw in each: the measure of smooth motion. */
  film: (deltas: readonly number[]) => ReturnType<GameSession['film']>;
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
    /** A voyage: every pirate, where each stands on the sea chart, and what the player's one is doing. Null in a quick battle. */
    crew: w.crew
      ? {
          seat: w.crew.seat,
          hud: session.store.getSnapshot().crew,
          hull: w.crew.decks.map((d) => ({ ship: d.shipId, water: round(d.water), holes: d.holes.map((h) => ({ id: h.id, x: h.x, z: h.z, open: h.open, work: round(h.work) })) })),
          carry: w.crew.actors.filter((a) => a.carry).map((a) => a.id),
          tasks: w.crew.actors.flatMap((a) => (a.task ? [{ actor: a.id, what: a.task.what }] : [])),
          helm: w.crew.decks.map((d) => ({ ship: d.shipId, actor: d.helm })),
          guns: w.crew.decks.flatMap((d) => d.guns.map((g) => ({ ship: d.shipId, post: g.post, actor: g.actor, yaw: round(g.yaw), cooldown: round(g.cooldown) }))),
          actors: w.crew.actors.map((a) => {
            const at = placeOf(w, a);
            return { id: a.id, kind: a.kind, mode: a.mode, ship: a.ship, post: a.post, x: round(a.x), y: round(a.y), z: round(a.z), face: round(a.face), sea: { x: round(at.x), y: round(at.y), height: round(at.height) } };
          }),
          camera: session.camera(),
        }
      : null,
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
    frameCrew: (dYaw, dPitch, zoom) => session?.frameCrew(dYaw, dPitch, zoom),
    strike: (amount) => session?.strike(amount),
    film: (deltas) => session?.film(deltas) ?? [],
  };
}
