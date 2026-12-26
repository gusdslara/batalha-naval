import type { ThingType } from '../config/islandKinds';
import { specOf } from '../config/islandKinds';
import { nearestShore } from './collision';
import { blast } from './combat';
import { angleTo, dist2 } from './math';
import { dropCoins, dropCrate, spawnPickup } from './pickups';
import { damageFort } from './sites';
import { dig, heightOn, isRubble, landAt, stageFor, thingTop, toThing, type Land, type LandHit, type Thing } from './terrain';
import type { World } from './types';

/**
 * What shots and blasts do to islands: things crack stage by stage and fall, ground loses clay, and
 * what was hidden in it is washed out to where a ship can reach it.
 */

/** Room a prize needs around it so that the ship can sail over it. */
const AFLOAT = 34;

/** Water beside an island, on the side of the player: what falls out of the land is found there. */
export function washedOut(world: World, x: number, y: number): { x: number; y: number } {
  const p = world.player;
  const { islands } = world.config.arena;
  const angle = angleTo(x, y, p.x, p.y);
  for (let far = 0; far < 700; far += 12) {
    const at = { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far };
    if (nearestShore(at.x, at.y, islands) >= AFLOAT) return at;
  }
  return { x: p.x, y: p.y };
}

function giveLoot(world: World, thing: Thing) {
  const { loot } = thing;
  if (!loot) return;
  thing.loot = null;
  const at = washedOut(world, thing.x, thing.y);
  if (loot === 'coins') dropCoins(world, at.x, at.y, world.config.land.coins, thing.x, thing.y);
  else if (loot === 'crate') dropCrate(world, at.x, at.y, thing.x, thing.y);
  else spawnPickup(world, 'chest', at.x, at.y, 0, thing.x, thing.y);
  world.tally.plunder += 1;
  world.events.push({ type: 'plundered', loot, x: at.x, y: at.y });
}

/** Wears a thing down. `angle` is the way the blow went: palms and towers fall along it. */
export function damageThing(world: World, land: Land, thing: Thing, amount: number, angle: number, byPlayer: boolean) {
  if (isRubble(thing) || thing.maxHp === 0) return;
  thing.hp = Math.max(0, thing.hp - amount);
  const stage = stageFor(thing);
  if (stage === thing.stage) return;
  const height = thingTop(thing);
  thing.stage = stage;
  thing.fell = angle;
  const last = isRubble(thing);
  world.events.push({ type: 'thingBroken', island: land.island, thing: thing.id, kind: thing.type, x: thing.x, y: thing.y, height, clay: specOf(thing.type).clay, stage, last, angle });
  if (!last) return;
  if (byPlayer) world.tally.broken += 1;
  giveLoot(world, thing);
  const { powder } = specOf(thing.type);
  if (powder) {
    world.events.push({ type: 'explosion', x: thing.x, y: thing.y, radius: powder, source: 'barrel', byPlayer, chain: 0 });
    blast(world, thing.x, thing.y, powder, world.config.barrel.damage, 0, byPlayer, 'barrel');
    blastLand(world, thing.x, thing.y, powder, world.config.land.blast, byPlayer);
  }
}

/** A ball meets the land where `hit` says. */
export function strikeLand(world: World, hit: LandHit, x: number, y: number, damage: number, angle: number, byPlayer: boolean) {
  // The answer of shotMeetsLand is reused by the next question, and a powder keg asks some.
  const { land, thing, height, clay } = hit;
  world.events.push({ type: 'islandImpact', x, y, height, clay, island: land.island, thing: thing?.type ?? null, thingId: thing?.id ?? -1 });
  if (!thing) {
    // The ball goes a little way into the clay before it stops.
    dig(land, x + Math.cos(angle) * 5, y + Math.sin(angle) * 5, damage >= 18 ? 1 : 0.75);
    flatten(world, land, x, y, 12);
    undermine(world, land, x, y, angle, byPlayer);
    return;
  }
  if (thing.type === 'tower') {
    if (byPlayer) damageFort(world, land.island, damage, x, y);
    return;
  }
  damageThing(world, land, thing, damage, angle, byPlayer);
}

/** Bushes, boats and other things without weight go under when the ground around them is hit. */
function flatten(world: World, land: Land, x: number, y: number, room: number) {
  for (const thing of land.things) {
    if (thing.radius > 0 || thing.stage > 0 || dist2(thing.x, thing.y, x, y) > room * room) continue;
    thing.stage = 1;
    world.events.push({ type: 'thingBroken', island: land.island, thing: thing.id, kind: thing.type, x: thing.x, y: thing.y, height: thing.base + 8, clay: specOf(thing.type).clay, stage: 1, last: true, angle: angleTo(x, y, thing.x, thing.y) });
    giveLoot(world, thing);
  }
}

/** Ground that goes this far down takes what stands on it along. */
const UNDERMINED = 7;

/** Nothing hovers over a hole: what is left of a thing sinks into it, and what still stood there comes down. */
function undermine(world: World, land: Land, x: number, y: number, angle: number, byPlayer: boolean) {
  for (const thing of land.things) {
    if (specOf(thing.type).hp === 0 && thing.radius > 0) continue; // a mountain, or a tower on its rock
    if (dist2(thing.x, thing.y, x, y) > 34 * 34) continue;
    const ground = heightOn(land, thing.x, thing.y);
    if (ground >= thing.base) continue;
    if (thing.radius > 0 && ground < thing.base - UNDERMINED) damageThing(world, land, thing, thing.hp, angle, byPlayer);
    thing.base = ground;
  }
}

/** A blast on or beside an island: everything near is hurt, and the ground under it is torn open. */
export function blastLand(world: World, x: number, y: number, radius: number, damage: number, byPlayer: boolean) {
  for (const land of world.land) {
    const { lie } = land;
    const far = lie.reach + radius;
    if ((x - lie.cx) ** 2 + (y - lie.cy) ** 2 >= far * far) continue;
    for (const thing of land.things) {
      if (thing.radius === 0 || isRubble(thing) || thing.type === 'tower' || toThing(thing, x, y) > radius * 0.7) continue;
      damageThing(world, land, thing, damage, angleTo(x, y, thing.x, thing.y), byPlayer);
    }
  }
  const under = landAt(world, x, y);
  if (under) {
    dig(under, x, y, 1.4);
    flatten(world, under, x, y, radius * 0.45);
    undermine(world, under, x, y, 0, byPlayer);
  }
}

/** The tower of a fort follows the hit points of its site. */
export function wearTower(world: World, island: number, share: number) {
  const land = world.land[island]!;
  const tower = land.things.find((t) => t.type === 'tower');
  if (!tower) return;
  const stage = share <= 0 ? 2 : share <= 0.5 ? 1 : 0;
  if (stage === tower.stage) return;
  tower.stage = stage;
  world.events.push({ type: 'thingBroken', island, thing: tower.id, kind: 'tower' satisfies ThingType, x: tower.x, y: tower.y, height: tower.base + 60, clay: 'stone', stage, last: stage === 2, angle: 0 });
}
