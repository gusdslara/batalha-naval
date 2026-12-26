import type { GameplayConfig, IslandConfig } from '../config/gameplay';
import { specOf, type Clay, type Loot, type ThingSpec, type ThingType } from '../config/islandKinds';
import { farFromSegment, lieOf, localX, localZ, nearIsland, worldX, worldY, type Lie } from './collision';
import { CELL, clayAt, read, SHALLOWS, type Form } from './landform';
import { clamp } from './math';
import type { World } from './types';

/**
 * The land of a match, damage included. Everything that needs to know what is at a spot of the map asks
 * here: shots, guns that look for a clear line, the renderer, and whoever walks on it. Reading never
 * changes anything and never rolls dice, and the same match always has the same land.
 *
 * Coordinates are those of the sea (x, y); heights are units over the water. The outline of an island
 * never changes: shots lower what is on it but not below the beach, so charts and shores stay true.
 */

/** What is under a spot. 'blocked': inside something solid that stands there. */
export type GroundKind = 'deep' | 'shallows' | 'beach' | 'ground' | 'rock' | 'blocked';

export interface Land {
  /** Index in config.arena.islands. */
  readonly island: number;
  readonly lie: Lie;
  readonly form: Form;
  /** Height at every node of the form's grid. Shared with the form until the first shot digs into it. */
  height: Float32Array;
  craters: Crater[];
  things: Thing[];
  /** Counts every change of the ground: a picture made at another count is out of date. */
  version: number;
}

/** A bite out of the ground, in the island's own frame: a round-bottomed well open to the sky. */
export interface Crater {
  x: number;
  z: number;
  r: number;
  /** Height of its lowest point. */
  floor: number;
  clay: Clay;
}

export interface Thing {
  /** Index in Land.things. */
  readonly id: number;
  readonly type: ThingType;
  /** Place on the sea chart, and turn there. */
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly size: number;
  /** Solid part: radius around a middle line of half length `long` along `turn`. Radius 0: nothing to bump into. */
  readonly radius: number;
  readonly long: number;
  /** Height of the ground it stands on; it goes down with it. */
  base: number;
  hp: number;
  readonly maxHp: number;
  /** 0 is whole; the last stage is rubble. */
  stage: number;
  loot: Loot | null;
  /** Direction of the shot that broke it: palms fall that way. */
  fell: number;
}

export function createLand(arena: GameplayConfig['arena']): Land[] {
  return arena.islands.map((island, index) => {
    const lie = lieOf(island);
    const { form } = lie;
    return {
      island: index,
      lie,
      form,
      height: form.height,
      craters: [],
      version: 0,
      things: form.things.map((plan, id): Thing => {
        const spec = specOf(plan.type);
        return {
          id,
          type: plan.type,
          x: worldX(lie, plan.x, plan.z),
          y: worldY(lie, plan.x, plan.z),
          turn: plan.turn + (island.rotation ?? 0),
          size: plan.size,
          radius: spec.radius * plan.size,
          long: (spec.long ?? 0) * plan.size,
          base: read(form.height, form, plan.x, plan.z),
          hp: spec.hp,
          maxHp: spec.hp,
          stage: 0,
          loot: plan.loot ?? null,
          fell: 0,
        };
      }),
    };
  });
}

/* ------------------------------------------------------------------ asking */

const lastStage = (spec: ThingSpec) => spec.heights.length - 1;
/** Height of a thing over the water, at its present stage. */
export const thingTop = (thing: Thing) => thing.base + specOf(thing.type).heights[thing.stage]! * thing.size;
export const isRubble = (thing: Thing) => thing.stage > 0 && thing.stage === lastStage(specOf(thing.type));

/** Distance from a spot to the solid part of a thing, negative inside. */
export function toThing(thing: Thing, x: number, y: number): number {
  let dx = x - thing.x;
  let dy = y - thing.y;
  if (thing.long > 0) {
    const c = Math.cos(thing.turn);
    const s = Math.sin(thing.turn);
    const along = clamp(dx * c + dy * s, -thing.long, thing.long);
    dx -= c * along;
    dy -= s * along;
  }
  return Math.sqrt(dx * dx + dy * dy) - thing.radius;
}

/** Height of the ground at a spot of one island. */
export const heightOn = (land: Land, x: number, y: number) => read(land.height, land.form, localX(land.lie, x, y), localZ(land.lie, x, y));

/** The island whose land or shallows cover a spot, or null in open water. */
export function landAt(world: Pick<World, 'land'>, x: number, y: number): Land | null {
  for (const land of world.land) {
    const { lie } = land;
    const far = lie.reach + SHALLOWS;
    if ((x - lie.cx) ** 2 + (y - lie.cy) ** 2 >= far * far) continue;
    if (read(land.form.shore, land.form, localX(lie, x, y), localZ(lie, x, y)) < SHALLOWS) return land;
  }
  return null;
}

/** Height of the bare ground at (x, y), craters included: negative under water, DEEP far from land. */
export function groundHeight(world: Pick<World, 'land'>, x: number, y: number): number {
  const land = landAt(world, x, y);
  return land ? heightOn(land, x, y) : DEEP;
}
export const DEEP = -30;

/** The solid thing at a spot (rubble no longer counts), or null. `room` widens it by a body's radius. */
export function solidAt(world: Pick<World, 'land'>, x: number, y: number, room = 0): Thing | null {
  const land = landAt(world, x, y);
  if (!land) return null;
  for (const thing of land.things) {
    if (thing.radius === 0 || isRubble(thing)) continue;
    const far = thing.radius + thing.long + room;
    if ((x - thing.x) ** 2 + (y - thing.y) ** 2 < far * far && toThing(thing, x, y) < room) return thing;
  }
  return null;
}

/** Every solid thing whose edge is within `room` of a spot, for bodies that must slide around them. */
export function solidsNear(world: Pick<World, 'land'>, x: number, y: number, room: number): Thing[] {
  const out: Thing[] = [];
  for (const land of world.land) {
    const far = land.lie.reach + room;
    if ((x - land.lie.cx) ** 2 + (y - land.lie.cy) ** 2 >= far * far) continue;
    for (const thing of land.things) if (thing.radius > 0 && !isRubble(thing) && toThing(thing, x, y) < room) out.push(thing);
  }
  return out;
}

/** What is at (x, y): the one question a walking pirate has to ask. */
export function groundKind(world: Pick<World, 'land'>, x: number, y: number): GroundKind {
  const land = landAt(world, x, y);
  if (!land) return 'deep';
  const clay = clayAt(land.form, localX(land.lie, x, y), localZ(land.lie, x, y));
  const d = read(land.form.shore, land.form, localX(land.lie, x, y), localZ(land.lie, x, y));
  if (d >= 0) return 'shallows';
  if (solidAt(world, x, y)) return 'blocked';
  return clay === 'turf' || clay === 'stone' ? 'ground' : clay === 'rock' ? 'rock' : 'beach';
}

/** Height, kind and island of a spot in one answer. */
export function groundAt(world: Pick<World, 'land'>, x: number, y: number): { height: number; kind: GroundKind; island: number } {
  return { height: groundHeight(world, x, y), kind: groundKind(world, x, y), island: landAt(world, x, y)?.island ?? -1 };
}

/** A beach where a boat can be pulled ashore. */
export interface Landing {
  /** On the waterline, and the direction (radians) that leads inland. */
  x: number;
  y: number;
  inland: number;
}
/** Steps higher than this need a climb. */
export const STEP_UP = 9;

/** Beaches of an island with open water in front and ground to walk on behind, about `apart` units from each other. */
export function landingsOf(land: Land, apart = 90): Landing[] {
  const { form, lie } = land;
  const found: Landing[] = [];
  const e = 4;
  for (let i = 0; i < form.rim.length; i += 2) {
    const [x, z] = [form.rim[i]!, form.rim[i + 1]!];
    const gx = read(form.shore, form, x - e, z) - read(form.shore, form, x + e, z);
    const gz = read(form.shore, form, x, z - e) - read(form.shore, form, x, z + e);
    const long = Math.hypot(gx, gz) || 1;
    const [ix, iz] = [gx / long, gz / long];
    if (read(form.shore, form, x - ix * 60, z - iz * 60) < 45) continue; // no room for a ship to lie off
    let height = 0;
    let walkable = true;
    for (let s = 6; s <= 54 && walkable; s += 6) {
      const next = read(land.height, form, x + ix * s, z + iz * s);
      walkable = next > 0 && Math.abs(next - height) <= STEP_UP && (s > 18 || clayAt(form, x + ix * s, z + iz * s) === 'sand');
      height = next;
    }
    const [wx, wy] = [worldX(lie, x, z), worldY(lie, x, z)];
    if (!walkable || found.some((l) => Math.hypot(l.x - wx, l.y - wy) < apart)) continue;
    if (land.things.some((t) => t.radius > 0 && toThing(t, wx + (ix * lie.cos - iz * lie.sin) * 24, wy + (ix * lie.sin + iz * lie.cos) * 24) < 12)) continue;
    found.push({ x: wx, y: wy, inland: Math.atan2(ix * lie.sin + iz * lie.cos, ix * lie.cos - iz * lie.sin) });
  }
  return found;
}

/* ------------------------------------------------------------------ shots over land */

/** Height of a ship's guns over the water. */
export const GUN_HEIGHT = 21;
/** A shot from higher up (a tower) has come down to deck height after this way. */
const DESCENT = 220;

/**
 * Height of a ball after flying `flown` of its `reach`: nearly level at first, then it drops into the
 * sea. So it clears beaches and low ground, and falls on them at the end of its range.
 */
export function shotHeight(from: number, flown: number, reach: number): number {
  const k = clamp(flown / reach, 0, 1);
  const extra = from > GUN_HEIGHT ? (from - GUN_HEIGHT) * Math.max(0, 1 - flown / DESCENT) ** 1.5 : 0;
  return GUN_HEIGHT - (GUN_HEIGHT - 2) * k * k * k + extra;
}

export interface LandHit {
  /** Share of the segment flown when it hit. */
  t: number;
  land: Land;
  thing: Thing | null;
  /** Height of the impact, and what was hit. */
  height: number;
  clay: Clay;
}
const hit: LandHit = { t: 0, land: null as unknown as Land, thing: null, height: 0, clay: 'sand' };
const LOOK = 3;

/**
 * First land a ball meets between two points, having flown `flown` when it starts. Null when it passes
 * over everything. `skip` is an island whose tower fired it: its own walls do not stop it.
 * The answer is reused by the next call.
 */
export function shotMeetsLand(lands: readonly Land[], ax: number, ay: number, bx: number, by: number, from: number, flown: number, reach: number, skip = -1): LandHit | null {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.sqrt(dx * dx + dy * dy);
  let first: LandHit | null = null;
  for (const land of lands) {
    if (land.island === skip) continue;
    const { lie, form } = land;
    // Nearest point of the way to the middle of the island: most islands are out of it here.
    const k = length === 0 ? 0 : clamp(((lie.cx - ax) * dx + (lie.cy - ay) * dy) / (length * length), 0, 1);
    if ((ax + dx * k - lie.cx) ** 2 + (ay + dy * k - lie.cy) ** 2 >= lie.reach * lie.reach) continue;
    for (let s = 0; ; s = Math.min(length, s)) {
      const t = length === 0 ? 0 : s / length;
      if (first && t >= first.t) break;
      const x = ax + dx * t;
      const y = ay + dy * t;
      const lx = localX(lie, x, y);
      const lz = localZ(lie, x, y);
      const d = read(form.shore, form, lx, lz);
      if (d < 0) {
        const ball = shotHeight(from, flown + s, reach);
        const ground = read(land.height, form, lx, lz);
        let thing: Thing | null = null;
        for (const other of land.things) {
          if (other.radius === 0) continue;
          const far = other.radius + other.long;
          if ((x - other.x) ** 2 + (y - other.y) ** 2 < far * far && ball < thingTop(other) && toThing(other, x, y) < 0) {
            thing = other;
            break;
          }
        }
        if (thing || ball <= ground) {
          hit.t = t;
          hit.land = land;
          hit.thing = thing;
          hit.height = Math.max(ball, ground);
          hit.clay = thing ? specOf(thing.type).clay : (clayAt(form, lx, lz) ?? 'sand');
          first = hit;
          break;
        }
      }
      if (s >= length) break;
      s += Math.max(LOOK, d - 1);
    }
  }
  return first;
}

/** True when nothing tall stands between a gun and its target: what an enemy asks before it aims. */
export function clearShot(world: Pick<World, 'land' | 'config'>, ax: number, ay: number, bx: number, by: number, reach: number, from = GUN_HEIGHT, skip = -1): boolean {
  // The islands are looked at once per call, and most calls find none near the line.
  const { islands } = world.config.arena;
  for (const land of world.land) {
    if (land.island === skip || farFromSegment(ax, ay, bx, by, islands[land.island]!, 0)) continue;
    return shotMeetsLand(world.land, ax, ay, bx, by, from, 0, reach, skip) === null;
  }
  return true;
}

/* ------------------------------------------------------------------ damage */

/** How each clay takes a ball: radius of the bite and how much height it takes at once. */
const BITE: Record<'sand' | 'turf' | 'rock' | 'stone', { r: number; deep: number }> = {
  sand: { r: 13, deep: 4 },
  turf: { r: 19, deep: 15 },
  rock: { r: 15, deep: 11 },
  stone: { r: 15, deep: 9 },
};
/** Ground is never dug below this: a hole ends above the water, and shots at deck height pass over it. */
const BEDROCK = 11;
const BEACH_BEDROCK = 3;
/** Two bites closer than this are one, deeper. */
const SAME_BITE = 9;

/** Takes a bite out of the ground. Returns the height it had there. */
export function dig(land: Land, x: number, y: number, scale = 1): number {
  const { form, lie } = land;
  const lx = localX(lie, x, y);
  const lz = localZ(lie, x, y);
  const clay = clayAt(form, lx, lz) ?? 'sand';
  const before = read(land.height, form, lx, lz);
  const bite = BITE[clay];
  // The rim of a step is lower than the step itself: what counts is the highest ground the bite reaches.
  let top = before;
  for (let k = 0; k < 8; k++) top = Math.max(top, read(land.height, form, lx + Math.cos(k * 0.7854) * bite.r * 0.7, lz + Math.sin(k * 0.7854) * bite.r * 0.7));
  const floor = Math.max(top > 13 ? BEDROCK : BEACH_BEDROCK, top - bite.deep * scale);
  if (floor >= top - 0.5) return before;
  const known = land.craters.find((c) => c.floor > floor && (c.x - lx) ** 2 + (c.z - lz) ** 2 < SAME_BITE * SAME_BITE);
  const crater: Crater = known ?? { x: lx, z: lz, r: bite.r * (0.85 + 0.3 * Math.sqrt(scale)) * (0.9 + 0.2 * fraction(lx * 0.37 + lz * 0.73)), floor, clay };
  if (land.height === form.height) land.height = form.height.slice();
  const { r } = crater;
  let changed = false;
  for (let j = Math.ceil((crater.z - r - form.z0) / CELL); j <= (crater.z + r - form.z0) / CELL; j++) {
    for (let i = Math.ceil((crater.x - r - form.x0) / CELL); i <= (crater.x + r - form.x0) / CELL; i++) {
      if (i < 0 || j < 0 || i >= form.cols || j >= form.rows) continue;
      const q2 = (form.x0 + i * CELL - crater.x) ** 2 + (form.z0 + j * CELL - crater.z) ** 2;
      if (q2 >= r * r) continue;
      const k = j * form.cols + i;
      const bowl = floor + (r - Math.sqrt(r * r - q2)) * 0.6;
      // Under water the ground stays, and no hole reaches down to it: the outline is not to be moved.
      if (form.shore[k]! >= 0 || land.height[k]! <= bowl) continue;
      land.height[k] = bowl;
      changed = true;
    }
  }
  // A bite into a hole that is as deep as it gets leaves nothing to show.
  if (!changed) return before;
  crater.floor = floor;
  if (!known) land.craters.push(crater);
  land.version += 1;
  return before;
}
const fraction = (v: number) => v - Math.floor(v);

/** Stage of a thing with these hit points left. */
export function stageFor(thing: Thing): number {
  const last = lastStage(specOf(thing.type));
  if (thing.maxHp === 0) return thing.stage;
  if (thing.hp <= 0) return last;
  return Math.min(last - 1, Math.floor((1 - thing.hp / thing.maxHp) * last));
}

/** True when an island is close enough to a point for its shallows to matter. */
export const nearLand = (island: IslandConfig, x: number, y: number, room: number) => nearIsland(island, x, y, room + SHALLOWS);
