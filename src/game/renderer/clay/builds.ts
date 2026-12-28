import type { PirateKind } from '../../simulation/crew/types';

/** Those who live on the islands: only the picture knows them, the rules do not. */
export type FolkKind = 'fisher' | 'granny' | 'lass' | 'joiner';
export type PuppetKind = PirateKind | FolkKind;

/**
 * The measures of the cast, in one place: the armature reads them to find the joints, the sculptor to
 * roll every limb to its length, the animator for the walk. One pirate is about ten units tall; x is
 * its front, y up, z its right.
 */

/** Length of the coil `limb` is rolled to, and its thickness: both are stretched to fit. Ropes are made of it. */
export const LIMB = { length: 2, thick: 0.62 };
/** Height of the ankle over the sole, in boots. */
export const ANKLE = 0.55;
/** Where a handle lies in a closed hand, below the wrist, in hands. */
export const PALM = 0.62;
/** Half the length of clay that gives at an elbow, a knee and an ankle, in thicknesses of the limb; bones only turn. */
export const GIVE = { arm: 1.15, leg: 1.1, ankle: 0.6, bone: 0.3 };

/** What swings behind a pirate. */
export type TailName = 'coatTail' | 'scarf' | 'beardLong' | 'pigtail';

/** How a puppet is put together: where its joints are and how it carries itself. Lengths in units. */
export interface Build {
  /** Hip joints above the ground when standing, and half the distance between them. */
  hip: number;
  hipWide: number;
  thigh: number;
  shin: number;
  /** Neck above the hips. */
  torso: number;
  /** Shoulder joint from the hips: forward, up, half width. */
  shoulder: readonly [number, number, number];
  upper: number;
  fore: number;
  /** Half the thickness of an arm and of a leg. */
  armThick: number;
  legThick: number;
  hand: number;
  boot: number;
  head: number;
  /** On the head piece, from the neck: forward, up, half the distance between the eyes; then the radius. */
  eye: readonly [number, number, number, number];
  /** Where the face is cut for the mouth: forward, up, and half its width. */
  mouth: readonly [number, number, number];
  hat: readonly [number, number, number];
  skin: number;
  sleeve: number;
  trouser: number;
  shoe: number;
  /** Standing habit: spine bent forward (radians), head carried forward. */
  hunch: number;
  /** The walk: rise of the hips per step, sway to the side, swing of the arms, half width between the feet, steps per unit of the usual, lean into the walk. */
  gait: { bob: number; sway: number; swing: number; width: number; cadence: number; lean: number; lift: number };
  /** What hangs from it and swings behind: piece, where on the torso or head, and how heavy. */
  tail?: { piece: TailName; on: 'torso' | 'head'; at: readonly [number, number, number]; loose: number };
  /** A wooden leg below the right knee, a hook for the left hand, a patch on the left eye. */
  peg?: boolean;
  hook?: boolean;
  patch?: boolean;
  /** The eyebrows: their clay, their length in eyes, and how high over the eye they sit. */
  brow: number;
  browSize: number;
  browLift: number;
  /** How far the lid hangs over the eye when nothing is the matter (radians). */
  lid: number;
  bones?: boolean;
}

export const BUILDS: Record<PuppetKind, Build> = {
  captain: {
    brow: 0x2b2024, browSize: 2.3, browLift: 0.1, lid: 0.45,
    hip: 3.5, hipWide: 1.05, thigh: 2, shin: 1.9, torso: 4, shoulder: [0, 3.35, 2.05], upper: 1.95, fore: 1.85, armThick: 0.72, legThick: 0.74, hand: 1.05, boot: 1.1, head: 1,
    eye: [1.5, 2.25, 0.72, 0.5], mouth: [1.62, 1.0, 0.85], hat: [0, 3.5, 0], skin: 0xe9a57a, sleeve: 0x7d1f2a, trouser: 0x46587f, shoe: 0x3a2a24, hunch: -0.1,
    gait: { bob: 0.35, sway: 0.07, swing: 0.5, width: 1.15, cadence: 1, lean: 0.02, lift: 1.3 },
    tail: { piece: 'coatTail', on: 'torso', at: [-1.35, 0.5, 0], loose: 1 },
    hook: true,
  },
  brute: {
    brow: 0x3a2a24, browSize: 2.6, browLift: -0.12, lid: 0.7,
    hip: 3.1, hipWide: 1.6, thigh: 1.8, shin: 1.7, torso: 5.7, shoulder: [0.3, 4.9, 3.3], upper: 3, fore: 2.9, armThick: 1.15, legThick: 1.05, hand: 1.65, boot: 1.35, head: 0.82,
    eye: [1.45, 1.75, 0.6, 0.36], mouth: [1.75, 0.72, 1.05], hat: [-0.1, 2.9, 0], skin: 0xd88a66, sleeve: 0xd88a66, trouser: 0x4a5a78, shoe: 0x3a2a24, hunch: 0.22,
    gait: { bob: 0.55, sway: 0.16, swing: 0.3, width: 1.9, cadence: 0.78, lean: 0.1, lift: 1.1 },
  },
  beanpole: {
    browSize: 1.7, browLift: 0.25, lid: 0.25,
    hip: 6.1, hipWide: 0.7, thigh: 3.3, shin: 3.2, torso: 3.3, shoulder: [0, 2.9, 1.3], upper: 2.8, fore: 2.7, armThick: 0.48, legThick: 0.5, hand: 0.9, boot: 1.05, head: 0.86,
    eye: [1.25, 3.5, 0.5, 0.44], mouth: [1.3, 2.3, 0.7], hat: [-0.1, 4.75, 0], skin: 0xf0c69c, sleeve: 0xf3ecd8, trouser: 0x7a4a2c, shoe: 0x2a2024, hunch: 0.16,
    gait: { bob: 0.8, sway: 0.04, swing: 0.75, width: 0.75, cadence: 0.72, lean: 0.1, lift: 2.4 },
    tail: { piece: 'scarf', on: 'head', at: [-0.7, 0.9, 0], loose: 1.4 },
    brow: 0xb8782e,
  },
  oldsalt: {
    brow: 0xf1ece0, browSize: 2.5, browLift: 0, lid: 0.75, patch: true,
    hip: 2.4, hipWide: 0.95, thigh: 1.4, shin: 1.35, torso: 3, shoulder: [0.2, 2.45, 1.55], upper: 1.6, fore: 1.55, armThick: 0.6, legThick: 0.62, hand: 1, boot: 0.95, head: 1.06,
    eye: [1.5, 1.95, 0.7, 0.42], mouth: [1.55, 0.95, 0.6], hat: [0, 3.1, 0], skin: 0xc98b60, sleeve: 0x3f6a8a, trouser: 0x5a4a3a, shoe: 0x33261f, hunch: 0.5,
    gait: { bob: 0.3, sway: 0.2, swing: 0.25, width: 1.1, cadence: 1.25, lean: 0.12, lift: 0.8 },
    tail: { piece: 'beardLong', on: 'head', at: [1.1, 0.55, 0], loose: 0.8 },
    peg: true,
  },
  cook: {
    browSize: 1.8, browLift: 0.15, lid: 0.35,
    hip: 2.6, hipWide: 1.45, thigh: 1.5, shin: 1.45, torso: 4.3, shoulder: [0, 3.3, 2.75], upper: 1.75, fore: 1.65, armThick: 0.85, legThick: 0.8, hand: 1.1, boot: 1, head: 0.95,
    eye: [1.55, 2.0, 0.62, 0.4], mouth: [1.7, 0.85, 0.8], hat: [-0.1, 3.3, 0], skin: 0xf2ae8e, sleeve: 0xf3ecd8, trouser: 0x4f6a5a, shoe: 0x2a2024, hunch: -0.14,
    gait: { bob: 0.4, sway: 0.24, swing: 0.4, width: 1.6, cadence: 1.12, lean: -0.05, lift: 0.9 },
    brow: 0x5a3a26,
  },
  gunner: {
    brow: 0x2a2022, browSize: 2.4, browLift: -0.05, lid: 0.55,
    hip: 3.3, hipWide: 1.25, thigh: 1.9, shin: 1.8, torso: 4, shoulder: [0, 3.5, 2.5], upper: 2, fore: 2.05, armThick: 1, legThick: 0.82, hand: 1.25, boot: 1.2, head: 1,
    eye: [1.5, 2.05, 0.68, 0.38], mouth: [1.6, 0.85, 0.95], hat: [0, 3.0, 0], skin: 0xb9794f, sleeve: 0xb9794f, trouser: 0x3a3a44, shoe: 0x1f1c20, hunch: 0.04,
    gait: { bob: 0.28, sway: 0.05, swing: 0.62, width: 1.3, cadence: 0.95, lean: 0.04, lift: 1.5 },
  },
  kid: {
    browSize: 1.5, browLift: 0.3, lid: 0.12,
    hip: 2.3, hipWide: 0.72, thigh: 1.3, shin: 1.3, torso: 2.5, shoulder: [0, 2.1, 1.3], upper: 1.3, fore: 1.3, armThick: 0.5, legThick: 0.55, hand: 0.85, boot: 0.9, head: 1.16,
    eye: [1.5, 2.1, 0.78, 0.56], mouth: [1.6, 0.85, 0.75], hat: [0, 3.2, 0], skin: 0xf4b98c, sleeve: 0xf3ecd8, trouser: 0x8a3a3a, shoe: 0x3a2a24, hunch: 0,
    gait: { bob: 0.75, sway: 0.08, swing: 0.8, width: 0.8, cadence: 1.4, lean: 0.08, lift: 1.4 },
    tail: { piece: 'pigtail', on: 'head', at: [-1.75, 2.2, 0], loose: 1.5 },
    brow: 0xa8401f,
  },
  skeleton: {
    brow: 0, browSize: 0, browLift: 0, lid: 0,
    hip: 4.2, hipWide: 0.95, thigh: 2.3, shin: 2.25, torso: 3.6, shoulder: [0, 3.2, 1.9], upper: 2.2, fore: 2.15, armThick: 0.36, legThick: 0.38, hand: 0.95, boot: 0.85, head: 1,
    eye: [1.35, 2.15, 0.7, 0.3], mouth: [1.4, 0.75, 0.9], hat: [0, 3.35, 0], skin: 0xece4cc, sleeve: 0xece4cc, trouser: 0xece4cc, shoe: 0xece4cc, hunch: 0.12,
    gait: { bob: 0.5, sway: 0.1, swing: 0.9, width: 1, cadence: 1.05, lean: 0.02, lift: 1.9 },
    bones: true,
  },
  /* ---- the islanders (folk.ts) */
  fisher: {
    brow: 0xe9e4d6, browSize: 2.3, browLift: 0.05, lid: 0.6,
    hip: 4.0, hipWide: 0.78, thigh: 2.2, shin: 2.1, torso: 3.5, shoulder: [0, 2.95, 1.62], upper: 2.1, fore: 2.0, armThick: 0.5, legThick: 0.58, hand: 1, boot: 1, head: 0.95,
    eye: [1.36, 2.42, 0.6, 0.38], mouth: [1.42, 1.12, 0.72], hat: [0, 3.35, 0], skin: 0x9c6440, sleeve: 0x9c6440, trouser: 0xd8c49a, shoe: 0x9c6440, hunch: 0.14,
    gait: { bob: 0.45, sway: 0.06, swing: 0.5, width: 0.85, cadence: 0.95, lean: 0.05, lift: 1.4 },
  },
  granny: {
    brow: 0xd9d4ca, browSize: 1.9, browLift: 0.3, lid: 0.5,
    hip: 2.5, hipWide: 0.75, thigh: 1.3, shin: 1.25, torso: 3.5, shoulder: [0.05, 2.75, 1.72], upper: 1.6, fore: 1.55, armThick: 0.6, legThick: 0.58, hand: 0.95, boot: 0.9, head: 1.02,
    eye: [1.5, 2.1, 0.62, 0.38], mouth: [1.65, 0.92, 0.72], hat: [0, 3.1, 0], skin: 0xc98a66, sleeve: 0xf3e6cf, trouser: 0xf3e6cf, shoe: 0x4a3028, hunch: 0.24,
    gait: { bob: 0.3, sway: 0.2, swing: 0.3, width: 0.85, cadence: 1.5, lean: 0.06, lift: 0.6 },
  },
  lass: {
    brow: 0x2a1f1e, browSize: 1.15, browLift: 0.3, lid: 0.12,
    hip: 2.2, hipWide: 0.55, thigh: 1.25, shin: 1.25, torso: 2.35, shoulder: [0, 1.95, 1.12], upper: 1.25, fore: 1.2, armThick: 0.4, legThick: 0.44, hand: 0.78, boot: 0.82, head: 1.12,
    eye: [1.5, 2.12, 0.74, 0.52], mouth: [1.6, 0.9, 0.7], hat: [0, 3.1, 0], skin: 0x8a5638, sleeve: 0x8a5638, trouser: 0x8a5638, shoe: 0x6a4028, hunch: 0,
    gait: { bob: 0.7, sway: 0.08, swing: 0.8, width: 0.6, cadence: 1.35, lean: 0.06, lift: 1.3 },
  },
  joiner: {
    brow: 0x7a3a20, browSize: 1.9, browLift: 0.08, lid: 0.4,
    hip: 3.4, hipWide: 1.0, thigh: 1.9, shin: 1.8, torso: 3.75, shoulder: [0, 3.15, 1.98], upper: 1.9, fore: 1.85, armThick: 0.7, legThick: 0.72, hand: 1.08, boot: 1.1, head: 0.98,
    eye: [1.48, 2.15, 0.66, 0.4], mouth: [1.62, 0.92, 0.8], hat: [0, 3.05, 0], skin: 0xe9b48a, sleeve: 0xf3ecd8, trouser: 0x3a6ea8, shoe: 0x4a3226, hunch: 0.04,
    gait: { bob: 0.32, sway: 0.08, swing: 0.5, width: 1.1, cadence: 1, lean: 0.03, lift: 1.3 },
  },
};

