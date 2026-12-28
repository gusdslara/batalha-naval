import { beforeAll, describe, expect, test } from 'bun:test';
import { Kiln, type ClayMesh } from '../../../clay/kiln';
import type { IslandConfig } from '../../config/gameplay';
import { ISLAND_KINDS, KINDS, specOf, THINGS, type IslandKind, type ThingType } from '../../config/islandKinds';
import { planWorld } from '../../config/arena';
import { nextSea, takeSea } from '../../nextSea';
import { formOf, read, SHALLOWS } from '../../simulation/landform';
import { createLand, dig, type Land } from '../../simulation/terrain';
import { strewnOver, tileModel, tilesOf, touches } from '../clay/islands';
import { LANDMARKS, type LandmarkName } from '../clay/landmarks';
import { SMALL } from '../clay/models';
import { STAGES } from '../things';

let kiln: Kiln;
beforeAll(async () => {
  kiln = await Kiln.open(await Bun.file(`${import.meta.dir}/../../../clay/kiln.wasm`).arrayBuffer());
});

const GRAIN = 1.5;
const example = (kind: IslandKind, seed = 5): IslandConfig => {
  const { width, height } = KINDS[kind];
  return { id: kind, kind, seed, x: 100, y: 100, width: (width[0] + width[1]) / 2, height: (height[0] + height[1]) / 2 };
};
const landOf = (island: IslandConfig): Land => createLand({ width: 900, height: 900, margin: 0, islands: [island] })[0]!;
const bakeAll = ({ form, craters, height }: Land) =>
  tilesOf(form).map((tile) => {
    const { model, cut } = tileModel(form, tile, craters.filter((c) => touches(tile, c)), height, GRAIN);
    return model.bake(kiln, 5, -7, cut);
  });

const PIXEL = 4;
/** Looks at clay from straight above: the highest point over every spot of a grid. */
function seenFromAbove(meshes: ClayMesh[], reach: number) {
  const side = Math.ceil((reach * 2) / PIXEL);
  const top = new Float32Array(side * side).fill(-1e3);
  for (const { position: p, index } of meshes) {
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
      const [ax, az, bx, bz, cx, cz] = [p[a]! + reach, p[a + 2]! + reach, p[b]! + reach, p[b + 2]! + reach, p[c]! + reach, p[c + 2]! + reach];
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) / PIXEL)); j <= Math.min(side - 1, Math.max(az, bz, cz) / PIXEL); j++) {
        for (let k = Math.max(0, Math.ceil(Math.min(ax, bx, cx) / PIXEL)); k <= Math.min(side - 1, Math.max(ax, bx, cx) / PIXEL); k++) {
          const [x, z] = [k * PIXEL, j * PIXEL];
          const u = ((bx - x) * (cz - z) - (bz - z) * (cx - x)) / area;
          const v = ((cx - x) * (az - z) - (cz - z) * (ax - x)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          top[j * side + k] = Math.max(top[j * side + k]!, u * p[a + 1]! + v * p[b + 1]! + (1 - u - v) * p[c + 1]!);
        }
      }
    }
  }
  return (x: number, z: number) => top[Math.round((z + reach) / PIXEL) * side + Math.round((x + reach) / PIXEL)] ?? -1e3;
}

/** The island that is drawn and the one that stops ships and shots have to be the same one. */
describe('drawn islands', () => {
  for (const kind of ISLAND_KINDS) {
    test(`${kind}: what is seen is what is hit`, () => {
      const land = landOf(example(kind));
      const { form } = land;
      // Two shots, so that the holes are compared too.
      const spot = form.things[0] ?? { x: 0, z: 0 };
      for (const [dx, dz] of [[30, 0], [30, 24]] as const) dig(land, land.lie.cx + spot.x + dx, land.lie.cy + spot.z + dz);
      const clay = seenFromAbove(bakeAll(land), form.reach + 60);
      const e = 9;
      let [looked, off, wet] = [0, 0, 0];
      for (let x = -form.reach; x <= form.reach; x += 11) {
        for (let z = -form.reach; z <= form.reach; z += 11) {
          const shore = read(form.shore, form, x, z);
          // Out at sea there is no land to see, and no hole in it either.
          if (shore > 9 && shore < SHALLOWS + 20) {
            wet++;
            expect(clay(x, z)).toBeLessThan(7.5);
          }
          const height = read(land.height, form, x, z);
          const near = [[e, 0], [-e, 0], [0, e], [0, -e]].map(([dx, dz]) => read(land.height, form, x + dx!, z + dz!));
          // At the edge of a step a finger's width decides: only even ground is compared.
          if (shore > -12 || Math.max(...near, height) - Math.min(...near, height) > 3) continue;
          looked++;
          if (Math.abs(clay(x, z) - height) > 4.5) off++;
        }
      }
      expect(looked).toBeGreaterThan(40);
      expect(wet).toBeGreaterThan(20);
      expect(off / looked).toBeLessThan(0.02);
    });
  }

  test('a shot changes the tiles it touched and no other', () => {
    const land = landOf(example('cliffs'));
    const tiles = tilesOf(land.form);
    expect(tiles.length).toBeGreaterThan(1);
    const middle = tiles[0]!;
    const [x, z] = [(middle.x0 + middle.x1) / 2, (middle.z0 + middle.z1) / 2];
    dig(land, land.lie.cx + x, land.lie.cy + z);
    expect(land.craters).toHaveLength(1);
    expect(tiles.filter((t) => touches(t, land.craters[0]!))).toEqual([middle]);
  });

  test('tiles cover the land and its shallows without lying on each other', () => {
    for (const kind of ISLAND_KINDS) {
      const { form } = landOf(example(kind));
      const tiles = tilesOf(form);
      for (let i = 0; i < form.rim.length; i += 2) {
        const [x, z] = [form.rim[i]!, form.rim[i + 1]!];
        expect(tiles.filter((t) => x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1)).toHaveLength(1);
      }
    }
  });

  test('what is strewn about lies on land', () => {
    for (const island of planWorld(3).islands) {
      const form = formOf(island);
      for (const s of strewnOver(form)) expect(read(form.shore, form, s.x, s.z)).toBeLessThan(0);
    }
  });
});

describe('things on islands', () => {
  /** Half sizes along and across at the heights where balls fly, and the top. */
  const measure = ({ position: p }: ClayMesh) => {
    let [along, across, top] = [0, 0, 0];
    for (let i = 0; i < p.length; i += 3) {
      top = Math.max(top, p[i + 1]!);
      if (p[i + 1]! < 2 || p[i + 1]! > 24) continue;
      along = Math.max(along, Math.abs(p[i]!));
      across = Math.max(across, Math.abs(p[i + 2]!));
    }
    return { along, across, top };
  };
  const solid = (Object.keys(STAGES) as Array<keyof typeof STAGES>).filter((type) => THINGS[type].radius > 0);

  test('stand as high as the rules say, at every stage', () => {
    for (const type of solid) {
      const { heights } = specOf(type);
      expect(STAGES[type]).toHaveLength(heights.length);
      STAGES[type].forEach((name, stage) => {
        if (!name || name === 'bush' || (stage > 0 && name === STAGES[type][0])) return; // lies on the ground
        const { top } = measure(LANDMARKS[name](GRAIN).bake(kiln, 1, -3));
        expect(Math.abs(top - heights[stage]!), `${type} ${stage}: ${top.toFixed(1)}`).toBeLessThan(Math.max(6, heights[stage]! * 0.16));
      });
    }
  });

  test('are as wide where a ball flies as the part that stops it', () => {
    for (const type of solid) {
      const { radius, long = 0 } = specOf(type);
      const { along, across } = measure(LANDMARKS[STAGES[type][0] as LandmarkName](GRAIN).bake(kiln, 1, -3));
      const slack = Math.max(6, radius * 0.3);
      expect(Math.abs(along - long - radius), `${type} along ${along.toFixed(1)}`).toBeLessThan(slack + (long ? 8 : 0));
      expect(Math.abs(across - radius), `${type} across ${across.toFixed(1)}`).toBeLessThan(slack);
    }
  });

  test('everything an island may carry can be drawn', () => {
    // An islander is a puppet: folk.test.ts.
    const elsewhere: ThingType[] = ['tower', 'cone', 'powder', 'islander'];
    for (const type of Object.keys(THINGS) as ThingType[]) {
      if (elsewhere.includes(type)) continue;
      for (const name of STAGES[type as keyof typeof STAGES]) if (name) expect(name in LANDMARKS || name in SMALL).toBe(true);
    }
  });
});

test('the sea shown ahead is the one that is sailed, and the next match gets another', () => {
  const ahead = nextSea();
  expect(nextSea()).toBe(ahead);
  expect(takeSea()).toBe(ahead);
  expect(nextSea()).not.toBe(ahead);
});
