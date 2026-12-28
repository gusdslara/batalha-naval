import { beforeEach, describe, expect, test } from 'bun:test';
import { KINDS } from '../../config/islandKinds';
import { createLand, type Thing } from '../../simulation/terrain';
import type { ClayKit } from '../clay/ClayKit';
import { FIGURES } from '../clay/pirates';
import { drawIslander, drawJoiner, joinerAt, ROUND, strollAt } from '../folk';
import type { Table } from '../table';

interface Piece { name: string; coarse: boolean; x: number; y: number; z: number }
let asked: Piece[] = [];
beforeEach(() => { asked = []; });

const table = (beat: number, more: Partial<Table> = {}) => {
  const shelf = (coarse: boolean) => (name: string) => ({ put: (p: { x: number; y: number; z: number }) => asked.push({ name, coarse, x: p.x, y: p.y, z: p.z }) });
  return { beat, still: false, low: true, lensTo: () => 30, kit: { figure: shelf(false), farFigure: shelf(true) } as unknown as ClayKit, ...more } as Table;
};
const thing = { type: 'islander', x: 450, y: 450, turn: 0.4, size: 1 } as unknown as Thing;
const { width, height } = KINDS.port;
const land = createLand({ width: 900, height: 900, margin: 0, islands: [{ id: 'home', kind: 'port', seed: 5, x: 450, y: 450, width: (width[0] + width[1]) / 2, height: (height[0] + height[1]) / 2 }] })[0]!;

describe('a stroll', () => {
  test('goes on where it left off: nobody jumps, nobody spins on the spot', () => {
    for (let beat = 0; beat < ROUND * 2; beat++) {
      const [a, b] = [strollAt(beat), strollAt(beat + 1)];
      expect(Math.abs(b.out - a.out), `picture ${beat}`).toBeLessThan(0.03);
      expect(Math.abs(b.about - a.about), `picture ${beat}`).toBeLessThan(0.3);
      // Whoever walks looks where they go.
      if (a.going && b.going) expect(a.about).toBe(b.out > a.out ? 0 : 1);
      expect(a.out).toBeGreaterThanOrEqual(0);
      expect(a.out).toBeLessThanOrEqual(1);
    }
  });
});

describe('somebody on an island', () => {
  const torso = () => asked.find((p) => p.name.startsWith('torso_'))!;

  test('is made of pieces that exist, whatever they are at', () => {
    for (const hand of [0, 1, 2, 7]) for (const scared of [false, true]) {
      for (let beat = 0; beat < ROUND; beat += 3) drawIslander(thing, land, table(beat), hand, scared);
    }
    for (const busy of [false, true]) for (let beat = 0; beat < 40; beat++) drawJoiner(table(beat), joinerAt(0, 0, 0, [0, 0, 0, 1]), busy, 1);
    expect(asked.length).toBeGreaterThan(1000);
    for (const p of asked) {
      expect(p.name in FIGURES, p.name).toBe(true);
      expect([p.x, p.y, p.z].every(Number.isFinite), p.name).toBe(true);
    }
    for (const name of ['torso_fisher', 'torso_granny', 'torso_lass', 'torso_joiner', 'basket', 'hammer']) expect(asked.some((p) => p.name === name), name).toBe(true);
  });

  test('moves a step at a time, and never jumps', () => {
    for (const hand of [0, 1, 2]) {
      let last: Piece | null = null;
      let far = 0;
      for (let beat = 0; beat <= ROUND; beat++) {
        asked = [];
        drawIslander(thing, land, table(beat), hand, false);
        const here = torso();
        if (last) expect(Math.hypot(here.x - last.x, here.z - last.z), `hand ${hand}, picture ${beat}`).toBeLessThan(1.6);
        last = here;
        far = Math.max(far, Math.hypot(here.x - thing.x, here.z - thing.y));
      }
      expect(far, 'they do go somewhere').toBeGreaterThan(5);
    }
  });

  test('hides where they live once a ball has come down, and holds still when asked to', () => {
    const at = (beat: number, scared: boolean, still = false) => {
      asked = [];
      drawIslander(thing, land, table(beat, { still }), 0, scared);
      return asked.map(({ x, y, z }) => [x, y, z]);
    };
    at(ROUND / 3, true);
    expect(Math.hypot(torso().x - thing.x, torso().z - thing.y)).toBeLessThan(3);
    expect(at(10, false, true)).toEqual(at(77, false, true));
    expect(at(10, true, true)).toEqual(at(77, true, true));
  });

  test('is as fine as the lens is near, and out of the way of it', () => {
    const drawn = (far: number, low = true) => {
      asked = [];
      drawIslander(thing, land, table(0, { low, lensTo: () => far }), 0, false);
      return (name: string) => asked.find((p) => p.name === name);
    };
    expect(drawn(30)('torso_fisher')!.coarse).toBe(false);
    expect(drawn(80)('torso_fisher')!.coarse).toBe(true);
    expect(drawn(80)('head_fisher0')!.coarse).toBe(false);
    expect(drawn(200)('head_fisher0')!.coarse).toBe(true);
    // From over the table nobody sees an eye.
    expect(drawn(Infinity, false)('eye')).toBeUndefined();
    expect(drawn(3)('torso_fisher')).toBeUndefined();
  });
});
