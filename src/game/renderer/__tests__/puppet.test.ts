import { describe, expect, test } from 'bun:test';
import { ANKLE, BUILDS, GIVE, PALM, type PuppetKind } from '../clay/builds';
import type { ClayKit } from '../clay/ClayKit';
import { bends, FIGURES, hasCoarse, type FigureName } from '../clay/pirates';
import { add, bentAt, drawPuppet, REST, rotate, scale, skeletonOf, sub, type Extras, type Pose, type V3 } from '../puppet';

const KINDS = Object.keys(BUILDS) as PuppetKind[];
const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Poses at the ends of what the animator asks for: folded right up, stretched right out, upside down. */
const POSES: Record<string, Partial<Pose>> = {
  rest: {},
  wide: { handL: [0, 0, 1], handR: [0, 0, 1] },
  folded: { handL: [0.2, -0.05, 0.05], handR: [0.25, 0.2, 0.02], footL: [0.1, 0.45, 0, 0.3], hip: [0, -0.2, 0] },
  crouch: { hip: [0, -2.2, 0], lean: 0.25, bend: 0.3, handL: [0.5, -0.5, 0.3], handR: [0.5, -0.5, 0.3], footL: [0.12, 0, 0.1, 0], footR: [-0.05, 0, 0.1, 0.2] },
  run: { hip: [0, -0.5, 0], lean: 0.22, twist: 0.16, turn: -0.3, handL: [0.45, -0.3, 0.2], handR: [-0.4, -0.45, 0.25], footL: [-0.5, 0.35, 0, 0.75], footR: [0.45, 0.05, 0, -0.3] },
  swim: { hip: [0, -1, 0], lean: 1.25, handL: [0.2, 0.95, 0.25], handR: [0.1, -0.6, 0.7], footL: [-0.3, 0.15, 0.05, 1], footR: [-0.5, 0.3, 0.05, 1] },
  hang: { handL: [0.1, 0.98, -0.05], handR: [0.1, 0.98, -0.05], footL: [0.15, 0.25, 0, 0.8], footR: [-0.1, 0.12, 0, 0.9], squash: 1.1 },
  sat: { hip: [0, -1.4, 0], footL: [0.6, 0.25, 0, 0], footR: [0.6, 0.25, 0.1, -0.2], handL: [0.6, -0.2, 0], handR: [0.6, -0.2, 0], squash: 0.9 },
};
const poses = () => Object.entries(POSES).map(([name, part]) => [name, { ...REST, ...part }] as const);

describe('the armature of a puppet', () => {
  test('a limb bent by the shader has its joints where the armature says they are', () => {
    for (const kind of KINDS) {
      const b = BUILDS[kind];
      for (const [name, pose] of poses()) {
        const { arms, legs } = skeletonOf(kind, pose);
        for (const arm of arms) {
          const at = (p: V3) => add(arm.shoulder, rotate(arm.q, bentAt(p, { first: arm.first, joints: [b.upper, b.armThick * GIVE.arm, 1e6, 1] })));
          expect(far(at([0, -b.upper, 0]), arm.mid), `elbow of ${kind} ${name}`).toBeLessThan(0.02);
          expect(far(at([0, -(b.upper + b.fore), 0]), arm.end), `wrist of ${kind} ${name}`).toBeLessThan(0.02);
          // The hand is put on the end of the arm, never beside it.
          expect(far(arm.wrist, arm.end)).toBe(0);
        }
        for (const leg of legs) {
          const bend = { first: leg.first, second: leg.second, joints: [b.thigh, b.legThick * GIVE.leg, leg.pegged ? 1e6 : b.thigh + b.shin, b.legThick * GIVE.ankle] as const };
          const at = (p: V3) => add(leg.joint, rotate(leg.q, bentAt(p, bend)));
          expect(far(at([0, -b.thigh, 0]), leg.mid), `knee of ${kind} ${name}`).toBeLessThan(0.02);
          expect(far(at([0, -(b.thigh + b.shin), 0]), leg.end), `ankle of ${kind} ${name}`).toBeLessThan(0.02);
        }
      }
    }
  });

  test('a boot stands flat on the planks whatever the knee above it does', () => {
    for (const kind of KINDS) {
      const b = BUILDS[kind];
      for (const hip of [0, -0.6, -1.5]) {
        const { legs } = skeletonOf(kind, { ...REST, hip: [0, hip, 0], lean: 0.2, twist: 0.3 });
        for (const leg of legs) {
          if (leg.pegged) continue;
          const bend = { first: leg.first, second: leg.second, joints: [b.thigh, b.legThick * GIVE.leg, b.thigh + b.shin, b.legThick * GIVE.ankle] as const };
          const sole = -(b.thigh + b.shin) - ANKLE * b.boot;
          // Toe, heel and both sides of the sole come down on the same plank.
          for (const p of [[b.boot, sole, 0], [-0.4 * b.boot, sole, 0], [0.3, sole, 0.5 * b.boot], [0.3, sole, -0.5 * b.boot]] as V3[]) {
            expect(Math.abs(add(leg.joint, rotate(leg.q, bentAt(p, bend)))[1]), `sole of ${kind}`).toBeLessThan(0.03);
          }
        }
      }
    }
  });

  test('no joint tears or pinches, from straight to folded right over', () => {
    for (const kind of KINDS) {
      const b = BUILDS[kind];
      const give = b.bones ? GIVE.bone : 1;
      for (const [r, joint, half] of [[b.armThick, b.upper, b.armThick * GIVE.arm * give], [b.legThick, b.thigh, b.legThick * GIVE.leg * give]] as const) {
        for (let degrees = 0; degrees <= 165; degrees += 15) {
          const angle = (degrees * Math.PI) / 180;
          for (const sign of [1, -1]) {
            const bend = { first: [0, 0, Math.sin(angle / 2) * sign, Math.cos(angle / 2)] as const, joints: [joint, half, 1e6, 1] as const };
            const step = half / 6;
            let [stretch, thin] = [0, Infinity];
            for (let i = -14; i < 14; i++) {
              const y = -joint + i * step;
              for (let k = 0; k < 12; k++) {
                const [c, s] = [Math.cos((k / 12) * Math.PI * 2) * r, Math.sin((k / 12) * Math.PI * 2) * r];
                // The skin between two rings of the mesh: it may stretch, it may not open.
                stretch = Math.max(stretch, far(bentAt([c, y, s], bend), bentAt([c, y + step, s], bend)) / step);
              }
              // Across the hinge the roll keeps its thickness: a joint is not a pinched straw.
              thin = Math.min(thin, far(bentAt([0, y, r], bend), bentAt([0, y, -r], bend)) / (2 * r));
            }
            // Bones only turn at their knobs: there the skin is a ball that slides in a socket. Clay may stretch to three and a half times its length on the outside of a fold.
            expect(stretch, `${kind} at ${degrees} degrees`).toBeLessThan(b.bones ? 9 : 3.5);
            expect(thin, `${kind} at ${degrees} degrees`).toBeGreaterThan(0.999);
          }
        }
      }
    }
  });

  test('a fist closes on the handle it is given, along the way the handle runs', () => {
    for (const kind of KINDS) {
      const b = BUILDS[kind];
      const reach = b.upper + b.fore;
      for (const hold of [[1, 0, 0], [0, 1, 0], [0.55, 0.05, -0.85], [0.7, -0.55, 0.25]] as V3[]) {
        const grip: V3 = [reach * 0.7, b.hip + b.shoulder[1] - 0.4, b.shoulder[2] * 0.5];
        const extras: Extras = { gripR: grip, holdR: hold };
        const { arms } = skeletonOf(kind, REST, extras);
        const arm = arms[1]!;
        if (arm.hooked) continue;
        expect(arm.closed).toBe(true);
        // The handle lies in the palm, a little below the wrist.
        const palm = add(arm.wrist, rotate(arm.qHand, [0, -PALM * b.hand, 0]));
        expect(far(palm, grip), `grip of ${kind}`).toBeLessThan(0.01);
        const along = rotate(arm.qHand, [1, 0, 0]);
        const l = Math.hypot(hold[0], hold[1], hold[2]);
        expect(along[0] * hold[0] / l + along[1] * hold[1] / l + along[2] * hold[2] / l, `handle of ${kind}`).toBeGreaterThan(0.995);
      }
      // Out of reach, the hand stays on the arm.
      const { arms } = skeletonOf(kind, REST, { gripR: [reach * 3, b.hip, 0], holdR: [0, 1, 0] });
      expect(far(arms[1]!.wrist, arms[1]!.end)).toBe(0);
      expect(far(arms[1]!.end, arms[1]!.shoulder)).toBeLessThanOrEqual(reach + 1e-6);
    }
  });

  test('a puppet is put together only from pieces that exist, near the lens and far from it', () => {
    for (const kind of KINDS) {
      for (const [, pose] of poses()) {
        for (const mouth of [0, 1, 2, 3]) {
          for (const extras of [{}, { coarse: true }, { far: true }, { foe: true }, { foe: true, coarse: true }, { gripL: [1, 5, -1] as V3, gripR: [1, 5, 1] as V3 }, { fists: true }] as Extras[]) {
            const asked: Array<{ name: string; coarse: boolean; bend: boolean; at: V3 }> = [];
            const shelf = (coarse: boolean) => (name: FigureName) => ({ put: (p: { x: number; y: number; z: number; bend?: unknown }) => asked.push({ name, coarse, bend: !!p.bend, at: [p.x, p.y, p.z] }) });
            const kit = { figure: shelf(false), farFigure: shelf(true) } as unknown as ClayKit;
            drawPuppet(kit, kind, { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, { ...pose, mouth }, extras);
            expect(asked.length).toBeGreaterThanOrEqual(7);
            for (const piece of asked) {
              expect(piece.name in FIGURES, piece.name).toBe(true);
              // What bends is given its bend, and what has a lighter copy is asked for by it.
              expect(piece.bend, piece.name).toBe(bends(piece.name));
              if (piece.coarse) expect(hasCoarse(piece.name) || ['ember', 'parrot'].includes(piece.name), piece.name).toBe(true);
              // Nothing is put down far from the puppet it belongs to.
              const b = BUILDS[kind];
              expect(far(piece.at, [0, b.hip + b.torso * 0.5, 0]), piece.name).toBeLessThan(b.hip + b.torso + b.upper + b.fore + 4 * b.head + 3);
            }
            if (extras.far) expect(asked.some((p) => ['eye', 'lid', 'brow', 'hand', 'fist'].includes(p.name))).toBe(false);
            if (extras.foe) expect(asked.some((p) => p.name === (kind === 'skeleton' ? 'ember' : `rag_${kind}`)), `mark of ${kind}`).toBe(['brute', 'gunner', 'beanpole', 'oldsalt', 'skeleton'].includes(kind));
          }
        }
      }
    }
  });

  test('a puppet near enough to be looked in the face keeps a fine one on a lighter body', () => {
    const face = /^(head_|eye$|lid$|brow$|jaw$)/;
    const drawn = (kind: PuppetKind, extras: Extras, baked = true) => {
      const asked: Array<{ name: string; coarse: boolean }> = [];
      const shelf = (coarse: boolean) => (name: FigureName) => (coarse || baked ? { put: () => asked.push({ name, coarse }) } : null);
      drawPuppet({ figure: shelf(false), farFigure: shelf(true) } as unknown as ClayKit, kind, { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, { ...REST, mouth: 2 }, extras);
      return asked;
    };
    for (const kind of KINDS) {
      const pieces = drawn(kind, { coarse: true, face: true });
      // A skeleton has one face for everything.
      const face2 = `head_${kind}${kind === 'skeleton' ? 0 : 2}`;
      expect(pieces.some((p) => p.name === face2 && !p.coarse), `the open mouth of ${kind}`).toBe(true);
      for (const p of pieces) if (hasCoarse(p.name as FigureName)) expect(p.coarse, p.name).toBe(!face.test(p.name));
      // While the fine copy is still in the kiln the lighter one stands in: nobody is without a head.
      expect(drawn(kind, {}, false).map((p) => p.name)).toContain(`head_${kind}0`);
    }
  });

  test('a squashed trunk carries its shoulders with it', () => {
    for (const kind of KINDS) {
      const tall = skeletonOf(kind, { ...REST, squash: 1.2 });
      const short = skeletonOf(kind, { ...REST, squash: 0.8 });
      expect(tall.neck[1]).toBeGreaterThan(short.neck[1]);
      expect(sub(tall.arms[1]!.shoulder, tall.arms[0]!.shoulder)[2]).toBeLessThan(sub(short.arms[1]!.shoulder, short.arms[0]!.shoulder)[2]);
      expect(scale(tall.hips, 1)).toEqual(short.hips);
    }
  });
});
