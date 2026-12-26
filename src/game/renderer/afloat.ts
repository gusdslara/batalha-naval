import { CRATE, RING_RADIUS } from './clay/models';
import { HULL } from './clay/ships';
import type { CrateKind, GameplayConfig } from '../config/gameplay';
import type { GameEvent, Pickup, Projectile, Shell, World } from '../simulation/types';
import type { Feedback } from './feedback';
import { GUN_HEIGHT } from './fleet';
import { CLAY } from './palette';
import { PRESENT_FPS } from './stage';
import { jitter, type Table } from './table';

/** A pickup on its way from the wreck to the place where it floats. */
interface Arrival {
  x: number;
  y: number;
  age: number;
}
const ARRIVE_SECONDS = 0.33;
/** A bomb rises by this share of its way. */
const ARC = 0.42;
const FORT_GUN_HEIGHT = 80;

/** Everything on the water and in the air that is not a ship: shots, bombs, barrels, coins, crates and chests. */
export class Afloat {
  private readonly shots = new Map<number, { x: number; y: number }>();
  private readonly arrivals = new Map<number, Arrival>();

  get count() {
    return this.shots.size;
  }
  clear() {
    this.shots.clear();
    this.arrivals.clear();
  }

  handle(events: readonly GameEvent[]) {
    for (const e of events) if (e.type === 'pickupSpawned') this.arrivals.set(e.pickupId, { x: e.fromX, y: e.fromY, age: 0 });
  }

  follow(world: World, alpha: number, dt: number, filmed: boolean) {
    const live = new Set<number>();
    for (const shot of world.projectiles) {
      live.add(shot.id);
      if (this.shots.has(shot.id) && !filmed) continue;
      this.shots.set(shot.id, { x: shot.prevX + (shot.x - shot.prevX) * alpha, y: shot.prevY + (shot.y - shot.prevY) * alpha });
    }
    for (const id of this.shots.keys()) if (!live.has(id)) this.shots.delete(id);
    for (const [id, arrival] of this.arrivals) {
      arrival.age += dt;
      if (arrival.age > ARRIVE_SECONDS) this.arrivals.delete(id);
    }
  }

  /** Smoke behind bombs in the air, and the fuse of a barrel that is about to go. */
  leaveTraces(world: World, table: Table, fx: Feedback) {
    for (const shell of world.shells) {
      const at = flight(shell);
      if (table.shows(at.x, at.y, 40)) fx.bits.emit({ piece: 'ball', x: at.x, y: at.y, h: at.h, life: 0.42, scaleFrom: shell.source === 'volcano' ? 7 : 5, scaleTo: 3, tint: shell.source === 'volcano' ? 0x5a5250 : CLAY.ash });
    }
    for (const b of world.barrels) if (b.fuse >= 0 && table.shows(b.x, b.y, 40)) fx.bits.emit({ piece: 'flame0', x: b.x, y: b.y, h: 26, life: 0.17, scaleFrom: 1.2, glow: 0.8, shrink: false });
  }

  draw(world: World, table: Table) {
    this.drawBarrels(world, table);
    for (const pickup of world.pickups) if (table.shows(pickup.x, pickup.y, 60)) this.drawPickup(pickup, table);
    for (const shell of world.shells) this.drawShell(shell, table);
    for (const shot of world.projectiles) this.drawShot(shot, world, table);
  }

  private drawBarrels(world: World, { kit, beat, still, shows }: Table) {
    const pieces = kit.piece('barrel');
    for (const b of world.barrels) {
      if (b.ttl <= 0 || !shows(b.x, b.y, 40)) continue;
      const pose = still ? 0 : Math.floor(beat / 3) + b.id;
      const lit = b.fuse >= 0;
      // About to sink: it blinks in two poses.
      if (b.ttl < 2 && beat % 4 > 2) continue;
      pieces?.put({
        x: b.x, y: (pose % 2) * 1.5 - 3, z: b.y, turn: b.id * 1.7, pitch: jitter(pose, b.id) * 0.24, roll: jitter(b.id, pose) * 0.24,
        size: b.armIn > 0 ? 0.8 : 1.05, tint: lit ? 0xff8a5c : b.trail ? 0xa9d4ff : 0xffffff, glow: lit ? 0.5 : 0, hand: b.id,
      });
    }
  }

  private drawPickup(p: Pickup, { kit, beat, still }: Table) {
    // The last three seconds blink in two poses.
    if (p.ttl < 3 && beat % 4 === 3) return;
    const arrival = this.arrivals.get(p.id);
    // Three poses from the wreck to the water.
    const t = arrival ? Math.min(1, Math.ceil(arrival.age * PRESENT_FPS) / Math.ceil(ARRIVE_SECONDS * PRESENT_FPS)) : 1;
    const x = arrival ? arrival.x + (p.x - arrival.x) * t : p.x;
    const y = arrival ? arrival.y + (p.y - arrival.y) * t : p.y;
    const pose = still ? 0 : Math.floor(beat / 2) + p.id;
    const h = 3 + (arrival ? Math.sin(t * Math.PI) * 60 : 0) + (pose % 2) * 1.4;
    if (p.kind === 'coin') {
      const size = p.value > 4 ? 1.45 : p.value > 1 ? 1.15 : 0.95;
      kit.piece('coin')?.put({ x, y: h + 3, z: y, size, turn: pose * 0.7, pitch: still ? 0 : [0, 0.5, 0, -0.5][pose % 4], glow: 0.22, hand: p.id });
      return;
    }
    const chest = p.kind === 'chest';
    const piece = chest ? 'chest' : CRATE[p.kind as CrateKind];
    kit.piece(piece)?.put({ x, y: h - 2, z: y, size: chest ? 1.25 : 1.2, turn: jitter(p.id, 1) * 0.5 + jitter(pose, p.id) * 0.1, roll: jitter(pose, p.id) * 0.12, glow: 0.08, hand: p.id });
    // A coil of foam makes it easy to find.
    kit.piece('ring')?.put({ x, y: 1, z: y, size: ((chest ? 34 : 30) + (still ? 0 : Math.floor(beat / 3) % 3) * 2.5) / RING_RADIUS, stretch: [1, 0.5, 1], tint: chest ? 0xffd766 : CLAY.foam, hand: p.id });
  }

  /** The bomb in its arc, and on the water the place where it comes down: pebbles that stay and a coil that closes. */
  private drawShell(shell: Shell, { kit, beat, still, shows, over }: Table) {
    if (shows(shell.x, shell.y, shell.radius + 20)) {
      const at = over(shell.x, shell.y, 28);
      const size = (shell.radius / RING_RADIUS) * at.scale;
      kit.piece('mark')?.put({ x: at.x, y: at.y, z: at.z, size, turn: still ? 0 : beat * 0.09, glow: 0.35, hand: shell.id });
      const left = Math.ceil((shell.left / shell.flightSec) * 9) / 9;
      kit.piece('ring')?.put({ x: at.x, y: at.y, z: at.z, size: size * Math.max(0.12, left), stretch: [1, 0.6, 1], tint: 0xff5a3c, glow: 0.35, hand: shell.id + 1 });
    }
    const at = flight(shell);
    if (!shows(at.x, at.y, 80)) return;
    kit.piece(shell.source === 'volcano' ? 'lava' : 'bomb')?.put({ x: at.x, y: at.h, z: at.y, turn: still ? 0 : beat * 0.7, pitch: still ? 0 : beat * 0.5, size: shell.source === 'volcano' ? 1.25 : 1.2, glow: shell.source === 'volcano' ? 0.5 : 0.05, hand: shell.id });
  }

  private drawShot(shot: Projectile, world: World, { kit, beat, still, shows }: Table) {
    const place = this.shots.get(shot.id);
    if (!place || !shows(place.x, place.y, 60)) return;
    // The simulation starts a shot inside the hull; it shows once it is out of the muzzle.
    const { flown, height } = muzzleOf(shot, world);
    if (flown < 0) return;
    const angle = Math.atan2(shot.vy, shot.vx);
    // The last stretch goes down to the water.
    const h = 5 + (height - 5) * Math.min(1, shot.ttl / (height > GUN_HEIGHT ? 0.6 : 0.16));
    const mine = shot.owner === 'player';
    const hot = mine && shot.burn !== undefined;
    const long = still ? 1.1 : 1.38;
    kit.piece('shot')?.put({ x: place.x, y: h, z: place.y, turn: angle, stretch: [long, 0.92, 0.92], tint: hot ? 0xff7a26 : mine ? 0x33343f : 0xa62a22, hand: shot.id + beat, glow: hot ? 0.7 : mine ? 0.05 : 0.35, boil: 0.3 });
    // Beads of smoke mark where it came from.
    for (let i = 1; i <= 3; i++) {
      const back = i * 13 + 4;
      if (back > flown) break;
      kit.piece('ball')?.put({ x: place.x - Math.cos(angle) * back, y: h, z: place.y - Math.sin(angle) * back, size: 5.4 - i * 1.15, tint: hot ? 0xffc04a : mine ? CLAY.cream : 0xffb59a, glow: hot ? 0.5 : 0.15, hand: shot.id + i + beat, boil: 0.3 });
    }
  }
}

/** Place and height of a bomb on its way. */
export function flight(shell: Shell) {
  const t = Math.min(1, 1 - shell.left / shell.flightSec);
  const [dx, dy] = [shell.x - shell.fromX, shell.y - shell.fromY];
  const from = shell.source === 'volcano' ? 100 : 40;
  const top = Math.max(70, Math.min(260, Math.hypot(dx, dy) * ARC));
  return { x: shell.fromX + dx * t, y: shell.fromY + dy * t, h: from * (1 - t) + top * 4 * t * (1 - t) + 6 };
}

/** How far a shot is out of the muzzle it left (negative while it is still inside the hull), and how high that was. */
function muzzleOf(shot: Projectile, world: World): { flown: number; height: number } {
  const { config } = world;
  const gone = (weapon: { projectileSpeed: number; projectileLifetime: number }) => (weapon.projectileLifetime - shot.ttl) * weapon.projectileSpeed;
  if (shot.weapon !== 'enemy') {
    const { radius, front, broadside } = config.player;
    return shot.weapon === 'front'
      ? { flown: gone(front) - (HULL.player.bow - radius - 6), height: GUN_HEIGHT }
      : { flown: gone(broadside) - (HULL.player.side - radius * 0.7), height: GUN_HEIGHT };
  }
  if (shot.ownerId < 0) return { flown: gone(config.fort.weapon) - 50, height: FORT_GUN_HEIGHT };
  const kind = kindOf(shot, world);
  const { radius, weapon } = config[kind];
  return { flown: gone(weapon) - (kind === 'shooter' ? HULL.shooter.bow - radius - 6 : HULL[kind].side - radius * 0.7), height: GUN_HEIGHT };
}

/** The ship may be gone already: its shots still tell it by their pace. */
function kindOf(shot: Projectile, world: World): 'shooter' | 'sloop' | 'galleon' {
  const owner = world.enemies.find((e) => e.id === shot.ownerId)?.kind;
  if (owner === 'sloop' || owner === 'galleon' || owner === 'shooter') return owner;
  const pace = (config: GameplayConfig, kind: 'shooter' | 'sloop') => Math.abs(Math.hypot(shot.vx, shot.vy) - config[kind].weapon.projectileSpeed);
  return pace(world.config, 'sloop') < pace(world.config, 'shooter') ? 'sloop' : 'shooter';
}
