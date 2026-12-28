import { Model } from '../../../clay/shape';
import type { PirateKind } from '../../simulation/crew/types';
import { LIMB, type FolkKind } from './builds';
import { ARMS, HATS, HEADS, LEGS, ODD, TORSOS } from './cast';
import { basket, FOLK_ARMS, FOLK_HATS, FOLK_HEADS, FOLK_LEGS, FOLK_TORSOS } from './folk';
import { clay, GOLD, hand, INK, IRON, trim, WOOD, type MouthShape } from './sculpt';

export { BUILDS, LIMB, type Build, type FolkKind, type PuppetKind } from './builds';

/**
 * Every piece a puppet is put together from, and what puppets handle on board. The cast itself is in
 * cast.ts, the islanders in folk.ts, their measures in builds.ts, the sculptor's tools in sculpt.ts; this is the list the kiln
 * works through.
 */

/** Pieces every puppet shares; white clay is tinted for each of them. */
const SHARED = {
  /** The coil ropes are pulled from. */
  limb: (g) => new Model(g).part(0.22, 0.05, 1.4).coil(LIMB.length / 2, LIMB.thick, LIMB.thick * 0.88, 0xffffff, { at: [0, -LIMB.length / 2, 0], turn: [0, 0, -90] }),
  hand: (g) => hand(g, 1, false),
  handL: (g) => hand(g, -1, false),
  fist: (g) => hand(g, 1, true),
  fistL: (g) => hand(g, -1, true),
  /** An eye is a bead with a pupil stuck on: turned, it looks elsewhere. */
  eye: (g) => {
    const m = clay(new Model(g), 0.24, 0.01, 1).ball(1, 0xfdfaf0);
    return trim(m, 0.1).ball([0.13, 0.36, 0.36], INK, { at: [0.9, 0, 0] });
  },
  /** The lid: half a shell that lies over the bead and comes down over it. */
  lid: (g) => {
    const m = clay(new Model(g), 0.26, 0.02, 1).ball(1.15, 0xffffff);
    return m.carve(() => m.box([1.5, 0.75, 1.5], 0.05, 0xffffff, { at: [0, -0.72, 0] }));
  },
  /** An eyebrow: a strip of its own, so that it can act. */
  brow: (g) => clay(new Model(g), 0.12, 0.03, 0.8).bow(0.52, 0.22, 0.15, 42, 0xffffff, { along: [0, 0, 1], up: [0, -1, 0] }),
  /** What a guard has for eyes. */
  ember: (g) => clay(new Model(g), 0.2, 0.05, 1).ball(0.8, 0xbfe86a),
  /* ---- what the ship carries for them */
  /** The wheel: eight spokes with handles. It turns round its hub, flat towards the bow. */
  wheel: (g) => {
    const m = new Model(g).part(0.3, 0.06, 2).loop(2.8, 2.8, 2.8, 0.42, WOOD, { turn: [0, 0, 90] });
    m.part(0.26, 0.05, 2);
    for (let i = 0; i < 4; i++) m.coil(3.7, 0.26, 0.26, 0xb97c47, { turn: [0, 90, i * 45] });
    m.part(0.24, 0.04, 2).ball([0.55, 0.8, 0.8], GOLD);
    return m;
  },
  /** A small gun on a fork: it pivots where the fork meets the rail; the muzzle is at +x. */
  swivel: (g) => {
    const m = new Model(g).part(0.3, 0.08, 2).coil(3.3, 1.2, 0.85, 0x4a4e5a, { at: [1.3, 0, 0] }).loop(0.1, 0.1, 0.1, 1.0, 0x4a4e5a, { at: [4.5, 0, 0], turn: [0, 0, 90], k: 0.3 }).ball(1.0, 0x4a4e5a, { at: [-2.1, 0, 0], k: 0.3 });
    m.carve(() => m.coil(1, 0.5, 0.5, INK, { at: [4.6, 0, 0], k: 0.1 }));
    m.part(0.24, 0.05, 2).coil(1, 0.3, 0.3, WOOD, { at: [-3, -0.2, 0], turn: [0, 0, 12] }).ball(0.5, WOOD, { at: [-3.9, -0.4, 0] });
    m.part(0.22, 0.03, 2).loop(0.1, 0.1, 0.1, 1.35, GOLD, { at: [-0.4, 0, 0], turn: [0, 0, 90] });
    return m;
  },
  fork: (g) => new Model(g).part(0.26, 0.05, 2).coil(1.6, 0.5, 0.4, IRON, { at: [0, -1.7, 0], turn: [0, 0, 90] }).box([0.4, 0.3, 1.5], 0.26, IRON, { at: [0, -0.2, 0], k: 0.2 }),
  /** Splintered planks round a dark gap. */
  hole: (g) => {
    const m = new Model(g).part(0.26, 0.06, 2).star(7, 2.5, 1.35, 0.22, 0.18, 0x1a1512);
    m.part(0.22, 0.05, 2);
    for (const [x, z, t] of [[1.9, 0.6, 20], [-1.5, 1.4, -50], [-0.6, -2, 75], [1.3, -1.6, -25]] as const) m.box([0.95, 0.16, 0.22], 0.1, 0xd9bd85, { at: [x, 0.35, z], turn: [14, t, 22] });
    return m;
  },
  /** Two planks nailed across it. */
  patch: (g) => {
    const m = new Model(g).part(0.26, 0.06, 2).box([2.9, 0.26, 0.95], 0.18, 0xb9834c, { at: [0, 0.3, 0], turn: [0, 18, 0] }).box([2.7, 0.26, 0.9], 0.18, 0x9a6236, { at: [0, 0.62, 0], turn: [0, -52, 0] });
    m.part(0.18, 0.02, 1);
    for (const [x, z] of [[2, 0.65], [-2, -0.65], [1.25, -1.6], [-1.25, 1.6]] as const) m.ball(0.2, IRON, { at: [x, 0.92, z] });
    return m;
  },
  /** Hangs from the hands by its rim: the rim is at the origin, the bottom below. */
  bucket: (g) => {
    const m = new Model(g).part(0.17, 0.035, 2).coil(1.05, 1.17, 0.94, 0xa8703c, { at: [0, -1.05, 0], turn: [0, 0, -90] });
    // A roll has round ends: the top and the bottom are cut off flat, and then it is hollowed.
    m.carve(() => m.box([1.7, 1, 1.7], 0.05, 0xc48a50, { at: [0, 1.02, 0], k: 0.05 }).box([1.7, 1, 1.7], 0.05, 0xa8703c, { at: [0, -3.2, 0], k: 0.05 }).coil(0.5, 0.88, 0.7, 0x5c3a20, { at: [0, -0.66, 0], turn: [0, 0, -90], k: 0.05 }));
    m.part(0.2, 0.03, 1.5).loop(1.14, 1.14, 1.14, 0.16, IRON, { at: [0, -0.35, 0] }).loop(0.98, 0.98, 0.98, 0.15, IRON, { at: [0, -1.7, 0] });
    return m;
  },
  /** What is in it. */
  slosh: (g) => new Model(g).part(0.22, 0.12, 1.5).ball([0.86, 0.3, 0.86], 0x4fb3d6, { at: [0, -0.12, 0] }),
  /** Held at the end of its handle, which runs along x to the head. */
  hammer: (g) => new Model(g).part(0.2, 0.03, 1.5).coil(1.3, 0.24, 0.2, WOOD, { at: [1.3, 0, 0] }).box([0.5, 0.85, 0.5], 0.18, IRON, { at: [2.6, 0, 0] }),
  /** Water standing on a deck: one unit of it, stretched to the planks it covers. */
  bilge: (g) => new Model(g).part(0.2, 0.09, 3).box([1, 0.5, 1], 0.16, 0x3f9fc4, { at: [0, 0.5, 0] }),
  /** The capstan: a drum on the deck with four bars. Its foot is at the origin. */
  capstan: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).coil(1.5, 1.7, 1.25, WOOD, { at: [0, 1.5, 0], turn: [0, 0, 90] }).coil(0.35, 1.9, 1.9, 0x7a4a26, { at: [0, 3.1, 0], turn: [0, 0, 90] });
    m.part(0.24, 0.04, 2);
    for (let i = 0; i < 2; i++) m.coil(3.3, 0.24, 0.24, 0xb97c47, { at: [0, 2.6, 0], turn: [0, i * 90 + 20, 0] });
    m.part(0.24, 0.04, 2).loop(1.75, 1.75, 1.75, 0.2, IRON, { at: [0, 0.5, 0] });
    return m;
  },
  /** A board two units long from the origin along x: stretched to the gap it bridges. */
  board: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).box([1, 0.16, 1.5], 0.12, 0xc99a5b, { at: [1, 0, 0] });
    m.part(0.2, 0.02, 1.5);
    for (const x of [0.5, 1.5]) m.box([0.05, 0.2, 1.5], 0.04, 0x9a6236, { at: [x, 0.02, 0] });
    return m;
  },
  /** The canoe: bow at +x, keel at the origin. */
  canoe: (g) => {
    const m = new Model(g).part(0.42, 0.09, 2.5).ball([7.2, 2.1, 2.7], 0xa8703c, { at: [0, 1.5, 0] });
    m.carve(() => m.ball([6.5, 1.9, 2.15], 0x7a4a26, { at: [0, 2.3, 0], k: 0.2 }).box([8, 1.2, 3], 0.1, 0xa8703c, { at: [0, 4, 0] }));
    m.part(0.3, 0.04, 2);
    for (const x of [-2.6, 2.4]) m.box([0.45, 0.16, 2.1], 0.1, 0xc99a5b, { at: [x, 2.05, 0] });
    m.part(0.26, 0.03, 2).loop(7.1, 2.6, 2.4, 0.22, 0x7a4a26, { at: [0, 2.8, 0] });
    return m;
  },
  /** A paddle: the grip at the origin, the blade six units along y. */
  paddle: (g) => new Model(g).part(0.2, 0.03, 1.5).coil(2.4, 0.19, 0.17, WOOD, { at: [0, 2.4, 0], turn: [0, 0, 90] }).ball([0.5, 0.22, 0.22], 0xb97c47, { at: [0, 0, 0] }).box([0.16, 1.25, 0.72], 0.14, 0xc99a5b, { at: [0, 5.6, 0] }),
  /** A sea chest, bottom at the origin, lock to +x. */
  chest: (g) => {
    const m = new Model(g).part(0.3, 0.07, 2).box([1.35, 0.8, 1.9], 0.2, 0x8a5630, { at: [0, 0.8, 0] });
    m.part(0.3, 0.07, 2).coil(1.9, 1.36, 1.36, 0x9a6236, { at: [0, 1.5, 0], turn: [0, 90, 0] });
    m.part(0.22, 0.03, 1.5);
    for (const z of [-1.25, 1.25]) m.box([1.44, 1.2, 0.17], 0.14, GOLD, { at: [0, 1.25, z] });
    m.part(0.2, 0.03, 1.5).box([0.16, 0.36, 0.3], 0.1, GOLD, { at: [1.42, 1.35, 0] }).ball(0.13, INK, { at: [1.6, 1.3, 0] });
    return m;
  },
  /** Where the map says to dig: a heap of sand with a cross on it. */
  cross: (g) => {
    const m = new Model(g).part(0.34, 0.1, 2.5).ball([2.9, 0.7, 2.9], 0xf0d9a0, { at: [0, 0.1, 0] });
    m.part(0.24, 0.03, 2);
    for (const turn of [45, -45]) m.box([1.9, 0.14, 0.34], 0.12, 0xc0392b, { at: [0, 0.78, 0], turn: [0, turn, 0] });
    return m;
  },
  /** An anchor, hung by its ring at the origin. */
  anchor: (g) => {
    const m = new Model(g).part(0.24, 0.04, 2).coil(2, 0.3, 0.3, IRON, { at: [0, -2.2, 0], turn: [0, 0, 90] }).loop(0.45, 0.45, 0.45, 0.17, IRON, { at: [0, 0, 0], turn: [90, 0, 0] }).box([0.2, 0.2, 1.2], 0.15, IRON, { at: [0, -0.9, 0] });
    for (const side of [-1, 1]) m.coil(1, 0.3, 0.2, IRON, { at: [0, -3.9, side * 0.8], turn: [side * 55, 0, 90] }).ball([0.25, 0.5, 0.45], IRON, { at: [0, -3.3, side * 1.6] });
    return m;
  },
  /** A cutlass: the grip at the origin, the blade down along -y (a limb at rest), its edge to +x. */
  cutlass: (g) => {
    const STEEL = 0xcfd6dc;
    const DULL = 0x98a1aa;
    // The grip with its pommel, a guard as thick as a finger, and the bow that keeps the knuckles.
    const m = new Model(g).part(0.17, 0.03, 1.2).rod([0, 0.62, 0], [0, -0.45, 0], 0.24, 0.27, 0x5a3a22).ball(0.33, GOLD, { at: [0, 0.8, 0] }).ball([0.82, 0.24, 0.58], GOLD, { at: [0.14, -0.62, 0] });
    m.rod([0.84, -0.6, 0], [0.8, 0.3, 0], 0.15, 0.13, GOLD).rod([0.8, 0.3, 0], [0.16, 0.86, 0], 0.13, 0.14, GOLD);
    // The blade is one strip of grey clay, bent as it was laid down, in a mesh finer than it is thick: its edge is a line.
    m.part(0.105, 0.012, 1.6).box([2.95, 0.46, 0.17], 0.15, STEEL, { at: [0.34, -3.5, 0], along: [0, -1, 0], up: [1, 0, 0], sag: [0, 0.5] });
    // The point is clipped from behind with one stroke of a knife.
    m.carve(() => m.box([1.2, 0.6, 1], 0.05, STEEL, { at: [-0.72, -6.25, 0], turn: [0, 0, -52], k: 0.06 }));
    // The groove down its back, drawn with a tool.
    m.cut(() => { for (const z of [-0.2, 0.2]) m.bow(1.9, 0.07, 0.05, 12, DULL, { at: [0.2, -3.2, z], along: [0, -1, 0], up: [-1, 0, 0], k: 0.04 }); });
    return m;
  },
  /** A flintlock, held by the butt at the origin, the barrel along -y. */
  pistol: (g) => {
    // The butt ends in a brass knob, as a club does.
    const m = new Model(g).part(0.2, 0.04, 1.5).box([0.34, 0.75, 0.3], 0.2, 0x7a4a26, { at: [-0.35, 0.35, 0], turn: [0, 0, 28] }).box([0.3, 1.1, 0.3], 0.18, 0x7a4a26, { at: [0, -0.9, 0] }).ball(0.36, GOLD, { at: [-0.72, 1.02, 0] });
    // A barrel that opens like a trumpet, a band of brass, the cock with its flint and a trigger under a guard.
    m.part(0.16, 0.02, 1.2).rod([0.1, -0.5, 0], [0.1, -3.0, 0], 0.27, 0.3, IRON).rod([0.1, -3.0, 0], [0.1, -3.5, 0], 0.3, 0.42, IRON, 0.1).loop(0.36, 0.36, 0.36, 0.12, GOLD, { at: [0.1, -2.2, 0] });
    m.cut(() => m.ball(0.26, INK, { at: [0.1, -3.82, 0], k: 0.03 }));
    m.part(0.14, 0.02, 1).rod([-0.22, -0.3, 0], [-0.52, -0.75, 0], 0.13, 0.11, IRON).ball([0.14, 0.2, 0.14], 0xd8d3c4, { at: [-0.58, -0.86, 0] }).rod([0.38, -0.2, 0], [0.62, -0.5, 0], 0.11, 0.1, GOLD).rod([0.62, -0.5, 0], [0.4, -0.95, 0], 0.1, 0.1, GOLD);
    return m;
  },
  /** The ramrod: held at the origin, down along -y. */
  ramrod: (g) => new Model(g).part(0.14, 0.02, 1.2).rod([0, 0, 0], [0, -3.1, 0], 0.15, 0.14, WOOD).ball(0.24, GOLD, { at: [0, 0.08, 0] }).rod([0, -3.0, 0], [0, -3.3, 0], 0.24, 0.24, 0xd8d3c4),
  /** Clouds of cotton wool on wires, in front of the painted sky. */
  cloud: (g) => {
    const m = new Model(g).part(3.2, 2.6, 12);
    for (const [x, y, z, r] of [[0, 0, 0, 15], [17, -2, 2, 11], [-16, -3, -1, 12], [7, 8, 0, 10], [-7, 6, 1, 9], [29, -5, 0, 7], [-28, -6, 0, 7]] as const) m.ball([r, r * 0.7, r * 0.6], 0xffffff, { at: [x, y, z], k: 5 });
    return m;
  },
} as const satisfies Record<string, (g: number) => Model>;

const KINDS = Object.keys(HEADS) as PirateKind[];
const FOLK = Object.keys(FOLK_HEADS) as FolkKind[];
const named = <P extends string, K extends string>(prefix: P, set: Record<K, (g: number) => Model>) =>
  Object.fromEntries((Object.entries(set) as Array<[K, (g: number) => Model]>).map(([kind, make]) => [prefix + kind, make])) as Record<`${P}${K}`, (g: number) => Model>;
/** One head for every mouth: faces are swapped whole between takes. */
const heads = Object.fromEntries(KINDS.flatMap((kind) => ([0, 1, 2, 3] as const).map((mouth) => [`head_${kind}${mouth}`, (g: number) => HEADS[kind](g, mouth)]))) as Record<`head_${PirateKind}${MouthShape}`, (g: number) => Model>;
/** An islander has two: shut and open. */
const folkHeads = Object.fromEntries(FOLK.flatMap((kind) => ([0, 2] as const).map((mouth) => [`head_${kind}${mouth}`, (g: number) => FOLK_HEADS[kind](g, mouth)]))) as Record<`head_${FolkKind}${0 | 2}`, (g: number) => Model>;

export const FIGURES = { ...SHARED, ...heads, ...named('torso_', TORSOS), ...named('hat_', HATS), ...named('arm_', ARMS), ...named('leg_', LEGS), ...ODD,
  ...folkHeads, ...named('torso_', FOLK_TORSOS), ...named('hat_', FOLK_HATS), ...named('arm_', FOLK_ARMS), ...named('leg_', FOLK_LEGS), basket };
export type FigureName = keyof typeof FIGURES;

/** Whether a piece belongs to somebody who lives on an island. */
const isFolk = (name: string) => new RegExp(`^(head|torso|hat|arm|leg)_(${FOLK.join('|')})[02]?$`).test(name);
/**
 * What nobody waits for. The faces with their mouths open: a pirate keeps its mouth shut until they are
 * out of the kiln. And the fine copies of the islanders: until then the lighter ones stand in.
 */
export const waits = (name: string) => /^head_[a-z]+[123]$/.test(name) || isFolk(name);
/** Limbs: these pieces bend at their joints. */
export const bends = (name: string) => /^(arm|armL|leg|legR)_/.test(name);
/** Pieces of a puppet that have a lighter copy for whoever is not near the lens. Of the heads only the one with the mouth shut. */
export const hasCoarse = (name: string) => /^(torso|hat|arm|armL|leg|legR|rag)_|^head_[a-z]+0$|^(hand|handL|fist|fistL|eye|lid|brow|jaw|coatTail|scarf|beardLong|pigtail)$/.test(name);

/** How many of each can be on the table: every pirate has two of most things. */
export const FIGURE_COUNT: Partial<Record<FigureName, number>> = { limb: 160, hand: 24, handL: 24, fist: 24, fistL: 24, eye: 44, lid: 44, brow: 44, ember: 16, cloud: 14, swivel: 40, fork: 40, wheel: 12, hole: 8, patch: 10, bucket: 8, slosh: 8, hammer: 8, bilge: 2, capstan: 4, board: 8, canoe: 2, paddle: 2, chest: 8, cross: 6, anchor: 2, cutlass: 20, pistol: 6, ramrod: 6, basket: 8 };
