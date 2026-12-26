import type { EndReason, MatchConfig } from '../api/contracts';
import { layoutControls, type ControlLayout, type Rect, type ViewportInfo } from './config/controlLayout';
import type { GameplayConfig } from './config/gameplay';
import { audio, type LoopHandle } from './audio/AudioEngine';
import { Store } from './bridge/store';
import { buzz } from './haptics';
import { keepAwake } from './keepAwake';
import { i18n, fmt } from '../i18n/index.svelte';
import { InputController } from './input/InputController';
import type { Control } from './input/bindings';
import { BattleRenderer } from './renderer/BattleRenderer';
import type { ClayApp } from './renderer/clayHost';
import { screenToFieldAngle, turnDirection } from './renderer/stage';
import type { Ticker } from './renderer/Ticker';
import { FixedStepLoop } from './simulation/FixedStepLoop';
import type { GameEvent, InputState, WeaponSlot, World } from './simulation/types';
import { createWorld, drainEvents, elapsedMs, remainingMs, STEP_MS, stepWorld, stepWrecks } from './simulation/world';

export type PauseReason = 'manual' | 'focus' | 'hidden' | 'orientation' | 'gamepad';

/** Controls that currently have a living ship under them: they turn see-through, but keep working. */
export interface CoveredControls {
  hudLeft: boolean;
  hudRight: boolean;
  stick: boolean;
  guns: boolean;
  weapons: boolean;
}

export interface HudState {
  phase: 'running' | 'paused' | 'ended';
  pauseReason: PauseReason | null;
  score: number;
  hp: number;
  maxHp: number;
  remainingSec: number;
  endReason: EndReason | null;
  weaponsReady: Record<WeaponSlot, boolean>;
  /** Increments on every shot of that weapon: the UI restarts the reload animation with it as a key. */
  fireSerial: Record<WeaponSlot, number>;
  /** Reload time per weapon (static for the match), used by the HUD reload rings. */
  cooldownSec: Record<WeaponSlot, number>;
  covered: CoveredControls;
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
  app: ClayApp;
  config: GameplayConfig;
  seed: number;
  reducedMotion: boolean;
  /** Reads insets and input type for a canvas size (see config/readViewport). */
  readView: (width: number, height: number) => ViewportInfo;
  /** Canvas position of the score counter, or null while it is not on screen. */
  scoreAnchor?: () => { x: number; y: number } | null;
  onEnded: (summary: MatchSummary) => void;
}

const SLOTS: readonly WeaponSlot[] = ['front', 'left', 'right'];
const NOTHING_COVERED: CoveredControls = { hudLeft: false, hudRight: false, stick: false, guns: false, weapons: false };
/** Radius of a ship with its sails, in world units, when testing what it hides behind. */
const SHIP_REACH = 46;

const deviceAngle = () => globalThis.screen?.orientation?.angle ?? 0;

const circleTouches = (r: Rect | null, x: number, y: number, radius: number) =>
  r !== null && Math.hypot(x - Math.min(r.x + r.width, Math.max(r.x, x)), y - Math.min(r.y + r.height, Math.max(r.y, y))) < radius;

/**
 * One match. Owns the simulation, the input listeners, the renderer and the audio loops, and
 * releases all of them in `destroy()`. The UI talks to it only through `store` and a few commands.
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
  private letSleep: (() => void) | null = null;
  private controls: ControlLayout;
  /** Course from the direction stick, as an angle on screen; null while nobody holds it. */
  private touchCourse: { angle: number; thrust: number } | null = null;
  /** The device angle the arena was planned for. */
  private readonly startAngle = deviceAngle();

  constructor(private readonly options: SessionOptions) {
    const { app, config, seed, reducedMotion, readView, scoreAnchor } = options;
    this.world = createWorld(config, seed);
    this.input = new InputController(() => this.togglePause());
    this.controls = layoutControls(readView(app.screen.width, app.screen.height));
    this.renderer = new BattleRenderer(app, {
      reducedMotion,
      arena: { ...config.arena, playerSpawn: config.player.spawn },
      turnDirection: () => turnDirection(this.startAngle, deviceAngle()),
      scoreAnchor,
    });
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
      covered: NOTHING_COVERED,
      announcement: fmt(i18n.t.game.announceStart, { sec: config.sessionTimeSec }),
    });
  }

  attachMouseTarget(el: HTMLElement | null) {
    this.input.attachMouseTarget(el);
  }

  start() {
    const { app } = this.options;
    app.ticker.add(this.onTick);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('gamepaddisconnected', this.onPadLost);
    this.letSleep = keepAwake();
    this.input.enable();
    this.renderer.render(1, 0, 'paused'); // ships are in place before the canvas is shown
    audio.play('game_start', { pitchJitter: 0 });
    this.ocean = audio.loop('ocean_ambience_loop', 0.7);
    this.sailing = audio.loop('ship_sailing_loop', 0);
  }

  /* ------------------------------------------------------------------ loop */

  private readonly onTick = (ticker: Ticker) => {
    if (this.destroyed) return;
    // Start is polled once per frame, outside the simulation step, so a pause never cuts a step in half.
    this.input.pollGamepadPause();
    const { phase } = this.store.getSnapshot();
    if (!this.manualClock) {
      if (phase !== 'paused') this.loop.advance(ticker.deltaMS);
      this.runTimers(ticker.deltaMS);
    }
    if (this.destroyed) return; // a timer may have left the match
    const alpha = phase === 'paused' ? 1 : Math.min(1, Math.max(0, this.loop.alpha));
    this.renderer.render(alpha, ticker.deltaMS, phase === 'paused' ? 'paused' : 'live');
    if (phase === 'running') this.syncCovered();
  };

  private step() {
    if (this.world.phase === 'ended') {
      // The rules have stopped; the last wrecks still go under.
      stepWrecks(this.world);
      return;
    }
    stepWorld(this.world, this.readInput());
    const events = drainEvents(this.world);
    if (events.length) this.handleEvents(events);
    this.syncHud();
  }

  private readInput(): InputState {
    const held = this.input.read();
    if (!this.touchCourse) return held;
    const { angle, thrust } = this.touchCourse;
    // Converted on every step: the stick means "that way on my screen", however the field is drawn.
    return { ...held, steer: { heading: screenToFieldAngle(angle, this.renderer.fieldTurn), thrust } };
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
          if (e.kind === 'player') buzz(35);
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
          audio.play('ship_collision'); // its explosion comes with 'destroyed'
          buzz([60, 30, 60]);
          break;
        case 'scored':
          audio.play('score_point', { volume: 0.7 });
          if (e.score % 5 === 0) this.store.set({ announcement: fmt(i18n.t.game.announceScore, { score: e.score }) });
          break;
        case 'lowHealth':
          audio.play('health_low', { pitchJitter: 0 });
          buzz([40, 60, 40]);
          this.store.set({ announcement: i18n.t.game.announceLowHealth });
          break;
        case 'timeWarning':
          audio.play('time_warning', { pitchJitter: 0 });
          this.store.set({ announcement: fmt(i18n.t.game.announceTimeWarning, { sec: this.world.config.timeWarningSec }) });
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
    this.sailing?.setLevel(this.store.getSnapshot().phase === 'running' ? (p.speed / this.world.config.player.maxSpeed) * 0.8 : 0);
  }

  /** Tells the UI which controls hide a living ship, only when that changes. */
  private syncCovered() {
    const { scale } = this.renderer.placement;
    const { hudLeft, hudRight, stick, guns, weapons } = this.controls;
    const next = { ...NOTHING_COVERED };
    for (const ship of [this.world.player, ...this.world.enemies]) {
      if (!ship.alive) continue;
      const { x, y } = this.renderer.toScreen(ship.x, ship.y);
      const reach = SHIP_REACH * scale;
      next.hudLeft ||= circleTouches(hudLeft, x, y, reach);
      next.hudRight ||= circleTouches(hudRight, x, y, reach);
      next.stick ||= circleTouches(stick, x, y, reach);
      next.guns ||= circleTouches(guns, x, y, reach);
      next.weapons ||= circleTouches(weapons, x, y, reach);
    }
    const { covered } = this.store.getSnapshot();
    if ((Object.keys(next) as Array<keyof CoveredControls>).some((key) => next[key] !== covered[key])) this.store.set({ covered: next });
  }

  private onEnded(reason: EndReason) {
    if (this.endNotified) return;
    this.endNotified = true;
    this.input.disable();
    this.touchCourse = null;
    this.sailing?.setLevel(0);
    audio.play(reason === 'time_up' ? 'game_complete' : 'game_over', { pitchJitter: 0 });
    const { config, seed } = this.options;
    this.store.set({
      phase: 'ended',
      endReason: reason,
      covered: NOTHING_COVERED,
      announcement: fmt(reason === 'time_up' ? i18n.t.game.announceEndTimeUp : i18n.t.game.announceEndSunk, { score: this.world.score }),
    });
    try {
      this.options.onEnded({
        score: this.world.score,
        durationMs: Math.round(elapsedMs(this.world)),
        endReason: reason,
        config: { sessionTimeSec: config.sessionTimeSec, spawnIntervalSec: config.spawn.intervalSec },
        seed,
      });
    } catch (error) {
      // A record that cannot be stored must not stop the match from ending.
      console.error('The result could not be recorded.', error);
    }
  }

  /* ------------------------------------------------------------------ pause */

  private readonly onBlur = () => this.pause('focus');
  private readonly onPadLost = () => {
    if (this.input.padSteers) this.pause('gamepad');
  };
  private readonly onVisibility = () => {
    if (document.visibilityState === 'hidden') this.pause('hidden');
  };

  pause(reason: PauseReason) {
    if (this.store.getSnapshot().phase !== 'running') return;
    // Drop held inputs and any partial step: nothing that happens while paused is ever simulated.
    this.input.disable();
    this.touchCourse = null;
    this.loop.reset();
    audio.play('game_pause', { pitchJitter: 0 });
    this.ocean?.setLevel(0.25);
    this.sailing?.setLevel(0);
    this.options.app.ticker.maxFPS = 12; // only the stop-motion boil moves while paused
    this.store.set({ phase: 'paused', pauseReason: reason, announcement: i18n.t.game.announcePaused });
  }

  /** Resuming always requires an explicit player action (button, Enter or P). */
  resume() {
    if (this.store.getSnapshot().phase !== 'paused') return;
    this.options.app.ticker.maxFPS = 0;
    this.loop.reset();
    this.input.enable();
    this.ocean?.setLevel(0.7);
    audio.play('game_resume', { pitchJitter: 0 });
    this.store.set({ phase: 'running', pauseReason: null, announcement: i18n.t.game.announceResumed });
  }

  togglePause() {
    const { phase } = this.store.getSnapshot();
    if (phase === 'running') this.pause('manual');
    else if (phase === 'paused') this.resume();
  }

  setTouchControl(control: Control, pressed: boolean) {
    this.input.setTouch(control, pressed);
  }

  /**
   * Direction stick: the ship turns towards `angle` and, with `thrust`, sails. The angle is what the
   * finger points at on SCREEN, in radians (0 = right, clockwise, so -PI/2 is up); null lets go.
   */
  setTouchHeading(angle: number | null, thrust: boolean) {
    const active = angle !== null && this.store.getSnapshot().phase === 'running';
    this.touchCourse = active ? { angle, thrust: thrust ? 1 : 0 } : null;
  }

  /** Fingers took over, or left: other plates cover the sea now. Nothing held on another device is dropped. */
  refreshControls() {
    const { width, height } = this.options.app.screen;
    this.controls = layoutControls(this.options.readView(width, height));
  }

  /** Same arena, new place on the canvas. Only a real turn of the field pauses the match. */
  resize(width: number, height: number) {
    this.controls = layoutControls(this.options.readView(width, height));
    const turned = this.renderer.resize(width, height);
    // The controls have just moved from under the thumbs.
    if (turned) this.pause('orientation');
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
    // After the end only the wrecks move; a pause stops the clock altogether.
    const ended = this.world.phase === 'ended';
    if (ended) for (let i = done; i < steps; i++) this.step();
    this.renderer.render(1, (ended ? steps : done) * STEP_MS, 'manual');
    if (this.store.getSnapshot().phase === 'running') this.syncCovered();
    this.options.app.ticker.redraw();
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

  /** How the field is drawn right now (tests check rotation and full-screen cover with it). */
  view() {
    return { ...this.renderer.placement };
  }

  toScreen(x: number, y: number) {
    return this.renderer.toScreen(x, y);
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
    window.removeEventListener('gamepaddisconnected', this.onPadLost);
    this.letSleep?.();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.destroy();
    this.ocean?.stop();
    this.sailing?.stop();
    this.renderer.destroy();
  }
}
