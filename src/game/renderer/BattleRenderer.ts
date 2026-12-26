import type { ArenaPlan } from '../config/arena';
import type { IslandConfig } from '../config/gameplay';
import { wrapAngle } from '../simulation/math';
import type { GameEvent, Projectile, Ship, ShipKind, World } from '../simulation/types';
import { SHOOTER_WINDUP_SEC } from '../simulation/world';
import type { ClayKit } from './clay/ClayKit';
import { FILM_FPS } from './clay/film';
import { uAlive, uTake } from './clay/material';
import { palmSpots, RING_RADIUS, type SmallName } from './clay/models';
import type { ClayApp } from './clayHost';
import { BitSystem, type FieldPlace } from './effects';
import { Camera, drawSign, FloatingText, SIGN_HEIGHT } from './juice';
import { CLAY, damageStage } from './palette';
import { fieldRotation, labelScaleFor, placeArena, PRESENT_FPS, toField, toStage, turnVector, type StagePlacement, type Turn } from './stage';

/** What the animator remembers about a ship between two poses. */
interface ShipView {
  /** Field position and heading as last placed on the table. */
  x: number;
  y: number;
  heading: number;
  /** Lean into the turn, one pose behind the helm. */
  heel: number;
  /** Seconds left of the squeeze after a hit. */
  hit: number;
  /** Hull recoil offset after firing (springs back to 0). */
  recoilX: number;
  recoilY: number;
}

interface PendingMuzzle {
  delay: number;
  x: number;
  y: number;
  angle: number;
  size: number;
}

/** Distance at which a Chaser shows its ram warning. */
const RAM_WARNING_DISTANCE = 190;

export interface RendererStats {
  ships: number;
  projectiles: number;
  particles: number;
}

export interface RendererOptions {
  reducedMotion: boolean;
  arena: ArenaPlan;
  /** Which way to turn the field when the device turned during a match. Without it the field never turns. */
  turnDirection?: () => 1 | -1;
  /** Canvas position (CSS px) of the score counter, asked for at every point: the "+1" flies there. */
  scoreAnchor?: () => { x: number; y: number } | null;
  /** Rope where the arena ends well inside the screen. Off behind the menu, where no ship has to stop. */
  showLimit?: boolean;
}

/** How the frame is drawn: `paused` only lets the clay breathe, `manual` is the test clock. */
export type RenderMode = 'live' | 'paused' | 'manual';

/** Distance from the middle of a ship to its foremost gun, its stern and the guns on its sides (clay/models.ts). */
const HULL = { bow: 76, stern: 54, side: 36 } as const;
/** Half the length and width of a drawn ship, and the gap up to its health bar. */
const REACH = { along: 76, across: 36, gap: 16 } as const;
/** Heights over the water. */
const GUN_HEIGHT = 22;
const BAR = { player: { backing: 'barPlayer', fill: 'fillPlayer', width: 60 }, enemy: { backing: 'barEnemy', fill: 'fillEnemy', width: 44 } } as const;
const BAR_STEPS = 16;
/** Seconds a wreck takes to go under (the simulation removes enemy wrecks after the same time). */
const SINK_SECONDS = 1.6;
/** The arena limit is marked wherever it lies further than this (CSS px) from the edge of the screen. */
const LIMIT_GAP = 24;
const ROPE_LINK = 24;
/** Below the sea: pieces wait here once, so their first real use does not stall on an upload. */
const CELLAR = -400;

const HULL_CRUMBS: Record<ShipKind, number> = { player: 0x9c5a30, chaser: 0x5a4654, shooter: 0x7d4327 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Small deterministic hash → [-0.5, 0.5): stop-motion "hand placement" jitter that tests can reproduce. */
const jitter = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/** Blend of two colours, `t` from 0 to 1. */
const blend = (a: number, b: number, t: number) =>
  [16, 8, 0].reduce((out, s) => out | (Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s), 0);

/**
 * The animator. Reads the World each frame and never writes to it; puts clay pieces on the table of
 * the Studio. Poses, effects and the sea change 12 times a second and enemies and shots move at the
 * 24 pictures of a film, while the ship under the player's hands follows every display frame.
 *
 * Three spaces: field (simulation units), stage (origin at the arena centre, axes along the screen,
 * same units; the scene is stage space with height added) and canvas (CSS px). Only the field turns
 * by 90 degrees when the device does; lamp, sea and signs stay where they are.
 */
export class BattleRenderer {
  private readonly kit: ClayKit;
  private readonly studio;
  /** Foam lies on the water; smoke, splinters and blasts fly over the ships. */
  private readonly foam = new BitSystem(260);
  private readonly bits = new BitSystem();
  private readonly shipViews = new Map<number, ShipView>();
  private readonly shotPlaces = new Map<number, { x: number; y: number }>();
  private gameWorld: World | null = null;
  private beatClock = 0;
  private beat = 0;
  private filmClock = 0;
  private picture = 0;
  /** True on the display frames that show a new picture of the film. */
  private advanced = true;
  private readonly camera: Camera;
  private readonly floaters: FloatingText;
  private readonly pendingMuzzles: PendingMuzzle[] = [];
  private arena: ArenaPlan;
  private place: StagePlacement = { scale: 1, turn: 0, cx: 0, cy: 0 };
  /** Visible part of stage space. */
  private view = { left: 0, top: 0, right: 0, bottom: 0 };
  /** Bars and digits stay readable on small screens. */
  private labelScale = 1;
  private uploaded = 0;

  constructor(
    private readonly app: ClayApp,
    private readonly options: RendererOptions,
  ) {
    this.studio = app.studio;
    this.kit = app.studio.kit;
    this.arena = options.arena;
    this.camera = new Camera(!options.reducedMotion);
    this.floaters = new FloatingText(options.reducedMotion);
    uAlive.value = options.reducedMotion ? 0 : 1;
    uTake.value = 0;
    this.kit.onPiece.add(this.onPiece);
    this.setArena(this.arena);
  }

  private get turn() {
    return this.place.turn;
  }

  /** Another arena on the same canvas (the menu plans a new one when the window changes shape). */
  setArena(arena: ArenaPlan) {
    this.arena = arena;
    this.place = { ...this.place, turn: 0 };
    this.resize(this.app.screen.width, this.app.screen.height);
  }

  /** With the test clock nothing else would show pieces that arrive late. */
  private readonly onPiece = () => {
    if (this.app.ticker.started) return;
    this.draw(1);
    this.app.ticker.redraw();
  };

  /** Re-places the scene in a canvas of this size. True when the field turned. */
  resize(width: number, height: number): boolean {
    const before = this.turn;
    const { turnDirection } = this.options;
    const screen = { width, height };
    this.place = turnDirection
      ? placeArena(screen, this.arena, this.turn, turnDirection())
      : { ...placeArena(screen, this.arena), turn: 0, scale: Math.min(width / this.arena.width, height / this.arena.height) };
    const { scale, cx, cy } = this.place;
    this.labelScale = labelScaleFor(scale);
    this.view = { left: -cx / scale, top: -cy / scale, right: (width - cx) / scale, bottom: (height - cy) / scale };
    this.camera.fieldRotation = fieldRotation(this.turn);
    this.studio.frame(this.view);
    this.draw(1);
    return this.turn !== before;
  }

  /* --------------------------------------------------------------- world binding */

  setWorld(world: World | null) {
    this.gameWorld = world;
    this.shipViews.clear();
    this.shotPlaces.clear();
    this.foam.clear();
    this.bits.clear();
    this.floaters.clear();
    this.pendingMuzzles.length = 0;
    this.camera.reset();
  }

  /* --------------------------------------------------------------- events → feedback */

  handleEvents(events: readonly GameEvent[]) {
    for (const e of events) {
      switch (e.type) {
        case 'fired': {
          const isPlayer = e.kind === 'player';
          const broadside = e.weapon === 'left' || e.weapon === 'right';
          this.recoil(e.shipId, e.angle, broadside ? 5 : 3);
          if (broadside) {
            // The simulation fires the three shots together; the view ripples them like a real salvo.
            const cfg = this.gameWorld?.config.player.broadside;
            const count = cfg?.count ?? 3;
            const spacing = cfg?.spacing ?? 16;
            const heading = e.angle + (e.weapon === 'left' ? Math.PI / 2 : -Math.PI / 2);
            const half = (count - 1) / 2;
            const out = HULL.side - this.muzzleDistance(e.weapon);
            for (let i = 0; i < count; i++) {
              const k = (half - i) * spacing;
              this.queueMuzzle(i * 0.05, e.x + Math.cos(heading) * k + Math.cos(e.angle) * out, e.y + Math.sin(heading) * k + Math.sin(e.angle) * out, e.angle, 0.85);
            }
          } else {
            const out = HULL.bow - this.muzzleDistance(e.weapon);
            this.muzzle(e.x + Math.cos(e.angle) * out, e.y + Math.sin(e.angle) * out, e.angle, isPlayer ? 1 : 0.8);
          }
          if (isPlayer) {
            this.camera.kick(e.angle, broadside ? 7 : 3.5);
            if (broadside) this.camera.shake(0.2, 3, e.angle);
          }
          break;
        }
        case 'shipHit': {
          const view = this.shipViews.get(e.shipId);
          if (view) view.hit = 0.17;
          this.crumbs(e.x, e.y, 6, HULL_CRUMBS[e.kind], 24);
          this.bits.emit({ piece: 'blast0', x: e.x, y: e.y, h: 26, life: 0.17, scaleFrom: 0.62, scaleTo: 0.5, rotation: jitter(e.x, 3) * 6, glow: 0.6, shrink: false });
          this.debris(e.x, e.y, 2);
          const onPlayer = e.kind === 'player';
          this.float(onPlayer ? `-${e.damage}` : `${e.damage}`, e.shipId, e.x, e.y, onPlayer ? 0xff6a55 : 0xfff6e2, onPlayer ? 1.05 : 0.85);
          if (onPlayer) this.camera.shake(0.28, 6, this.angleFromPlayer(e.x, e.y));
          break;
        }
        case 'splash':
          this.ripple(e.x, e.y, 0.6, 0.3, 1.1);
          // A crown of drops, thrown up and falling back.
          for (let i = 0; i < 7; i++) {
            const a = i * 0.9 + jitter(e.x, i);
            this.bits.emit({ piece: 'ball', x: e.x + Math.cos(a) * 5, y: e.y + Math.sin(a) * 5, h: 4, vx: Math.cos(a) * 52, vy: Math.sin(a) * 52, vh: 95 + jitter(e.y, i) * 40, fall: 380, life: 0.5, scaleFrom: 4.4, scaleTo: 2.4, tint: CLAY.foam });
          }
          break;
        case 'islandImpact':
          this.crumbs(e.x, e.y, 7, CLAY.sand, 14);
          this.puff(e.x, e.y, CLAY.sand, 0, 0, 0.42, 5, 11);
          break;
        case 'destroyed': {
          const view = this.shipViews.get(e.shipId);
          if (view) view.hit = 0.2;
          // A chaser that rams blows itself up: 'chaserRammed' already shows that blast.
          if (e.kind !== 'chaser' || e.byPlayer) this.explode(e.x, e.y, e.kind === 'player' ? 1.35 : 1);
          if (e.kind === 'player') {
            this.camera.hitStop(0.12, 0.2);
            this.camera.shake(0.6, 10);
          } else if (e.byPlayer) {
            this.camera.hitStop(0.07, 0.1);
            this.camera.shake(0.35, 6);
            this.float('+1', e.shipId, e.x, e.y, CLAY.amber, 1.6, this.scoreTarget());
          }
          break;
        }
        case 'chaserRammed':
          // The damage number comes with the 'shipHit' of the same step.
          this.explode(e.x, e.y, 1.25);
          this.camera.hitStop(0.09, 0.18);
          this.camera.shake(0.45, 10, this.angleFromPlayer(e.x, e.y));
          break;
        case 'spawned':
          this.shock(e.x, e.y, 0.9, 14, 46);
          break;
        default:
          break;
      }
    }
  }

  private angleFromPlayer(x: number, y: number) {
    const p = this.gameWorld?.player;
    return p ? Math.atan2(p.y - y, p.x - x) : undefined;
  }

  /** Sign over the health bar of a ship, or under it at the top of the screen; (x, y) is the place if the ship is gone. */
  private float(text: string, shipId: number, x: number, y: number, tint: number, size: number, target?: { x: number; y: number }) {
    const world = this.gameWorld;
    const ship = world && [world.player, ...world.enemies].find((s) => s.id === shipId);
    const p = toStage(this.arena, this.turn, ship?.x ?? x, ship?.y ?? y);
    const top = this.view.top + 10 * this.labelScale;
    const bar = Math.max(p.y - this.barLift(ship?.heading ?? 0), top);
    const over = bar - 26 * this.labelScale;
    const under = over < top;
    this.floaters.spawn(this.kit, text, p.x, under ? bar + 32 * this.labelScale : over, tint, { size: size * this.labelScale, climb: under ? -1 : 1, target });
  }

  /** Score counter in stage space; the top right corner while nobody says where it is. */
  private scoreTarget() {
    const at = this.options.scoreAnchor?.();
    const { scale, cx, cy } = this.place;
    return at ? { x: (at.x - cx) / scale, y: (at.y - cy) / scale } : { x: this.view.right - 150 / scale, y: this.view.top + 34 / scale };
  }

  private recoil(shipId: number, angle: number, distance: number) {
    const view = this.shipViews.get(shipId);
    if (!view || this.options.reducedMotion) return;
    view.recoilX -= Math.cos(angle) * distance;
    view.recoilY -= Math.sin(angle) * distance;
  }

  /** Where the simulation starts a shot, measured from the middle of the ship. */
  private muzzleDistance(weapon: Projectile['weapon']) {
    const config = this.gameWorld?.config;
    if (weapon === 'enemy') return (config?.shooter.radius ?? 22) + 6;
    const radius = config?.player.radius ?? 22;
    return weapon === 'front' ? radius + 6 : radius * 0.7;
  }

  private queueMuzzle(delay: number, x: number, y: number, angle: number, size: number) {
    if (delay <= 0) this.muzzle(x, y, angle, size);
    else this.pendingMuzzles.push({ delay, x, y, angle, size });
  }

  /** Muzzle flash of two takes, then balls of smoke that roll along the shot. */
  private muzzle(x: number, y: number, angle: number, size: number) {
    this.bits.emit({ piece: 'blast0', x, y, h: GUN_HEIGHT, life: 0.17, scaleFrom: 0.72 * size, scaleTo: 0.45 * size, rotation: angle, glow: 0.8, shrink: false });
    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.3 + jitter(x, i) * 0.2;
      const speed = 44 + i * 16;
      this.bits.emit({
        piece: 'ball',
        rotation: i * 2.1,
        x: x + Math.cos(angle) * 8,
        y: y + Math.sin(angle) * 8,
        h: GUN_HEIGHT + 4 + i * 3,
        vh: 14,
        vx: Math.cos(angle + spread) * speed,
        vy: Math.sin(angle + spread) * speed,
        life: 0.75 + i * 0.17,
        scaleFrom: 5 * size,
        scaleTo: (11 + i * 2) * size,
        tint: i % 2 ? CLAY.ash : 0xc4bab0,
        drag: 1.6,
      });
    }
  }

  private puff(x: number, y: number, tint: number, vx: number, vy: number, life: number, from: number, to: number, h = 30) {
    this.bits.emit({ piece: 'ball', x, y, h, vh: 16, vx, vy, life, scaleFrom: from, scaleTo: to, tint, drag: 2.4, flat: 0.92 });
  }

  /** Small bits of clay that jump out of the place and fall. */
  private crumbs(x: number, y: number, count: number, tint: number, h: number) {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + jitter(x, i) * 2;
      const speed = 60 + jitter(y, i) * 70;
      this.bits.emit({ piece: 'ball', x, y, h, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: 90 + jitter(i, x) * 80, fall: 330, life: 0.58, scaleFrom: 3.4 + jitter(i, y) * 2, tint: i % 3 ? tint : CLAY.crumb, shrink: true });
    }
  }

  /** Coil of foam that opens on the water and is picked up again. */
  private ripple(x: number, y: number, life: number, from: number, to: number) {
    this.foam.emit({ piece: 'ring', x, y, h: 1, life, scaleFrom: from, scaleTo: to, flat: 0.6, tint: CLAY.foam, shrink: false, rotation: jitter(x, y) * 6 });
  }
  private shock(x: number, y: number, life: number, from: number, to: number) {
    this.ripple(x, y, life, from / RING_RADIUS, to / RING_RADIUS);
  }

  private debris(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.bits.emit({ piece: 'plank', x, y, h: 20, rotation: i * 1.3, vx: jitter(x, i + 7) * 260, vy: jitter(y, i + 9) * 260, vh: 110 + jitter(i, x) * 70, fall: 300, spin: jitter(x, i) * 12, tumble: jitter(y, i) * 14, life: 0.92, drag: 1.8, tint: i % 2 ? 0xffffff : 0xc9b8a8 });
    }
  }

  private explode(x: number, y: number, size: number) {
    // Replacement animation: another sculpture on every take.
    const frames: readonly SmallName[] = ['blast0', 'blast1', 'blast2', 'blast2', 'blast3', 'blast3'];
    this.bits.emit({ piece: 'blast0', frames, x, y, h: 30, life: 0.5, scaleFrom: size * 0.95, scaleTo: size * 1.2, glow: 0.45, rotation: jitter(x, y) * 6, spin: 1.5, shrink: false });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + jitter(x, i);
      const speed = 55 + jitter(y, i) * 60;
      this.puff(x + Math.cos(a) * 14, y + Math.sin(a) * 14, i % 3 === 0 ? CLAY.ash : i % 3 === 1 ? CLAY.smoke : 0x9b9089, Math.cos(a) * speed, Math.sin(a) * speed, 1 + (i % 3) * 0.17, 8 * size, 19 * size, 34 + (i % 3) * 8);
    }
    this.crumbs(x, y, 8, 0xe2532a, 26);
    this.shock(x, y, 0.5, 18 * size, 52 * size);
    this.shock(x, y, 1, 24 * size, 74 * size);
    this.debris(x, y, 8);
  }

  /* --------------------------------------------------------------- per frame */

  /**
   * `manual` is the test clock: effects age by the simulated time, but the camera is settled and the
   * stop-motion beat holds still, so screenshots are stable. `paused` freezes everything but the
   * breathing of the clay.
   */
  render(alpha: number, deltaMs: number, mode: RenderMode = 'live') {
    const dt = (mode === 'manual' ? deltaMs : Math.min(deltaMs, 100)) / 1000;
    if (mode === 'manual') {
      this.camera.reset();
      for (const m of this.pendingMuzzles) this.muzzle(m.x, m.y, m.angle, m.size);
      this.pendingMuzzles.length = 0;
    }
    let frozen = false;
    if (mode !== 'paused') {
      frozen = mode === 'live' && this.camera.update(dt);
      this.floaters.update(dt, this.beat);
    }
    // Pause: the lamp goes down in three poses, and comes back at once.
    const { hold } = this.studio.film;
    hold.value = mode !== 'paused' ? 0 : Math.min(1, hold.value + (this.options.reducedMotion ? 1 : dt * 4));
    // The camera is moved between two pictures of the film, never during one.
    if (this.advanced || mode === 'manual') this.studio.shake(this.camera.offset.x, this.camera.offset.y);
    this.studio.film.flash.value = this.camera.flash;
    if (!frozen) {
      if (mode !== 'paused') {
        for (let i = this.pendingMuzzles.length - 1; i >= 0; i--) {
          const m = this.pendingMuzzles[i]!;
          m.delay -= dt;
          if (m.delay <= 0) {
            this.muzzle(m.x, m.y, m.angle, m.size);
            this.pendingMuzzles.splice(i, 1);
          }
        }
        this.foam.update(dt);
        this.bits.update(dt);
      }
      const onBeat = this.runFilm(dt, mode);
      if (this.gameWorld) this.follow(this.gameWorld, alpha, mode === 'paused' ? 0 : dt, mode, onBeat);
    }
    this.draw(alpha);
  }

  /** Turns the crank. True when the clay takes a new pose. */
  private runFilm(dt: number, mode: RenderMode) {
    this.advanced = true;
    if (mode === 'manual') return false;
    this.filmClock += dt;
    this.advanced = this.filmClock >= 1 / FILM_FPS;
    if (this.advanced) {
      this.filmClock %= 1 / FILM_FPS;
      this.picture += 1;
    }
    this.beatClock += dt;
    const onBeat = this.beatClock >= 1 / PRESENT_FPS;
    if (onBeat) {
      this.beatClock %= 1 / PRESENT_FPS;
      this.beat += 1;
      if (!this.options.reducedMotion) uTake.value = this.beat % 64;
    }
    if (this.advanced && !this.options.reducedMotion) this.studio.film.expose(this.beat, this.picture, this.app.screen.height);
    return onBeat;
  }

  /** Reads the world into the animator's notes and lets ships leave their traces. */
  private follow(world: World, alpha: number, dt: number, mode: RenderMode, onBeat: boolean) {
    const seen = new Set<number>();
    for (const ship of [world.player, ...world.enemies]) {
      seen.add(ship.id);
      let view = this.shipViews.get(ship.id);
      if (!view) this.shipViews.set(ship.id, (view = { x: ship.x, y: ship.y, heading: ship.heading, heel: 0, hit: 0, recoilX: 0, recoilY: 0 }));
      // The player's own ship answers on every frame; everybody else is filmed.
      if (ship.kind === 'player' || this.advanced || this.options.reducedMotion) {
        view.x = ship.prevX + (ship.x - ship.prevX) * alpha;
        view.y = ship.prevY + (ship.y - ship.prevY) * alpha;
        view.heading = ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha;
      }
      const spring = Math.exp(-dt * 14);
      view.recoilX *= spring;
      view.recoilY *= spring;
      view.hit = Math.max(0, view.hit - dt);
      if (onBeat) view.heel = mode === 'live' && ship.alive ? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 0.085, -0.2, 0.2) : 0;
      if (onBeat && mode === 'live') this.emitShipEffects(ship, world);
    }
    for (const id of this.shipViews.keys()) if (!seen.has(id)) this.shipViews.delete(id);

    const live = new Set<number>();
    for (const shot of world.projectiles) {
      live.add(shot.id);
      const place = this.shotPlaces.get(shot.id);
      if (place && !this.advanced && !this.options.reducedMotion) continue;
      this.shotPlaces.set(shot.id, { x: shot.prevX + (shot.x - shot.prevX) * alpha, y: shot.prevY + (shot.y - shot.prevY) * alpha });
    }
    for (const id of this.shotPlaces.keys()) if (!live.has(id)) this.shotPlaces.delete(id);
  }

  /** Wake, smoke and flames, one hand-placed piece per beat. */
  private emitShipEffects(ship: Ship, world: World) {
    const { x, y, heading } = ship;
    const { beat } = this;
    if (!ship.alive) {
      // Bubbles and floating planks while the wreck goes under.
      if (ship.sinkingFor >= SINK_SECONDS * 0.8) return;
      const bx = x + jitter(beat, ship.id) * 46;
      const by = y + jitter(ship.id, beat) * 46;
      this.foam.emit({ piece: 'ball', x: bx, y: by, h: 3, life: 0.42, scaleFrom: 7, scaleTo: 4, flat: 0.7, tint: CLAY.foam });
      if (beat % 4 === 0) this.ripple(x, y, 0.75, 1, 2);
      if (beat % 3 === 0) this.debris(bx, by, 1);
      return;
    }
    if (world.phase !== 'running') return;
    if (ship.speed > 20) {
      const pace = ship.speed / 150;
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      // Two rows of beads that open behind the stern, and spray at the bow.
      for (const side of [-1, 1]) {
        const out = 9 + jitter(beat, ship.id + side) * 5;
        this.foam.emit({
          piece: 'ball', h: 1, life: 0.75, flat: 0.5, tint: CLAY.foam, drag: 1.5,
          x: x - c * HULL.stern - s * out * side, y: y - s * HULL.stern + c * out * side,
          vx: -s * side * 17, vy: c * side * 17,
          scaleFrom: 7.5 + pace * 3 + jitter(beat, side) * 2, scaleTo: 5,
        });
      }
      this.foam.emit({ piece: 'ball', h: 1, life: 0.5, flat: 0.5, tint: CLAY.foam, x: x - c * (HULL.stern - 2) + jitter(beat, ship.id) * 8, y: y - s * (HULL.stern - 2) + jitter(ship.id, beat) * 8, scaleFrom: 9 + pace * 3, scaleTo: 6 });
      const side = beat % 2 ? 1 : -1;
      this.foam.emit({ piece: 'ball', h: 2, life: 0.33, flat: 0.6, tint: CLAY.foam, x: x + c * 40 - s * side * 15, y: y + s * 40 + c * side * 15, vx: -s * side * 34, vy: c * side * 34, scaleFrom: 5 + pace * 2, scaleTo: 3.4 });
    }
    const stage = damageStage(ship.hp, ship.maxHp, true);
    const up = turnVector(this.turn, 6, -20);
    if (stage >= 1 && beat % 2 === 0) {
      this.puff(x + jitter(beat, ship.id + 3) * 18, y + jitter(ship.id, beat + 3) * 18, stage === 2 ? 0x5a5250 : CLAY.smoke, up.x, up.y, 1, 5, 12, 38);
    }
    if (stage === 2) {
      // Flames lick upwards on screen, so they undo the turn of the field.
      this.bits.emit({ piece: beat % 2 ? 'flame0' : 'flame1', x: x + jitter(beat, ship.id) * 7 - Math.cos(heading) * 6, y: y + jitter(ship.id, beat) * 7 - Math.sin(heading) * 6, h: 30, life: 0.17, scaleFrom: 1.15, rotation: -fieldRotation(this.turn), glow: 0.7, shrink: false });
    }
  }

  /* --------------------------------------------------------------- the table */

  /** Puts every piece on the table for this frame. */
  private draw(alpha: number) {
    const { kit, gameWorld: world } = this;
    kit.begin();
    this.drawIslands();
    this.drawLimit();
    const field: FieldPlace = { toStage: (x, y) => toStage(this.arena, this.turn, x, y), turn: fieldRotation(this.turn) };
    if (world) {
      for (const ship of [world.player, ...world.enemies]) {
        const view = this.shipViews.get(ship.id);
        if (view) this.drawShip(ship, view, world);
      }
      this.drawShots(world);
      this.drawAims(world, alpha);
    }
    this.foam.draw(kit, field);
    this.bits.draw(kit, field);
    this.floaters.draw(kit, this.over);
    this.warmUp();
    kit.end();
  }

  private readonly over = (x: number, z: number, h: number) => this.studio.over(x, z, h);

  /** Sends new models to the GPU before a match needs them. */
  private warmUp() {
    const { all } = this.kit;
    if (all.length === this.uploaded) return;
    this.uploaded = all.length;
    for (const pieces of all) pieces.put({ x: 0, y: CELLAR, z: 0, size: 0.01 });
  }

  /** Islands are modelled for the way they lie on screen, so their light never turns with the field. */
  private lying(island: IslandConfig): IslandConfig {
    return this.turn ? { ...island, width: island.height, height: island.width } : island;
  }

  private drawIslands() {
    this.arena.islands.forEach((island, i) => {
      const lying = this.lying(island);
      const pieces = this.kit.island(lying, i);
      if (!pieces) return;
      const centre = toStage(this.arena, this.turn, island.x + island.width / 2, island.y + island.height / 2);
      pieces.put({ x: centre.x, y: 0, z: centre.y, hand: i * 7, boil: 0.3 });
      // The animator nudges the leaves every few takes.
      const pose = Math.floor((this.beat + i * 5) / 4);
      palmSpots(lying, i).forEach((spot, k) => {
        this.kit.palm(pose + k)?.put({
          x: centre.x + spot.x, y: 6, z: centre.y + spot.z, turn: spot.turn + jitter(pose, i + k) * 0.05, pitch: jitter(k + i, pose) * 0.05, size: spot.size, hand: i * 3 + k, boil: 0.3,
        });
      });
    });
  }

  /**
   * Ships stop at the arena limit. That is the edge of the screen, unless the window changed shape
   * during the match: then a rope with floats shows it, and the sea simply goes on behind it.
   */
  private drawLimit() {
    if (this.options.showLimit === false) return;
    const { view, turn, arena } = this;
    const x = (turn ? arena.height : arena.width) / 2;
    const y = (turn ? arena.width : arena.height) / 2;
    const gap = LIMIT_GAP / this.place.scale;
    const [left, right, top, bottom] = [-x - view.left > gap, view.right - x > gap, -y - view.top > gap, view.bottom - y > gap];
    const rope = this.kit.piece('rope');
    const line = (fixed: number, from: number, to: number, across: boolean) => {
      for (let at = Math.ceil(from / ROPE_LINK) * ROPE_LINK; at <= to; at += ROPE_LINK) {
        rope?.put({ x: across ? at : fixed, y: 1, z: across ? fixed : at, turn: across ? 0 : Math.PI / 2, hand: at / ROPE_LINK + 40, tint: Math.round(at / ROPE_LINK) % 2 ? 0xffffff : 0xd8c4a4 });
      }
    };
    const across = [left ? -x : view.left - ROPE_LINK, right ? x : view.right + ROPE_LINK] as const;
    const down = [top ? -y : view.top - ROPE_LINK, bottom ? y : view.bottom + ROPE_LINK] as const;
    if (top) line(-y, ...across, true);
    if (bottom) line(y, ...across, true);
    if (left) line(-x, ...down, false);
    if (right) line(x, ...down, false);
    for (const [cornerX, atX] of [[left, -x], [right, x]] as const) {
      for (const [cornerY, atY] of [[top, -y], [bottom, y]] as const) if (cornerX && cornerY) this.kit.piece('buoy')?.put({ x: atX, y: 0, z: atY });
    }
  }

  private drawShip(ship: Ship, view: ShipView, world: World) {
    const { beat, turn } = this;
    const hand = this.options.reducedMotion ? 0 : 1;
    // Sinking: settles, tilts, takes the colour of the water and goes down, beat by beat.
    const beats = SINK_SECONDS * PRESENT_FPS;
    const sunk = ship.alive ? 0 : Math.ceil(clamp(ship.sinkingFor / SINK_SECONDS, 0, 1) * beats) / Math.ceil(beats);
    const at = toStage(this.arena, turn, view.x + view.recoilX, view.y + view.recoilY);
    if (sunk < 1) {
      const hit = view.hit > 0;
      // Squeezed by an invisible thumb, with the volume kept.
      const squash: [number, number, number] = hit ? [1.05, 0.8, 1.09] : [1, 1, 1];
      this.kit.ship(ship.kind, damageStage(ship.hp, ship.maxHp, ship.alive))?.put({
        x: at.x + jitter(beat, ship.id) * 0.7 * hand,
        y: -1 + Math.sin(beat * 0.55 + ship.id * 2) * 0.9 * hand - sunk * sunk * 78,
        z: at.y + jitter(ship.id, beat) * 0.7 * hand,
        turn: view.heading + fieldRotation(turn) + jitter(ship.id, beat + 9) * 0.018 * hand,
        pitch: (Math.sin(beat * 0.4 + ship.id) * 0.02 + (ship.speed / 150) * 0.03) * hand + sunk * 0.55,
        roll: view.heel * hand + jitter(beat, ship.id + 4) * 0.02 * hand + sunk * 0.4,
        stretch: squash,
        tint: hit ? 0xffb9a6 : blend(0xffffff, 0x8fc4d2, sunk),
        glow: hit ? 0.35 : 0,
        hand: ship.id * 2.7,
        boil: 0.4,
      });
    }
    if (!ship.alive) return;
    const mid = toStage(this.arena, turn, view.x, view.y);
    if (ship.kind === 'player') this.kit.piece('playerRing')?.put({ x: mid.x, y: 1, z: mid.y, turn: hand * Math.floor(beat / 3) * 0.06, boil: 0.2, glow: 0.12 });
    const lift = this.barLift(view.heading);
    this.drawBar(ship, mid.x, mid.y - lift);
    if (ship.kind === 'chaser') this.drawRamWarning(ship, mid.x, mid.y - lift, world);
  }

  /** How far up the screen a ship reaches on this heading: its bow must stay clear of the bar. */
  private barLift(heading: number) {
    const angle = heading + fieldRotation(this.turn);
    return REACH.gap + Math.hypot(REACH.along * Math.sin(angle), REACH.across * Math.cos(angle));
  }

  /** Health bar straight above the ship on screen, whichever way the field lies. (x, y) is its place in stage space. */
  private drawBar(ship: Ship, x: number, y: number) {
    const isPlayer = ship.kind === 'player';
    const { backing, fill, width } = isPlayer ? BAR.player : BAR.enemy;
    const ratio = Math.ceil(clamp(ship.hp / ship.maxHp, 0, 1) * BAR_STEPS) / BAR_STEPS;
    const tint = !isPlayer ? CLAY.red : ratio > 0.5 ? CLAY.green : ratio > 0.25 ? CLAY.amber : CLAY.red;
    const s = this.labelScale;
    const reach = (width / 2 + 6) * s;
    const { left, right, top } = this.view;
    // Never off the screen: near the top edge the bar slides down over the ship.
    x = clamp(x, left + reach, right - reach);
    y = Math.max(y, top + 11 * s);
    const under = this.over(x, y, SIGN_HEIGHT);
    this.kit.piece(backing)?.put({ ...under, size: s * under.scale, hand: ship.id, boil: 0.2 });
    if (ratio <= 0) return;
    const front = this.over(x - ((1 - ratio) * width * s) / 2, y, SIGN_HEIGHT + 3);
    this.kit.piece(fill)?.put({ ...front, size: s * front.scale, stretch: [ratio, 1, 1], tint, glow: 0.08, hand: ship.id + 3, boil: 0.15 });
  }

  /** Chasers show a "!" above their bar once they are close enough to commit to a ram. Stage coordinates. */
  private drawRamWarning(ship: Ship, x: number, y: number, world: World) {
    const p = world.player;
    if (!p.alive || world.phase !== 'running' || Math.hypot(p.x - ship.x, p.y - ship.y) >= RAM_WARNING_DISTANCE) return;
    const s = this.labelScale;
    const bob = this.options.reducedMotion ? 0 : this.beat % 2;
    drawSign(this.kit, this.over, '!', x, Math.max(y - 33 * s - bob * 4, this.view.top + 40 * s), (1.45 + bob * 0.16) * s, 0xff4b36, bob * 0.08);
  }

  private drawShots(world: World) {
    for (const shot of world.projectiles) {
      const place = this.shotPlaces.get(shot.id);
      if (!place) continue;
      // The simulation starts a shot inside the hull; it shows once it is out of the muzzle.
      const weapon = shot.weapon === 'enemy' ? world.config.shooter.weapon : shot.weapon === 'front' ? world.config.player.front : world.config.player.broadside;
      const muzzle = (shot.weapon === 'left' || shot.weapon === 'right' ? HULL.side : HULL.bow) - this.muzzleDistance(shot.weapon);
      const flown = (weapon.projectileLifetime - shot.ttl) * weapon.projectileSpeed - muzzle;
      if (flown < 0) continue;
      const at = toStage(this.arena, this.turn, place.x, place.y);
      const angle = Math.atan2(shot.vy, shot.vx) + fieldRotation(this.turn);
      // The last stretch goes down to the water.
      const h = 5 + (GUN_HEIGHT - 5) * Math.min(1, shot.ttl / 0.16);
      const mine = shot.owner === 'player';
      const long = this.options.reducedMotion ? 1.1 : 1.38;
      this.kit.piece('shot')?.put({ x: at.x, y: h, z: at.y, turn: angle, stretch: [long, 0.92, 0.92], tint: mine ? 0x33343f : 0xa62a22, hand: shot.id + this.beat, glow: mine ? 0.05 : 0.35, boil: 0.3 });
      // Beads of smoke mark where it came from.
      for (let i = 1; i <= 3; i++) {
        const back = i * 13 + 4;
        if (back > flown) break;
        this.kit.piece('ball')?.put({ x: at.x - Math.cos(angle) * back, y: h, z: at.y - Math.sin(angle) * back, size: 5.4 - i * 1.15, tint: mine ? CLAY.cream : 0xffb59a, glow: 0.15, hand: shot.id + i + this.beat, boil: 0.3 });
      }
    }
  }

  /** Shooters telegraph their next shot with a row of red beads and a ring that closes around the player. */
  private drawAims(world: World, alpha: number) {
    const p = world.player;
    if (!p.alive || world.phase !== 'running') return;
    const target = toStage(this.arena, this.turn, p.prevX + (p.x - p.prevX) * alpha, p.prevY + (p.y - p.prevY) * alpha);
    for (const e of world.enemies) {
      // The simulation only lets the cooldown run below the windup while the shooter has a clear aim.
      if (e.kind !== 'shooter' || !e.alive || e.cooldowns.front > SHOOTER_WINDUP_SEC) continue;
      const view = this.shipViews.get(e.id) ?? e;
      const from = toStage(this.arena, this.turn, view.x, view.y);
      const angle = Math.atan2(target.y - from.y, target.x - from.x);
      const length = Math.hypot(target.x - from.x, target.y - from.y) - 34;
      const march = this.options.reducedMotion ? 0 : (this.beat % 3) * 5;
      for (let d = HULL.bow + 4 + march; d < length; d += 15) {
        const bead = this.over(from.x + Math.cos(angle) * d, from.y + Math.sin(angle) * d, GUN_HEIGHT);
        this.kit.piece('ball')?.put({ x: bead.x, y: bead.y, z: bead.z, turn: angle, size: 2.9, stretch: [1.7, 0.8, 0.9], tint: CLAY.red, glow: 0.2, boil: 0.1, hand: d });
      }
      const ready = Math.max(0, e.cooldowns.front) / SHOOTER_WINDUP_SEC;
      const ring = this.over(target.x, target.y, SIGN_HEIGHT - 12);
      this.kit.piece('reticle')?.put({ x: ring.x, y: ring.y, z: ring.z, turn: e.id + ready, size: ((36 + Math.ceil(ready * 7) * 4) / RING_RADIUS) * ring.scale, glow: 0.15, boil: 0.2 });
    }
  }

  /* --------------------------------------------------------------- queries */

  /** Which way the field is drawn, for turning screen directions into headings. */
  get fieldTurn(): Turn {
    return this.turn;
  }

  get placement(): Readonly<StagePlacement> {
    return this.place;
  }

  /** Converts a canvas-space point to arena units. */
  toWorld(screenX: number, screenY: number) {
    const { scale, cx, cy } = this.place;
    return toField(this.arena, this.turn, (screenX - cx) / scale, (screenY - cy) / scale);
  }

  /** Converts arena units to a canvas-space point. */
  toScreen(x: number, y: number) {
    const { scale, cx, cy } = this.place;
    const p = toStage(this.arena, this.turn, x, y);
    return { x: cx + p.x * scale, y: cy + p.y * scale };
  }

  stats(): RendererStats {
    return { ships: this.shipViews.size, projectiles: this.shotPlaces.size, particles: this.bits.count + this.foam.count };
  }

  destroy() {
    this.kit.onPiece.delete(this.onPiece);
    this.setWorld(null);
    this.studio.film.flash.value = 0;
    this.kit.begin();
    this.kit.end();
  }
}
