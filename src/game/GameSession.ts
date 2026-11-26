import type { Application, Ticker } from 'pixi.js';
import type { EndReason, MatchConfig } from '../api/contracts';
import type { GameplayConfig } from './config/gameplay';
import type { GameAssets } from './assets/loadGameAssets';
import { audio, type LoopHandle } from './audio/AudioEngine';
import { Store } from './bridge/store';
import { InputController } from './input/InputController';
import type { Control } from './input/bindings';
import { BattleRenderer } from './renderer/BattleRenderer';
import { FixedStepLoop } from './simulation/FixedStepLoop';
import type { GameEvent, WeaponSlot, World } from './simulation/types';
import { createWorld, drainEvents, elapsedMs, remainingMs, STEP_MS, stepWorld } from './simulation/world';

export type PauseReason = 'manual' | 'focus' | 'hidden' | 'orientation';

export interface HudState {
  phase: 'running' | 'paused' | 'ended';
  pauseReason: PauseReason | null;
  score: number;
  hp: number;
  maxHp: number;
  remainingSec: number;
  endReason: EndReason | null;
  weaponsReady: Record<WeaponSlot, boolean>;
  /** Increments on every shot of that weapon: React restarts the reload animation with it as a key. */
  fireSerial: Record<WeaponSlot, number>;
  /** Reload time per weapon (static for the match), used by the HUD reload rings. */
  cooldownSec: Record<WeaponSlot, number>;
  /** Discrete, screen-reader friendly message. Never updated per frame. */
  announcement: string;
}

export interface MatchSummary {
  score: number;
  durationMs: number;
  endReason: EndReason;
  config: MatchConfig;
  seed: number;
}

export interface SessionOptions {
  app: Application;
  assets: GameAssets;
  config: GameplayConfig;
  seed: number;
  reducedMotion: boolean;
  onEnded: (summary: MatchSummary) => void;
}

const SLOTS: readonly WeaponSlot[] = ['front', 'left', 'right'];

/**
 * One match. Owns the simulation, the input listeners, the renderer and the audio loops, and
 * releases all of them in `destroy()`. React talks to it only through `store` and a few commands.
 */
export class GameSession {
  readonly store: Store<HudState>;
  readonly world: World;
  private readonly input: InputController;
  private readonly renderer: BattleRenderer;
  private readonly loop: FixedStepLoop;
  private readonly eventLog: GameEvent[] = [];
  private manualClock = false;
  /** Presentation timers (end banner…) that follow the session clock, including the manual test clock. */
  private readonly timers: Array<{ left: number; run: () => void }> = [];
  private destroyed = false;
  private endNotified = false;
  private ocean: LoopHandle | null = null;
  private sailing: LoopHandle | null = null;

  constructor(private readonly options: SessionOptions) {
    const { app, assets, config, seed, reducedMotion } = options;
    this.world = createWorld(config, seed);
    this.input = new InputController(() => this.togglePause());
    this.renderer = new BattleRenderer(app, assets, reducedMotion);
    this.renderer.setWorld(this.world);
    this.loop = new FixedStepLoop(() => this.step());
    const player = this.world.player;
    this.store = new Store<HudState>({
      phase: 'running',
      pauseReason: null,
      score: 0,
      hp: player.hp,
      maxHp: player.maxHp,
      remainingSec: Math.ceil(remainingMs(this.world) / 1000),
      endReason: null,
      weaponsReady: { front: true, left: true, right: true },
      fireSerial: { front: 0, left: 0, right: 0 },
      cooldownSec: { front: config.player.front.cooldown, left: config.player.broadside.cooldown, right: config.player.broadside.cooldown },
      announcement: `Match started. ${config.sessionTimeSec} seconds on the clock.`,
    });
  }

  start() {
    const { app } = this.options;
    app.ticker.add(this.onTick);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.input.enable();
    audio.play('game_start', { pitchJitter: 0 });
    this.ocean = audio.loop('ocean_ambience_loop', 0.7);
    this.sailing = audio.loop('ship_sailing_loop', 0);
  }

  /* ------------------------------------------------------------------ loop */

  private readonly onTick = (ticker: Ticker) => {
    if (this.destroyed) return;
    const running = this.store.getSnapshot().phase === 'running';
    if (running && !this.manualClock) this.loop.advance(ticker.deltaMS);
    if (!this.manualClock) this.runTimers(ticker.deltaMS);
    this.renderer.render(running ? this.loop.alpha : 1, ticker.deltaMS);
  };

  private step() {
    stepWorld(this.world, this.input.read());
    const events = drainEvents(this.world);
    if (events.length) this.handleEvents(events);
    this.syncHud();
  }

  private handleEvents(events: GameEvent[]) {
    this.renderer.handleEvents(events);
    this.eventLog.push(...events);
    if (this.eventLog.length > 500) this.eventLog.splice(0, this.eventLog.length - 500);
    const hud = this.store.getSnapshot();
    const fireSerial = { ...hud.fireSerial };
    let fired = false;
    for (const e of events) {
      switch (e.type) {
        case 'fired':
          if (e.kind === 'player' && e.weapon !== 'enemy') {
            fireSerial[e.weapon] += 1;
            fired = true;
            audio.play(e.weapon === 'front' ? ['cannon_fire_1', 'cannon_fire_2', 'cannon_fire_3'] : 'cannon_broadside');
          } else {
            audio.play(['cannon_fire_1', 'cannon_fire_2', 'cannon_fire_3'], { volume: 0.55 });
          }
          break;
        case 'shipHit':
          audio.play(['ship_wood_hit_1', 'ship_wood_hit_2'], { volume: e.kind === 'player' ? 1 : 0.8 });
          break;
        case 'splash':
          audio.play(['cannonball_water_hit_1', 'cannonball_water_hit_2'], { volume: 0.45 });
          break;
        case 'islandImpact':
          audio.play('ship_collision', { volume: 0.35 });
          break;
        case 'destroyed':
          audio.play(['ship_explosion_1', 'ship_explosion_2']);
          audio.play('ship_sinking', { volume: 0.45 });
          break;
        case 'chaserRammed':
          audio.play('ship_collision');
          audio.play(['ship_explosion_1', 'ship_explosion_2']);
          break;
        case 'scored':
          audio.play('score_point', { volume: 0.7 });
          if (e.score % 5 === 0) this.store.set({ announcement: `${e.score} ships sunk.` });
          break;
        case 'lowHealth':
          audio.play('health_low', { pitchJitter: 0 });
          this.store.set({ announcement: 'Hull critical! Health low.' });
          break;
        case 'timeWarning':
          audio.play('time_warning', { pitchJitter: 0 });
          this.store.set({ announcement: `${this.world.config.timeWarningSec} seconds left.` });
          break;
        case 'ended':
          this.onEnded(e.reason);
          break;
        default:
          break;
      }
    }
    if (fired) this.store.set({ fireSerial });
  }

  private syncHud() {
    const p = this.world.player;
    const ready = this.store.getSnapshot().weaponsReady;
    const nextReady = { front: p.cooldowns.front <= 0, left: p.cooldowns.left <= 0, right: p.cooldowns.right <= 0 };
    const changed = SLOTS.some((s) => ready[s] !== nextReady[s]);
    this.store.set({
      score: this.world.score,
      hp: p.hp,
      remainingSec: Math.ceil(remainingMs(this.world) / 1000),
      ...(changed ? { weaponsReady: nextReady } : {}),
    });
    this.sailing?.setLevel(this.world.phase === 'running' ? (p.speed / this.world.config.player.maxSpeed) * 0.8 : 0);
  }

  private onEnded(reason: EndReason) {
    if (this.endNotified) return;
    this.endNotified = true;
    this.input.disable();
    this.sailing?.setLevel(0);
    audio.play(reason === 'time_up' ? 'game_complete' : 'game_over', { pitchJitter: 0 });
    const { config, seed } = this.options;
    this.store.set({
      phase: 'ended',
      endReason: reason,
      announcement: `${reason === 'time_up' ? 'Time is up' : 'Your ship was sunk'}. Final score ${this.world.score}.`,
    });
    this.options.onEnded({
      score: this.world.score,
      durationMs: Math.round(elapsedMs(this.world)),
      endReason: reason,
      config: { sessionTimeSec: config.sessionTimeSec, spawnIntervalSec: config.spawn.intervalSec },
      seed,
    });
  }

  /* ------------------------------------------------------------------ pause */

  private readonly onBlur = () => this.pause('focus');
  private readonly onVisibility = () => {
    if (document.visibilityState === 'hidden') this.pause('hidden');
  };

  pause(reason: PauseReason) {
    if (this.store.getSnapshot().phase !== 'running') return;
    // Drop held inputs and any partial step: nothing that happens while paused is ever simulated.
    this.input.disable();
    this.loop.reset();
    audio.play('game_pause', { pitchJitter: 0 });
    this.ocean?.setLevel(0.25);
    this.sailing?.setLevel(0);
    this.options.app.ticker.maxFPS = 12; // only the stop-motion boil moves while paused
    this.store.set({ phase: 'paused', pauseReason: reason, announcement: 'Game paused.' });
  }

  /** Resuming always requires an explicit player action (button, Enter or P). */
  resume() {
    if (this.store.getSnapshot().phase !== 'paused') return;
    this.options.app.ticker.maxFPS = 0;
    this.loop.reset();
    this.input.enable();
    this.ocean?.setLevel(0.7);
    audio.play('game_resume', { pitchJitter: 0 });
    this.store.set({ phase: 'running', pauseReason: null, announcement: 'Game resumed.' });
  }

  togglePause() {
    const { phase } = this.store.getSnapshot();
    if (phase === 'running') this.pause('manual');
    else if (phase === 'paused') this.resume();
  }

  setTouchControl(control: Control, pressed: boolean) {
    this.input.setTouch(control, pressed);
  }

  resize(width: number, height: number) {
    this.renderer.resize(width, height);
  }

  /* ------------------------------------------------------------------ test hooks */

  /** Deterministic clock for E2E tests: real rules, inputs and rendering; only time is controlled. */
  setManualClock(manual: boolean) {
    this.manualClock = manual;
    this.loop.reset();
    // With a manual clock nothing changes between advances: stop the ticker and render on demand.
    if (manual) this.options.app.ticker.stop();
    else this.options.app.ticker.start();
  }

  advance(ms: number): number {
    const steps = Math.round(ms / STEP_MS);
    let done = 0;
    for (; done < steps; done++) {
      if (this.store.getSnapshot().phase !== 'running') break;
      this.step();
    }
    this.renderer.render(1, done * STEP_MS, true);
    this.options.app.render();
    this.runTimers(ms);
    return done;
  }

  /** Runs `run` after `ms` of session time (real frames, or manual-clock advances in tests). */
  after(ms: number, run: () => void) {
    this.timers.push({ left: ms, run });
  }

  private runTimers(ms: number) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i]!;
      timer.left -= ms;
      if (timer.left > 0) continue;
      this.timers.splice(i, 1);
      if (!this.destroyed) timer.run();
    }
  }

  recentEvents(): readonly GameEvent[] {
    return this.eventLog;
  }

  stats() {
    return {
      ...this.renderer.stats(),
      enemiesAlive: this.world.enemies.filter((e) => e.alive).length,
      projectilesSim: this.world.projectiles.length,
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.timers.length = 0;
    this.destroyed = true;
    this.options.app.ticker.remove(this.onTick);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.destroy();
    this.ocean?.stop();
    this.sailing?.stop();
    this.renderer.destroy();
  }
}
