import { HULL } from './clay/ships';
import { FORT_TOP, RING_RADIUS, type SmallName } from './clay/models';
import type { Clay } from '../config/islandKinds';
import { groundHeight } from '../simulation/terrain';
import type { GameEvent, Ship, ShipKind, World } from '../simulation/types';
import { BitSystem } from './effects';
import { Fleet, GUN_HEIGHT } from './fleet';
import { Camera, FloatingText } from './juice';
import { CLAY } from './palette';
import { jitter, type Table } from './table';
import { ROCK } from './things';

/** A shot or a blast that somebody sets off a little later. */
interface Fuse {
  delay: number;
  go: () => void;
}

const HULL_CRUMBS: Record<ShipKind, number> = { player: 0x9c5a30, chaser: 0x5a4654, shooter: 0x7d4327, sloop: 0x4a6a53, mortar: 0x6a5674, galleon: 0x4a3038 };
const CONFETTI = [0xf2b53a, 0xdf3f30, 0x74b944, 0x3d8fd8, 0xfaf0d8, 0x9a5cc0] as const;
const STONE = 0x9d9a9a;
/** Crumbs of every clay an island is made of: two colours each. */
const CLODS: Record<Clay, readonly [number, number]> = { sand: [CLAY.sand, 0xd3a566], turf: [0x7d5233, 0x86b04a], rock: [0x9a9ca4, 0x77747c], stone: [0xd3c6aa, 0xa99b82], wood: [0xb07a45, 0x8a5a31], leaf: [0x5aa648, 0x86c558], cloth: [0xf5ecd6, 0x2f78c4] };
/** Colour of the points by multiplier. */
export const COMBO_TINTS = [0xfff6e2, 0xffd84f, 0xffa52e, 0xff6a3c, 0xd77bff] as const;

/**
 * Turns the events of the simulation into clay: flashes, splashes, numbers and the shake of the camera.
 * It only reads the world.
 */
export class Feedback {
  /** Foam lies on the water; smoke, splinters and blasts fly over the ships. */
  readonly foam = new BitSystem(340);
  readonly bits = new BitSystem(620);
  readonly camera: Camera;
  readonly floaters: FloatingText;
  readonly fleet: Fleet;
  private readonly fuses: Fuse[] = [];
  world: World | null = null;

  constructor(
    private readonly table: Table,
    /** Score counter in field units: points fly there. */
    private readonly scoreTarget: () => { x: number; y: number },
    /** Kick of the gun of a fort and tremor of an island, drawn by the scenery. */
    private readonly nudgeSite: (island: number, seconds: number) => void,
  ) {
    this.camera = new Camera(!table.still);
    this.floaters = new FloatingText(table.still);
    this.fleet = new Fleet(this);
  }

  clear() {
    this.foam.clear();
    this.bits.clear();
    this.floaters.clear();
    this.fleet.clear();
    this.fuses.length = 0;
    this.camera.reset();
  }

  /** Everything that ages except the camera. */
  update(dt: number) {
    for (let i = this.fuses.length - 1; i >= 0; i--) {
      const fuse = this.fuses[i]!;
      fuse.delay -= dt;
      if (fuse.delay > 0) continue;
      this.fuses.splice(i, 1);
      fuse.go();
    }
    this.foam.update(dt);
    this.bits.update(dt);
  }

  /** Test clock: nothing waits. */
  flush() {
    for (const fuse of this.fuses.splice(0)) fuse.go();
  }

  private later(delay: number, go: () => void) {
    if (delay <= 0) go();
    else this.fuses.push({ delay, go });
  }

  private distance(x: number, y: number) {
    const p = this.world?.player;
    return p ? Math.hypot(p.x - x, p.y - y) : Infinity;
  }
  private angleFromPlayer(x: number, y: number) {
    const p = this.world?.player;
    return p ? Math.atan2(p.y - y, p.x - x) : undefined;
  }

  /* --------------------------------------------------------------- events → feedback */

  handle(events: readonly GameEvent[]) {
    for (const e of events) this.on(e);
  }

  private on(e: GameEvent) {
    const { camera, fleet, world } = this;
    switch (e.type) {
      case 'fired':
        this.fired(e);
        break;
      case 'shipHit': {
        const burning = e.cause === 'burn';
        fleet.squeeze(e.shipId, burning ? 0.09 : 0.17);
        if (burning) break; // the flames say it already
        this.crumbs(e.x, e.y, 6, HULL_CRUMBS[e.kind], 24);
        this.bits.emit({ piece: 'blast0', x: e.x, y: e.y, h: 26, life: 0.17, scaleFrom: 0.62, scaleTo: 0.5, rotation: jitter(e.x, 3) * 6, glow: 0.6, shrink: false });
        this.debris(e.x, e.y, 2);
        const onPlayer = e.kind === 'player';
        this.float(onPlayer ? `-${e.damage}` : `${e.damage}`, e.shipId, e.x, e.y, onPlayer ? 0xff6a55 : 0xfff6e2, onPlayer ? 1.05 : 0.85);
        if (onPlayer) camera.shake(0.28, 6, this.angleFromPlayer(e.x, e.y));
        break;
      }
      case 'splash':
        this.splash(e.x, e.y, 7);
        break;
      case 'islandImpact':
        this.struck(e.x, e.y, e.height, e.clay, e.island);
        if (e.thing && this.distance(e.x, e.y) < 260) camera.shake(0.12, 2.5, this.angleFromPlayer(e.x, e.y));
        break;
      case 'thingBroken':
        this.broken(e);
        break;
      case 'plundered':
        this.stars(e.x, e.y, 6);
        this.shock(e.x, e.y, 0.7, 12, 58);
        break;
      case 'aground': {
        // Sand comes up from under the keel, and everything on board slides forward.
        fleet.squeeze(e.shipId, 0.2);
        const player = e.kind === 'player';
        for (let i = 0; i < (player ? 9 : 5); i++) {
          const a = i * 2.4 + jitter(e.x, i) * 2;
          this.bits.emit({ piece: 'ball', x: e.x + Math.cos(a) * 12, y: e.y + Math.sin(a) * 12, h: 5, vx: Math.cos(a) * 58, vy: Math.sin(a) * 58, vh: 74 + jitter(i, e.y) * 60, fall: 330, life: 0.6, scaleFrom: 5.4, scaleTo: 3, tint: i % 3 ? CLAY.sand : CLAY.foam });
        }
        this.shock(e.x, e.y, 0.7, 16, 54);
        if (player) camera.shake(0.24, 5, this.angleFromPlayer(e.x, e.y));
        break;
      }
      case 'destroyed':
        fleet.squeeze(e.shipId, 0.2);
        // A chaser that rams blows itself up: 'chaserRammed' already shows that blast.
        if (e.cause !== 'collision') this.explode(e.x, e.y, e.kind === 'player' ? 1.35 : e.kind === 'galleon' ? 1.7 : e.elite ? 1.35 : 1);
        if (e.kind === 'player') {
          camera.hitStop(0.12, 0.2);
          camera.shake(0.6, 10);
        } else if (e.byPlayer) {
          camera.hitStop(e.elite ? 0.12 : 0.07, 0.1);
          camera.shake(0.35, e.elite ? 11 : 6);
        }
        break;
      case 'bossDefeated':
        // Three blasts along the hull, one after the other, and a rain of confetti.
        for (let i = 0; i < 5; i++) this.later(0.18 + i * 0.2, () => this.explode(e.x + jitter(i, e.x) * 130, e.y + jitter(e.y, i) * 90, 1.1 + (i % 2) * 0.3));
        this.later(1.1, () => this.confetti(e.x, e.y, 30));
        camera.hitStop(0.17, 0.25);
        camera.shake(0.9, 14);
        break;
      case 'chaserRammed':
        // The damage number comes with the 'shipHit' of the same step.
        this.explode(e.x, e.y, 1.25);
        camera.hitStop(0.09, 0.18);
        camera.shake(0.45, 10, this.angleFromPlayer(e.x, e.y));
        break;
      case 'spawned':
        this.shock(e.x, e.y, 0.9, 14, e.kind === 'galleon' ? 120 : 46);
        break;
      case 'scored': {
        const tint = e.reason === 'objective' || e.reason === 'bounty' ? CLAY.amber : COMBO_TINTS[Math.min(e.multiplier, COMBO_TINTS.length) - 1]!;
        this.sign(`+${e.points}`, e.x, e.y - 34, tint, 1.25 + e.multiplier * 0.12, true);
        break;
      }
      case 'dashed':
        camera.kick(e.angle, -6);
        this.shock(e.x, e.y, 0.5, 20, 60);
        for (let i = 0; i < 9; i++) {
          const back = e.angle + Math.PI + (i - 4) * 0.2;
          this.foam.emit({ piece: 'ball', x: e.x + Math.cos(back) * 50, y: e.y + Math.sin(back) * 50, h: 3, vx: Math.cos(back) * (130 - Math.abs(i - 4) * 14), vy: Math.sin(back) * (130 - Math.abs(i - 4) * 14), life: 0.67, scaleFrom: 11, scaleTo: 6, flat: 0.6, drag: 2.6, tint: CLAY.foam });
        }
        break;
      case 'rammed':
        fleet.squeeze(e.shipId, 0.25);
        this.debris(e.x, e.y, 9);
        this.crumbs(e.x, e.y, 10, HULL_CRUMBS[e.kind], 26);
        this.stars(e.x, e.y, 5);
        camera.hitStop(0.12, 0.12);
        camera.shake(0.4, 10, this.angleFromPlayer(e.x, e.y));
        break;
      case 'chaserCharge':
        this.shock(e.x, e.y, 0.5, 16, 50);
        break;
      case 'lobbed':
        if (e.source !== 'volcano') this.muzzle(e.fromX, e.fromY, Math.atan2(e.y - e.fromY, e.x - e.fromX), 1.1, 46);
        break;
      case 'shellLanded': {
        const size = e.radius / 64;
        if (e.hits > 0) this.explode(e.x, e.y, 0.95 * size);
        else this.geyser(e.x, e.y, size);
        if (e.source === 'volcano') this.crumbs(e.x, e.y, 9, 0xff7a26, 20);
        if (this.distance(e.x, e.y) < 230) camera.shake(0.3, 6, this.angleFromPlayer(e.x, e.y));
        break;
      }
      case 'barrelDropped':
        this.ripple(e.x, e.y, 0.5, 0.5, 1.2);
        break;
      case 'explosion':
        this.explode(e.x, e.y, (e.radius / 74) * Math.min(1.5, 1 + e.chain * 0.1));
        if (e.source === 'barrel') this.debris(e.x, e.y, 6);
        if (this.distance(e.x, e.y) < 420) camera.shake(0.35, Math.min(14, 8 + e.chain * 2), this.angleFromPlayer(e.x, e.y));
        break;
      case 'siteHit':
        this.nudgeSite(e.island, 0.17);
        this.crumbs(e.x, e.y, 9, STONE, 30);
        this.sign(`${e.damage}`, e.x, e.y - 24, 0xfff6e2, 0.85);
        break;
      case 'fortDestroyed':
        this.explode(e.x, e.y, 1.9);
        this.later(0.2, () => this.explode(e.x + 26, e.y - 18, 1.2));
        this.crumbs(e.x, e.y, 26, STONE, 50);
        camera.hitStop(0.12, 0.2);
        camera.shake(0.6, 12);
        break;
      case 'eruptionWarning':
        this.nudgeSite(e.island, e.sec);
        if (this.distance(e.x, e.y) < 700) camera.shake(e.sec, 4);
        break;
      case 'erupted':
        for (let i = 0; i < 14; i++) {
          const a = i * 0.45;
          this.puff(e.x + Math.cos(a) * 16, e.y + Math.sin(a) * 16, i % 3 ? 0x5a5250 : 0x8d827b, Math.cos(a) * 70, Math.sin(a) * 70, 1.4 + (i % 4) * 0.15, 14, 34, 146);
        }
        this.crumbs(e.x, e.y, 18, 0xff7a26, 150);
        if (this.distance(e.x, e.y) < 900) camera.shake(0.6, 11);
        break;
      case 'pickupTaken':
        if (e.kind === 'coin') this.stars(e.x, e.y, 2);
        else {
          this.stars(e.x, e.y, 9);
          this.shock(e.x, e.y, 0.6, 14, 60);
        }
        break;
      case 'healed':
        if (world) this.sign(`+${e.amount}`, world.player.x, world.player.y - 50, 0x9be36a, 1.15);
        this.around(6, 0x9be36a);
        break;
      case 'shieldHit':
        this.crumbs(e.x, e.y, 6, 0xb6bdca, 30);
        this.bits.emit({ piece: 'plate', x: e.x, y: e.y, h: 30, vh: 130, fall: 330, vx: jitter(e.x, 1) * 180, vy: jitter(e.y, 1) * 180, tumble: 5, life: 0.75, scaleFrom: 0.8 });
        camera.shake(0.18, 3, this.angleFromPlayer(e.x, e.y));
        break;
      case 'levelUp':
      case 'objectiveDone':
        if (world) this.confetti(world.player.x, world.player.y, 18);
        break;
      case 'upgradeChosen':
        this.around(10, CLAY.amber);
        if (world) this.shock(world.player.x, world.player.y, 0.6, 24, 90);
        break;
      default:
        break;
    }
  }

  private fired(e: Extract<GameEvent, { type: 'fired' }>) {
    const { config, build } = this.world ?? {};
    if (!config || !build) return;
    if (e.kind === 'fort') {
      this.nudgeSite(-e.shipId - 1, 0.17);
      this.muzzle(e.x + Math.cos(e.angle) * 50, e.y + Math.sin(e.angle) * 50, e.angle, 1.15, FORT_TOP + 26);
      return;
    }
    if (e.weapon === 'swivel') {
      // A small gun on the rail: the event is where its muzzle is.
      this.muzzle(e.x, e.y, e.angle, 0.45, 26);
      if (e.gunner && e.gunner === this.world?.crew?.seat) this.camera.kick(e.angle, 1.5);
      return;
    }
    const isPlayer = e.kind === 'player';
    const { bow, side } = HULL[e.kind];
    const salvo = isPlayer ? (e.weapon === 'front' ? null : { count: build.sideShots, spacing: config.player.broadside.spacing }) : e.kind === 'sloop' || e.kind === 'galleon' ? config[e.kind].weapon : null;
    this.fleet.recoil(e.shipId, e.angle, salvo ? 5 : 3);
    // The simulation starts a shot inside the hull.
    const radius = config[e.kind].radius;
    if (salvo) {
      // All guns of a side fire together; the view ripples them like a real salvo.
      const half = (salvo.count - 1) / 2;
      const out = side - radius * 0.7;
      const [along, across] = [-Math.sin(e.angle), Math.cos(e.angle)];
      for (let i = 0; i < salvo.count; i++) {
        const k = (half - i) * salvo.spacing;
        this.later(i * 0.05, () => this.muzzle(e.x + along * k + Math.cos(e.angle) * out, e.y + across * k + Math.sin(e.angle) * out, e.angle, isPlayer ? 0.85 : 0.75));
      }
    } else {
      const out = bow - (radius + 6);
      this.muzzle(e.x + Math.cos(e.angle) * out, e.y + Math.sin(e.angle) * out, e.angle, isPlayer ? 1 : 0.8);
    }
    if (!isPlayer) return;
    this.camera.kick(e.angle, salvo ? 7 : 3.5);
    if (salvo) this.camera.shake(0.2, 3, e.angle);
  }

  /** Sign over the health bar of a ship, or under it at the top of the screen; (x, y) is the place if the ship is gone. */
  private float(text: string, shipId: number, x: number, y: number, tint: number, size: number) {
    const ship: Ship | undefined = this.world ? [this.world.player, ...this.world.enemies].find((s) => s.id === shipId) : undefined;
    const lift = ship ? this.fleet.barLift(ship, ship.heading) : 60;
    this.sign(text, ship?.x ?? x, (ship?.y ?? y) - lift, tint, size);
  }

  private sign(text: string, x: number, y: number, tint: number, size: number, toScore = false) {
    const { view, labelScale: s, kit } = this.table;
    if (!this.table.shows(x, y, 40)) return;
    const top = view.top + 10 * s;
    const bar = Math.max(y, top);
    const over = bar - 26 * s;
    const under = over < top;
    this.floaters.spawn(kit, text, x, under ? bar + 32 * s : over, tint, { size: size * s, climb: under ? -1 : 1, middle: (view.left + view.right) / 2, ...(toScore ? { target: this.scoreTarget } : {}) });
  }

  /* --------------------------------------------------------------- what they are made of */

  /** Muzzle flash of two takes, then balls of smoke that roll along the shot. */
  private muzzle(x: number, y: number, angle: number, size: number, h = GUN_HEIGHT) {
    this.bits.emit({ piece: 'blast0', x, y, h, life: 0.17, scaleFrom: 0.72 * size, scaleTo: 0.45 * size, rotation: angle, glow: 0.8, shrink: false });
    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.3 + jitter(x, i) * 0.2;
      const speed = 44 + i * 16;
      this.bits.emit({
        piece: 'ball', rotation: i * 2.1, x: x + Math.cos(angle) * 8, y: y + Math.sin(angle) * 8, h: h + 4 + i * 3, vh: 14,
        vx: Math.cos(angle + spread) * speed, vy: Math.sin(angle + spread) * speed,
        life: 0.75 + i * 0.17, scaleFrom: 5 * size, scaleTo: (11 + i * 2) * size, tint: i % 2 ? CLAY.ash : 0xc4bab0, drag: 1.6,
      });
    }
  }

  puff(x: number, y: number, tint: number, vx: number, vy: number, life: number, from: number, to: number, h = 30) {
    this.bits.emit({ piece: 'ball', x, y, h, vh: 16, vx, vy, life, scaleFrom: from, scaleTo: to, tint, drag: 2.4, flat: 0.92 });
  }

  /** Small bits of clay that jump out of the place and fall. */
  private crumbs(x: number, y: number, count: number, tint: number, h: number) {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + jitter(x, i) * 2;
      const speed = 60 + jitter(y, i) * 70;
      this.bits.emit({ piece: 'ball', x, y, h, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: 90 + jitter(i, x) * 80, fall: 330, life: 0.58, scaleFrom: 3.4 + jitter(i, y) * 2, tint: i % 3 ? tint : CLAY.crumb });
    }
  }

  /** What flies out of it: rock has the colour of its island. */
  private clods(clay: Clay, island: number): readonly [number, number] {
    const kind = this.world?.config.arena.islands[island]?.kind;
    const rock = clay === 'rock' && kind ? ROCK[kind] : undefined;
    return rock === undefined ? CLODS[clay] : [rock, (rock >> 1) & 0x7f7f7f];
  }

  /** A ball meets an island: every clay answers in its own way. */
  private struck(x: number, y: number, height: number, clay: Clay, island: number) {
    if (!this.table.shows(x, y, 80)) return;
    const [main, other] = this.clods(clay, island);
    const ground = Math.max(1, this.world ? groundHeight(this.world, x, y) : 1);
    const fly = (count: number, piece: SmallName, size: number, up: number, more: { flat?: number; drag?: number; fall?: number; life?: number; tumble?: number } = {}) => {
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + jitter(x, i) * 2;
        const speed = 48 + jitter(y, i) * 64;
        this.bits.emit({ piece, x, y, h: height, ground, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: up + jitter(i, x) * up * 0.7, fall: 330, life: 0.67, scaleFrom: size * (1 + jitter(i, y) * 0.6), tint: i % 3 ? main : other, rotation: a, spin: jitter(i, x) * 12, ...more });
      }
    };
    if (clay === 'sand') {
      // A fountain of sand.
      fly(12, 'ball', 4.6, 130);
      this.puff(x, y, main, 0, 0, 0.5, 7, 17, height + 4);
    } else if (clay === 'turf') {
      fly(12, 'ball', 5.6, 120);
      this.puff(x, y, 0xa98a66, 0, 0, 0.6, 8, 18, height + 4);
    } else if (clay === 'leaf') {
      fly(14, 'ball', 5.4, 80, { flat: 0.3, drag: 2.2, fall: 120, life: 1.1, tumble: 6 });
    } else if (clay === 'wood' || clay === 'cloth') {
      fly(7, 'plank', 0.8, 130, { tumble: 12, life: 0.8 });
      fly(4, 'ball', 3.4, 90);
    } else {
      this.bits.emit({ piece: 'blast0', x, y, h: height + 3, life: 0.17, scaleFrom: 0.55, scaleTo: 0.4, rotation: jitter(x, y) * 6, glow: 0.6, shrink: false });
      fly(11, 'ball', 5, 120, { flat: 0.8, tumble: 8 });
      this.puff(x, y, other, 0, 0, 0.6, 8, 17, height + 4);
    }
  }

  /** Something on an island gives way: a cloud, pieces of what it was, and a thump when it has come down. */
  private broken(e: Extract<GameEvent, { type: 'thingBroken' }>) {
    if (!this.table.shows(e.x, e.y, 200)) return;
    const ground = Math.max(1, this.world ? groundHeight(this.world, e.x, e.y) : 1);
    const tall = e.height - ground;
    const [main, other] = this.clods(e.clay, e.island);
    if (tall < 20) {
      this.crumbs(e.x, e.y, 6, main, ground + 6);
      return;
    }
    const big = Math.min(1.8, tall / 46);
    const wooden = e.clay === 'wood' || e.clay === 'cloth';
    const count = Math.round((e.last ? 16 : 10) * big);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + jitter(e.x, i);
      const speed = (52 + jitter(e.y, i) * 70) * big;
      const leaf = e.clay === 'leaf';
      this.bits.emit({ piece: wooden && i % 3 ? 'plank' : 'ball', x: e.x + Math.cos(a) * 9 * big, y: e.y + Math.sin(a) * 9 * big, h: ground + tall * (0.35 + 0.5 * ((i * 0.37) % 1)), ground, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: 90 + jitter(i, e.x) * 90, fall: leaf ? 130 : 320, drag: leaf ? 2 : 0.6, flat: leaf ? 0.3 : 0.85, tumble: jitter(i, e.y) * 14, rotation: a, life: leaf ? 1.25 : 0.92, scaleFrom: wooden && i % 3 ? 1 + big * 0.2 : (6 + jitter(i, 4) * 4) * big, tint: i % 3 ? main : other });
    }
    const dust = () => {
      const far = e.clay === 'leaf' || wooden ? tall * 0.5 : 0;
      const [x, y] = [e.x + Math.cos(e.angle) * far, e.y + Math.sin(e.angle) * far];
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + jitter(e.x, i);
        this.puff(x + Math.cos(a) * 14 * big, y + Math.sin(a) * 14 * big, i % 2 ? 0xd9c8ae : 0xbfae97, Math.cos(a) * 62, Math.sin(a) * 62, 0.75 + (i % 3) * 0.14, 7 * big, 17 * big, ground + 8);
      }
      if (this.distance(x, y) < 520) this.camera.shake(0.28, Math.min(9, 3 + tall * 0.07), this.angleFromPlayer(x, y));
    };
    // What falls in one piece raises its dust when it lands.
    this.later(e.last && (e.clay === 'leaf' || wooden) ? 0.6 : 0.05, dust);
  }

  /** A crown of drops, thrown up and falling back. */
  private splash(x: number, y: number, drops: number, force = 1) {
    this.ripple(x, y, 0.6, 0.3 * force, 1.1 * force);
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2 + jitter(x, i);
      const speed = 52 * force;
      this.bits.emit({ piece: 'ball', x: x + Math.cos(a) * 5, y: y + Math.sin(a) * 5, h: 4, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: (95 + jitter(y, i) * 40) * force, fall: 380, life: 0.5, scaleFrom: 4.4 * force, scaleTo: 2.4, tint: CLAY.foam });
    }
  }

  /** Column of water where a bomb went under. */
  private geyser(x: number, y: number, size: number) {
    this.splash(x, y, 12, 1.5 * size);
    this.shock(x, y, 0.8, 20 * size, 64 * size);
    for (let i = 0; i < 6; i++) this.bits.emit({ piece: 'ball', x: x + jitter(i, x) * 12, y: y + jitter(y, i) * 12, h: 6 + i * 13, vh: 130 - i * 8, fall: 330, life: 0.67, scaleFrom: (13 - i * 1.3) * size, scaleTo: 6, tint: i % 2 ? CLAY.foam : 0x9fdbe6 });
  }

  /** Coil of foam that opens on the water and is picked up again. */
  ripple(x: number, y: number, life: number, from: number, to: number) {
    this.foam.emit({ piece: 'ring', x, y, h: 1, life, scaleFrom: from, scaleTo: to, flat: 0.6, tint: CLAY.foam, shrink: false, rotation: jitter(x, y) * 6 });
  }
  private shock(x: number, y: number, life: number, from: number, to: number) {
    this.ripple(x, y, life, from / RING_RADIUS, to / RING_RADIUS);
  }

  debris(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.bits.emit({ piece: 'plank', x, y, h: 20, rotation: i * 1.3, vx: jitter(x, i + 7) * 260, vy: jitter(y, i + 9) * 260, vh: 110 + jitter(i, x) * 70, fall: 300, spin: jitter(x, i) * 12, tumble: jitter(y, i) * 14, life: 0.92, drag: 1.8, tint: i % 2 ? 0xffffff : 0xc9b8a8 });
    }
  }

  private explode(x: number, y: number, size: number) {
    if (!this.table.shows(x, y, 160)) return;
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

  private stars(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + jitter(x, y) * 6;
      this.bits.emit({ piece: 'star', x, y, h: 26, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, vh: 120, fall: 300, spin: 7, life: 0.58, scaleFrom: count > 4 ? 0.95 : 0.7, glow: 0.35 });
    }
  }

  /** Crumbs of every clay on the table, thrown up around a ship. */
  private confetti(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const speed = 90 + (i % 3) * 45;
      this.bits.emit({ piece: i % 4 ? 'ball' : 'star', x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 26, h: 30, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vh: 190 + (i % 4) * 30, fall: 310, spin: 5, drag: 0.8, life: 1.25, scaleFrom: i % 4 ? 4.6 : 0.8, tint: i % 4 ? CONFETTI[i % CONFETTI.length] : 0xffffff, glow: 0.12 });
    }
  }

  /** Balls that rise around the player's hull. */
  private around(count: number, tint: number) {
    const p = this.world?.player;
    if (!p) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.bits.emit({ piece: 'ball', x: p.x + Math.cos(a) * 44, y: p.y + Math.sin(a) * 44, h: 8, vh: 90, life: 0.67, scaleFrom: 5.4, scaleTo: 3, tint, glow: 0.2 });
    }
  }
}
