import type { ArenaPlan } from '../config/arena';
import type { IslandConfig } from '../config/gameplay';
import { islandCircle, nearestShore } from '../simulation/collision';
import type { Site, World } from '../simulation/types';
import { plantsOf, shoreAt, type Plant } from './clay/islands';
import { FORT_TOP, VOLCANO_ISLAND } from './clay/models';
import type { Feedback } from './feedback';
import { CLAY } from './palette';
import { drawBar, jitter, type Table } from './table';

const ROPE_LINK = 24;
/** A float on every so many links. */
const FLOAT_EVERY = 8;
/** The limit is marked wherever it lies further than this (units) inside the picture. */
const LIMIT_GAP = 8;
/** Towers are modelled small and stand on a yard. */
const TOWER = { size: 1.2, floor: 18 } as const;
const HARBOUR_FLOATS = 10;

interface Place {
  island: IslandConfig;
  index: number;
  x: number;
  y: number;
  reach: number;
  plants: Array<Plant & { px: number; py: number }>;
  /** Direction of the harbour, and where its beach begins. */
  quay: { angle: number; x: number; y: number; floats: Array<{ x: number; y: number }> } | null;
}

/** Islands with everything that stands on them, and the rope around the sea. */
export class Scenery {
  private places: Place[] = [];
  private arena: ArenaPlan = { width: 1, height: 1, margin: 0, islands: [], playerSpawn: { x: 0, y: 0, heading: 0 } };
  /** Seconds an island still trembles, by index. */
  private readonly nudged = new Map<number, number>();
  /** Where the gun of a fort last pointed. */
  private readonly aims = new Map<number, number>();

  setArena(arena: ArenaPlan) {
    this.arena = arena;
    this.nudged.clear();
    this.aims.clear();
    this.places = arena.islands.map((island, index) => {
      const { x, y, radius } = islandCircle(island);
      const turn = island.rotation ?? 0;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const plants = plantsOf(island, index).map((p) => ({ ...p, px: x + p.x * c - p.z * s, py: y + p.x * s + p.z * c }));
      return { island, index, x, y, reach: radius + 60, plants, quay: island.harbour ? this.quayOf(island, x, y) : null };
    });
  }

  private quayOf(island: IslandConfig, x: number, y: number): Place['quay'] {
    const { harbour, rotation = 0 } = island;
    const angle = Math.atan2(harbour!.y - y, harbour!.x - x);
    const beach = shoreAt(island, angle - rotation) - 24;
    const floats = Array.from({ length: HARBOUR_FLOATS }, (_, i) => ({ x: harbour!.x + Math.cos((i / HARBOUR_FLOATS) * Math.PI * 2) * 130, y: harbour!.y + Math.sin((i / HARBOUR_FLOATS) * Math.PI * 2) * 130 }));
    return { angle, x: x + Math.cos(angle) * beach, y: y + Math.sin(angle) * beach, floats: floats.filter((f) => nearestShore(f.x, f.y, this.arena.islands) > 14) };
  }

  /** An island trembles for a moment: a hit on its fort, or the mountain before it breaks out. */
  nudge = (island: number, seconds: number) => {
    this.nudged.set(island, seconds);
  };

  update(dt: number) {
    for (const [island, left] of this.nudged) {
      if (left <= dt) this.nudged.delete(island);
      else this.nudged.set(island, left - dt);
    }
  }

  /** Smoke over the crater, thicker as the next eruption comes near. */
  leaveTraces(world: World, table: Table, fx: Feedback) {
    for (const site of world.sites) {
      if (site.kind !== 'volcano' || !table.shows(site.x, site.y, 200)) continue;
      const every = site.cooldown < 1.5 ? 1 : site.cooldown < 5 ? 3 : 6;
      if (table.beat % every === 0) fx.puff(site.x + jitter(table.beat, 1) * 18, site.y + jitter(1, table.beat) * 18, site.cooldown < 1.5 ? 0x5a5250 : table.beat % 2 ? CLAY.smoke : 0x9b9089, 12, -26, 1.6, 8, 22, 104);
    }
  }

  draw(world: World | null, table: Table, showLimit: boolean) {
    for (const place of this.places) {
      if (!table.shows(place.x, place.y, place.reach)) continue;
      this.drawIsland(place, table);
      const site = world?.sites.find((s) => s.island === place.index);
      if (site) this.drawSite(site, place, world!, table);
    }
    if (showLimit) this.drawLimit(table);
  }

  private drawIsland({ island, index, x, y, plants }: Place, { kit, beat }: Table) {
    const pieces = kit.island(island, index);
    if (!pieces) return;
    pieces.put({ x, y: 0, z: y, turn: island.rotation ?? 0, hand: index * 7, boil: 0.3 });
    // The animator nudges the leaves every few takes.
    const pose = Math.floor((beat + index * 5) / 4);
    plants.forEach((plant, k) => {
      const pieces = plant.palm ? kit.palm(pose + k) : kit.piece('bush');
      pieces?.put({ x: plant.px, y: plant.palm ? 6 : 17, z: plant.py, turn: plant.turn + jitter(pose, index + k) * 0.05, pitch: jitter(k + index, pose) * 0.05, size: plant.size, hand: index * 3 + k, boil: 0.3 });
    });
  }

  private drawSite(site: Site, place: Place, world: World, table: Table) {
    if (site.kind === 'fort') this.drawFort(site, world, table);
    else if (site.kind === 'port') this.drawPort(site, place, table);
    else this.drawVolcano(site, place, world, table);
  }

  private flag(table: Table, x: number, y: number, z: number, tint: number, size: number, hand: number) {
    table.kit.piece(table.still || Math.floor((table.beat + hand) / 3) % 2 ? 'flag0' : 'flag1')?.put({ x, y, z, tint, size, hand });
  }

  private drawFort(site: Site, world: World, table: Table) {
    const { kit, beat, still } = table;
    const share = site.hp / site.maxHp;
    const hit = this.nudged.has(site.island);
    const shake = hit && !still ? jitter(beat, site.island) * 5 : 0;
    const { size, floor } = TOWER;
    kit.piece(share <= 0 ? 'fortRuin' : share <= 0.5 ? 'fortCracked' : 'fortTower')?.put({ x: site.x + shake, y: floor, z: site.y, size, stretch: hit ? [1.04, 0.92, 1.04] : [1, 1, 1], tint: hit ? 0xffd9cc : 0xffffff, hand: site.island, boil: 0.3 });
    if (share <= 0) return;
    // The gun turns by notches, like everything a hand moves.
    const p = world.player;
    const wanted = Math.atan2(p.y - site.y, p.x - site.x);
    const before = this.aims.get(site.island) ?? wanted;
    const near = p.alive && Math.hypot(p.x - site.x, p.y - site.y) < world.config.fort.range * 1.3;
    const aim = near ? Math.round(wanted / 0.12) * 0.12 : before;
    this.aims.set(site.island, aim);
    const justFired = site.cooldown > world.config.fort.weapon.cooldown - 0.17;
    const back = justFired ? 9 : 0;
    kit.piece('fortGun')?.put({ x: site.x + shake - Math.cos(aim) * back, y: floor + FORT_TOP * 0.95, z: site.y - Math.sin(aim) * back, turn: aim, size: 1.15, pitch: 0.04, glow: site.active ? 0.12 : 0, hand: site.island + 2 });
    this.flag(table, site.x - 27, floor + 52, site.y - 14, CLAY.red, 1.1, site.island);
    if (share < 1) drawBar(table, 'big', share, CLAY.red, site.x, site.y - 92, site.island);
  }

  private drawPort(site: Site, { island, quay }: Place, table: Table) {
    if (!quay) return;
    const { kit, beat, still } = table;
    kit.piece('pier')?.put({ x: quay.x, y: 0, z: quay.y, turn: quay.angle, hand: site.island, boil: 0.2 });
    const open = site.stock > 0;
    quay.floats.forEach((f, i) => {
      const bob = still ? 0 : (Math.floor(beat / 4) + i) % 2;
      kit.piece('buoy')?.put({ x: f.x, y: bob * 1.6, z: f.y, size: 0.8, roll: bob * 0.12, tint: open ? 0xffffff : 0x8a8f96, hand: i });
    });
    const at = island.harbour!;
    // The sign of the harbour lies on the water while there is still timber to give.
    if (open) kit.piece('anchor')?.put({ x: at.x, y: 3, z: at.y, size: 2.3, tint: site.active ? 0xa9f07c : 0xffffff, glow: site.active ? 0.35 : 0.1, boil: 0.25 });
    const [c, s] = [Math.cos(quay.angle), Math.sin(quay.angle)];
    for (let i = 0; i < 3; i++) {
      // Carpenters: they stroll, and run and hammer while a ship is being mended.
      const pace = still ? 0 : site.active ? beat : Math.floor(beat / 5);
      const along = 14 + ((pace * 4 + i * 17) % 44);
      kit.piece('sailor')?.put({ x: quay.x + c * along - s * (i - 1) * 7, y: 12 + (site.active && (beat + i) % 2 ? 4 : 0), z: quay.y + s * along + c * (i - 1) * 7, turn: quay.angle + (i % 2 ? 0 : Math.PI), size: 1.05, hand: i });
    }
    this.flag(table, quay.x - c * 8 - s * 18, 8, quay.y - s * 8 + c * 18, open ? 0x3d8fd8 : 0x8a8f96, 1.3, site.island);
  }

  private drawVolcano(site: Site, { island }: Place, world: World, table: Table) {
    const { beat, still } = table;
    const { period } = world.config.volcano;
    const spent = period - site.cooldown;
    const trembling = this.nudged.has(site.island) && !still;
    const pose = site.active ? (beat % 2 ? 'volcano1' : 'volcano2') : spent >= 0 && spent < 1.3 ? 'volcano2' : site.cooldown < 4 ? 'volcano1' : 'volcano0';
    table.kit.piece(pose)?.put({ x: site.x + (trembling ? jitter(beat, 2) * 5 : 0), y: 0, z: site.y + (trembling ? jitter(3, beat) * 5 : 0), size: island.width / VOLCANO_ISLAND, stretch: trembling ? [1, 1 + (beat % 2) * 0.05, 1] : [1, 1, 1], hand: 3, boil: 0.4 });
  }

  /** Ships stop at the limit of the sea: a rope with floats shows it, and the water simply goes on behind it. */
  private drawLimit({ kit, view, beat, still }: Table) {
    const { width, height } = this.arena;
    const [left, right, top, bottom] = [-view.left > LIMIT_GAP, view.right - width > LIMIT_GAP, -view.top > LIMIT_GAP, view.bottom - height > LIMIT_GAP];
    if (!left && !right && !top && !bottom) return;
    const [rope, buoy] = [kit.piece('rope'), kit.piece('buoy')];
    const line = (fixed: number, from: number, to: number, across: boolean) => {
      for (let i = Math.ceil(from / ROPE_LINK); i * ROPE_LINK <= to; i++) {
        const at = i * ROPE_LINK;
        const [x, z] = across ? [at, fixed] : [fixed, at];
        if (i % FLOAT_EVERY) rope?.put({ x, y: 1, z, turn: across ? 0 : Math.PI / 2, hand: i + 40, tint: i % 2 ? 0xffffff : 0xd8c4a4 });
        else buoy?.put({ x, y: still ? 0 : ((Math.floor(beat / 4) + i / FLOAT_EVERY) % 2) * 1.6, z, hand: i });
      }
    };
    const across = [Math.max(0, view.left - ROPE_LINK), Math.min(width, view.right + ROPE_LINK)] as const;
    const down = [Math.max(0, view.top - ROPE_LINK), Math.min(height, view.bottom + ROPE_LINK)] as const;
    if (top) line(0, ...across, true);
    if (bottom) line(height, ...across, true);
    if (left) line(0, ...down, false);
    if (right) line(width, ...down, false);
  }
}
