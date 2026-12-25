import { Container, Sprite, TilingSprite, type Application } from 'pixi.js';
import type { ArenaPlan } from '../config/arena';
import type { IslandConfig } from '../config/gameplay';
import { wrapAngle } from '../simulation/math';
import type { GameEvent, Projectile, Ship, World } from '../simulation/types';
import { SHOOTER_WINDUP_SEC } from '../simulation/world';
import { ParticleSystem } from './effects';
import { acquireFeltKit, BARS, releaseFeltKit, SEA_TINTS, type FeltKit } from './felt/FeltKit';
import { AIM_THREAD_HEIGHT, RETICLE_RADIUS, ROPE_THICKNESS, STRIP } from './felt/markers';
import { BAR_STEPS, SEAM, SHIP_BOX, SHOCK_RADIUS, TRAIL_BOX } from './felt/props';
import { Camera, FloatingText } from './juice';
import { damageStage, FELT } from './palette';
import { fieldRotation, labelScaleFor, placeArena, PRESENT_FPS, STAGE_LIGHT, toField, toStage, turnVector, type StagePlacement, type Turn } from './stage';

/** One ship is a small pile of felt sheets, stacked with screen-space offsets so the lamp stays put. */
interface ShipView {
  shadow: Sprite;
  body: Container;
  hullSide: Sprite;
  hull: Sprite;
  sailShadow: Sprite;
  sailSide: Sprite;
  sails: Sprite;
  bar: Container;
  barBacking: Sprite;
  barStrip: Sprite;
  sinking: boolean;
  hitFlash: number;
  /** Hull recoil offset after firing (springs back to 0). */
  recoilX: number;
  recoilY: number;
  /** Chaser "!" warning shown when it commits to a ram. */
  alert: Sprite | null;
}

interface ShotView {
  ball: Sprite;
  trail: Sprite;
}

interface AimView {
  thread: TilingSprite;
  reticle: Sprite;
}

interface IslandView {
  sprite: Sprite;
  /** Turn its current texture was cut for; null until it is baked. */
  turn: Turn | null;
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

/** How the frame is drawn: `paused` only lets the cloth breathe, `manual` is the test clock. */
export type RenderMode = 'live' | 'paused' | 'manual';

/** Thickness of the hull and sail sheets, and how high the sails sit above the deck (world units). */
const SHEET = { hull: 2.6, sail: 1.7, rig: 4.5, float: 8 } as const;
const SHIP_ANCHOR = { x: SHIP_BOX.x / SHIP_BOX.width, y: SHIP_BOX.y / SHIP_BOX.height };
/** Distance from the middle of a ship to its foremost gun, its stern and the guns on its sides, as drawn in felt/props.ts. */
const HULL = { bow: 76, stern: 56, side: 36 } as const;
/** Tints that turn a sheet into its own shaded cut side, or into a shadow. */
const SIDE_TINT = 0x6b5f66;
const SHADOW_TINT = 0x0a1420;

/** Sea cloth beyond the view: more than the largest camera kick plus shake, so no edge ever shows. */
const BLEED = 48;
/** World units between two seams of the sea, whatever the size of the view. */
const SEA_ROW = 280;
/** Order of the three sheet dyes from row to row: neighbours are always one step apart. */
const ROW_TINTS = [0, 1, 2, 1] as const;
const WAVE_CELL = 165;
/** The arena limit is marked wherever it lies further than this (CSS px) from the edge of the screen. */
const LIMIT_GAP = 24;

/** Half the length and width of a drawn ship, and the gap up to its health bar. */
const REACH = { along: 76, across: 36, gap: 14 } as const;
/** Middle of the bar on its baked backing (28 units high). */
const BAR_ANCHOR = { x: 0.5, y: 13 / 28 };
const TRAIL_ANCHOR = { x: TRAIL_BOX.x / TRAIL_BOX.width, y: TRAIL_BOX.y / TRAIL_BOX.height };
/** Seconds a wreck takes to go under (the simulation removes enemy wrecks after the same time). */
const SINK_SECONDS = 1.6;
/** A change of texture density waits until the window has stopped changing. */
const DENSITY_SETTLE_MS = 200;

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
 * Imperative PixiJS view of the simulation. It reads the World each frame and never writes to it;
 * the UI only creates and destroys it. Visual details advance on a 12 fps stop-motion beat while poses
 * are interpolated every display frame, so gameplay reads smoothly at 60 fps.
 *
 * Three spaces: field (simulation units), stage (origin at the arena centre, axes along the screen,
 * same units) and canvas (CSS px). Sea, islands, bars and text live in stage space and are never
 * turned; ships, shots and effects live in the field, which turns by 90 degrees when the device does.
 */
export class BattleRenderer {
  /** Stage space. */
  private readonly viewport = new Container({ label: 'viewport' });
  /** What the camera shakes. */
  private readonly world = new Container({ label: 'world' });
  private readonly layers = {
    sea: new Container({ label: 'sea' }),
    islands: new Container({ label: 'islands' }),
    limit: new Container({ label: 'arena-limit' }),
    field: new Container({ label: 'field' }),
    shadows: new Container({ label: 'shadows' }),
    ships: new Container({ label: 'ships' }),
    shots: new Container({ label: 'projectiles' }),
    overlay: new Container({ label: 'overlay' }),
    fieldOverlay: new Container({ label: 'field-overlay' }),
  };
  private kit: FeltKit;
  /** Kit for a new screen density, still baking while the old one stays on screen. */
  private nextKit: FeltKit | null = null;
  private densityTimer: ReturnType<typeof setTimeout> | null = null;
  /** Sheets of sea, one per row, and the scalloped edge each one drops over the next. */
  private readonly sheets: TilingSprite[] = [];
  private readonly seams: TilingSprite[] = [];
  private readonly waves: Array<{ sprite: Sprite; x: number }> = [];
  private readonly islands: IslandView[] = [];
  private readonly playerRing = new Sprite({ anchor: 0.5, alpha: 0.85, visible: false });
  /** Foam lies on the water, under the ships; smoke, splinters and blasts lie on top. */
  private readonly foam = new ParticleSystem(200);
  private readonly particles = new ParticleSystem();
  private readonly shipViews = new Map<number, ShipView>();
  private readonly shots = new Map<number, ShotView>();
  private readonly freeShots: ShotView[] = [];
  private readonly aims: AimView[] = [];
  private gameWorld: World | null = null;
  private beatClock = 0;
  private beat = 0;
  private readonly camera: Camera;
  private readonly floaters: FloatingText;
  private readonly pendingMuzzles: PendingMuzzle[] = [];
  private arena: ArenaPlan;
  private place: StagePlacement = { scale: 1, turn: 0, cx: 0, cy: 0 };
  /** Visible part of stage space. */
  private view = { left: 0, top: 0, right: 0, bottom: 0 };
  /** Device pixels per world unit. */
  private pixels = 1;
  /** Bars and digits stay readable on small screens. */
  private labelScale = 1;

  constructor(
    private readonly app: Application,
    private readonly options: RendererOptions,
  ) {
    const { reducedMotion, arena } = options;
    this.arena = arena;
    this.camera = new Camera(!reducedMotion);
    this.floaters = new FloatingText(reducedMotion);
    this.kit = this.watch(this.acquireKit(app.screen.width, app.screen.height));
    try {
      this.build();
    } catch (error) {
      // Nobody else can let go of the shared kit: a listener left on it would break every later match.
      this.destroy();
      throw error;
    }
  }

  private build() {
    this.layers.shadows.alpha = 0.42;
    this.layers.field.addChild(this.foam.container, this.layers.shadows, this.playerRing, this.layers.ships, this.layers.shots, this.particles.container);
    this.world.addChild(this.layers.sea, this.layers.islands, this.layers.limit, this.layers.field);
    this.layers.overlay.addChild(this.layers.fieldOverlay);
    this.viewport.addChild(this.world, this.camera.flash, this.layers.overlay, this.floaters.container);
    this.app.stage.addChild(this.viewport);

    this.setArena(this.arena);
    this.upload(this.kit);
  }

  /** Sends what is baked to the GPU now, so the first shot or explosion does not stall on it. */
  private upload(kit: FeltKit) {
    for (const texture of kit.textures()) this.app.renderer.texture.initSource(texture.source);
  }

  private get turn() {
    return this.place.turn;
  }

  /** Another arena on the same canvas (the menu plans a new one when the window changes shape). */
  setArena(arena: ArenaPlan) {
    this.arena = arena;
    this.place = { ...this.place, turn: 0 };
    for (const view of this.islands.splice(0)) view.sprite.destroy();
    for (const c of [this.layers.field, this.layers.fieldOverlay]) c.pivot.set(arena.width / 2, arena.height / 2);
    this.resize(this.app.screen.width, this.app.screen.height);
  }

  /* --------------------------------------------------------------- textures */

  private placementFor(width: number, height: number) {
    const { turnDirection } = this.options;
    const screen = { width, height };
    if (turnDirection) return placeArena(screen, this.arena, this.turn, turnDirection());
    return { ...placeArena(screen, this.arena), turn: 0 as const, scale: Math.min(width / this.arena.width, height / this.arena.height) };
  }

  private acquireKit(width: number, height: number) {
    const { scale } = this.placementFor(width, height);
    return acquireFeltKit(scale * this.app.renderer.resolution, labelScaleFor(scale));
  }

  private readonly onIslandBaked = () => {
    this.hangIslands();
    this.renderIfStopped();
  };
  private watch(kit: FeltKit) {
    kit.onIsland.add(this.onIslandBaked);
    return kit;
  }
  private release(kit: FeltKit) {
    kit.onIsland.delete(this.onIslandBaked);
    releaseFeltKit(kit);
  }

  /** Keeps the wool sharp after a large change of scale: the new kit is baked in slices, then swapped in. */
  private refitKit() {
    if (this.densityTimer) clearTimeout(this.densityTimer);
    this.densityTimer = null;
    if (this.nextKit?.fits(this.pixels)) return;
    if (this.nextKit) {
      this.release(this.nextKit);
      this.nextKit = null;
    }
    if (this.kit.fits(this.pixels)) return;
    this.densityTimer = setTimeout(() => {
      this.densityTimer = null;
      const next = this.watch(acquireFeltKit(this.pixels, this.labelScale));
      this.nextKit = next;
      this.arena.islands.forEach((island, i) => next.island(this.cutFor(island), i));
      next.finish().then(
        () => {
          if (this.nextKit === next) this.swapKit(next);
        },
        (error: unknown) => console.warn('Keeping the previous felt textures.', error),
      );
    }, DENSITY_SETTLE_MS);
  }

  private swapKit(next: FeltKit) {
    this.upload(next);
    const previous = this.kit;
    this.kit = next;
    this.nextKit = null;
    // Pieces in flight still wear the old textures; ships, shots and bars are re-dressed on the next frame.
    this.clearEffects();
    this.layout();
    if (this.gameWorld) this.syncWorld(this.gameWorld, 1, 0, 'paused', false);
    this.release(previous);
    this.renderIfStopped();
  }

  /** With the test clock nothing else would show textures that arrive late. */
  private renderIfStopped() {
    if (!this.app.ticker.started) this.app.render();
  }

  /* --------------------------------------------------------------- sea, islands and limit */

  /** Re-places the scene in a canvas of this size. True when the field turned. */
  resize(width: number, height: number): boolean {
    const before = this.turn;
    const place = this.placementFor(width, height);
    const density = this.app.renderer.resolution;
    this.pixels = place.scale * density;
    this.labelScale = labelScaleFor(place.scale);
    // Whole device pixels: baked wool is only crisp when texels land on pixels.
    this.place = { ...place, cx: Math.round(place.cx * density) / density, cy: Math.round(place.cy * density) / density };
    const { scale, cx, cy } = this.place;
    this.view = { left: -cx / scale, top: -cy / scale, right: (width - cx) / scale, bottom: (height - cy) / scale };
    this.viewport.scale.set(scale);
    this.viewport.position.set(cx, cy);
    for (const c of [this.layers.field, this.layers.fieldOverlay]) c.rotation = fieldRotation(this.turn);
    this.camera.fieldRotation = fieldRotation(this.turn);
    this.camera.flash.position.set(this.view.left, this.view.top);
    this.camera.flash.setSize(this.view.right - this.view.left, this.view.bottom - this.view.top);
    this.layout();
    this.refitKit();
    if (this.gameWorld) this.syncWorld(this.gameWorld, 1, 0, 'paused', false);
    return this.turn !== before;
  }

  private snap(v: number) {
    return Math.round(v * this.pixels) / this.pixels;
  }

  private layout() {
    this.layoutSea();
    this.hangIslands();
    this.layoutLimit();
    this.playerRing.texture = this.kit.playerRing;
  }

  /**
   * The sea covers the whole view plus bleed at any aspect ratio. Fibres, seams and waves are anchored
   * to the arena centre, so a resize uncovers more sea instead of moving it.
   */
  private layoutSea() {
    const { sheets, seams, waves, view } = this;
    const left = this.snap(view.left - BLEED);
    const width = this.snap(view.right + BLEED) - left;
    const first = Math.floor((view.top - BLEED) / SEA_ROW);
    const rows = Math.ceil((view.bottom + BLEED) / SEA_ROW) - first;
    while (sheets.length < rows) {
      const sheet = new TilingSprite({ texture: this.kit.sea });
      const seam = new TilingSprite({ texture: this.kit.sea });
      sheets.push(sheet);
      seams.push(seam);
      // Sheets below, then their edges, then the embroidery.
      this.layers.sea.addChildAt(sheet, 0);
      this.layers.sea.addChildAt(seam, sheets.length);
    }
    sheets.forEach((sheet, i) => {
      const seam = seams[i]!;
      const row = first + i;
      sheet.visible = i < rows;
      seam.visible = i < rows - 1;
      if (!sheet.visible) return;
      const top = this.snap(row * SEA_ROW);
      const bottom = this.snap((row + 1) * SEA_ROW);
      const tint = SEA_TINTS[ROW_TINTS[((row % 4) + 4) % 4]!]!;
      sheet.texture = this.kit.sea;
      sheet.tint = tint;
      sheet.position.set(left, top);
      sheet.setSize(width, bottom - top);
      sheet.tileScale.set(1 / this.pixels);
      sheet.tilePosition.set(-left, -top);
      seam.texture = this.kit.seam(tint);
      seam.position.set(left, bottom);
      seam.setSize(width, SEAM.height);
      seam.tileScale.set(1 / this.kit.unit);
      seam.tilePosition.set(-left + row * 170, 0);
    });

    let used = 0;
    for (let cy = Math.floor((view.top - 20) / WAVE_CELL); cy * WAVE_CELL < view.bottom + 20; cy++) {
      for (let cx = Math.floor((view.left - 40) / WAVE_CELL); cx * WAVE_CELL < view.right + 40; cx++) {
        const seed = cx * 31 + cy * 57;
        let wave = waves[used];
        if (!wave) {
          wave = { sprite: this.layers.sea.addChild(new Sprite({ anchor: 0.5, alpha: 0.75 })), x: 0 };
          waves.push(wave);
        }
        wave.x = (cx + 0.5 + jitter(seed, 1) * 0.7) * WAVE_CELL;
        wave.sprite.y = (cy + 0.5 + jitter(seed, 2) * 0.7) * WAVE_CELL;
        wave.sprite.texture = this.kit.wave(Math.abs(cx + cy * 2) % 3);
        wave.sprite.visible = true;
        used += 1;
      }
    }
    for (const wave of waves.slice(used)) wave.sprite.visible = false;
    this.swayWaves();
  }

  private swayWaves() {
    const pose = this.beat % 3;
    for (const { sprite, x } of this.waves) sprite.x = x + Math.sin(pose * 2.1 + sprite.y) * 6;
  }

  /** Islands are cut for the way they lie on screen, so their light and shadow never turn with the field. */
  private cutFor(island: IslandConfig): IslandConfig {
    return this.turn ? { ...island, width: island.height, height: island.width } : island;
  }

  /** Hangs every island that is baked. The others appear one by one (see FeltKit.island). */
  private hangIslands() {
    this.arena.islands.forEach((island, i) => {
      const view = (this.islands[i] ??= { sprite: this.layers.islands.addChild(new Sprite({ anchor: 0.5, visible: false })), turn: null });
      const { sprite } = view;
      const texture = this.kit.island(this.cutFor(island), i);
      if (texture) {
        sprite.texture = texture;
        view.turn = this.turn;
      }
      if (view.turn === null) return;
      // Until the new cut is ready, the old one is shown turned.
      const centre = toStage(this.arena, this.turn, island.x + island.width / 2, island.y + island.height / 2);
      const { width, height } = sprite.texture;
      sprite.rotation = ((this.turn - view.turn) * Math.PI) / 2;
      sprite.position.set(this.snap(centre.x - width / 2) + width / 2, this.snap(centre.y - height / 2) + height / 2);
      sprite.visible = true;
    });
  }

  /**
   * Ships stop at the arena limit. That is the edge of the screen, unless the window changed shape
   * during the match: then a rope with floats shows it, and the sea simply goes on behind it.
   */
  private layoutLimit() {
    for (const child of this.layers.limit.removeChildren()) child.destroy();
    if (this.options.showLimit === false) return;
    const { view, turn, arena } = this;
    const { scale } = this.place;
    const x = (turn ? arena.height : arena.width) / 2;
    const y = (turn ? arena.width : arena.height) / 2;
    const gap = LIMIT_GAP / scale;
    const left = -x - view.left > gap;
    const right = view.right - x > gap;
    const top = -y - view.top > gap;
    const bottom = view.bottom - y > gap;
    const from = { x: left ? -x : view.left - BLEED, y: top ? -y : view.top - BLEED };
    const to = { x: right ? x : view.right + BLEED, y: bottom ? y : view.bottom + BLEED };
    const rope = (axis: 'x' | 'y', at: number) => {
      const length = to[axis] - from[axis];
      const sprite = new TilingSprite({ texture: this.kit.rope(axis), width: axis === 'x' ? length : ROPE_THICKNESS, height: axis === 'x' ? ROPE_THICKNESS : length });
      sprite.tileScale.set(1 / this.kit.unit);
      sprite.tilePosition[axis] = -from[axis];
      sprite.position.set(axis === 'x' ? from.x : at - ROPE_THICKNESS / 2, axis === 'x' ? at - ROPE_THICKNESS / 2 : from.y);
      this.layers.limit.addChild(sprite);
    };
    if (top) rope('x', -y);
    if (bottom) rope('x', y);
    if (left) rope('y', -x);
    if (right) rope('y', x);
    for (const [cornerX, atX] of [[left, -x], [right, x]] as const) {
      for (const [cornerY, atY] of [[top, -y], [bottom, y]] as const) {
        if (cornerX && cornerY) this.layers.limit.addChild(new Sprite({ texture: this.kit.buoy, anchor: 0.5, x: atX, y: atY }));
      }
    }
  }

  /* --------------------------------------------------------------- world binding */

  setWorld(world: World | null) {
    this.gameWorld = world;
    for (const id of [...this.shipViews.keys()]) this.removeShipView(id);
    for (const id of [...this.shots.keys()]) this.releaseShot(id);
    for (const aim of this.aims) aim.thread.visible = aim.reticle.visible = false;
    this.clearEffects();
    this.camera.reset(this.world);
  }

  private clearEffects() {
    this.foam.clear();
    this.particles.clear();
    this.floaters.clear();
    this.pendingMuzzles.length = 0;
  }

  private createShipView(ship: Ship): ShipView {
    const sheet = (tint = 0xffffff, alpha = 1) => new Sprite({ anchor: SHIP_ANCHOR, tint, alpha });
    const view: ShipView = {
      shadow: sheet(),
      body: new Container({ label: `ship-${ship.id}` }),
      hullSide: sheet(SIDE_TINT),
      hull: sheet(),
      sailShadow: sheet(SHADOW_TINT, 0.4),
      sailSide: sheet(SIDE_TINT),
      sails: sheet(),
      bar: new Container({ label: `hp-${ship.id}` }),
      barBacking: new Sprite({ anchor: BAR_ANCHOR }),
      barStrip: new Sprite(),
      sinking: false,
      hitFlash: 0,
      recoilX: 0,
      recoilY: 0,
      alert: null,
    };
    view.body.addChild(view.hullSide, view.hull, view.sailShadow, view.sailSide, view.sails);
    view.bar.addChild(view.barBacking, view.barStrip);
    this.layers.shadows.addChild(view.shadow);
    this.layers.ships.addChild(view.body);
    this.layers.overlay.addChild(view.bar);
    this.shipViews.set(ship.id, view);
    return view;
  }

  private removeShipView(id: number) {
    const view = this.shipViews.get(id);
    if (!view) return;
    view.body.destroy({ children: true });
    view.shadow.destroy();
    view.bar.destroy({ children: true });
    view.alert?.destroy();
    this.shipViews.delete(id);
  }

  private acquireShot(id: number): ShotView {
    let view = this.shots.get(id);
    if (view) return view;
    view = this.freeShots.pop();
    if (!view) {
      view = { ball: new Sprite({ anchor: 0.5 }), trail: new Sprite({ anchor: TRAIL_ANCHOR }) };
      this.layers.shots.addChild(view.trail, view.ball);
    }
    this.shots.set(id, view);
    return view;
  }

  private releaseShot(id: number) {
    const view = this.shots.get(id);
    if (!view) return;
    view.ball.visible = view.trail.visible = false;
    this.freeShots.push(view);
    this.shots.delete(id);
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
          if (view) view.hitFlash = 0.14;
          for (let i = 0; i < 4; i++) this.puff(e.x, e.y, i % 2 ? FELT.red : FELT.thread, jitter(e.x, i) * 120, jitter(e.y, i) * 120, 0.5, 0.45, 1.1);
          this.debris(e.x, e.y, 2);
          const onPlayer = e.kind === 'player';
          this.float(onPlayer ? `-${e.damage}` : `${e.damage}`, e.shipId, e.x, e.y, onPlayer ? 0xff8a7a : 0xffffff, onPlayer ? 1.05 : 0.85);
          if (onPlayer) this.camera.shake(0.28, 6, this.angleFromPlayer(e.x, e.y));
          break;
        }
        case 'splash':
          this.ripple(e.x, e.y, 0.6, 0.3, 1.1);
          for (let i = 0; i < 3; i++) this.puff(e.x, e.y, FELT.foam, jitter(e.x, i) * 50, jitter(e.y, i) * 50, 0.4, 0.3, 0.7);
          break;
        case 'islandImpact':
          for (let i = 0; i < 4; i++) this.puff(e.x, e.y, 0xe8c98e, jitter(e.x, i) * 80, jitter(e.y, i) * 80, 0.45, 0.4, 0.9);
          break;
        case 'destroyed': {
          const view = this.shipViews.get(e.shipId);
          if (view) view.hitFlash = 0.2;
          // A chaser that rams blows itself up: 'chaserRammed' already shows that blast.
          if (e.kind !== 'chaser' || e.byPlayer) this.explode(e.x, e.y, e.kind === 'player' ? 1.35 : 1);
          if (e.kind === 'player') {
            this.camera.hitStop(0.12, 0.2);
            this.camera.shake(0.6, 10);
          } else if (e.byPlayer) {
            this.camera.hitStop(0.07, 0.1);
            this.camera.shake(0.35, 6);
            this.float('+1', e.shipId, e.x, e.y, FELT.amber, 1.5, this.scoreTarget());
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
          this.shock(e.x, e.y, 0.9, 11, 38);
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
    this.floaters.spawn(this.kit, text, p.x, over < top ? bar + 30 * this.labelScale : over, tint, { size: size * this.labelScale, target });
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

  /** Muzzle flash, a bright pop and slow lingering smoke drifting along the shot. */
  private muzzle(x: number, y: number, angle: number, size: number) {
    this.particles.emit({ texture: this.kit.blast[0]!, x, y, life: 0.17, scaleFrom: 0.62 * size, scaleTo: 0.4 * size, rotation: angle });
    this.particles.emit({ texture: this.kit.tuft(0), x, y, life: 0.17, scaleFrom: 0.9 * size, scaleTo: 1.3 * size, tint: 0xfff4c8 });
    for (let i = 0; i < 3; i++) {
      const spread = (i - 1) * 0.35 + jitter(x, i) * 0.2;
      const speed = 34 + i * 14;
      this.particles.emit({
        texture: this.kit.tuft(i),
        rotation: i * 2.1,
        x: x + Math.cos(angle) * 6,
        y: y + Math.sin(angle) * 6,
        vx: Math.cos(angle + spread) * speed,
        vy: Math.sin(angle + spread) * speed,
        life: 1 + i * 0.2,
        scaleFrom: 0.45 * size,
        scaleTo: (1.5 + i * 0.25) * size,
        tint: 0xddd5c8,
        drag: 1.4,
      });
    }
  }

  private puffs = 0;
  private puff(x: number, y: number, tint: number, vx: number, vy: number, life: number, from: number, to: number) {
    const take = this.puffs++;
    this.particles.emit({ texture: this.kit.tuft(take), rotation: take * 1.9, x, y, vx, vy, life, scaleFrom: from, scaleTo: to, tint, drag: 3 });
  }

  /** Ring of foam that opens on the water and is picked up again. */
  private ripple(x: number, y: number, life: number, scaleFrom: number, scaleTo: number) {
    this.foam.emit({ texture: this.kit.ring, x, y, life, scaleFrom, scaleTo, tint: FELT.foam, shrink: false });
  }

  /** The same in large, between two radii in world units: its own piece of cloth, so the cut edge stays crisp. */
  private shock(x: number, y: number, life: number, from: number, to: number) {
    this.foam.emit({ texture: this.kit.shock, x, y, life, scaleFrom: from / SHOCK_RADIUS, scaleTo: to / SHOCK_RADIUS, rotation: jitter(x, y) * 6, shrink: false });
  }

  private debris(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.emit({ texture: this.kit.plank(Math.abs(Math.floor(x + y + i))), x, y, rotation: i * 1.3, vx: jitter(x, i + 7) * 260, vy: jitter(y, i + 9) * 260, spin: jitter(x, y) * 10, life: 0.9, drag: 2.5 });
    }
  }

  private explode(x: number, y: number, size: number) {
    const frames = this.kit.blast;
    this.particles.emit({ texture: frames[0]!, frames, x, y, life: 0.42, scaleFrom: size, scaleTo: size * 1.15 });
    for (let i = 0; i < 8; i++) this.puff(x, y, i % 3 === 0 ? FELT.smoke : FELT.thread, jitter(x, i) * 160, jitter(y, i) * 160, 0.9, 0.6 * size, 1.8 * size);
    // Shock ring on the water and a second, wider foam ring.
    this.shock(x, y, 0.5, 14 * size, 45 * size);
    this.shock(x, y, 1, 20 * size, 63 * size);
    this.debris(x, y, 7);
  }

  /* --------------------------------------------------------------- per frame */

  /**
   * `manual` is the test clock: effects age by the simulated time, but the camera is settled and the
   * stop-motion beat holds still, so screenshots are stable. `paused` freezes everything but the
   * breathing of the cloth.
   */
  render(alpha: number, deltaMs: number, mode: RenderMode = 'live') {
    const dt = (mode === 'manual' ? deltaMs : Math.min(deltaMs, 100)) / 1000;
    if (mode === 'manual') {
      this.camera.reset(this.world);
      for (const m of this.pendingMuzzles) this.muzzle(m.x, m.y, m.angle, m.size);
      this.pendingMuzzles.length = 0;
    }
    if (mode !== 'paused') {
      const frozen = mode === 'live' && this.camera.update(dt, this.world);
      this.floaters.update(dt, this.beat);
      if (frozen) return;
      for (let i = this.pendingMuzzles.length - 1; i >= 0; i--) {
        const m = this.pendingMuzzles[i]!;
        m.delay -= dt;
        if (m.delay <= 0) {
          this.muzzle(m.x, m.y, m.angle, m.size);
          this.pendingMuzzles.splice(i, 1);
        }
      }
      this.foam.update(dt);
      this.particles.update(dt);
    }
    let onBeat = false;
    if (mode !== 'manual') {
      this.beatClock += dt;
      onBeat = this.beatClock >= 1 / PRESENT_FPS;
      if (onBeat) {
        this.beatClock %= 1 / PRESENT_FPS;
        this.beat += 1;
        if (!this.options.reducedMotion) this.swayWaves();
      }
    }
    if (this.gameWorld) this.syncWorld(this.gameWorld, alpha, dt, mode, onBeat);
  }

  private syncWorld(world: World, alpha: number, dt: number, mode: RenderMode, onBeat: boolean) {
    const seen = new Set<number>();
    for (const ship of [world.player, ...world.enemies]) {
      seen.add(ship.id);
      const view = this.shipViews.get(ship.id) ?? this.createShipView(ship);
      this.syncShip(ship, view, alpha, mode === 'paused' ? 0 : dt, world);
      if (onBeat && mode === 'live') this.emitShipEffects(ship, world);
    }
    for (const id of this.shipViews.keys()) if (!seen.has(id)) this.removeShipView(id);
    this.syncProjectiles(world, alpha);
    this.syncAims(world, alpha);
  }

  private syncShip(ship: Ship, view: ShipView, alpha: number, dt: number, world: World) {
    const x = ship.prevX + (ship.x - ship.prevX) * alpha;
    const y = ship.prevY + (ship.y - ship.prevY) * alpha;
    const heading = ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha;
    const hand = this.options.reducedMotion ? 0 : 1;
    const jx = jitter(this.beat, ship.id) * 0.8 * hand;
    const jr = jitter(ship.id, this.beat) * 0.02 * hand;
    // Loose fibres change on every third beat: a gentle boil, while the cloth itself stays put.
    const take = hand * Math.floor((this.beat + ship.id) / 3);
    const cloth = this.kit.ship(ship.kind, damageStage(ship.hp, ship.maxHp, ship.alive), take);
    if (view.hull.texture !== cloth.hull) {
      view.hull.texture = view.hullSide.texture = cloth.hull;
      view.sails.texture = view.sailSide.texture = view.sailShadow.texture = cloth.sails;
      view.shadow.texture = cloth.shadow;
    }
    const spring = Math.exp(-dt * 14);
    view.recoilX *= spring;
    view.recoilY *= spring;
    const hx = x + jx + view.recoilX;
    const hy = y + jx + view.recoilY;
    view.hitFlash = Math.max(0, view.hitFlash - dt);

    // Sinking: settles, tilts, takes the colour of the water and shrinks away, beat by beat.
    const sunk = ship.alive ? 0 : Math.ceil(clamp(ship.sinkingFor / SINK_SECONDS, 0, 1) * SINK_SECONDS * PRESENT_FPS) / Math.ceil(SINK_SECONDS * PRESENT_FPS);
    if (!ship.alive && !view.sinking) {
      // A wreck goes under the ships that are still sailing, not over them.
      view.sinking = true;
      this.layers.ships.setChildIndex(view.body, 0);
    }
    const height = 1 - sunk;
    const wet = blend(0xffffff, 0xc4e6ee, sunk);
    view.hull.tint = view.sails.tint = view.hitFlash > 0 ? 0xffb4a8 : wet;
    view.hullSide.tint = view.sailSide.tint = blend(SIDE_TINT, 0x2c6478, sunk);
    const { shadowX, shadowY } = STAGE_LIGHT;
    const pose = (sprite: Sprite, dx: number, dy: number, twist = 0) => {
      const d = turnVector(this.turn, dx, dy);
      sprite.position.set(hx + d.x, hy + d.y);
      sprite.rotation = heading + Math.PI / 2 + jr + sunk * 0.5 + twist;
      sprite.scale.set(1 - sunk * sunk * 0.8);
    };
    // Sails sit loosely on the mast: they lag the hull by a hand-placed degree or two.
    const luff = jitter(this.beat + 5, ship.id) * 0.03 * hand;
    pose(view.shadow, SHEET.float * shadowX * height, SHEET.float * shadowY * height);
    pose(view.hullSide, SHEET.hull * 0.35 * height, SHEET.hull * height);
    pose(view.hull, 0, 0);
    pose(view.sailShadow, SHEET.rig * shadowX, SHEET.rig * shadowY + SHEET.sail, luff);
    pose(view.sailSide, SHEET.sail * 0.35, SHEET.sail - 1, luff);
    pose(view.sails, 0, -1, luff);
    view.body.visible = view.shadow.visible = sunk < 1;

    const at = toStage(this.arena, this.turn, x, y);
    const lift = this.barLift(heading);
    this.syncBar(ship, view, at.x, at.y - lift);
    if (ship.kind === 'player') {
      this.playerRing.visible = ship.alive;
      this.playerRing.position.set(x, y);
    } else if (ship.kind === 'chaser') {
      this.syncRamWarning(ship, view, at.x, at.y - lift, world);
    }
  }

  /** How far up the screen a ship reaches on this heading: its bow must stay clear of the bar. */
  private barLift(heading: number) {
    const angle = heading + fieldRotation(this.turn);
    return REACH.gap + Math.hypot(REACH.along * Math.sin(angle), REACH.across * Math.cos(angle));
  }

  /** Health bar straight above the ship on screen, whichever way the field lies. (x, y) is its place in stage space. */
  private syncBar(ship: Ship, view: ShipView, x: number, y: number) {
    view.bar.visible = ship.alive;
    if (!ship.alive) return;
    const isPlayer = ship.kind === 'player';
    const { width } = isPlayer ? BARS.player : BARS.enemy;
    const ratio = clamp(ship.hp / ship.maxHp, 0, 1);
    const color = !isPlayer ? FELT.red : ratio > 0.5 ? FELT.green : ratio > 0.25 ? FELT.amber : FELT.red;
    const level = Math.ceil(ratio * BAR_STEPS);
    view.barBacking.texture = this.kit.barBacking(width);
    view.barStrip.visible = level > 0;
    if (level > 0) view.barStrip.texture = this.kit.barStrip(width, color, level);
    view.barStrip.position.set(-width / 2 - STRIP.pad, -STRIP.height / 2);
    const reach = (width / 2 + 4) * this.labelScale;
    const { left, right, top } = this.view;
    view.bar.scale.set(this.labelScale);
    // Never off the screen: near the top edge the bar slides down over the ship.
    view.bar.position.set(clamp(x, left + reach, right - reach), Math.max(y, top + 10 * this.labelScale));
  }

  /** Wake, smoke and flames, one hand-placed piece per beat. */
  private emitShipEffects(ship: Ship, world: World) {
    const { x, y, heading } = ship;
    const hand = (k: number) => ({ x: x + jitter(this.beat, ship.id + k), y: y + jitter(ship.id, this.beat + k) });
    if (!ship.alive) {
      // Bubbles and floating planks while the wreck goes under.
      if (ship.sinkingFor >= SINK_SECONDS * 0.8) return;
      const bx = x + jitter(this.beat, ship.id) * 40;
      const by = y + jitter(ship.id, this.beat) * 40;
      this.ripple(bx, by, 0.5, 0.15, 0.55);
      if (this.beat % 3 === 0) this.debris(bx, by, 1);
      return;
    }
    if (world.phase !== 'running') return;
    if (ship.speed > 20) {
      this.foam.emit({
        texture: this.kit.tuft(this.beat),
        rotation: this.beat * 1.3,
        x: x - Math.cos(heading) * HULL.stern + jitter(this.beat, ship.id) * 10,
        y: y - Math.sin(heading) * HULL.stern + jitter(ship.id, this.beat) * 10,
        life: 0.9,
        scaleFrom: 0.4,
        scaleTo: 0.8 + ship.speed / 220,
        tint: FELT.foam,
      });
    }
    const stage = damageStage(ship.hp, ship.maxHp, true);
    const up = turnVector(this.turn, 0, -18);
    if (stage >= 1) {
      const p = hand(3);
      this.puff(x + (p.x - x) * 16, y + (p.y - y) * 16, FELT.smoke, up.x, up.y, 1, 0.4, 1.3);
    }
    if (stage === 2) {
      const p = hand(0);
      // Flames burn upwards on screen, so they undo the turn of the field.
      this.particles.emit({ texture: this.kit.flame(this.beat), x: x + (p.x - x) * 12, y: y + (p.y - y) * 12, life: 0.17, scaleFrom: 0.9, rotation: -fieldRotation(this.turn), shrink: false });
    }
  }

  /** Chasers show a "!" above their bar once they are close enough to commit to a ram. Stage coordinates. */
  private syncRamWarning(ship: Ship, view: ShipView, x: number, y: number, world: World) {
    const p = world.player;
    const close = ship.alive && p.alive && world.phase === 'running' && Math.hypot(p.x - ship.x, p.y - ship.y) < RAM_WARNING_DISTANCE;
    if (!close) {
      if (view.alert) view.alert.visible = false;
      return;
    }
    view.alert ??= this.layers.overlay.addChild(new Sprite({ anchor: 0.5 }));
    view.alert.texture = this.kit.alert;
    view.alert.visible = true;
    const bob = this.options.reducedMotion ? 0 : this.beat % 2;
    view.alert.position.set(x, Math.max(y - 24 * this.labelScale - bob * 4, this.view.top + 34 * this.labelScale));
    view.alert.scale.set((1 + bob * 0.12) * this.labelScale);
  }

  private syncProjectiles(world: World, alpha: number) {
    const live = new Set<number>();
    for (const shot of world.projectiles) {
      live.add(shot.id);
      const { ball, trail } = this.acquireShot(shot.id);
      const x = shot.prevX + (shot.x - shot.prevX) * alpha;
      const y = shot.prevY + (shot.y - shot.prevY) * alpha;
      // The simulation starts a shot inside the hull; it shows once it is out of the muzzle.
      const weapon = shot.weapon === 'enemy' ? world.config.shooter.weapon : shot.weapon === 'front' ? world.config.player.front : world.config.player.broadside;
      const muzzle = (shot.weapon === 'left' || shot.weapon === 'right' ? HULL.side : HULL.bow) - this.muzzleDistance(shot.weapon);
      const flown = (weapon.projectileLifetime - shot.ttl) * weapon.projectileSpeed - muzzle;
      ball.visible = flown >= 0;
      trail.visible = flown > 6;
      ball.texture = this.kit.ball(shot.owner);
      ball.position.set(x, y);
      trail.texture = this.kit.trail(this.options.reducedMotion ? 0 : this.beat + shot.id);
      trail.position.set(x, y);
      trail.rotation = Math.atan2(shot.vy, shot.vx);
      trail.scale.x = Math.min(1, flown / TRAIL_BOX.x);
    }
    for (const id of this.shots.keys()) if (!live.has(id)) this.releaseShot(id);
  }

  /** Shooters telegraph their next shot with a red thread and a ring that closes around the player. */
  private syncAims(world: World, alpha: number) {
    const p = world.player;
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const py = p.prevY + (p.y - p.prevY) * alpha;
    let used = 0;
    for (const e of world.enemies) {
      // The simulation only lets the cooldown run below the windup while the shooter has a clear aim.
      if (e.kind !== 'shooter' || !e.alive || !p.alive || world.phase !== 'running' || e.cooldowns.front > SHOOTER_WINDUP_SEC) continue;
      let aim = this.aims[used];
      if (!aim) {
        aim = { thread: new TilingSprite({ texture: this.kit.aimThread, height: AIM_THREAD_HEIGHT, anchor: { x: 0, y: 0.5 } }), reticle: new Sprite({ anchor: 0.5 }) };
        this.layers.fieldOverlay.addChild(aim.thread, aim.reticle);
        this.aims.push(aim);
      }
      used += 1;
      const ex = e.prevX + (e.x - e.prevX) * alpha;
      const ey = e.prevY + (e.y - e.prevY) * alpha;
      const angle = Math.atan2(py - ey, px - ex);
      const { thread, reticle } = aim;
      thread.visible = reticle.visible = true;
      thread.texture = this.kit.aimThread;
      thread.tileScale.set(1 / this.kit.unit);
      thread.position.set(ex + Math.cos(angle) * HULL.bow, ey + Math.sin(angle) * HULL.bow);
      thread.rotation = angle;
      thread.width = Math.max(1, Math.hypot(px - ex, py - ey) - HULL.bow - 30);
      const ready = Math.max(0, e.cooldowns.front) / SHOOTER_WINDUP_SEC;
      reticle.texture = this.kit.reticle;
      reticle.position.set(px, py);
      reticle.scale.set((30 + ready * 26) / RETICLE_RADIUS);
      reticle.rotation = e.id;
    }
    for (const aim of this.aims.slice(used)) aim.thread.visible = aim.reticle.visible = false;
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
    return { ships: this.shipViews.size, projectiles: this.shots.size, particles: this.particles.count + this.foam.count };
  }

  destroy() {
    if (this.densityTimer) clearTimeout(this.densityTimer);
    this.shipViews.clear();
    this.shots.clear();
    this.freeShots.length = 0;
    this.pendingMuzzles.length = 0;
    this.foam.destroy();
    this.particles.destroy();
    this.viewport.destroy({ children: true });
    if (this.nextKit) this.release(this.nextKit);
    this.release(this.kit);
  }
}
