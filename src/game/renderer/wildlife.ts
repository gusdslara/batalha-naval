import type { ArenaPlan } from '../config/arena';
import { nearestShore } from '../simulation/collision';
import { createRng, type Rng } from '../simulation/random';
import type { GameEvent, World } from '../simulation/types';
import type { Feedback } from './feedback';
import { CLAY } from './palette';
import { PRESENT_FPS } from './stage';
import { jitter, type Table } from './table';

interface Spot {
  x: number;
  y: number;
}
/** Everything here is counted in poses, 12 a second. */
interface Shark extends Spot {
  born: number;
}
interface Flock extends Spot {
  vx: number;
  vy: number;
  left: number;
}

const SCHOOLS = 14;
/** Places in a shoal: how far behind the first fish, and how far to its side. */
const SHOAL = [[-16, 2], [0, -13], [3, 14], [17, -3], [19, 21], [22, -22]] as const;
const SHARK_WAIT = 2 * PRESENT_FPS;
const SHARK_STAY = 7 * PRESENT_FPS;
const WHALE_STAY = 7 * PRESENT_FPS;
/** Poses between two flocks that cross the picture. */
const FLOCK_EVERY = 16 * PRESENT_FPS;
/** A hull this close scatters the fish. */
const SCARE = 120;

/**
 * Those who live here and take no part in the battle: gulls, fish, a shark, a whale and a bottle.
 * They have their own dice, so a match is the same with or without them.
 */
export class Wildlife {
  private rng: Rng = createRng(1);
  private schools: Array<Spot & { fear: number }> = [];
  private ports: Spot[] = [];
  private bottle: Spot | null = null;
  private sharks: Shark[] = [];
  private flock: Flock | null = null;
  private whale: (Spot & { born: number; heading: number }) | null = null;
  private whaleSeen = false;
  private pose = 0;
  private arena: ArenaPlan | null = null;

  setArena(arena: ArenaPlan) {
    this.arena = arena;
    this.rng = createRng(Math.round(arena.width * 7 + (arena.islands[0]?.x ?? 3) * 13 + (arena.islands[0]?.y ?? 1)));
    this.sharks = [];
    this.flock = this.whale = this.bottle = null;
    this.whaleSeen = false;
    this.pose = 0;
    this.ports = arena.islands.flatMap((i) => (i.kind === 'port' ? [{ x: i.x + i.width / 2, y: i.y + i.height / 2 }] : []));
    // A small sea is a stage for the menu: a few fish and nothing that swims under the letters.
    const open = arena.width * arena.height > 4e6;
    this.schools = [];
    for (let i = 0; i < (open ? SCHOOLS : 3); i++) {
      const at = this.water(50);
      if (at) this.schools.push({ ...at, fear: 0 });
    }
    if (open) this.bottle = this.water(60);
  }

  private water(room: number): Spot | null {
    const { width, height, islands } = this.arena!;
    for (let tries = 0; tries < 30; tries++) {
      const at = { x: 80 + this.rng() * (width - 160), y: 80 + this.rng() * (height - 160) };
      if (nearestShore(at.x, at.y, islands) > room) return at;
    }
    return null;
  }

  handle(events: readonly GameEvent[], world: World) {
    for (const e of events) {
      if (e.type === 'destroyed' && e.kind !== 'player' && this.sharks.length < 2) this.sharks.push({ x: e.x, y: e.y, born: this.pose });
      if (e.type === 'wave' && e.phase === 'relief' && !this.whaleSeen) this.callWhale(world);
    }
  }

  /** Once in a match, in a quiet moment, a whale comes up beside the ship. */
  private callWhale(world: World) {
    const { player } = world;
    for (const side of [1, -1]) {
      const a = player.heading + side * 0.9;
      const at = { x: player.x + Math.cos(a) * 330, y: player.y + Math.sin(a) * 330 };
      if (nearestShore(at.x, at.y, this.arena!.islands) < 130 || at.x < 100 || at.y < 100 || at.x > this.arena!.width - 100 || at.y > this.arena!.height - 100) continue;
      this.whale = { ...at, heading: player.heading, born: this.pose };
      this.whaleSeen = true;
      return;
    }
  }

  /** One pose of the film. */
  step(world: World | null, table: Table, fx: Feedback) {
    this.pose += 1;
    const ships = world ? [world.player, ...world.enemies] : [];
    for (const school of this.schools) {
      const scared = ships.some((s) => Math.hypot(s.x - school.x, s.y - school.y) < SCARE);
      school.fear = Math.max(0, Math.min(1, school.fear + (scared ? 0.34 : -0.05)));
    }
    this.sharks = this.sharks.filter((s) => this.pose - s.born < SHARK_WAIT + SHARK_STAY);
    if (this.whale) this.stepWhale(this.whale, fx);
    const { view } = table;
    if (this.flock) {
      this.flock.x += this.flock.vx;
      this.flock.y += this.flock.vy;
      if (--this.flock.left <= 0) this.flock = null;
    } else if (this.pose % FLOCK_EVERY === FLOCK_EVERY / 4) {
      const width = view.right - view.left;
      const way = this.rng() < 0.5 ? 1 : -1;
      this.flock = { x: way > 0 ? view.left - 80 : view.right + 80, y: view.top + (0.2 + this.rng() * 0.5) * (view.bottom - view.top), vx: way * 13, vy: (this.rng() - 0.5) * 5, left: Math.ceil((width + 400) / 13) };
    }
  }

  private stepWhale(whale: NonNullable<Wildlife['whale']>, fx: Feedback) {
    const age = this.pose - whale.born;
    if (age > WHALE_STAY) {
      this.whale = null;
      return;
    }
    whale.x += Math.cos(whale.heading) * 3;
    whale.y += Math.sin(whale.heading) * 3;
    if (age % 5 === 0) fx.ripple(whale.x, whale.y, 0.9, 2, 3.4);
    if (age > 22 && age < 40) {
      // The spout, in balls that rise and fall apart.
      const [x, y] = [whale.x + Math.cos(whale.heading) * 30, whale.y + Math.sin(whale.heading) * 30];
      for (let i = 0; i < 2; i++) fx.bits.emit({ piece: 'ball', x: x + jitter(age, i) * 8, y: y + jitter(i, age) * 8, h: 30, vh: 190, fall: 300, vx: jitter(age, i + 3) * 90, vy: jitter(i + 3, age) * 90, life: 0.92, scaleFrom: 6, scaleTo: 9, tint: CLAY.foam });
    }
  }

  draw(table: Table) {
    const { kit, still, shows } = table;
    const { pose } = this;
    for (const [n, school] of this.schools.entries()) {
      if (!shows(school.x, school.y, 120)) continue;
      // They swim as a shoal, all one way along a lazy round; a hull drives them apart.
      const round = (still ? 0 : pose * 0.045) * (n % 2 ? 1 : -1) + n * 1.7;
      const heading = round + (n % 2 ? Math.PI / 2 : -Math.PI / 2);
      const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
      const flee = school.fear > 0.2;
      for (const [i, [back, side]] of SHOAL.entries()) {
        const sway = still ? 0 : Math.sin(pose * 0.9 + i * 2.1);
        const [dx, dy] = [-back * cos - side * sin, -back * sin + side * cos];
        const spread = 1 + school.fear * 2.6;
        const turn = flee ? Math.atan2(dy, dx) : heading + sway * 0.24;
        kit.piece('fish')?.put({ x: school.x + Math.cos(round) * 34 + dx * spread, y: 0.5, z: school.y + Math.sin(round) * 34 + dy * spread, turn, size: 1.35 + (i % 3) * 0.16, hand: i + n, tint: n % 3 === 0 ? 0xffe0a0 : n % 3 === 1 ? 0xffffff : 0xffb3a0 });
      }
    }
    if (still) return;
    for (const [n, port] of this.ports.entries()) {
      if (shows(port.x, port.y, 220)) for (let i = 0; i < 2 + (n % 2); i++) this.gull(table, port.x, port.y, 95 + i * 34, pose * (0.05 - i * 0.008) + i * 2.2 + n, i);
    }
    if (this.flock) {
      const { x, y, vx, vy } = this.flock;
      const turn = Math.atan2(vy, vx);
      for (const [back, side] of [[0, 0], [34, 26], [38, -30]] as const) {
        kit.piece(Math.floor((pose + back) / 3) % 2 ? 'gull0' : 'gull1')?.put({ x: x - Math.cos(turn) * back - Math.sin(turn) * side, y: 130, z: y - Math.sin(turn) * back + Math.cos(turn) * side, turn, size: 1.2 });
      }
    }
    for (const shark of this.sharks) {
      const age = pose - shark.born - SHARK_WAIT;
      if (age < 0) continue;
      // Up, round and down again.
      const depth = Math.min(1, age / 6, (SHARK_STAY - age) / 6);
      const a = age * 0.1;
      kit.piece('fin')?.put({ x: shark.x + Math.cos(a) * 58, y: -14 + depth * 14, z: shark.y + Math.sin(a) * 58, turn: a + Math.PI / 2, size: 1.15 });
    }
    if (this.bottle && shows(this.bottle.x, this.bottle.y, 30)) kit.piece('bottle')?.put({ x: this.bottle.x + Math.sin(pose * 0.05) * 6, y: 3 + (Math.floor(pose / 4) % 2), z: this.bottle.y, turn: 0.7 + Math.sin(pose * 0.04) * 0.4, roll: jitter(Math.floor(pose / 4), 1) * 0.4, size: 1.2 });
    if (this.whale) {
      const { x, y, heading, born } = this.whale;
      const age = pose - born;
      const up = Math.min(1, age / 14, Math.max(0, (WHALE_STAY - 16 - age) / 12));
      if (up > 0) kit.piece('whale')?.put({ x, y: -34 + up * 34, z: y, turn: heading, pitch: (up - 1) * -0.18 + Math.sin(age * 0.2) * 0.03, size: 1.15 });
      const tail = age - (WHALE_STAY - 26);
      if (tail > 0) kit.piece('fluke')?.put({ x: x - Math.cos(heading) * 60, y: tail < 5 ? -20 + tail * 5 : tail > 18 ? 4 - (tail - 18) * 6 : 4, z: y - Math.sin(heading) * 60, turn: heading, size: 1.25 });
    }
  }

  private gull({ kit }: Table, x: number, y: number, radius: number, a: number, i: number) {
    kit.piece(Math.floor((this.pose + i * 2) / 4) % 3 ? 'gull0' : 'gull1')?.put({ x: x + Math.cos(a) * radius, y: 120 + i * 9, z: y + Math.sin(a) * radius, turn: a + Math.PI / 2, roll: 0.25, size: 1.15, hand: i });
  }
}
