import { BitmapText, Container, Graphics, Sprite, Texture, TilingSprite, type Application } from 'pixi.js';
import { DEFAULT_GAMEPLAY, type IslandConfig } from '../config/gameplay';
import type { GameAssets } from '../assets/loadGameAssets';
import type { GameEvent, Ship, World } from '../simulation/types';
import { wrapAngle } from '../simulation/math';
import { getSharedFelt } from '../../ui/feltTexture';
import { createFeltFilter, createPuffFilter, type FeltFilter } from './filters/felt';
import { ParticleSystem } from './effects';
import { Camera, ensureLabelFont, FloatingText, LABEL_FONT } from './juice';
import { damageStage, FELT, SHIP_COLOR, shipFrame } from './palette';
import { circlePoints, roundedRectPoints, stitchPolyline } from './stitch';
import { fitWorld, PRESENT_FPS, WORLD_HEIGHT, WORLD_WIDTH } from './stage';

interface ShipView {
  hull: Sprite;
  shadow: Sprite;
  bar: Container;
  barFill: Graphics;
  lastHp: number;
  hitFlash: number;
  /** Hull recoil offset after firing (springs back to 0). */
  recoilX: number;
  recoilY: number;
  /** Chaser "!" warning shown when it commits to a ram. */
  alert: BitmapText | null;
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

const BAR = { player: { width: 64, offset: 46 }, enemy: { width: 48, offset: 42 } } as const;

/** Small deterministic hash → [-0.5, 0.5): stop-motion "hand placement" jitter that tests can reproduce. */
const jitter = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

/**
 * Imperative PixiJS view of the simulation. It reads the World each frame and never writes to it;
 * React only creates/destroys it. Visual details advance on a 12 fps stop-motion beat while poses
 * are interpolated every display frame, so gameplay reads smoothly at 60 FPS.
 */
export class BattleRenderer {
  private readonly viewport = new Container({ label: 'viewport' });
  private readonly world = new Container({ label: 'world' });
  private readonly layers = {
    water: new Container({ label: 'water' }),
    shadows: new Container({ label: 'shadows' }),
    markers: new Container({ label: 'markers' }),
    props: new Container({ label: 'props' }),
    ships: new Container({ label: 'ships' }),
    shots: new Container({ label: 'projectiles' }),
    overlay: new Container({ label: 'overlay' }),
  };
  private readonly felt: FeltFilter = createFeltFilter();
  private readonly waves = new Graphics();
  private readonly trails = new Graphics();
  private readonly telegraphs = new Graphics();
  private readonly playerRing = new Graphics();
  private readonly particles = new ParticleSystem();
  private readonly ownedTextures: Texture[] = [];
  private readonly puffTexture: Texture;
  private readonly ringTexture: Texture;
  private readonly waterTexture: Texture;
  private readonly shipViews = new Map<number, ShipView>();
  private readonly shotSprites = new Map<number, Sprite>();
  private readonly freeShotSprites: Sprite[] = [];
  private readonly waveMarks: Array<{ x: number; y: number; w: number }>;
  private gameWorld: World | null = null;
  private beatClock = 0;
  private beat = 0;
  private readonly camera: Camera;
  private readonly floaters: FloatingText;
  private readonly pendingMuzzles: PendingMuzzle[] = [];
  private scale = 1;

  constructor(
    private readonly app: Application,
    private readonly assets: GameAssets | null,
    private readonly reducedMotion: boolean,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const g = canvas.getContext('2d');
    if (g) {
      g.fillStyle = '#3aa3c2';
      g.fillRect(0, 0, 256, 256);
      g.globalCompositeOperation = 'soft-light';
      g.drawImage(getSharedFelt(), 0, 0);
      g.drawImage(getSharedFelt(), 0, 0);
    }
    this.waterTexture = Texture.from(canvas);
    ensureLabelFont();
    this.camera = new Camera(!reducedMotion);
    this.floaters = new FloatingText(reducedMotion);
    this.puffTexture = this.generate(new Graphics().circle(0, 0, 10).fill(0xffffff));
    const ring = new Graphics();
    stitchPolyline(ring, circlePoints(0, 0, 18, 28), 5, 4);
    ring.stroke({ width: 2.5, color: 0xffffff, cap: 'round' });
    this.ringTexture = this.generate(ring);

    // Deterministic wave stitches (seeded by index, not Math.random): stable visual baselines.
    this.waveMarks = Array.from({ length: 34 }, (_, i) => ({
      x: (jitter(i, 1) + 0.5) * WORLD_WIDTH,
      y: (jitter(i, 2) + 0.5) * WORLD_HEIGHT,
      w: 26 + (jitter(i, 3) + 0.5) * 40,
    }));

    this.layers.water.addChild(new TilingSprite({ texture: this.waterTexture, width: WORLD_WIDTH, height: WORLD_HEIGHT }), this.waves);
    this.layers.shadows.alpha = 0.3;
    this.layers.props.filters = [createPuffFilter()];
    this.layers.shots.addChild(this.trails);
    this.layers.markers.addChild(this.playerRing);
    this.layers.overlay.addChild(this.telegraphs);
    this.layers.props.addChild(this.layers.ships);

    this.world.addChild(this.layers.water, this.layers.shadows, this.layers.markers, this.layers.props, this.layers.shots, this.particles.container);
    this.world.filters = [this.felt.filter];
    this.layers.overlay.addChild(this.floaters.container);
    this.viewport.addChild(this.world, this.camera.flash, this.layers.overlay);
    app.stage.addChild(this.viewport);

    this.felt.setEnabled({ felt: true, boil: !reducedMotion });
    this.buildScenery(DEFAULT_GAMEPLAY.arena.islands);
    this.drawWaves();
    this.resize(app.screen.width, app.screen.height);
  }

  private generate(graphic: Graphics): Texture {
    const texture = this.app.renderer.generateTexture({ target: graphic, resolution: 2, antialias: true });
    graphic.destroy();
    this.ownedTextures.push(texture);
    return texture;
  }

  /* --------------------------------------------------------------- scenery */

  private buildScenery(islands: readonly IslandConfig[]) {
    const shallows = new Graphics();
    const seams = new Graphics();
    for (const island of islands) {
      shallows.roundRect(island.x - 34, island.y - 34, island.width + 68, island.height + 68, island.cornerRadius + 34).fill({ color: FELT.shallows, alpha: 0.75 });
      stitchPolyline(seams, roundedRectPoints(island.x - 24, island.y - 24, island.width + 48, island.height + 48, island.cornerRadius + 24));
    }
    seams.stroke({ width: 2.5, color: FELT.thread, alpha: 0.8, cap: 'round' });
    this.layers.water.addChild(shallows, seams);
    if (!this.assets) return;

    const { tile } = this.assets;
    for (const island of islands) {
      const texture = island.look === 'grass' ? tile(320, 0, 256, 256) : tile(0, 0, 192, 192);
      const cx = island.x + island.width / 2;
      const cy = island.y + island.height / 2;
      this.addProp(texture, cx, cy, island.width * 1.06, island.height * 1.06, 6);
      const decorate = (tx: number, ty: number, fx: number, fy: number, size = 64, lift = 12) =>
        this.addProp(tile(tx, ty), island.x + island.width * fx, island.y + island.height * fy, size, size, lift);
      if (island.look === 'grass') {
        decorate(384, 256, 0.78, 0.2);
        decorate(448, 256, 0.22, 0.8);
        decorate(64, 256, 0.72, 0.74, 52, 8);
      } else {
        decorate(320, 256, 0.35, 0.35, 56);
        decorate(128, 192, 0.66, 0.66, 44, 8);
      }
    }
  }

  private addProp(texture: Texture, x: number, y: number, width: number, height: number, lift: number) {
    const sprite = new Sprite({ texture, anchor: 0.5, x, y, width, height });
    const shadow = new Sprite({ texture, anchor: 0.5, x: x + lift * 0.7, y: y + lift, width, height, tint: 0x0b1620 });
    this.layers.shadows.addChild(shadow);
    this.layers.props.addChildAt(sprite, this.layers.props.getChildIndex(this.layers.ships));
  }

  private drawWaves() {
    const g = this.waves.clear();
    const pose = this.beat % 3;
    for (const mark of this.waveMarks) {
      const dx = Math.sin(pose * 2.1 + mark.y) * 6;
      for (let i = 0; i < 4; i++) {
        const t0 = i / 4;
        const t1 = t0 + 0.14;
        const point = (t: number) => [mark.x + dx + mark.w * t, mark.y - Math.sin(t * Math.PI) * 6] as const;
        const [ax, ay] = point(t0);
        const [bx, by] = point(t1);
        g.moveTo(ax, ay).lineTo(bx, by);
      }
    }
    g.stroke({ width: 3, color: FELT.foam, alpha: 0.5, cap: 'round' });
  }

  /* --------------------------------------------------------------- world binding */

  setWorld(world: World | null) {
    this.gameWorld = world;
    for (const id of [...this.shipViews.keys()]) this.removeShipView(id);
    for (const id of [...this.shotSprites.keys()]) this.releaseShot(id);
    this.particles.clear();
    this.floaters.clear();
    this.pendingMuzzles.length = 0;
    this.camera.reset(this.world);
  }

  private createShipView(ship: Ship): ShipView {
    const color = SHIP_COLOR[ship.kind];
    const texture = this.assets?.frames[shipFrame(color, 0)] ?? Texture.WHITE;
    const hull = new Sprite({ texture, anchor: 0.5 });
    const shadow = new Sprite({ texture, anchor: 0.5, tint: 0x0b1620 });
    const isPlayer = ship.kind === 'player';
    const width = isPlayer ? BAR.player.width : BAR.enemy.width;
    const bar = new Container({ label: `hp-${ship.id}` });
    const back = new Graphics().roundRect(-width / 2 - 3, -6, width + 6, 12, 6).fill(FELT.threadDark);
    const barFill = new Graphics();
    const seam = new Graphics();
    stitchPolyline(seam, roundedRectPoints(-width / 2, -3.5, width, 7, 3.5, 4), 4, 3);
    seam.stroke({ width: 1.2, color: FELT.thread, alpha: 0.9 });
    bar.addChild(back, barFill, seam);
    this.layers.shadows.addChild(shadow);
    this.layers.ships.addChild(hull);
    this.layers.overlay.addChild(bar);
    const view: ShipView = { hull, shadow, bar, barFill, lastHp: -1, hitFlash: 0, recoilX: 0, recoilY: 0, alert: null };
    this.shipViews.set(ship.id, view);
    return view;
  }

  private removeShipView(id: number) {
    const view = this.shipViews.get(id);
    if (!view) return;
    view.hull.destroy();
    view.shadow.destroy();
    view.bar.destroy({ children: true });
    view.alert?.destroy();
    this.shipViews.delete(id);
  }

  private acquireShot(id: number, texture: Texture): Sprite {
    let sprite = this.shotSprites.get(id);
    if (sprite) return sprite;
    sprite = this.freeShotSprites.pop() ?? new Sprite({ anchor: 0.5 });
    sprite.texture = texture;
    sprite.visible = true;
    if (!sprite.parent) this.layers.shots.addChild(sprite);
    this.shotSprites.set(id, sprite);
    return sprite;
  }

  private releaseShot(id: number) {
    const sprite = this.shotSprites.get(id);
    if (!sprite) return;
    sprite.visible = false;
    this.freeShotSprites.push(sprite);
    this.shotSprites.delete(id);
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
            for (let i = 0; i < count; i++) {
              const k = (half - i) * spacing;
              this.queueMuzzle(i * 0.05, e.x + Math.cos(heading) * k, e.y + Math.sin(heading) * k, e.angle, 0.85);
            }
          } else {
            this.muzzle(e.x, e.y, e.angle, isPlayer ? 1 : 0.8);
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
          this.floaters.spawn(onPlayer ? `-${e.damage}` : `${e.damage}`, e.x + jitter(e.x, e.y) * 16, e.y - 22, onPlayer ? 0xff8a7a : FELT.thread, { size: onPlayer ? 1.05 : 0.85 });
          if (onPlayer) {
            const p = this.gameWorld?.player;
            this.camera.shake(0.28, 6, p ? Math.atan2(p.y - e.y, p.x - e.x) : undefined);
          }
          break;
        }
        case 'splash':
          this.particles.emit({ texture: this.ringTexture, x: e.x, y: e.y, life: 0.6, scaleFrom: 0.3, scaleTo: 1.1, tint: FELT.foam, alpha: 0.9 });
          for (let i = 0; i < 3; i++) this.puff(e.x, e.y, FELT.foam, jitter(e.x, i) * 50, jitter(e.y, i) * 50, 0.4, 0.3, 0.7);
          break;
        case 'islandImpact':
          for (let i = 0; i < 4; i++) this.puff(e.x, e.y, 0xe8c98e, jitter(e.x, i) * 80, jitter(e.y, i) * 80, 0.45, 0.4, 0.9);
          break;
        case 'destroyed': {
          this.explode(e.x, e.y, 1);
          const view = this.shipViews.get(e.shipId);
          if (view) view.hitFlash = 0.2;
          if (e.byPlayer) {
            this.camera.hitStop(0.07, 0.1);
            this.camera.shake(0.35, 6);
            const target = this.toWorld(this.app.screen.width - 230, 34);
            this.floaters.spawn('+1', e.x, e.y - 30, FELT.amber, { size: 1.5, target });
          }
          break;
        }
        case 'chaserRammed': {
          this.explode(e.x, e.y, 1.25);
          const p = this.gameWorld?.player;
          this.camera.hitStop(0.09, 0.18);
          this.camera.shake(0.45, 10, p ? Math.atan2(p.y - e.y, p.x - e.x) : undefined);
          this.floaters.spawn(`-${e.damage}`, e.x, e.y - 26, 0xff8a7a, { size: 1.3 });
          break;
        }
        case 'spawned':
          this.particles.emit({ texture: this.ringTexture, x: e.x, y: e.y, life: 0.9, scaleFrom: 0.6, scaleTo: 2.2, tint: FELT.foam, alpha: 0.9 });
          break;
        default:
          break;
      }
    }
  }

  private recoil(shipId: number, angle: number, distance: number) {
    const view = this.shipViews.get(shipId);
    if (!view || this.reducedMotion) return;
    view.recoilX -= Math.cos(angle) * distance;
    view.recoilY -= Math.sin(angle) * distance;
  }

  private queueMuzzle(delay: number, x: number, y: number, angle: number, size: number) {
    if (delay <= 0) this.muzzle(x, y, angle, size);
    else this.pendingMuzzles.push({ delay, x, y, angle, size });
  }

  /** Muzzle flash, a bright pop and slow lingering smoke drifting along the shot. */
  private muzzle(x: number, y: number, angle: number, size: number) {
    const frames = this.assets?.frames;
    if (frames?.explosion_3) this.particles.emit({ texture: frames.explosion_3, x, y, life: 0.1, scaleFrom: 0.62 * size, scaleTo: 0.4 * size, rotation: angle });
    this.particles.emit({ texture: this.puffTexture, x, y, life: 0.12, scaleFrom: 0.9 * size, scaleTo: 1.3 * size, tint: 0xfff4c8 });
    for (let i = 0; i < 3; i++) {
      const spread = (i - 1) * 0.35 + jitter(x, i) * 0.2;
      const speed = 34 + i * 14;
      this.particles.emit({
        texture: this.puffTexture,
        x: x + Math.cos(angle) * 6,
        y: y + Math.sin(angle) * 6,
        vx: Math.cos(angle + spread) * speed,
        vy: Math.sin(angle + spread) * speed,
        life: 1 + i * 0.2,
        scaleFrom: 0.45 * size,
        scaleTo: (1.5 + i * 0.25) * size,
        tint: 0xd8cfc0,
        alpha: 0.7,
        drag: 1.4,
      });
    }
  }

  private puff(x: number, y: number, tint: number, vx: number, vy: number, life: number, from: number, to: number) {
    this.particles.emit({ texture: this.puffTexture, x, y, vx, vy, life, scaleFrom: from, scaleTo: to, tint, drag: 3 });
  }

  private debris(x: number, y: number, count: number) {
    const frames = this.assets?.frames;
    if (!frames) return;
    for (let i = 0; i < count; i++) {
      const piece = frames[`wood_${(Math.abs(Math.floor(x + y + i)) % 4) + 1}`];
      if (piece) this.particles.emit({ texture: piece, x, y, vx: jitter(x, i + 7) * 260, vy: jitter(y, i + 9) * 260, spin: jitter(x, y) * 10, life: 0.9, drag: 2.5 });
    }
  }

  private explode(x: number, y: number, size: number) {
    const frames = this.assets?.frames;
    if (frames?.explosion_1 && frames.explosion_2 && frames.explosion_3) {
      this.particles.emit({ texture: frames.explosion_1, frames: [frames.explosion_1, frames.explosion_2, frames.explosion_3], frameRate: PRESENT_FPS, x, y, life: 0.32, scaleFrom: size, scaleTo: size * 1.1 });
    }
    for (let i = 0; i < 8; i++) this.puff(x, y, i % 3 === 0 ? FELT.smoke : FELT.thread, jitter(x, i) * 160, jitter(y, i) * 160, 0.9, 0.6 * size, 1.8 * size);
    // Shock ring on the water and a second, wider foam ring a beat later.
    this.particles.emit({ texture: this.ringTexture, x, y, life: 0.5, scaleFrom: 0.8 * size, scaleTo: 3 * size, tint: FELT.thread, alpha: 0.9 });
    this.particles.emit({ texture: this.ringTexture, x, y, life: 1.1, scaleFrom: 0.5 * size, scaleTo: 4.2 * size, tint: FELT.foam, alpha: 0.6 });
    this.debris(x, y, 7);
  }

  /* --------------------------------------------------------------- per frame */

  /**
   * @param manual Manual-clock render (tests): effects age by the simulated time, but the camera is
   * settled and the stop-motion beat holds still, so screenshots are stable and deterministic.
   */
  render(alpha: number, deltaMs: number, manual = false) {
    const dt = (manual ? deltaMs : Math.min(deltaMs, 100)) / 1000;
    if (manual) {
      this.camera.reset(this.world);
      for (const m of this.pendingMuzzles) this.muzzle(m.x, m.y, m.angle, m.size);
      this.pendingMuzzles.length = 0;
      deltaMs = 0;
    }
    const frozen = deltaMs > 0 && this.camera.update(dt, this.world);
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
    this.particles.update(dt);
    this.beatClock += deltaMs;
    const onBeat = this.beatClock >= 1000 / PRESENT_FPS;
    if (onBeat) {
      this.beatClock = 0;
      this.beat += 1;
      if (!this.reducedMotion) {
        this.felt.step();
        this.drawWaves();
      }
    }

    const world = this.gameWorld;
    if (!world) return;
    const ships = [world.player, ...world.enemies];
    const seen = new Set<number>();
    for (const ship of ships) {
      seen.add(ship.id);
      const view = this.shipViews.get(ship.id) ?? this.createShipView(ship);
      this.syncShip(ship, view, alpha, dt, onBeat, world);
    }
    for (const id of [...this.shipViews.keys()]) if (!seen.has(id)) this.removeShipView(id);
    this.syncProjectiles(world, alpha);
    this.drawTelegraphs(world, alpha);
  }

  private syncShip(ship: Ship, view: ShipView, alpha: number, dt: number, onBeat: boolean, world: World) {
    const x = ship.prevX + (ship.x - ship.prevX) * alpha;
    const y = ship.prevY + (ship.y - ship.prevY) * alpha;
    const heading = ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha;
    const hand = this.reducedMotion ? 0 : 1;
    const jx = jitter(this.beat, ship.id) * 0.8 * hand;
    const jr = jitter(ship.id, this.beat) * 0.02 * hand;
    const stage = damageStage(ship.hp, ship.maxHp, ship.alive);
    const texture = this.assets?.frames[shipFrame(SHIP_COLOR[ship.kind], stage)];
    if (texture && view.hull.texture !== texture) {
      view.hull.texture = texture;
      view.shadow.texture = texture;
    }
    const spring = Math.exp(-dt * 14);
    view.recoilX *= spring;
    view.recoilY *= spring;
    view.hull.position.set(x + jx + view.recoilX, y + jx + view.recoilY);
    view.hull.rotation = heading + Math.PI / 2 + jr;
    view.hitFlash = Math.max(0, view.hitFlash - dt);
    view.hull.tint = view.hitFlash > 0 ? 0xffb4a8 : 0xffffff;

    if (!ship.alive) {
      // Sinking: settles, tilts and fades into the water.
      const t = Math.min(1, ship.sinkingFor / 1.6);
      view.hull.alpha = 1 - t * 0.85;
      view.hull.scale.set(1 - t * 0.25);
      view.hull.rotation += t * 0.5;
      view.bar.visible = false;
    } else {
      view.hull.alpha = 1;
      view.hull.scale.set(1);
      view.bar.visible = true;
    }
    view.shadow.position.set(view.hull.x + 8, view.hull.y + 11);
    view.shadow.rotation = view.hull.rotation;
    view.shadow.alpha = view.hull.alpha;
    view.shadow.scale.copyFrom(view.hull.scale);

    const isPlayer = ship.kind === 'player';
    const bar = isPlayer ? BAR.player : BAR.enemy;
    view.bar.position.set(x, y - bar.offset);
    if (view.lastHp !== ship.hp) {
      view.lastHp = ship.hp;
      const ratio = Math.max(0, ship.hp / ship.maxHp);
      const color = !isPlayer ? FELT.red : ratio > 0.5 ? FELT.green : ratio > 0.25 ? FELT.amber : FELT.red;
      view.barFill.clear().roundRect(-bar.width / 2, -3.5, Math.max(4, bar.width * ratio), 7, 3.5).fill(color);
    }

    if (isPlayer) {
      const ring = this.playerRing.clear();
      if (ship.alive) {
        stitchPolyline(ring, circlePoints(x, y, 34, 30), 5, 5);
        ring.stroke({ width: 2, color: FELT.thread, alpha: 0.55, cap: 'round' });
      }
    }

    if (ship.kind === 'chaser') this.syncRamWarning(ship, view, x, y, world);

    if (onBeat && !ship.alive && ship.sinkingFor < 1.2) {
      // Bubbles and floating planks while the wreck goes under.
      const bx = x + jitter(this.beat, ship.id) * 30;
      const by = y + jitter(ship.id, this.beat) * 30;
      this.particles.emit({ texture: this.ringTexture, x: bx, y: by, life: 0.5, scaleFrom: 0.12, scaleTo: 0.45, tint: FELT.foam, alpha: 0.85 });
      if (this.beat % 3 === 0) this.debris(bx, by, 1);
    }

    if (onBeat && ship.alive) {
      // Wake: foam puffs behind the stern, stronger with speed.
      if (ship.speed > 20) {
        const sx = x - Math.cos(heading) * ship.radius;
        const sy = y - Math.sin(heading) * ship.radius;
        this.particles.emit({ texture: this.puffTexture, x: sx, y: sy, life: 0.8, scaleFrom: 0.35, scaleTo: 0.9 + ship.speed / 200, tint: FELT.foam, alpha: 0.55 });
      }
      if (stage >= 1) this.puff(x + jitter(this.beat, ship.id + 3) * 16, y + jitter(ship.id, this.beat + 3) * 16, FELT.smoke, 0, -18, 1, 0.4, 1.3);
      const fire = this.assets?.frames[this.beat % 2 ? 'fire_1' : 'fire_2'];
      if (stage === 2 && fire) this.particles.emit({ texture: fire, x: x + jitter(this.beat, ship.id) * 12, y: y + jitter(ship.id, this.beat) * 12, life: 1 / PRESENT_FPS + 0.01, scaleFrom: 0.9 });
    }
  }

  /** Chasers show a stitched "!" once they are close enough to commit to a ram. */
  private syncRamWarning(ship: Ship, view: ShipView, x: number, y: number, world: World) {
    const p = world.player;
    const close = ship.alive && p.alive && world.phase === 'running' && Math.hypot(p.x - ship.x, p.y - ship.y) < RAM_WARNING_DISTANCE;
    if (!close) {
      if (view.alert) view.alert.visible = false;
      return;
    }
    if (!view.alert) {
      view.alert = new BitmapText({ text: '!', style: { fontFamily: LABEL_FONT, fontSize: 30 }, anchor: 0.5 });
      view.alert.tint = 0xff8a7a;
      this.layers.overlay.addChild(view.alert);
    }
    view.alert.visible = true;
    const bob = this.reducedMotion ? 0 : (this.beat % 2) * 4;
    view.alert.position.set(x, y - BAR.enemy.offset - 22 - bob);
    view.alert.scale.set(this.reducedMotion ? 1 : 1 + (this.beat % 2) * 0.15);
  }

  private syncProjectiles(world: World, alpha: number) {
    const ball = this.assets?.frames.cannon_ball ?? this.puffTexture;
    const live = new Set<number>();
    const trails = this.trails.clear();
    for (const shot of world.projectiles) {
      live.add(shot.id);
      const sprite = this.acquireShot(shot.id, ball);
      const x = shot.prevX + (shot.x - shot.prevX) * alpha;
      const y = shot.prevY + (shot.y - shot.prevY) * alpha;
      sprite.position.set(x, y);
      sprite.tint = shot.owner === 'enemy' ? 0x5a2a24 : 0xffffff;
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      const len = 40;
      stitchPolyline(trails, [[x, y], [x - (shot.vx / speed) * len, y - (shot.vy / speed) * len]], 6, 5);
    }
    trails.stroke({ width: 2.5, color: FELT.thread, alpha: 0.85, cap: 'round' });
    for (const id of [...this.shotSprites.keys()]) if (!live.has(id)) this.releaseShot(id);
  }

  /** Shooters telegraph their next shot with a red thread towards the player. */
  private drawTelegraphs(world: World, alpha: number) {
    const g = this.telegraphs.clear();
    const { shooter } = world.config;
    const p = world.player;
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const py = p.prevY + (p.y - p.prevY) * alpha;
    for (const e of world.enemies) {
      if (e.kind !== 'shooter' || !e.alive || world.phase !== 'running') continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > shooter.attackRange || e.cooldowns.front > 0.6) continue;
      const ex = e.prevX + (e.x - e.prevX) * alpha;
      const ey = e.prevY + (e.y - e.prevY) * alpha;
      stitchPolyline(g, [[ex, ey], [ex + ((px - ex) * 0.85), ey + ((py - ey) * 0.85)]], 4, 6);
      // Reticle on the player that tightens as the shot gets ready.
      const ready = Math.max(0, e.cooldowns.front) / 0.6;
      stitchPolyline(g, circlePoints(px, py, 26 + ready * 26, 22), 4, 4);
    }
    g.stroke({ width: 2, color: FELT.red, alpha: 0.7, cap: 'round' });
  }

  resize(width: number, height: number) {
    const { scale, x, y } = fitWorld(width, height);
    this.scale = scale;
    this.viewport.scale.set(scale);
    this.viewport.position.set(x, y);
    // No manual filterArea: PixiJS derives the filter bounds from the world, which stays correct
    // at any devicePixelRatio (a hand-made rectangle clipped the arena on high-DPR phones).
  }

  /** Converts a canvas-space point to arena units (used for input/debug overlays). */
  toWorld(screenX: number, screenY: number) {
    return { x: (screenX - this.viewport.x) / this.scale, y: (screenY - this.viewport.y) / this.scale };
  }

  stats(): RendererStats {
    return { ships: this.shipViews.size, projectiles: this.shotSprites.size, particles: this.particles.count };
  }

  destroy() {
    this.shipViews.clear();
    this.shotSprites.clear();
    this.freeShotSprites.length = 0;
    this.particles.destroy();
    this.pendingMuzzles.length = 0;
    this.viewport.destroy({ children: true });
    this.waterTexture.destroy(true);
    for (const texture of this.ownedTextures) texture.destroy(true);
    this.ownedTextures.length = 0;
  }
}
