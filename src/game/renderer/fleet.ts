import { HULL, type DamageStage } from './clay/ships';
import { RING_RADIUS, type SmallName } from './clay/models';
import { deckOf } from '../simulation/crew/deck';
import { wrapAngle } from '../simulation/math';
import type { Ship, World } from '../simulation/types';
import { SHOOTER_WINDUP_SEC } from '../simulation/world';
import { mountOf } from './crewView';
import type { Feedback } from './feedback';
import { drawJoiner, joinerAt } from './folk';
import { drawSign } from './juice';
import { CLAY, damageStage } from './palette';
import { mul, place, yaw } from './puppet';
import { PRESENT_FPS } from './stage';
import { blend, clamp, drawBar, jitter, SIGN_HEIGHT, type Table } from './table';

/** What the animator remembers about a ship between two poses. */
interface ShipView {
  /** Position and heading as last placed on the table. */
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
  /** What a push by a shore or another hull moved her at once, paid back to the picture over a moment (deck camera only). */
  slipX: number;
  slipY: number;
  /** The squeeze of the clay as it is shown: from the deck it is eased, never switched. */
  squeeze: [number, number, number];
}

/** Where a ship lies right now, with every lean and squeeze: things on board are placed with it. */
interface Berth {
  x: number;
  y: number;
  z: number;
  turn: number;
  pitch: number;
  roll: number;
  size: number;
  stretch: readonly [number, number, number];
}

/** Distance at which a chaser shows its ram warning. */
const RAM_WARNING_DISTANCE = 190;
/** Gap between a ship and its health bar. */
const BAR_GAP = 16;
/** Height of the guns over the water. */
export const GUN_HEIGHT = 22;
/** Seconds a wreck takes to go under (the simulation removes enemy wrecks after the same time). */
const SINK_SECONDS = 1.6;
const STRAIGHT = [1, 1, 1] as const;
const HIT = [1.05, 0.8, 1.09] as const;
/** The dash pulls the clay long, a charge squeezes it forward. */
const DASH = [1.2, 0.88, 0.9] as const;
const CHARGE = [1.12, 0.92, 0.95] as const;

const sizeOf = (ship: Ship) => (ship.elite ? 1.18 : 1);

/** Ships: how they lie in the water, what they carry, what they leave behind and what they are up to. */
export class Fleet {
  /** Pictures only: a filmed scene shows no health bars. */
  bars = true;
  private readonly views = new Map<number, ShipView>();
  /** How every ship on the table lies in this picture. */
  private readonly berths = new Map<number, Berth>();
  berth = (id: number) => this.berths.get(id) ?? null;
  /** 0 over the table, where ships are moved by hand between pictures; above 0 the camera is on deck, and they run smooth. */
  private smooth = 0;
  /** Seconds of film, for swell and sway that do not go in steps. */
  private clock = 0;
  /** Where a ship lies for whoever stands on her: the place and the heading she is drawn at, without sway or squeeze. */
  lie = (id: number): { x: number; y: number; heading: number } | null => {
    const view = this.views.get(id);
    return view ? { x: view.x + view.slipX, y: view.y + view.slipY, heading: view.heading } : null;
  };

  constructor(private readonly fx: Feedback) {}

  get count() {
    return this.views.size;
  }
  clear() {
    this.views.clear();
  }
  place = (id: number) => this.views.get(id) ?? null;

  recoil(id: number, angle: number, distance: number) {
    const view = this.views.get(id);
    if (!view) return;
    view.recoilX -= Math.cos(angle) * distance;
    view.recoilY -= Math.sin(angle) * distance;
  }
  squeeze(id: number, seconds: number) {
    const view = this.views.get(id);
    if (view) view.hit = Math.max(view.hit, seconds);
  }

  /** Reads the ships into the animator's notes. `filmed` is true on the frames that show a new picture. */
  follow(world: World, alpha: number, dt: number, filmed: boolean, onBeat: boolean, low = 0) {
    const seen = new Set<number>();
    this.smooth = low;
    this.clock += dt;
    const smooth = low > 0;
    for (const ship of [world.player, ...world.enemies]) {
      seen.add(ship.id);
      let view = this.views.get(ship.id);
      if (!view) this.views.set(ship.id, (view = { x: ship.x, y: ship.y, heading: ship.heading, heel: 0, hit: 0, recoilX: 0, recoilY: 0, slipX: 0, slipY: 0, squeeze: [1, 1, 1] }));
      // The player's own ship answers on every frame; everybody else is filmed, unless the camera stands on a deck.
      if (ship.kind === 'player' || filmed || smooth) {
        const x = ship.prevX + (ship.x - ship.prevX) * alpha;
        const y = ship.prevY + (ship.y - ship.prevY) * alpha;
        if (smooth && dt > 0) {
          // Farther than she can sail in a frame: a shore or a hull has pushed her. The picture takes that in over a moment.
          const far = Math.hypot(x - view.x, y - view.y);
          if (far > (Math.abs(ship.speed) * 1.5 + 80) * dt + 0.4 && far < 60) {
            view.slipX += view.x - x;
            view.slipY += view.y - y;
          }
        }
        view.x = x;
        view.y = y;
        view.heading = ship.prevHeading + wrapAngle(ship.heading - ship.prevHeading) * alpha;
      }
      const settle = smooth ? Math.exp(-dt * 7) : 0;
      view.slipX *= settle;
      view.slipY *= settle;
      const spring = Math.exp(-dt * 14);
      view.recoilX *= spring;
      view.recoilY *= spring;
      view.hit = Math.max(0, view.hit - dt);
      const heel = ship.alive ? clamp(wrapAngle(ship.heading - ship.prevHeading) * 60 * 0.085, -0.2, 0.2) : 0;
      if (smooth) view.heel += (heel - view.heel) * (1 - Math.exp(-dt * 3.5));
      else if (onBeat) view.heel = heel;
      // The thumb that squeezes the clay: at once between two pictures of a table, eased under a lens that never stops.
      const dashing = ship.kind === 'player' && world.ability.left > 0;
      const want = view.hit > 0 ? HIT : dashing ? DASH : ship.charge?.phase === 'run' ? CHARGE : STRAIGHT;
      const ease = smooth ? 1 - Math.exp(-dt * 12) : 1;
      for (let i = 0; i < 3; i++) view.squeeze[i]! += ((smooth && ship.kind === 'player' ? 1 + (want[i]! - 1) * 0.2 : want[i]!) - view.squeeze[i]!) * ease;
    }
    for (const id of this.views.keys()) if (!seen.has(id)) this.views.delete(id);
  }

  /* --------------------------------------------------------------- traces */

  /** Wake, smoke and flames, one hand-placed piece per beat. */
  leaveTraces(world: World, table: Table) {
    for (const ship of [world.player, ...world.enemies]) if (table.shows(ship.x, ship.y, 160)) this.trace(ship, world, table);
  }

  private trace(ship: Ship, world: World, { beat }: Table) {
    const { fx } = this;
    const { x, y, heading } = ship;
    if (!ship.alive) {
      // Bubbles and floating planks while the wreck goes under.
      if (ship.sinkingFor >= SINK_SECONDS * 0.8) return;
      const wide = HULL[ship.kind].along * 0.6;
      const bx = x + jitter(beat, ship.id) * wide;
      const by = y + jitter(ship.id, beat) * wide;
      fx.foam.emit({ piece: 'ball', x: bx, y: by, h: 3, life: 0.42, scaleFrom: 7, scaleTo: 4, flat: 0.7, tint: CLAY.foam });
      if (beat % 4 === 0) fx.ripple(x, y, 0.75, 1, 2);
      if (beat % 3 === 0) fx.debris(bx, by, 1);
      return;
    }
    if (world.phase !== 'running') return;
    const { stern, bow, across } = HULL[ship.kind];
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const rushing = ship.charge?.phase === 'run' || (ship.kind === 'player' && world.ability.left > 0);
    if (ship.speed > 20) {
      const pace = Math.min(1.6, ship.speed / 150);
      const spread = across / 36;
      // Two rows of beads that open behind the stern, and spray at the bow.
      for (const side of [-1, 1]) {
        const out = (9 + jitter(beat, ship.id + side) * 5) * spread;
        fx.foam.emit({
          piece: 'ball', h: 1, life: rushing ? 1 : 0.75, flat: 0.5, tint: CLAY.foam, drag: 1.5,
          x: x - c * stern - s * out * side, y: y - s * stern + c * out * side,
          vx: -s * side * (rushing ? 34 : 17), vy: c * side * (rushing ? 34 : 17),
          scaleFrom: 7.5 + pace * 3 + jitter(beat, side) * 2, scaleTo: 5,
        });
        // The moustache of a ship in a hurry.
        if (rushing) fx.foam.emit({ piece: 'ball', h: 3, life: 0.42, flat: 0.7, tint: CLAY.foam, x: x + c * bow * 0.7 - s * side * 12, y: y + s * bow * 0.7 + c * side * 12, vx: -s * side * 90 - c * 40, vy: c * side * 90 - s * 40, scaleFrom: 9, scaleTo: 5, drag: 2 });
      }
      fx.foam.emit({ piece: 'ball', h: 1, life: 0.5, flat: 0.5, tint: CLAY.foam, x: x - c * (stern - 2) + jitter(beat, ship.id) * 8, y: y - s * (stern - 2) + jitter(ship.id, beat) * 8, scaleFrom: 9 + pace * 3, scaleTo: 6 });
      const side = beat % 2 ? 1 : -1;
      fx.foam.emit({ piece: 'ball', h: 2, life: 0.33, flat: 0.6, tint: CLAY.foam, x: x + c * bow * 0.53 - s * side * 15 * spread, y: y + s * bow * 0.53 + c * side * 15 * spread, vx: -s * side * 34, vy: c * side * 34, scaleFrom: 5 + pace * 2, scaleTo: 3.4 });
    }
    const stage = damageStage(ship.hp, ship.maxHp, true);
    if (stage >= 1 && beat % 2 === 0) fx.puff(x + jitter(beat, ship.id + 3) * 18, y + jitter(ship.id, beat + 3) * 18, stage === 2 ? 0x5a5250 : CLAY.smoke, 6, -20, 1, 5, 12, 38);
    if (stage === 2 || ship.burn) {
      fx.bits.emit({ piece: beat % 2 ? 'flame0' : 'flame1', x: x + jitter(beat, ship.id) * 7 - c * 6, y: y + jitter(ship.id, beat) * 7 - s * 6, h: 30, life: 0.17, scaleFrom: ship.burn ? 1.45 : 1.15, glow: 0.7, shrink: false });
    }
  }

  /* --------------------------------------------------------------- the table */

  draw(world: World, table: Table) {
    this.berths.clear();
    for (const ship of [world.player, ...world.enemies]) {
      const view = this.views.get(ship.id);
      if (view && table.shows(view.x, view.y, 190)) this.drawShip(ship, view, world, table);
    }
  }

  private drawShip(ship: Ship, view: ShipView, world: World, table: Table) {
    const { beat, kit } = table;
    const hand = table.still ? 0 : 1;
    const isPlayer = ship.kind === 'player';
    // Sinking: settles, tilts, takes the colour of the water and goes down, beat by beat.
    const beats = SINK_SECONDS * PRESENT_FPS;
    const sunk = ship.alive ? 0 : Math.ceil(clamp(ship.sinkingFor / SINK_SECONDS, 0, 1) * beats) / Math.ceil(beats);
    const hit = view.hit > 0;
    const tired = ship.charge?.phase === 'rest';
    if (sunk < 1) {
      // Set down by hand between two pictures of the table; from the deck the hand is gone and only the sea moves her.
      const tremble = hand * (1 - Math.min(1, this.smooth * 4));
      const swell = this.smooth > 0 ? this.clock * PRESENT_FPS : beat;
      const berth: Berth = {
        x: view.x + view.slipX + view.recoilX * hand + jitter(beat, ship.id) * 0.7 * tremble,
        y: -1 + Math.sin(swell * 0.55 + ship.id * 2) * 0.9 * hand - sunk * sunk * (ship.kind === 'galleon' ? 110 : 78) - (isPlayer ? (world.crew?.decks[0]?.water ?? 0) * 4.5 : 0),
        z: view.y + view.slipY + view.recoilY * hand + jitter(ship.id, beat) * 0.7 * tremble,
        turn: view.heading + jitter(ship.id, beat + 9) * 0.018 * tremble,
        pitch: (Math.sin(swell * 0.4 + ship.id) * 0.02 + (Math.min(300, ship.speed) / 150) * 0.03) * hand + sunk * 0.55 + (view.squeeze[0] - 1) * 0.5,
        roll: view.heel * hand + jitter(beat, ship.id + 4) * 0.02 * tremble + sunk * 0.4 + (tired ? Math.sin(swell * 0.9) * 0.12 * hand : 0),
        size: sizeOf(ship),
        // Squeezed by an invisible thumb, with the volume kept.
        stretch: view.squeeze,
      };
      kit.ship(ship.kind, damageStage(ship.hp, ship.maxHp, ship.alive))?.put({
        ...berth,
        tint: hit ? 0xffb9a6 : blend(ship.elite ? 0xb79ac4 : 0xffffff, 0x8fc4d2, sunk),
        glow: hit ? 0.35 : 0,
        hand: ship.id * 2.7,
        // Under a lens that stands on her planks the clay keeps almost still: its boiling is for the table.
        boil: 0.4 * (1 - 0.7 * Math.min(1, this.smooth * 2)),
      });
      this.berths.set(ship.id, berth);
      if (isPlayer) this.fitOut(berth, world, table, sunk);
      if (ship.elite) {
        this.fix(table, berth, 'pennant', [HULL[ship.kind].along * 0.12, deckOf(ship.kind) ? 108 : 66, 0], { turn: jitter(Math.floor(beat / 3), ship.id) * 0.5 * hand });
        this.fix(table, berth, 'prow', [HULL[ship.kind].bow * 0.62, 12, 0], { size: 0.8 });
      }
    }
    if (!ship.alive) return;
    if (isPlayer) {
      if (!table.low) kit.piece('playerRing')?.put({ x: view.x, y: 1, z: view.y, turn: hand * Math.floor(beat / 3) * 0.06, boil: 0.2, glow: 0.12 });
      this.drawPowers(view, world, table);
    }
    // On deck the hull plate of the screen says how the ship is; a bar over one's own masts would only be in the way.
    if (!this.bars || (isPlayer && table.low)) return;
    const lift = this.barLift(ship, view.heading);
    const big = ship.kind === 'galleon';
    const ratio = ship.hp / ship.maxHp;
    const tint = !isPlayer ? CLAY.red : ratio > 0.5 ? CLAY.green : ratio > 0.25 ? CLAY.amber : CLAY.red;
    drawBar(table, isPlayer ? 'player' : big ? 'big' : 'enemy', ratio, tint, view.x, view.y - lift, ship.id);
    if (ship.elite) {
      const at = table.over(view.x - 34 * table.labelScale, Math.max(view.y - lift, table.view.top + 11 * table.labelScale), SIGN_HEIGHT + 5);
      kit.piece('star')?.put({ ...at, size: 1.25 * at.scale * table.labelScale, turn: -Math.PI / 2 + (beat % 4 < 2 ? 0.12 : -0.12) * hand, glow: 0.3 });
    }
    if (tired) {
      // It missed, and sees stars.
      for (let i = 0; i < 3; i++) {
        const a = (Math.floor(beat / 2) * hand) / 1.6 + (i * Math.PI * 2) / 3;
        kit.piece('star')?.put({ x: view.x + Math.cos(a) * 24, y: 74, z: view.y + Math.sin(a) * 15, turn: a, glow: 0.35, size: 1.1 });
      }
    }
    if (ship.kind === 'chaser') this.drawRamWarning(ship, view.x, view.y - lift, world, table);
  }

  /** Puts a piece on board at (bow, up, starboard) from the middle of the ship. */
  private fix(table: Table, berth: Berth, piece: SmallName, [fx, fy, fz]: readonly [number, number, number], { turn = 0, size = 1, tint, glow, pitch = 0 }: { turn?: number; size?: number; tint?: number; glow?: number; pitch?: number } = {}) {
    const k = berth.size;
    const [lx, ly, lz] = [fx * k * berth.stretch[0], fy * k * berth.stretch[1], fz * k * berth.stretch[2]];
    // The same order as in Pieces: roll about the keel, then pitch, then turn.
    const [cr, sr, cp, sp, ct, st] = [Math.cos(berth.roll), Math.sin(berth.roll), Math.cos(berth.pitch), Math.sin(berth.pitch), Math.cos(berth.turn), Math.sin(berth.turn)];
    const [y1, z1] = [ly * cr - lz * sr, ly * sr + lz * cr];
    const [x2, y2] = [lx * cp - y1 * sp, lx * sp + y1 * cp];
    table.kit.piece(piece)?.put({
      x: berth.x + x2 * ct - z1 * st, y: berth.y + y2, z: berth.z + x2 * st + z1 * ct,
      turn: berth.turn + turn, pitch: berth.pitch + pitch, roll: berth.roll, size: size * k, tint, glow, hand: fx + fz, boil: 0.3,
    });
  }

  /** Every card the player took can be seen on the ship. */
  private fitOut(berth: Berth, world: World, table: Table, sunk: number) {
    if (sunk > 0.6) return;
    const { upgrades: own, build } = world;
    const { beat, still } = table;
    if (own.twinBow > 0) for (const side of [-1, 1]) this.fix(table, berth, 'gun', [50, 22, side * 9], { turn: side * 0.1, size: 1.05 });
    for (let i = 0; i < build.sideShots - world.config.player.broadside.count; i++) {
      for (const side of [-1, 1]) this.fix(table, berth, 'gun', [[-25, 27, 8][i]!, 20, side * 22], { turn: (side * Math.PI) / 2, size: 0.95 });
    }
    for (let i = 0; i < own.hull; i++) this.fix(table, berth, 'band', [[-22, 24, 2][i]!, 18, 0]);
    if (own.sails > 0) this.fix(table, berth, 'pennant', [-8, 106, 0], { size: 0.75 + own.sails * 0.15, tint: 0x8fd0ff, turn: still ? 0 : jitter(Math.floor(beat / 3), 5) * 0.5 });
    if (own.ram > 0) this.fix(table, berth, 'prow', [48, 10, 0], { size: 0.75 + own.ram * 0.14 });
    for (let i = 0; i < own.trailBarrel; i++) this.fix(table, berth, 'barrel', [-48 + (i === 2 ? 4 : 0), 27, i === 2 ? 0 : (i ? 7 : -7)], { size: 0.3 });
    if (own.magnet > 0) this.fix(table, berth, 'horseshoe', [25, 93, 0], { size: 0.8 + own.magnet * 0.2, turn: Math.PI / 2 });
    if (own.carpenter > 0 && !world.crew) {
      const deck = mountOf(berth);
      drawJoiner(table, joinerAt(...place(deck, [-12, 18.5, 12]), mul(deck.q, yaw(-0.6)), berth.size), true, 1);
    }
    for (let i = 0; i < own.fastReload; i++) this.fix(table, berth, 'bomb', [34 - i * 9, 20, i % 2 ? 6 : -6], { size: 0.55 });
    if (own.hotShot > 0) this.fix(table, berth, 'flame', [64, 24, 0], { size: 0.5 + own.hotShot * 0.12, turn: Math.PI / 2, glow: 0.8 });
  }

  /** Powers from crates: plates that circle the hull, powder that sparks, a magnet that pulls. */
  private drawPowers(view: ShipView, world: World, table: Table) {
    const { effects } = world;
    const { beat, kit, still } = table;
    // The last two seconds blink in two poses.
    const lit = (left: number) => left > 0 && (left > 2 || beat % 4 < 2);
    if (lit(effects.shield)) {
      const plates = Math.max(1, Math.ceil(effects.shieldHp / 10));
      for (let i = 0; i < plates; i++) {
        const a = (still ? 0 : beat * 0.13) + (i * Math.PI * 2) / plates;
        kit.piece('plate')?.put({ x: view.x + Math.cos(a) * 62, y: 26, z: view.y + Math.sin(a) * 62, turn: a + Math.PI / 2, roll: 0.9, glow: 0.12, hand: i });
      }
    }
    if (lit(effects.rapid)) {
      for (const side of [-1, 1]) for (const along of [-10, 12]) {
        const [c, s] = [Math.cos(view.heading), Math.sin(view.heading)];
        kit.piece((beat + along) % 2 ? 'flame0' : 'flame1')?.put({ x: view.x + c * along - s * side * 36, y: 24, z: view.y + s * along + c * side * 36, size: 0.7, glow: 0.8 });
      }
    }
    if (lit(effects.magnet)) {
      const size = (RING_RADIUS * (3 + (still ? 0 : 2 - (beat % 6) * 0.35))) / RING_RADIUS;
      kit.piece('ring')?.put({ x: view.x, y: 2, z: view.y, size, stretch: [1, 0.4, 1], tint: 0xff8a7a, boil: 0.3 });
    }
  }

  /** How far up the screen a ship reaches on this heading: its bow must stay clear of the bar. */
  barLift(ship: Ship, heading: number) {
    const { along, across } = HULL[ship.kind];
    return BAR_GAP + Math.hypot(along * Math.sin(heading), across * Math.cos(heading)) * sizeOf(ship);
  }

  /** Chasers show a "!" above their bar once they are close enough to commit to a ram. */
  private drawRamWarning(ship: Ship, x: number, y: number, world: World, table: Table) {
    const p = world.player;
    if (!p.alive || world.phase === 'ended' || ship.charge?.phase === 'rest') return;
    if (ship.charge?.phase !== 'run' && Math.hypot(p.x - ship.x, p.y - ship.y) >= RAM_WARNING_DISTANCE) return;
    const s = table.labelScale;
    const bob = table.still ? 0 : table.beat % 2;
    drawSign(table.kit, table.over, '!', x, Math.max(y - 33 * s - bob * 4, table.view.top + 40 * s), (1.45 + bob * 0.16) * s, 0xff4b36, bob * 0.08);
  }

  /* --------------------------------------------------------------- aims */

  /** Whoever is about to fire shows it: a row of red beads from the gun, and a ring that closes around the player. */
  drawAims(world: World, table: Table) {
    const { player } = world;
    const target = this.views.get(player.id);
    if (!player.alive || world.phase === 'ended' || !target) return;
    const { config } = world;
    for (const e of world.enemies) {
      const view = this.views.get(e.id);
      if (!e.alive || !view) continue;
      if (e.kind === 'shooter') {
        // The simulation only lets the cooldown run below the windup while the shooter has a clear aim.
        if (e.cooldowns.front > SHOOTER_WINDUP_SEC) continue;
        aimAt(table, view, target, HULL.shooter.bow + 4, Math.max(0, e.cooldowns.front) / SHOOTER_WINDUP_SEC, e.id);
      } else if ((e.kind === 'sloop' || e.kind === 'galleon') && e.aimSide) {
        const { weapon, windup } = config[e.kind];
        const beam = view.heading + (e.aimSide * Math.PI) / 2;
        const left = clamp(e.cooldowns.front / windup, 0, 1);
        const reach = weapon.projectileSpeed * weapon.projectileLifetime * (1 - left * 0.65);
        for (let i = 0; i < weapon.count; i++) {
          const k = (i - (weapon.count - 1) / 2) * weapon.spacing;
          beads(table, view.x + Math.cos(view.heading) * k, view.y + Math.sin(view.heading) * k, beam, HULL[e.kind].side + 6, reach, left);
        }
      }
    }
    for (const site of world.sites) {
      if (site.kind === 'fort' && site.active) aimAt(table, site, target, 58, clamp(site.cooldown / config.fort.windup, 0, 1), site.island);
    }
  }
}

export type { DamageStage };

/** Beads that march away from a gun; they turn bright in the last third of the aim. */
function beads(table: Table, x: number, y: number, angle: number, from: number, to: number, left: number) {
  const march = table.still ? 0 : (table.beat % 3) * 5;
  for (let d = from + march; d < to; d += 15) {
    const at = table.over(x + Math.cos(angle) * d, y + Math.sin(angle) * d, GUN_HEIGHT);
    table.kit.piece('ball')?.put({ x: at.x, y: at.y, z: at.z, turn: angle, size: 2.9, stretch: [1.7, 0.8, 0.9], tint: left < 0.34 ? 0xff3a24 : CLAY.red, glow: left < 0.34 ? 0.5 : 0.2, boil: 0.1, hand: d });
  }
}

function aimAt(table: Table, from: { x: number; y: number }, target: { x: number; y: number }, start: number, left: number, hand: number) {
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  beads(table, from.x, from.y, angle, start, Math.hypot(target.x - from.x, target.y - from.y) - 34, left);
  const ring = table.over(target.x, target.y, SIGN_HEIGHT - 12);
  table.kit.piece('reticle')?.put({ x: ring.x, y: ring.y, z: ring.z, turn: hand + left, size: ((36 + Math.ceil(left * 7) * 4) / RING_RADIUS) * ring.scale, glow: 0.15, boil: 0.2 });
}
