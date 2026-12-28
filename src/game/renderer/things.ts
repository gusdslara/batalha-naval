import { specOf, type IslandKind, type ThingType } from '../config/islandKinds';
import { localX, localZ } from '../simulation/collision';
import { read } from '../simulation/landform';
import { isRubble, type Land, type Thing } from '../simulation/terrain';
import type { LandmarkName } from './clay/landmarks';
import { drawIslander } from './folk';
import type { Pose } from './clay/Pieces';
import type { Feedback } from './feedback';
import { CLAY } from './palette';
import { jitter, type Table } from './table';

/** What a thing went through a moment ago: seconds since it broke a stage, and since it was hit. */
export interface Shock {
  broke: number;
  hit: number;
}
const QUIET: Shock = { broke: Infinity, hit: Infinity };

/** Seconds a tree takes to come down, and a wall to settle. */
const FALL = 0.75;
const SETTLE = 0.42;
const POSE = 1 / 12;

/** Model of every stage. Things that fall show their first model on the way down. Islanders are puppets (folk.ts). */
export const STAGES: Record<Exclude<ThingType, 'tower' | 'cone' | 'powder' | 'islander'>, readonly (LandmarkName | 'bush' | null)[]> = {
  palm: ['palm0', 'palm0'],
  tree: ['tree0', 'stump'],
  deadTree: ['deadTree', 'deadTree'],
  hut: ['hut0', 'hut1', 'timber'],
  watchtower: ['watchtower', 'timber'],
  lighthouse: ['lighthouse0', 'lighthouse1', 'rubble'],
  stall: ['stall', 'timber'],
  boulder: ['boulder0', 'boulder1', 'rubble'],
  stack: ['stack0', 'stack1', 'rubble'],
  arch: ['arch0', 'arch1', 'rubble'],
  skull: ['skullRock0', 'skullRock1', 'rubble'],
  temple: ['temple0', 'temple1', 'rubble'],
  column: ['column0', 'column1'],
  idol: ['idol', 'rubble'],
  hulk: ['hulk0', 'hulk1', 'timber'],
  wall: ['wall0', 'wall1'],
  crates: ['crates', 'timber'],
  bush: ['bush', null],
  fern: ['fern', null],
  boat: ['boat', 'timber'],
  campfire: ['campfire', 'campfire'],
  bones: ['bones', null],
  cross: ['cross', null],
  starfish: ['starfish', null],
  torch: ['torch', null],
  goat: ['goat', 'goat'],
  crab: ['crab', 'crab'],
  hen: ['hen', 'hen'],
};
/** These come down in one piece, away from the shot. */
export const FALLS: ReadonlySet<ThingType> = new Set<ThingType>(['palm', 'tree', 'deadTree', 'watchtower', 'column', 'idol']);
/** And these stay where they fell. */
const LIES: ReadonlySet<ThingType> = new Set<ThingType>(['palm', 'deadTree']);
/** Radius of the model of a heap, to fit it to what broke. */
const HEAP = { rubble: 20, timber: 16 } as const;
const PALE = 0xffffff;

/** Rocks are modelled in pale clay: this is the colour they take on each island. */
export const ROCK: Partial<Record<IslandKind, number>> = { arches: 0xd98a5a, volcano: 0x7d7078, skull: 0x8d8088, twins: 0xd08a5c, wreck: 0xc9b9a0, cay: 0xc4b8a6, atoll: 0xc4b8a6, ruins: 0xc2b494 };
const GREY = 0xadb0ba;

const tintOf = (type: ThingType, kind: IslandKind, id: number, stage: number): number => {
  if (type === 'boulder' || type === 'stack' || type === 'arch') return ROCK[kind] ?? GREY;
  if (type === 'tree' && stage === 0) return id % 3 === 0 ? 0xe4f2c8 : id % 3 === 1 ? PALE : 0xd2e6d6;
  if (isHeapOf(type, stage)) return type === 'skull' ? 0xeadfc8 : type === 'temple' || type === 'idol' ? 0xd6c5a0 : 0xd8d2ca;
  return PALE;
};
const isHeapOf = (type: ThingType, stage: number) => stage > 0 && (STAGES as Record<string, readonly (string | null)[]>)[type]?.[stage] === 'rubble';

/** Puts one thing of an island on the table, as it stands, falls or lies. The tower and the cone belong to scenery.ts. */
export function drawThing(thing: Thing, land: Land, kind: IslandKind, table: Table, shock: Shock = QUIET) {
  const { type, id, size, stage } = thing;
  const { kit, still, beat } = table;
  if (type === 'tower' || type === 'cone') return;
  const hand = land.island * 5 + id;
  if (type === 'islander') {
    drawIslander(thing, land, table, hand, isRubble(thing));
    return;
  }
  const pose = still ? 0 : Math.floor((beat + hand * 5) / 4);
  if (type === 'powder') {
    if (stage === 0) kit.piece('barrel')?.put({ x: thing.x, y: thing.base + 7, z: thing.y, turn: thing.turn, size: size * 0.95, hand, boil: 0.25 });
    return;
  }
  const shaking = !still && Math.min(shock.hit, shock.broke) < SETTLE;
  const wobble = shaking ? jitter(beat, id) * 0.16 : 0;
  const place: Pose = { x: thing.x + (shaking ? jitter(beat, id + 3) * 4 : 0), y: thing.base - 1.5, z: thing.y, turn: thing.turn, pitch: wobble, roll: shaking ? jitter(id, beat) * 0.12 : 0, size, hand, boil: 0.28, tint: tintOf(type, kind, id, stage) };

  // Round things settle into the ground, or their edge would hang over a slope.
  if (type === 'boulder' || type === 'bush') place.y -= 3.5 * size;

  if (specOf(type).radius === 0) {
    drawSmall(thing, land, table, place, hand);
    return;
  }
  const falling = FALLS.has(type) && stage > 0 && shock.broke < FALL;
  if (FALLS.has(type) && stage > 0 && (falling || LIES.has(type))) {
    // It hesitates, comes down faster and faster, and bounces once.
    const t = still ? 1 : Math.min(1, (Math.floor(shock.broke / POSE) + 1) / (FALL / POSE));
    const down = t < 0.82 ? (t / 0.82) ** 2.2 : 1 - Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.1;
    const name = type === 'palm' && pose % 2 && falling ? 'palm1' : STAGES[type][0]!;
    kit.landmark(name as LandmarkName)?.put({ ...place, x: thing.x, y: thing.base - 1.5 + down * 3 * size, turn: thing.fell, pitch: -down * 1.42, roll: 0, tint: tintOf(type, kind, id, 0) });
    if (type === 'palm') kit.landmark('stump')?.put({ ...place, size: size * 0.72 });
    return;
  }
  let name = STAGES[type][stage] ?? null;
  if (!name) return;
  if (type === 'palm') name = (pose + id) % 2 ? 'palm1' : 'palm0';
  if (type === 'tree' && stage === 0) name = id % 5 < 3 ? 'tree0' : 'tree1';
  if (type === 'palm' || type === 'tree') {
    // The animator nudges the leaves every few takes.
    place.turn = thing.turn + jitter(pose, hand) * 0.05;
    place.pitch = wobble + jitter(hand, pose) * 0.045;
  }
  if (name === 'rubble' || name === 'timber') {
    const fit = Math.max(0.7, (thing.radius * 1.08) / HEAP[name]);
    place.size = Math.min(1.7, fit);
    // A long thing leaves two heaps, a wide one several.
    const spots: Array<[number, number]> = thing.long > 0 ? [[-0.62, 0], [0.62, 0.1], [0, -0.2]] : thing.radius > 40 ? [[0, 0], [0.8, 0.5], [-0.7, 0.7], [0.2, -0.9], [-0.85, -0.4]] : [[0, 0]];
    const reach = thing.long > 0 ? thing.long : thing.radius * 0.62;
    const [c, s] = [Math.cos(thing.turn), Math.sin(thing.turn)];
    if (spots.length > 1) place.size = thing.long > 0 ? 0.95 * size : 1.15 * size;
    spots.forEach(([a, b], i) => kit.landmark(name as LandmarkName)?.put({ ...place, x: place.x + (a * c - b * s) * reach, z: place.z + (a * s + b * c) * reach, turn: thing.turn + i * 2.1, hand: hand + i }));
    if (type === 'hulk') kit.landmark('hulk1')?.put({ ...place, y: thing.base - 14, size, tint: 0xc9b8ae, stretch: [0.94, 0.5, 0.94] });
    return;
  }
  // The dust settles in three poses.
  if (stage > 0 && shaking) place.stretch = [1.05, 0.88 + (beat % 2) * 0.1, 1.05];
  if (name === 'bush') kit.piece('bush')?.put(place);
  else kit.landmark(name)?.put(place);
  if (type === 'lighthouse' && stage === 0) kit.piece('ball')?.put({ x: thing.x, y: thing.base + 73 * size, z: thing.y, size: 6.6 * size, tint: 0xffe690, glow: still || Math.floor(beat / 6) % 4 ? 0.7 : 1.5, hand });
}

/** Decoration and those who live here. */
function drawSmall(thing: Thing, land: Land, table: Table, place: Pose, hand: number) {
  const { kit, still, beat } = table;
  const { type, size } = thing;
  const scared = isRubble(thing);
  if (type === 'bush' || type === 'fern') {
    if (!scared) (type === 'bush' ? kit.piece('bush') : kit.landmark('fern'))?.put(place);
    return;
  }
  if (type === 'torch' || type === 'campfire') {
    if (scared && type === 'torch') return;
    kit.landmark(type)?.put(place);
    if (scared) return;
    const lift = type === 'torch' ? 24 : 2;
    kit.landmark(still || Math.floor((beat + hand) / 2) % 2 ? 'fire0' : 'fire1')?.put({ x: thing.x, y: thing.base + lift, z: thing.y, size: type === 'torch' ? 0.95 : 1.15, glow: 0.75, hand: hand + (still ? 0 : beat % 7), boil: 0.6 });
    return;
  }
  if (type === 'goat' || type === 'hen' || type === 'crab') {
    drawAlive(thing, land, table, place, hand, scared);
    return;
  }
  const name = STAGES[type as 'boat'][thing.stage];
  if (name && name !== 'bush') kit.landmark(name)?.put(name === 'timber' ? { ...place, size: size * 0.8 } : place);
}

/** How far each strolls, how many poses one step takes, and its size next to an islander. */
const STROLL = { goat: { far: 13, pace: 5, size: 0.85 }, hen: { far: 8, pace: 3, size: 0.75 }, crab: { far: 9, pace: 3, size: 0.75 } } as const;

/** They walk a little, stop, look around and walk back; near a blast they crouch and tremble. */
function drawAlive(thing: Thing, land: Land, { kit, still, beat }: Table, place: Pose, hand: number, scared: boolean) {
  const type = thing.type as keyof typeof STROLL;
  const { far, pace, size } = STROLL[type];
  const step = still ? 0 : Math.floor(beat / pace) + hand * 13;
  // Sixteen steps there and back, with a rest at each end.
  const round = step % 28;
  const t = scared ? 0 : Math.max(0, Math.min(1, round < 14 ? (round - 5) / 8 : (27 - round) / 8));
  const going = !scared && ((round > 5 && round < 14) || (round > 18 && round < 27));
  const way = thing.turn + (Math.floor(step / 28) % 3) * 0.7;
  const x = thing.x + Math.cos(way) * far * (t - 0.5);
  const y = thing.y + Math.sin(way) * far * (t - 0.5);
  const ground = read(land.height, land.form, localX(land.lie, x, y), localZ(land.lie, x, y));
  const hop = going && step % 2 ? 1.6 : 0;
  const facing = way + (round < 14 ? 0 : Math.PI) + (type === 'crab' ? Math.PI / 2 : 0);
  kit.landmark(type)?.put({
    ...place, size: thing.size * size, x, z: y, y: Math.max(3, ground) - 0.6 + hop, turn: facing + (going ? jitter(step, hand) * 0.24 : 0),
    // A goat with nothing to do eats.
    pitch: going ? (step % 2 ? 0.07 : -0.05) : type === 'goat' && step % 4 < 2 ? -0.3 : type === 'hen' && step % 3 === 0 ? -0.55 : 0,
    roll: scared && !still ? jitter(beat, hand) * 0.3 : going ? (step % 2 ? 0.08 : -0.08) : 0,
    stretch: scared ? [1.14, 0.6, 1.14] : [1, 1, 1],
  });
}

/** Smoke of fires and chimneys, one ball at a time. */
export function smokeOf(land: Land, table: Table, fx: Feedback) {
  for (const thing of land.things) {
    if (thing.stage > 0 || (thing.type !== 'campfire' && thing.type !== 'hut')) continue;
    if ((table.beat + thing.id * 7) % 9 || !table.shows(thing.x, thing.y, 40)) continue;
    const fire = thing.type === 'campfire';
    fx.puff(thing.x + (fire ? 0 : 8), thing.y - (fire ? 3 : 6), table.beat % 2 ? CLAY.ash : 0xc4bab0, 5, -16, 1.5, 3, 9, thing.base + (fire ? 14 : 38));
  }
}
