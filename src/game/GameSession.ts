import type { MatchConfig } from '../api/contracts';
import { layoutControls, type ControlLayout, type Rect, type ViewportInfo } from './config/controlLayout';
import type { ChoiceId, CrateKind, GameplayConfig, ObjectiveId, UpgradeId } from './config/gameplay';
import { audio, type LoopHandle } from './audio/AudioEngine';
import { BattleSounds } from './audio/battleSounds';
import { Store } from './bridge/store';
import { buzz, knockOf } from './haptics';
import { keepAwake } from './keepAwake';
import { i18n, fmt } from '../i18n/index.svelte';
import { InputController } from './input/InputController';
import type { Control, CrewButton } from './input/bindings';
import { BattleRenderer } from './renderer/BattleRenderer';
import type { ClayApp } from './renderer/clayHost';
import type { Ticker } from './renderer/Ticker';
import type { Direction } from './renderer/crewView';
import { FixedStepLoop } from './simulation/FixedStepLoop';
import { comboWindow } from './simulation/scoring';
import { summarize, type MatchFacts } from './simulation/summary';
import { damagePlayer } from './simulation/combat';
import { armEnemy } from './simulation/enemies';
import { makeEnemy } from './simulation/ships';
import { openHoles, actorOf, grapple, grappleTarget, maxHpOf, nearestFoe, seatOf, seatState, usable, type PirateKind, type SeatState, type Use } from './simulation/crew';
import type { EndCause, GameEvent, InputState, TimedEffect, WeaponSlot, World } from './simulation/types';
import { createWorld, drainEvents, elapsedMs, remainingMs, STEP_MS, stepAftermath, stepWorld } from './simulation/world';

export type PauseReason = 'manual' | 'focus' | 'hidden' | 'orientation' | 'gamepad';

/** Controls that currently have a living ship under them: they turn see-through, but keep working. */
export interface CoveredControls {
  hudLeft: boolean;
  hudRight: boolean;
  stick: boolean;
  guns: boolean;
  weapons: boolean;
}

/** What has a reload ring: the three batteries and the dash. */
export type ReloadSlot = WeaponSlot | 'dash';

/** A card on the table. Fillers have no level. */
export interface ChoiceCard {
  id: ChoiceId;
  /** The level it would bring, 1 to max; null for the fillers. */
  level: number | null;
  max: number;
}

export type BannerTone = 'alarm' | 'good' | 'plain';
export interface Banner {
  serial: number;
  text: string;
  tone: BannerTone;
}

export interface OrderState {
  id: ObjectiveId;
  target: number;
  progress: number;
  done: boolean;
}

/** The pirate under the player's hands, for prompts and controls. */
export interface CrewHud {
  state: SeatState;
  kind: PirateKind;
  /** What the context button would do right now, or null when nothing is in reach. */
  use: Use['what'] | null;
  /** The camera stands on deck. */
  deck: boolean;
  /** Seconds until the gun in hand can fire again; 0 when ready or when there is none. */
  gunReady: boolean;
  /** Somebody else holds the wheel. */
  mateSteers: boolean;
  /** Open holes in the hull, and how full the hold is, in whole percent. */
  holes: number;
  water: number;
  /** A full bucket in the hands. */
  carry: boolean;
  /** A chest on the back; and how many are in the hold. */
  haul: boolean;
  chests: number;
  /** Health of the pirate in whole percent, whether somebody of the other side is near, and whether the pistol has its ball. */
  hp: number;
  danger: boolean;
  loaded: boolean;
  /** At the wheel: grapnels can be thrown at a ship alongside ('throw'), or she is held by ours and can be let go ('release'). */
  grapple: 'throw' | 'release' | null;
  /** Lines hold us to another ship; and they are theirs. */
  linked: boolean;
  boarded: boolean;
  /** On a rope from a masthead, over the gap. */
  swinging: boolean;
}

export interface HudState {
  /** 'adventure': a voyage with a crew and no clock. */
  mode: 'battle' | 'adventure';
  /** Null in a quick battle. */
  crew: CrewHud | null;
  /** Whole seconds played: a voyage shows these instead of a countdown. */
  elapsedSec: number;
  phase: 'running' | 'paused' | 'ended';
  pauseReason: PauseReason | null;
  score: number;
  hp: number;
  maxHp: number;
  remainingSec: number;
  endReason: EndCause | null;
  weaponsReady: Record<ReloadSlot, boolean>;
  /** Increments on every shot of that weapon: the UI restarts the reload animation with it as a key. */
  fireSerial: Record<ReloadSlot, number>;
  /** Length of the reload that is running, per weapon: cards and crates change it. */
  cooldownSec: Record<ReloadSlot, number>;
  level: number;
  xp: number;
  /** Coins the next level costs. */
  toNext: number;
  /** Sinkings in a row and what they multiply the score by. `sec` is the time to the next one. */
  combo: { count: number; multiplier: number; sec: number };
  /** Whole seconds left of each crate power. */
  effects: Record<TimedEffect, number>;
  orders: readonly OrderState[];
  /** Upgrades taken so far, with their level. */
  upgrades: ReadonlyArray<{ id: UpgradeId; level: number }>;
  /** Cards on the table: the sea stands still until one is taken. A new object for every deal. */
  choice: { reason: 'level' | 'chest'; cards: readonly ChoiceCard[] } | null;
  banner: Banner | null;
  covered: CoveredControls;
  /** Discrete, screen-reader friendly message. Never updated per frame. */
  announcement: string;
}

export interface MatchSummary {
  score: number;
  durationMs: number;
  mode: 'battle' | 'adventure';
  endReason: EndCause;
  /** A voyage that ended with the hold full of water. */
  flooded: boolean;
  config: MatchConfig;
  seed: number;
  facts: MatchFacts;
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

const SLOTS: readonly ReloadSlot[] = ['front', 'left', 'right', 'dash'];
const EFFECTS: readonly TimedEffect[] = ['rapid', 'shield', 'magnet'];
const BANNER_MS = 2200;
/** Level of the sea while everything waits. */
const SEA_WAITING = 0.25;
const NOTHING_COVERED: CoveredControls = { hudLeft: false, hudRight: false, stick: false, guns: false, weapons: false };
/** Radius of a ship with its sails, in world units, when testing what it hides behind. */
const SHIP_REACH = 46;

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
  private readonly sounds: BattleSounds;
  private bannerSerial = 0;
  private harbourHinted = false;
  /** The deal the HUD is showing: world.choice is a new object for each one. */
  private shownChoice: World['choice'] = null;
  private seaLevel = 0.7;
  private ocean: LoopHandle | null = null;
  private sailing: LoopHandle | null = null;
  private letSleep: (() => void) | null = null;
  private controls: ControlLayout;
  /** Course from the direction stick, as an angle on screen; null while nobody holds it. */
  private touchCourse: { angle: number; thrust: number } | null = null;
  /** Card picked on the choice screen, handed to the rules on the next step. */
  private pendingChoice: number | null = null;
  /** Fingers steer: shots get the small aim help. */
  private thumbs: boolean;
  /** Whether the screen stands or lies: when that changes, everything has moved from under the thumbs. */
  private upright: boolean;
  /** One-shot orders from the screen to the pirate, handed to the rules on the next step. */
  private wantSwap = false;
  private wantRetire = false;

  constructor(private readonly options: SessionOptions) {
    const { app, config, seed, reducedMotion, readView, scoreAnchor } = options;
    this.world = createWorld(config, seed);
    this.sounds = new BattleSounds(this.world);
    this.input = new InputController(() => this.togglePause());
    this.input.crewMode = this.world.crew !== null;
    this.input.onUnlock = () => this.pause('manual');
    const view = readView(app.screen.width, app.screen.height);
    this.controls = layoutControls(view);
    this.thumbs = view.touch;
    this.upright = view.height > view.width;
    this.renderer = new BattleRenderer(app, {
      reducedMotion,
      arena: { ...config.arena, playerSpawn: config.player.spawn },
      scoreAnchor,
      taken: () => {
        const { hudLeft, hudRight, stick, guns, weapons } = this.controls;
        return [hudLeft, hudRight, stick, guns, weapons].filter((r) => r !== null);
      },
    });
    this.renderer.setWorld(this.world);
    this.loop = new FixedStepLoop(() => this.step());
    const player = this.world.player;
    this.store = new Store<HudState>({
      mode: config.mode,
      crew: this.crewHud(),
      elapsedSec: 0,
      phase: 'running',
      pauseReason: null,
      score: 0,
      hp: player.hp,
      maxHp: player.maxHp,
      remainingSec: this.remainingSec(),
      endReason: null,
      weaponsReady: { front: true, left: true, right: true, dash: true },
      fireSerial: { front: 0, left: 0, right: 0, dash: 0 },
      cooldownSec: { front: config.player.front.cooldown, left: config.player.broadside.cooldown, right: config.player.broadside.cooldown, dash: config.player.dash.cooldown },
      level: this.world.progress.level,
      xp: 0,
      toNext: this.world.progress.toNext,
      combo: { count: 0, multiplier: 1, sec: comboWindow(config) },
      effects: { rapid: 0, shield: 0, magnet: 0 },
      orders: this.world.objectives.map((o) => ({ ...o })),
      upgrades: [],
      choice: null,
      banner: null,
      covered: NOTHING_COVERED,
      announcement: config.mode === 'adventure' ? i18n.t.voyage.announce : fmt(i18n.t.game.announceStart, { sec: config.sessionTimeSec }),
    });
  }

  /** A voyage has no clock: 0 stands for "no countdown". */
  private remainingSec() {
    const ms = remainingMs(this.world);
    return Number.isFinite(ms) ? Math.ceil(ms / 1000) : 0;
  }

  private crewHud(): CrewHud | null {
    const { crew } = this.world;
    const me = crew ? seatOf(crew) : null;
    if (!crew || !me) return null;
    const state = seatState(crew);
    const deck = crew.decks[0]!;
    const gun = state === 'gun' ? deck.guns.find((g) => g.actor === me.id) : null;
    return {
      state,
      kind: me.kind,
      use: this.world.phase === 'ended' ? null : (usable(this.world, crew, me)?.what ?? null),
      deck: this.renderer?.crew.low > 0.5,
      gunReady: !gun || gun.cooldown <= 0,
      mateSteers: deck.helm !== 0 && deck.helm !== me.id && actorOf(crew, deck.helm) !== null,
      holes: openHoles(deck),
      water: Math.round(deck.water * 100),
      carry: me.carry,
      haul: me.haul !== 0,
      chests: crew.stowed,
      hp: Math.max(0, Math.round((me.hp / maxHpOf(this.world, me)) * 20) * 5),
      danger: me.mode !== 'away' && nearestFoe(this.world, crew, me, 60) !== null,
      loaded: me.loaded,
      grapple: state !== 'helm' ? null : crew.links.some((l) => l.by === 'us') ? 'release' : grappleTarget(this.world, crew) ? 'throw' : null,
      linked: crew.links.length > 0,
      boarded: crew.links.some((l) => l.by === 'them'),
      swinging: me.cross?.kind === 'swing',
    };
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
    if (this.world.crew && phase === 'running') {
      // The camera answers the hand on every frame, not only on every step.
      const look = this.input.takeLook(Math.min(0.1, ticker.deltaMS / 1000));
      if (look.yaw || look.pitch) this.renderer.crew.look(look.yaw, look.pitch);
    }
    if (!this.manualClock) {
      if (phase !== 'paused') this.loop.advance(ticker.deltaMS);
      this.runTimers(ticker.deltaMS);
    }
    if (this.destroyed) return; // a timer may have left the match
    const alpha = phase === 'paused' || this.world.phase === 'choosing' ? 1 : Math.min(1, Math.max(0, this.loop.alpha));
    this.renderer.render(alpha, ticker.deltaMS, phase === 'paused' || this.world.phase === 'choosing' ? 'paused' : 'live');
    if (phase === 'running') this.syncCovered();
  };

  private step() {
    if (this.world.phase === 'ended') {
      // The rules have stopped; the last wrecks still go under, and the crew with them.
      stepAftermath(this.world);
      const after = drainEvents(this.world);
      if (after.length) this.renderer.handleEvents(after);
      return;
    }
    stepWorld(this.world, this.readInput());
    const events = drainEvents(this.world);
    if (events.length) this.handleEvents(events);
    this.syncHud();
  }

  private readInput(): InputState {
    // The rules turn a deaf ear while the cards fall; the screen has its own guard, so an answer is kept until they listen.
    const listening = this.world.phase === 'choosing' && (this.world.choice?.lock ?? 0) <= 0;
    const choose = listening ? this.pendingChoice : null;
    if (listening) this.pendingChoice = null;
    const ship = { ...this.input.read(), choose, assist: this.thumbs };
    const { crew } = this.world;
    const held: InputState = crew ? { ...ship, ...this.readCrew(ship) } : ship;
    if (!this.touchCourse) return held;
    const { angle, thrust } = this.touchCourse;
    if (crew && this.renderer.crew.low > 0.5) {
      // From the deck there is no chart under the thumb: left and right turn the wheel, forward fills the sails, back spills them.
      const [side, ahead] = [Math.cos(angle), -Math.sin(angle)];
      return { ...held, steer: { heading: this.world.player.heading + side * 0.125, thrust: thrust ? Math.min(1, Math.max(0, ahead * 1.2 + 0.3)) : 0 } };
    }
    return { ...held, steer: { heading: angle, thrust } };
  }

  /** What the player's pirate is told: the hands say left and right of the screen, the rules want the sea chart. */
  private readCrew(ship: InputState): Pick<InputState, 'pirate' | 'swap' | 'retire' | 'grapple'> {
    const hands = this.input.readCrew();
    const view = this.renderer.crew;
    if (hands.camera) view.deckAtHelm = !view.deckAtHelm;
    const [c, s] = [Math.cos(view.yaw), Math.sin(view.yaw)];
    const atGun = this.store.getSnapshot().crew?.state === 'gun';
    const swap = hands.swap || this.wantSwap;
    const retire = this.wantRetire;
    const wantGrapple = hands.grapple || this.wantGrapple;
    this.wantGrapple = false;
    this.wantSwap = this.wantRetire = false;
    return {
      pirate: {
        moveX: c * hands.y - s * hands.x,
        moveY: s * hands.y + c * hands.x,
        run: hands.run,
        jump: hands.jump,
        use: hands.use,
        // At a gun everything that fires the bow gun of the ship fires this one.
        act: hands.act || (atGun && ship.fireFront),
        aim: view.yaw,
        guard: hands.guard,
        shoot: hands.shoot,
        dodge: hands.dodge,
      },
      swap,
      retire,
      // (Only from the wheel: on foot the same buttons walk.)
      grapple: wantGrapple && this.store.getSnapshot().crew?.state === 'helm',
    };
  }

  /** The captain at the wheel throws the grapnels, or lets the other ship go. */
  grapple() {
    if (this.world.crew && this.store.getSnapshot().phase === 'running') this.wantGrapple = true;
  }
  private wantGrapple = false;

  /** The player takes over the next pirate of the crew. */
  swapPirate() {
    if (this.world.crew && this.store.getSnapshot().phase === 'running') this.wantSwap = true;
  }

  /** The captain calls it a day: the voyage ends with what it has earned. */
  retire() {
    if (!this.world.crew || this.world.phase === 'ended') return;
    this.wantRetire = true;
    this.resume();
  }

  /** Looks through the eyes of the crew, or from above, while at the wheel. */
  toggleCamera() {
    this.renderer.crew.deckAtHelm = !this.renderer.crew.deckAtHelm;
  }

  /** Takes one of the cards on the table (index into world.choice.options). Ignored when none is. */
  chooseUpgrade(index: number) {
    if (this.world.phase === 'choosing') this.pendingChoice = index;
  }

  private handleEvents(events: GameEvent[]) {
    this.renderer.handleEvents(events);
    this.eventLog.push(...events);
    if (this.eventLog.length > 500) this.eventLog.splice(0, this.eventLog.length - 500);
    for (const { name, ...how } of this.sounds.cues(events)) audio.play(name, how);
    const { game } = i18n.t;
    for (const e of events) {
      const knock = knockOf(e, this.world.player);
      if (knock !== null) buzz(knock);
      switch (e.type) {
        case 'fired':
          if (e.kind === 'player' && e.weapon !== 'enemy' && e.weapon !== 'swivel') this.startReload(e.weapon, this.world.player.cooldowns[e.weapon]);
          break;
        case 'helm':
          if (e.ship === this.world.player.id && e.actor !== 0 && !e.mine && this.world.phase === 'running') this.hang(i18n.t.voyage.mateAtWheel, 'plain');
          break;
        case 'pirate':
          if (e.what === 'hole') this.hang(i18n.t.voyage.holed, 'alarm');
          else if (e.what === 'patched' && openHoles(this.world.crew!.decks[0]!) === 0) this.hang(i18n.t.voyage.patched, 'good');
          else if (e.mine && e.what === 'overboard') this.hang(i18n.t.voyage.overboard, 'alarm');
          else if (e.mine && e.what === 'fished') this.hang(i18n.t.voyage.fished, 'plain');
          else if (e.what === 'anchor') this.hang(i18n.t.voyage.anchored, 'plain');
          else if (e.what === 'weigh') this.hang(i18n.t.voyage.weighed, 'plain');
          else if (e.what === 'found') this.hang(i18n.t.voyage.found, 'good');
          else if (e.what === 'stowed') this.hang(i18n.t.voyage.stowedChest, 'good');
          else if (e.what === 'boarders') this.hang(i18n.t.voyage.boarders, 'alarm');
          else if (e.what === 'grapple') this.hang(i18n.t.voyage.grappled, 'plain');
          else if (e.what === 'adrift') this.hang(i18n.t.voyage.castOff, 'plain');
          else if (e.what === 'plunder') this.hang(i18n.t.voyage.plundered, 'good');
          else if (e.what === 'scuttle') this.hang(i18n.t.voyage.scuttled, 'good');
          else if (e.mine && e.what === 'flop') this.hang(i18n.t.voyage.flopped, 'plain');
          else if (e.mine && e.what === 'down') this.hang(i18n.t.voyage.knockedOut, 'alarm');
          else if (e.what === 'parry' && e.mine) this.hang(i18n.t.voyage.parried, 'good');
          break;
        case 'dashed':
          this.startReload('dash', this.world.ability.cooldown);
          break;
        case 'scored': {
          // The counter may gain a few points many times a second: only round numbers are read out.
          const before = this.store.getSnapshot().score;
          if (Math.floor(e.score / 100) > Math.floor(before / 100)) this.store.set({ announcement: fmt(game.announceScore, { score: e.score }) });
          break;
        }
        case 'lowHealth':
          this.store.set({ announcement: game.announceLowHealth });
          break;
        case 'timeWarning':
          this.store.set({ announcement: fmt(game.announceTimeWarning, { sec: this.world.config.timeWarningSec }) });
          break;
        case 'warning':
          this.hang(e.what === 'boss' ? game.warnBoss : game.warnElite, 'alarm');
          break;
        case 'eruptionWarning': {
          const { player, config } = this.world;
          if (Math.hypot(e.x - player.x, e.y - player.y) < config.volcano.range) this.hang(game.warnVolcano, 'alarm');
          break;
        }
        case 'bossDefeated':
          this.hang(game.bossDown, 'good');
          break;
        case 'fortDestroyed':
          this.hang(game.fortDown, 'good');
          break;
        case 'plundered':
          if (e.loot === 'chest') this.hang(game.hiddenChest, 'good');
          break;
        case 'repairing':
          if (e.on) this.hang(game.portOn, 'good');
          else if (e.why === 'empty') this.hang(game.portEmpty, 'plain');
          break;
        case 'objectiveDone':
          this.hang(fmt(game.orderDone, { n: e.bonus }), 'good');
          break;
        case 'pickupTaken':
          if (e.kind !== 'coin' && e.kind !== 'chest') this.hang(game.crates[e.kind satisfies CrateKind], 'plain');
          break;
        case 'ended':
          this.onEnded(e.reason);
          break;
        default:
          break;
      }
    }
  }

  private startReload(slot: ReloadSlot, sec: number) {
    const { fireSerial, cooldownSec } = this.store.getSnapshot();
    this.store.set({ fireSerial: { ...fireSerial, [slot]: fireSerial[slot] + 1 }, cooldownSec: { ...cooldownSec, [slot]: sec } });
  }

  /** Hangs a strip of clay at the top of the sea for a moment. The newest one takes the place of the last. */
  private hang(text: string, tone: BannerTone) {
    const serial = (this.bannerSerial += 1);
    this.store.set({ banner: { serial, text, tone }, announcement: text });
    this.after(BANNER_MS, () => {
      if (this.store.getSnapshot().banner?.serial === serial) this.store.set({ banner: null });
    });
  }

  private syncHud() {
    const { player: p, ability, progress, combo, effects, objectives, upgrades, config } = this.world;
    const hud = this.store.getSnapshot();
    const ready = { front: p.cooldowns.front <= 0, left: p.cooldowns.left <= 0, right: p.cooldowns.right <= 0, dash: ability.cooldown <= 0 };
    const left = { rapid: Math.ceil(effects.rapid), shield: effects.shieldHp > 0 ? Math.ceil(effects.shield) : 0, magnet: Math.ceil(effects.magnet) };
    const taken = Object.values(upgrades).reduce((sum, level) => sum + level, 0);
    this.store.set({
      score: this.world.score,
      hp: p.hp,
      maxHp: p.maxHp,
      remainingSec: this.remainingSec(),
      elapsedSec: Math.floor(elapsedMs(this.world) / 1000),
      level: progress.level,
      xp: progress.xp,
      toNext: progress.toNext,
      // Objects only when something in them changed: the store tells the screen about every new one.
      ...(SLOTS.some((s) => hud.weaponsReady[s] !== ready[s]) ? { weaponsReady: ready } : {}),
      ...(combo.count !== hud.combo.count || combo.multiplier !== hud.combo.multiplier
        ? { combo: { count: combo.count, multiplier: combo.multiplier, sec: comboWindow(config) } }
        : {}),
      ...(EFFECTS.some((e) => hud.effects[e] !== left[e]) ? { effects: left } : {}),
      ...(objectives.some((o, i) => o.progress !== hud.orders[i]?.progress || o.done !== hud.orders[i]?.done) ? { orders: objectives.map((o) => ({ ...o })) } : {}),
      ...(taken !== hud.upgrades.reduce((sum, u) => sum + u.level, 0)
        ? { upgrades: (Object.keys(upgrades) as UpgradeId[]).filter((id) => upgrades[id] > 0).map((id) => ({ id, level: upgrades[id] })) }
        : {}),
    });
    this.syncChoice();
    this.syncLoops();
    this.hintHarbour();
    this.syncCrew();
  }

  /** The pirate's plate changes only when something on it does. */
  private syncCrew() {
    const next = this.crewHud();
    const now = this.store.getSnapshot().crew;
    if (!next || !now) return;
    if (next.kind !== now.kind) this.hang(fmt(i18n.t.voyage.you, { kind: i18n.t.voyage.kinds[next.kind] }), 'plain');
    if ((Object.keys(next) as Array<keyof CrewHud>).some((key) => next[key] !== now[key])) this.store.set({ crew: next });
    // Steps on the planks, for the ears.
    const { footfalls } = this.renderer.crew;
    for (const step of footfalls.splice(0)) {
      if (!step.mine && Math.hypot(step.x - this.world.player.x, step.y - this.world.player.y) > 200) continue;
      audio.play(step.wet ? 'step_wet' : step.wood ? 'step_wood' : 'step_sand', { volume: (step.mine ? 0.3 : 0.14) * (step.run ? 1.25 : 1), pitch: step.run ? 1.15 : 1, pitchJitter: 0.12 });
    }
  }

  /** A damaged ship that rushes through a harbour is told, once per visit, that repairs need a slow ship. */
  private hintHarbour() {
    const { player, sites, config, phase } = this.world;
    if (phase !== 'running') return;
    const inside = sites.some(({ kind, stock, island, ...site }) => {
      if (kind !== 'port' || stock <= 0) return false;
      const { x, y } = config.arena.islands[island]?.harbour ?? site;
      return Math.hypot(x - player.x, y - player.y) < config.port.radius;
    });
    const rushing = player.hp < player.maxHp && player.speed > config.player.maxSpeed * config.port.maxSpeedRatio;
    if (inside && rushing && !this.harbourHinted) this.hang(i18n.t.game.portHint, 'plain');
    this.harbourHinted = inside && (rushing || this.harbourHinted);
  }

  /** Lays the cards on the screen, or takes them off, when the rules do. */
  private syncChoice() {
    const { choice, upgrades, config } = this.world;
    if (choice === this.shownChoice) return;
    this.shownChoice = choice;
    if (!choice) {
      // The button that took the card is still down: it must not fire the bow cannon too.
      this.input.ignoreHeldPad();
      this.store.set({ choice: null });
      return;
    }
    this.pendingChoice = null;
    const { chestCard, chooseCard, cards } = i18n.t.game;
    const dealt = choice.options.map<ChoiceCard>((id) => ({
      id,
      level: id === 'patchUp' || id === 'bounty' ? null : upgrades[id] + 1,
      max: config.upgrades.maxLevel,
    }));
    this.store.set({
      choice: { reason: choice.reason, cards: dealt },
      announcement: `${choice.reason === 'chest' ? chestCard : chooseCard}: ${dealt.map((c) => cards[c.id].name).join(', ')}`,
    });
  }

  /** The two loops under everything: the water along the hull and the open sea. */
  private syncLoops() {
    const { phase } = this.store.getSnapshot();
    const waiting = phase === 'paused' || this.world.phase === 'choosing';
    const { player, ability, config } = this.world;
    const sail = ability.left > 0 ? 1 : Math.min(1, player.speed / config.player.maxSpeed) * 0.8;
    this.sailing?.setLevel(phase === 'running' && !waiting ? sail : 0);
    const sea = waiting ? SEA_WAITING : this.sounds.sea;
    if (sea !== this.seaLevel) {
      this.seaLevel = sea;
      this.ocean?.setLevel(sea);
    }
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

  private onEnded(reason: EndCause) {
    if (this.endNotified) return;
    this.endNotified = true;
    this.input.disable();
    this.touchCourse = null;
    this.sailing?.setLevel(0);
    audio.play(reason === 'destroyed' ? 'game_over' : 'game_complete', { pitchJitter: 0 });
    const { config, seed } = this.options;
    this.store.set({
      phase: 'ended',
      endReason: reason,
      covered: NOTHING_COVERED,
      announcement: fmt(reason === 'time_up' ? i18n.t.game.announceEndTimeUp : reason === 'retired' ? i18n.t.voyage.announceEndRetired : i18n.t.game.announceEndSunk, { score: this.world.score }),
    });
    try {
      this.options.onEnded({
        score: this.world.score,
        durationMs: Math.round(elapsedMs(this.world)),
        mode: config.mode,
        endReason: reason,
        flooded: reason === 'destroyed' && (this.world.crew?.decks[0]?.water ?? 0) >= 1,
        config: { sessionTimeSec: config.sessionTimeSec, spawnIntervalSec: config.spawn.intervalSec },
        seed,
        facts: summarize(this.world),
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
    this.options.app.ticker.maxFPS = 12; // only the stop-motion boil moves while paused
    this.store.set({ phase: 'paused', pauseReason: reason, announcement: i18n.t.game.announcePaused });
    this.syncLoops();
  }

  /** Resuming always requires an explicit player action (button, Enter or P). */
  resume() {
    if (this.store.getSnapshot().phase !== 'paused') return;
    this.options.app.ticker.maxFPS = 0;
    this.loop.reset();
    this.input.enable();
    audio.play('game_resume', { pitchJitter: 0 });
    this.store.set({ phase: 'running', pauseReason: null, announcement: i18n.t.game.announceResumed });
    this.syncLoops();
  }

  togglePause() {
    const { phase } = this.store.getSnapshot();
    if (phase === 'running') this.pause('manual');
    else if (phase === 'paused') this.resume();
  }

  setTouchControl(control: Control, pressed: boolean) {
    this.input.setTouch(control, pressed);
  }

  /** The same for the buttons that belong to the pirate. */
  setCrewControl(button: CrewButton, pressed: boolean) {
    this.input.setCrewTouch(button, pressed);
  }

  /** Stick of a pirate on foot: to the right of the screen and into it, each from -1 to 1. */
  setTouchMove(x: number, y: number) {
    this.input.setTouchMove(x, y);
  }

  /** Stick of a pirate at a gun: how fast the aim turns, each from -1 to 1. */
  setTouchLook(x: number, y: number) {
    this.input.setTouchLook(x, y);
  }

  /** A finger dragged over the sea: the camera turns by this many pixels. */
  dragCamera(dx: number, dy: number) {
    this.input.addLook(dx * 0.007, dy * 0.005);
  }

  /** For the photographer of the tests: turns the camera on deck by hand, and steps back or closer. */
  /** Test hook: no more enemies come, and the ship lies off the beach of the first buried chest, starboard side to the sand. */
  layOff(off = 46, guards = false) {
    const w = this.world;
    if (!guards && w.crew) w.crew.actors = w.crew.actors.filter((a) => a.team === 0);
    const chest = w.crew?.loot.find((c) => c.state === 'buried');
    w.nextSpawnTick = Infinity;
    w.director.bossTick = Infinity;
    if (!chest) return;
    const { beach } = chest;
    const p = w.player;
    p.x = p.prevX = beach.x - Math.cos(beach.inland) * off;
    p.y = p.prevY = beach.y - Math.sin(beach.inland) * off;
    p.heading = p.prevHeading = beach.inland - Math.PI / 2;
    p.speed = 0;
  }

  /**
   * Test hook: nothing else arrives, no guards, and a ship of this kind lies off the starboard side, guns
   * silent until she is grappled. With `boards` she throws her own lines at once. Returns her id.
   */
  meet(kind: 'shooter' | 'chaser' = 'shooter', boards = false, off = 105): number {
    const w = this.world;
    if (!w.crew) return 0;
    w.crew.actors = w.crew.actors.filter((a) => a.team === 0 || w.enemies.some((e) => e.id === a.team));
    w.nextSpawnTick = Infinity;
    w.director.bossTick = Infinity;
    const p = w.player;
    p.speed = 0;
    const ship = makeEnemy(w, kind, p.x - Math.sin(p.heading) * off, p.y + Math.cos(p.heading) * off, p.heading + 0.3, false);
    armEnemy(w, ship);
    ship.cooldowns.front = ship.cooldowns.left = 1e9;
    ship.held = true;
    w.enemies.push(ship);
    if (boards) grapple(w, w.crew, ship, 'them', null);
    else {
      ship.held = false;
      ship.cooldowns.front = ship.cooldowns.left = 30;
    }
    return ship.id;
  }

  /** Test hook: the hull takes a hit out of nowhere. */
  strike(amount: number) {
    damagePlayer(this.world, amount, this.world.player.x, this.world.player.y, 'enemy');
  }

  frameCrew(dYaw: number, dPitch: number, zoom: number) {
    this.renderer.crew.look(dYaw, dPitch);
    this.renderer.crew.zoom = zoom;
  }

  /** Pictures only: a ship lies still this far ahead of the player and to starboard, turned by `turn`. */
  pose(kind: 'shooter' | 'galleon', ahead: number, aside: number, turn: number) {
    const w = this.world;
    const { x, y, heading } = w.player;
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const ship = makeEnemy(w, kind, x + c * ahead - s * aside, y + s * ahead + c * aside, heading + turn, false);
    ship.held = true;
    w.nextSpawnTick = w.director.bossTick = Infinity;
    w.enemies = [ship];
  }

  /** Pictures only: plays a scene for the lens, or gives the pirate back to the rules. */
  direct(direction: Direction | null) {
    this.renderer.crew.directed = direction;
    this.renderer.crew.deckAtHelm = direction !== null;
  }

  /** Where the camera on deck looks (radians on the sea chart) and how steeply: tests check that it answers. */
  camera() {
    const { yaw, pitch, low } = this.renderer.crew;
    return { yaw, pitch, low };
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
    const view = this.options.readView(width, height);
    this.controls = layoutControls(view);
    this.thumbs = view.touch;
  }

  /** Same sea, other window on it. Only turning the device pauses the match. */
  resize(width: number, height: number) {
    this.controls = layoutControls(this.options.readView(width, height));
    this.renderer.resize(width, height);
    const upright = height > width;
    const turned = upright !== this.upright;
    this.upright = upright;
    if (turned && this.thumbs) this.pause('orientation');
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

  /**
   * Test hook: plays frames of the given lengths (ms) exactly as the ticker would, and says for each
   * what the lens saw. Motion that is smooth has no jumps in it, whatever the frames are.
   */
  film(deltas: readonly number[]) {
    const out: Array<ReturnType<BattleRenderer['probe']> & { ms: number }> = [];
    for (const ms of deltas) {
      if (this.store.getSnapshot().phase === 'running') this.loop.advance(ms);
      this.runTimers(ms);
      const alpha = Math.min(1, Math.max(0, this.loop.alpha));
      this.renderer.render(alpha, ms, this.world.phase === 'choosing' ? 'paused' : 'live');
      out.push({ ms, ...this.renderer.probe() });
    }
    this.options.app.ticker.redraw();
    return out;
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

  /** What the canvas shows of the sea right now (tests check the camera and full-screen cover with it). */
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
