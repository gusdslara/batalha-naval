import type { ArenaPlan } from '../config/arena';
import type { IslandConfig } from '../config/gameplay';
import { islandCircle, nearestShore, shoreDistance, worldX, worldY } from '../simulation/collision';
import { read } from '../simulation/landform';
import { createLand, type Land, type Thing } from '../simulation/terrain';
import type { GameEvent, Site, World } from '../simulation/types';
import type { ClayKit, Ground } from './clay/ClayKit';
import { strewnOver, touches, type Strewn } from './clay/islands';
import { FORT_TOP } from './clay/models';
import type { Pieces } from './clay/Pieces';
import type { Feedback } from './feedback';
import { drawJoiner, joinerAt } from './folk';
import { CLAY } from './palette';
import { yaw } from './puppet';
import { drawBar, jitter, type Table } from './table';
import { drawThing, smokeOf, type Shock } from './things';

const ROPE_LINK = 24;
/** A float on every so many links. */
const FLOAT_EVERY = 8;
/** The limit is marked wherever it lies further than this (units) inside the picture. */
const LIMIT_GAP = 8;
/** Ground that sank more than this took its flowers and pebbles with it. */
const BLOWN = 3;
/** Towers are modelled small. */
const TOWER = 1.2;
/** The mountain is modelled a little lower than it stands. */
const CONE = { size: 1.02, rise: 1.14 } as const;
const HARBOUR_FLOATS = 10;
/** The planks of a pier over the water, and where its carpenters stand on them: along it, across it, and the way they look. */
const PIER_TOP = 11.6;
const JOINERS = [[15, 4.5, 0.5, 'joiner'], [41, -5.5, -2.9, 'fisher'], [44, 6.5, 0.2, 'joiner']] as const;

interface Place {
  island: IslandConfig;
  index: number;
  x: number;
  y: number;
  reach: number;
  strewn: Array<Strewn & { px: number; py: number; h: number; home: number }>;
  /** Tiles that shots have changed, by number: what is on the table and what it shows. */
  broken: Map<number, { pieces: Pieces | null; shows: string; busy: boolean }>;
  /** Version of the land that `strewn` and `broken` were last compared with. */
  seen: number;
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
  /** The land as it was made, for scenes without a match. */
  private untouched: Land[] = [];
  /** What just happened to a thing, by island and number. */
  private readonly shocks = new Map<string, Shock>();
  private kit: ClayKit | null = null;

  setArena(arena: ArenaPlan) {
    this.clear();
    this.arena = arena;
    this.untouched = createLand(arena);
    this.places = arena.islands.map((island, index) => {
      const { x, y } = islandCircle(island);
      const { lie, form } = this.untouched[index]!;
      const strewn = strewnOver(form).map((p) => ({ ...p, turn: p.turn + (island.rotation ?? 0), px: worldX(lie, p.x, p.z), py: worldY(lie, p.x, p.z), h: read(form.height, form, p.x, p.z), home: read(form.height, form, p.x, p.z) }));
      return { island, index, x, y, reach: form.reach + 70, strewn, broken: new Map(), seen: 0, quay: island.harbour ? this.quayOf(island, x, y) : null };
    });
  }

  /** A new match: whole islands again. */
  clear() {
    this.nudged.clear();
    this.aims.clear();
    this.shocks.clear();
    for (const place of this.places) {
      for (const tile of place.broken.values()) if (tile.pieces) this.kit?.discard(tile.pieces);
      place.broken = new Map();
      if (place.seen === 0) continue;
      place.seen = 0;
      for (const p of place.strewn) p.h = p.home;
    }
  }

  private quayOf(island: IslandConfig, x: number, y: number): Place['quay'] {
    const harbour = island.harbour!;
    const angle = Math.atan2(harbour.y - y, harbour.x - x);
    // From the harbour straight in, until there is land under the planks.
    let far = Math.hypot(harbour.x - x, harbour.y - y);
    while (far > 0 && shoreDistance(x + Math.cos(angle) * far, y + Math.sin(angle) * far, island) > 0) far -= 3;
    const beach = far - 22;
    const floats = Array.from({ length: HARBOUR_FLOATS }, (_, i) => ({ x: harbour.x + Math.cos((i / HARBOUR_FLOATS) * Math.PI * 2) * 130, y: harbour.y + Math.sin((i / HARBOUR_FLOATS) * Math.PI * 2) * 130 }));
    return { angle, x: x + Math.cos(angle) * beach, y: y + Math.sin(angle) * beach, floats: floats.filter((f) => nearestShore(f.x, f.y, this.arena.islands) > 14) };
  }

  handle(events: readonly GameEvent[]) {
    for (const e of events) {
      if (e.type !== 'islandImpact' && e.type !== 'thingBroken') continue;
      const id = e.type === 'thingBroken' ? e.thing : e.thingId;
      if (id < 0) continue;
      const key = `${e.island}:${id}`;
      const shock = this.shocks.get(key) ?? { broke: Infinity, hit: Infinity };
      this.shocks.set(key, e.type === 'thingBroken' ? { ...shock, broke: 0 } : { ...shock, hit: 0 });
    }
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
    for (const [key, shock] of this.shocks) {
      shock.broke += dt;
      shock.hit += dt;
      if (shock.broke > 2 && shock.hit > 2) this.shocks.delete(key);
    }
  }

  /** Smoke over the crater, thicker as the next eruption comes near. */
  leaveTraces(world: World, table: Table, fx: Feedback) {
    for (const place of this.places) if (table.shows(place.x, place.y, place.reach)) smokeOf(world.land[place.index]!, table, fx);
    for (const site of world.sites) {
      if (site.kind !== 'volcano' || !table.shows(site.x, site.y, 200)) continue;
      const every = site.cooldown < 1.5 ? 1 : site.cooldown < 5 ? 3 : 6;
      if (table.beat % every === 0) fx.puff(site.x + jitter(table.beat, 1) * 18, site.y + jitter(1, table.beat) * 18, site.cooldown < 1.5 ? 0x5a5250 : table.beat % 2 ? CLAY.smoke : 0x9b9089, 12, -26, 1.6, 8, 22, 142);
    }
  }

  draw(world: World | null, table: Table, showLimit: boolean) {
    this.kit = table.kit;
    for (const place of this.places) {
      const land = (world?.land ?? this.untouched)[place.index]!;
      if (land.version !== place.seen) this.mend(place, land, table.kit);
      if (!table.shows(place.x, place.y, place.reach)) continue;
      this.drawIsland(place, land, table);
      const site = world?.sites.find((s) => s.island === place.index) ?? null;
      this.drawSite(site, place, land, world, table);
    }
    if (showLimit) this.drawLimit(table);
  }

  /** The ground has changed: what lies on it sinks into the holes, and the tiles around them go back to the kiln. */
  private mend(place: Place, land: Land, kit: ClayKit) {
    const ground = kit.island(place.island);
    if (!ground) return;
    place.seen = land.version;
    for (const p of place.strewn) p.h = read(land.height, land.form, p.x, p.z);
    ground.tiles.forEach((_, i) => this.mendTile(place, land, kit, ground, i));
  }

  private mendTile(place: Place, land: Land, kit: ClayKit, ground: Ground, i: number) {
    const tile = ground.tiles[i]!;
    const bites = land.craters.filter((c) => touches(tile, c));
    if (!bites.length) return;
    const shows = bites.map((c) => `${c.x.toFixed(1)},${c.z.toFixed(1)},${c.floor.toFixed(1)}`).join(' ');
    const { broken } = place;
    const state = broken.get(i) ?? { pieces: null, shows: '', busy: false };
    broken.set(i, state);
    if (state.busy || state.shows === shows) return;
    state.busy = true;
    state.shows = shows;
    kit.breakTile(land.form, tile, bites.map((c) => ({ ...c })), land.height)
      .then((pieces) => {
        state.busy = false;
        // The match may be over, or another shot may have hit the same tile meanwhile.
        if (place.broken !== broken) {
          kit.discard(pieces);
          return;
        }
        if (state.pieces) kit.discard(state.pieces);
        state.pieces = pieces;
        kit.tell();
        this.mendTile(place, land, kit, ground, i);
      })
      .catch((error: unknown) => {
        state.busy = false;
        console.warn('A broken island could not be modelled.', error);
      });
  }

  private drawIsland(place: Place, land: Land, table: Table) {
    const { island, index, x, y, strewn, broken } = place;
    const { kit, shows } = table;
    const ground = kit.island(island);
    if (!ground) return;
    const { lie } = land;
    const turn = island.rotation ?? 0;
    ground.tiles.forEach((tile, i) => {
      const [mx, mz] = [(tile.x0 + tile.x1) / 2, (tile.z0 + tile.z1) / 2];
      if (!shows(worldX(lie, mx, mz), worldY(lie, mx, mz), Math.hypot(tile.x1 - tile.x0, tile.z1 - tile.z0) / 2 + 20)) return;
      (broken.get(i)?.pieces ?? tile.pieces).put({ x, y: 0, z: y, turn, hand: index * 7, boil: 0.3 });
    });
    // What grew where a ball dug a hole went up with the clay.
    for (const p of strewn) if (p.h > p.home - BLOWN && shows(p.px, p.py, 12)) kit.landmark(p.piece)?.put({ x: p.px, y: p.h - 0.6, z: p.py, turn: p.turn, size: p.size, tint: p.tint, hand: p.px, boil: 0.2 });
    const kind = island.kind ?? 'mesa';
    for (const thing of land.things) if (shows(thing.x, thing.y, thing.radius + thing.long + 70)) drawThing(thing, land, kind, table, this.shocks.get(`${index}:${thing.id}`));
  }

  private drawSite(site: Site | null, place: Place, land: Land, world: World | null, table: Table) {
    const { kind } = place.island;
    const thing = land.things.find((t) => t.type === 'tower' || t.type === 'cone');
    if (kind === 'fort' && thing) this.drawFort(site, thing, world, table);
    else if (kind === 'port') this.drawPort(site, place, table);
    else if (kind === 'volcano' && thing) this.drawVolcano(site, thing, world, table);
  }

  private flag(table: Table, x: number, y: number, z: number, tint: number, size: number, hand: number) {
    table.kit.piece(table.still || Math.floor((table.beat + hand) / 3) % 2 ? 'flag0' : 'flag1')?.put({ x, y, z, tint, size, hand });
  }

  private drawFort(site: Site | null, thing: Thing, world: World | null, table: Table) {
    const { kit, beat, still } = table;
    const island = site?.island ?? 0;
    const share = site ? site.hp / site.maxHp : 1;
    const hit = this.nudged.has(island);
    const shake = hit && !still ? jitter(beat, island) * 5 : 0;
    const [x, y, floor] = [thing.x, thing.y, thing.base - 1];
    kit.piece(share <= 0 ? 'fortRuin' : share <= 0.5 ? 'fortCracked' : 'fortTower')?.put({ x: x + shake, y: floor, z: y, size: TOWER * thing.size, stretch: hit ? [1.04, 0.92, 1.04] : [1, 1, 1], tint: hit ? 0xffd9cc : 0xffffff, hand: island, boil: 0.3 });
    if (share <= 0) return;
    // The gun turns by notches, like everything a hand moves.
    let aim = 0.6;
    let back = 0;
    if (site && world) {
      const p = world.player;
      const wanted = Math.atan2(p.y - y, p.x - x);
      const near = p.alive && Math.hypot(p.x - x, p.y - y) < world.config.fort.range * 1.3;
      aim = near ? Math.round(wanted / 0.12) * 0.12 : (this.aims.get(island) ?? wanted);
      this.aims.set(island, aim);
      if (site.cooldown > world.config.fort.weapon.cooldown - 0.17) back = 9;
    }
    kit.piece('fortGun')?.put({ x: x + shake - Math.cos(aim) * back, y: floor + FORT_TOP * 0.95, z: y - Math.sin(aim) * back, turn: aim, size: 1.15, pitch: 0.04, glow: site?.active ? 0.12 : 0, hand: island + 2 });
    this.flag(table, x - 27, floor + 52, y - 14, CLAY.red, 1.1, island);
    if (share < 1) drawBar(table, 'big', share, CLAY.red, x, y - 92, island);
  }

  private drawPort(site: Site | null, { island, index, quay }: Place, table: Table) {
    if (!quay) return;
    const active = site?.active ?? false;
    const { kit, beat, still } = table;
    kit.piece('pier')?.put({ x: quay.x, y: 0, z: quay.y, turn: quay.angle, hand: index, boil: 0.2 });
    const open = !site || site.stock > 0;
    quay.floats.forEach((f, i) => {
      const bob = still ? 0 : (Math.floor(beat / 4) + i) % 2;
      kit.piece('buoy')?.put({ x: f.x, y: bob * 1.6, z: f.y, size: 0.8, roll: bob * 0.12, tint: open ? 0xffffff : 0x8a8f96, hand: i });
    });
    const at = island.harbour!;
    // The sign of the harbour lies on the water while there is still timber to give.
    if (open) kit.piece('anchor')?.put({ x: at.x, y: 3, z: at.y, size: 2.3, tint: active ? 0xa9f07c : 0xffffff, glow: active ? 0.35 : 0.1, boil: 0.25 });
    const [c, s] = [Math.cos(quay.angle), Math.sin(quay.angle)];
    // Carpenters: they wait for work, and hammer while a ship is being mended.
    JOINERS.forEach(([along, across, turn, kind], i) => drawJoiner(table, joinerAt(quay.x + c * along - s * across, PIER_TOP, quay.y + s * along + c * across, yaw(quay.angle + turn)), active, index * 3 + i, kind));
    this.flag(table, quay.x - c * 8 - s * 18, 8, quay.y - s * 8 + c * 18, open ? 0x3d8fd8 : 0x8a8f96, 1.3, index);
  }

  private drawVolcano(site: Site | null, cone: Thing, world: World | null, table: Table) {
    const { beat, still } = table;
    const { period } = world?.config.volcano ?? { period: 1 };
    const cooldown = site?.cooldown ?? 99;
    const spent = period - cooldown;
    const trembling = site !== null && this.nudged.has(site.island) && !still;
    const pose = site?.active ? (beat % 2 ? 'volcano1' : 'volcano2') : spent >= 0 && spent < 1.3 ? 'volcano2' : cooldown < 4 ? 'volcano1' : 'volcano0';
    table.kit.piece(pose)?.put({ x: cone.x + (trembling ? jitter(beat, 2) * 5 : 0), y: cone.base - 2, z: cone.y + (trembling ? jitter(3, beat) * 5 : 0), size: CONE.size, stretch: [1, CONE.rise + (trembling ? (beat % 2) * 0.05 : 0), 1], hand: 3, boil: 0.4 });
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
