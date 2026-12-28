import { read } from '../simulation/landform';
import { localX, localZ } from '../simulation/collision';
import type { Land, Thing } from '../simulation/terrain';
import { BUILDS, type Build, type FolkKind } from './clay/builds';
import { cyclesPerUnit, walking } from './crewView';
import { drawPuppet, mul, pitch, place, REST, roll, rotate, strip, yaw, type Extras, type Key, type Mount, type Pose, type Quat, type V3 } from './puppet';
import { PRESENT_FPS } from './stage';
import { jitter, type Table } from './table';

/**
 * The animator of the islanders. The rules know nothing of them but a spot on the ground and whether a
 * ball has come down beside it: everything else is read from the number of the picture, so an islander
 * is the same whenever it is looked at and nothing about it has to be remembered.
 */

/** They are made to the measure of the pirates, and a little larger, to be found from over the table. */
const SIZE = 1.25;
/** Within these distances of the lens they are the fine copy, and the lighter one with a fine face. */
const FINE_REACH = 48;
const FACE_REACH = 105;
/** And beyond this nobody could tell a hand or an eye: they are left out, as from over the table. */
const PLAIN_REACH = 150;
/** Nearer than this one would fill the picture. */
const IN_THE_WAY = 9;

const ISLANDERS: readonly FolkKind[] = ['fisher', 'granny', 'lass'];
/** Colours laid over a second one of a kind, so that no two on a beach are the same. */
const TINTS = [0xffffff, 0xf2e4d8, 0xe4eef2] as const;

/** One stroll in pictures: there, a rest, back, a rest. */
const WALK = 40;
const REST_FOR = 46;
const TURN = 6;
export const ROUND = 2 * (WALK + REST_FOR);
/** How far they stroll (units of the table). */
const STROLL: Record<FolkKind, number> = { fisher: 11, granny: 7, lass: 13, joiner: 9 };

/** What each does while it stands about. */
const FIDGET: Record<FolkKind, readonly Key[]> = {
  // A hand over the eyes: is that a sail? Then a slow wave to whoever it is.
  fisher: [
    { t: 0 }, { t: 0.3, handR: [0.74, 0.4, -0.24], bend: 0.1, head: [0, -0.06, 0] }, { t: 1.2, handR: [0.74, 0.4, -0.24], bend: 0.1, head: [0.5, -0.06, 0], look: [0.2, 0] },
    { t: 1.5, handR: [0.1, 0.93, 0.32], mouth: 3 }, { t: 1.75, handR: [0.1, 0.8, 0.6], mouth: 3 }, { t: 2, handR: [0.1, 0.93, 0.3], mouth: 3 }, { t: 2.25, handR: [0.1, 0.8, 0.6], mouth: 3 }, { t: 2.7 },
  ],
  // Tells somebody off with a finger, thinks of her back.
  granny: [
    { t: 0 }, { t: 0.2, handR: [0.62, 0.25, 0.1], brow: -0.7, mouth: 3, head: [0, 0, 0.1] }, { t: 0.38, handR: [0.75, 0.05, 0.05], brow: -0.7, head: [0, 0.1, 0.1] }, { t: 0.56, handR: [0.62, 0.28, 0.1], brow: -0.7, mouth: 3 },
    { t: 0.74, handR: [0.75, 0.05, 0.05], brow: -0.7, head: [0, 0.1, 0] }, { t: 1.2 }, { t: 1.6, handR: [-0.4, -0.45, 0.25], bend: -0.25, head: [0, -0.3, 0], lids: 1, mouth: 3 }, { t: 2.2, handR: [-0.4, -0.45, 0.25], bend: -0.28, head: [0, -0.3, 0], lids: 1 }, { t: 2.7 },
  ],
  // Both arms up, and up she goes after them.
  lass: [
    { t: 0 }, { t: 0.14, hip: [0, -0.35, 0], squash: 0.84 }, { t: 0.3, hip: [0, 1.0, 0], squash: 1.12, footL: [0, 0.32, 0, 0.6], footR: [0, 0.32, 0, 0.6], handL: [0.1, 0.92, 0.45], handR: [0.1, 0.92, 0.45], mouth: 2 }, { t: 0.48, hip: [0, -0.28, 0], squash: 0.86, handR: [0.1, 0.8, 0.5], handL: [0.1, 0.8, 0.5], mouth: 2 },
    { t: 0.64, hip: [0, 0.9, 0], squash: 1.1, footL: [0, 0.3, 0, 0.6], footR: [0, 0.3, 0, 0.6], handL: [0.1, 0.95, 0.4], handR: [0.1, 0.95, 0.4], mouth: 2 }, { t: 0.82, hip: [0, -0.2, 0], squash: 0.9, handR: [0, 0.95, 0.4], mouth: 2 },
    { t: 1.0, handR: [0, 0.95, 0.15], mouth: 2 }, { t: 1.2, handR: [0, 0.88, 0.55], mouth: 2 }, { t: 1.4, handR: [0, 0.95, 0.15], mouth: 2 }, { t: 1.6, handR: [0, 0.88, 0.55], mouth: 2 }, { t: 1.95 },
  ],
  // Wipes the forehead with the back of a hand and looks the job over.
  joiner: [
    { t: 0 }, { t: 0.3, handL: [0.7, 0.42, -0.2], lids: 1, head: [0, -0.1, 0] }, { t: 0.7, handL: [0.68, 0.46, 0.1], lids: 1, head: [0.1, -0.1, 0.1], mouth: 3 }, { t: 1.1 },
    { t: 1.5, handL: [0.12, -0.55, 0.42], head: [-0.5, 0.1, 0.2], look: [-0.2, 0.2] }, { t: 2.3, handL: [0.12, -0.55, 0.42], head: [0.5, 0.1, -0.2], look: [0.2, 0.2], brow: -0.5 }, { t: 2.7 },
  ],
};

const COWER: Pose = { ...REST, hip: [0, -1.1, 0], lean: 0.4, bend: 0.2, squash: 0.86, handL: [0.42, 0.66, -0.05], handR: [0.42, 0.66, -0.05], head: [0, 0.35, 0], lids: 1, mouth: 3, brow: 1, footL: [0.05, 0, 0.1, 0], footR: [-0.05, 0, 0.1, 0] };

const ease = (t: number) => t * t * (3 - 2 * t);
const frac = (v: number) => v - Math.floor(v);

/** Breath, blinks and, `since` seconds into a rest, whatever this one does with it. */
function standing(kind: FolkKind, time: number, since: number, seed: number): Pose {
  const breath = Math.sin(time * 2.1 + seed);
  const key = strip(FIDGET[kind], Math.max(0, since));
  return {
    ...key,
    squash: key.squash * (1 + breath * 0.02),
    head: [key.head[0] + Math.sin(time * 0.37 + seed * 2) * 0.2, key.head[1], key.head[2] + Math.sin(time * 0.23 + seed) * 0.04],
    lids: frac(time * 0.31 + seed * 0.37) < 0.035 ? 1 : key.lids,
  };
}

/** Where somebody on a stroll is at picture `beat`: how far out (0 to 1), which way they look (0 out, 1 back), whether they walk, and pictures into the rest. */
export function strollAt(beat: number): { out: number; about: number; going: boolean; rested: number } {
  const u = ((beat % ROUND) + ROUND) % ROUND;
  if (u < WALK) return { out: u / WALK, about: 0, going: true, rested: 0 };
  if (u < WALK + REST_FOR) {
    const rested = u - WALK;
    return { out: 1, about: ease(Math.min(1, Math.max(0, (rested - REST_FOR + TURN) / TURN))), going: false, rested };
  }
  if (u < 2 * WALK + REST_FOR) return { out: 1 - (u - WALK - REST_FOR) / WALK, about: 1, going: true, rested: 0 };
  const rested = u - 2 * WALK - REST_FOR;
  return { out: 0, about: 1 - ease(Math.min(1, Math.max(0, (rested - REST_FOR + TURN) / TURN))), going: false, rested };
}

/** How finely one is shown, by its distance from the lens; null when it is in the way of it. */
function finish(table: Table, x: number, y: number, z: number): Extras | null {
  const far = table.lensTo(x, z, y + 9);
  if (far < IN_THE_WAY) return null;
  return { far: !table.low || far > PLAIN_REACH, coarse: far > FINE_REACH, face: far < FACE_REACH };
}

/** What hangs from a hand, or lies in it. */
interface Tool {
  piece: 'basket' | 'hammer';
  at: V3;
  q: Quat;
}
function put(table: Table, kind: FolkKind, at: Mount, pose: Pose, extras: Extras, tool: Tool | null) {
  drawPuppet(table.kit, kind, at, pose, extras);
  if (!tool) return;
  const [x, y, z] = place(at, tool.at);
  table.kit.figure(tool.piece)?.put({ x, y, z, q: mul(at.q, tool.q), size: at.s, hand: extras.hand, boil: 0.2, tint: extras.tint });
}

/** Somebody who lives on an island, at `thing`: strolls, rests, waves, and hides behind both hands when a ball has come down. */
export function drawIslander(thing: Thing, land: Land, table: Table, hand: number, scared: boolean) {
  const { beat, still } = table;
  const kind = ISLANDERS[hand % ISLANDERS.length]!;
  const b = BUILDS[kind];
  const size = SIZE * thing.size;
  const now = still ? WALK + 4 : beat + hand * 31;
  const { out, about, going, rested } = strollAt(now);
  const way = thing.turn + (hand % 5) * 0.7;
  const gone = scared ? 0 : out * STROLL[kind];
  const [x, y] = [thing.x + Math.cos(way) * gone, thing.y + Math.sin(way) * gone];
  const ground = Math.max(3, read(land.height, land.form, localX(land.lie, x, y), localZ(land.lie, x, y))) - 0.35;
  const look = finish(table, x, ground, y);
  if (!look) return;
  const time = still ? 0 : now / PRESENT_FPS;
  let pose: Pose;
  let face = way + about * Math.PI;
  if (scared) {
    pose = still ? COWER : { ...COWER, roll: jitter(beat, hand) * 0.12, head: [jitter(hand, beat) * 0.2, 0.35, jitter(beat, hand + 3) * 0.2] };
  } else if (going) {
    const phase = ((gone * (about ? -1 : 1)) / size) * cyclesPerUnit(b, 0);
    pose = walking(b, 0, phase, phase);
  } else {
    pose = standing(kind, time, rested / PRESENT_FPS - 0.35, hand);
    // From the ground they look up at the ship when she lies near; from over the table nobody could tell.
    face += Math.sin(time * 0.2 + hand) * 0.1;
  }
  const extras: Extras = { ...look, hand: hand * 3.1, tint: TINTS[Math.floor(hand / 3) % TINTS.length] };
  let tool: Tool | null = null;
  if (kind === 'granny' && !scared) {
    // The basket rides on her left arm and swings with every step.
    const sway = going ? Math.sin((gone / size) * cyclesPerUnit(b, 0) * Math.PI * 2) * 0.14 : 0;
    const at: V3 = [0.95, b.hip + 1.15 + pose.hip[1], -(b.shoulder[2] + 0.75)];
    extras.gripL = at;
    extras.holdL = [1, 0, 0];
    tool = { piece: 'basket', at, q: mul(roll(sway), pitch(sway * 0.5)) };
  }
  put(table, kind, { p: [x, ground, y], q: yaw(face), s: size }, pose, extras, tool);
}

/** On one knee, the hammer going up slowly and down in one picture. */
const hammering = (b: Build, up: number, hit: boolean): Pose => ({
  ...REST, hip: [0.3, -0.52 * b.hip, 0], lean: 0.5 + (hit ? 0.14 : -up * 0.14), bend: 0.22, twist: 0.15, squash: hit ? 0.9 : 1 + up * 0.04, head: [0.1, 0.32 - up * 0.2, 0],
  footL: [0.42, 0, 0.12, 0], footR: [-0.5, 0.02, 0.14, 1], brow: -0.7, mouth: hit ? 3 : 0, lids: hit ? 1 : 0, look: [0, 0.3],
});

/** Pictures between two blows of a hammer. */
const BLOW = 9;

/** A carpenter at `at` (or whoever lends a hand), busy with a hammer or waiting for something to mend with it over the shoulder. */
export function drawJoiner(table: Table, at: Mount, busy: boolean, hand: number, kind: FolkKind = 'joiner') {
  const b = BUILDS[kind];
  const look = finish(table, at.p[0], at.p[1], at.p[2]);
  if (!look) return;
  const now = table.still ? 0 : table.beat + hand * 23;
  const extras: Extras = { ...look, hand: hand * 3.1, tint: TINTS[hand % TINTS.length] };
  const reach = b.upper + b.fore;
  if (busy) {
    const u = frac((table.still ? 2 : table.beat + hand * 4) / BLOW);
    const up = u < 0.62 ? ease(u / 0.62) : 0;
    const head: V3 = [Math.min(2.6, reach * 0.8) - up * 1.6, 1 + up * (b.hip * 0.55 + b.torso * 1.1), 1.4 + up * (b.shoulder[2] + 1.2)];
    const q = mul(roll(-up * 0.5), pitch(0.5 - up * 2.3));
    extras.gripR = head;
    extras.gripL = [Math.min(2.7, reach * 0.85), 0.6, -0.9];
    extras.holdR = rotate(q, [1, 0, 0]);
    put(table, kind, at, hammering(b, up, u >= 0.62 && u < 0.82), extras, { piece: 'hammer', at: head, q });
    return;
  }
  const rest = (now % (ROUND / 2)) / PRESENT_FPS;
  const pose = standing(kind, now / PRESENT_FPS, rest - 0.4, hand);
  // Handle in the fist, the head of it resting on the shoulder.
  const grip: V3 = [1.35, b.hip + b.shoulder[1] - 0.55 + pose.hip[1], b.shoulder[2] + 0.35];
  const q = pitch(-2.5);
  extras.gripR = grip;
  extras.holdR = rotate(q, [1, 0, 0]);
  put(table, kind, at, pose, extras, { piece: 'hammer', at: grip, q });
}

/** Mounts a carpenter the size of an islander: a place, a turn, and the lie of what is stood on. */
export const joinerAt = (x: number, y: number, z: number, q: Quat, size = 1): Mount => ({ p: [x, y, z], q, s: SIZE * size });
