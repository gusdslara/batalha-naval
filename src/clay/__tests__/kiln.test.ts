import { beforeAll, describe, expect, test } from 'bun:test';
import { planWorld } from '../../game/config/arena';
import { islandModel, palmModel } from '../../game/renderer/clay/islands';
import { SMALL, type SmallName } from '../../game/renderer/clay/models';
import { HULL, shipModel, type DamageStage } from '../../game/renderer/clay/ships';
import { Kiln, type ClayMesh } from '../kiln';
import { Model } from '../shape';

let kiln: Kiln;
beforeAll(async () => {
  kiln = await Kiln.open(await Bun.file(`${import.meta.dir}/../kiln.wasm`).arrayBuffer());
});

function reach({ position }: ClayMesh, axis: 0 | 1 | 2) {
  let [low, high] = [Infinity, -Infinity];
  for (let i = axis; i < position.length; i += 3) {
    low = Math.min(low, position[i]!);
    high = Math.max(high, position[i]!);
  }
  return [low, high] as const;
}

/** Area of everything that faces up, seen from above. */
function topArea({ position, index }: ClayMesh) {
  let area = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [abx, abz, acx, acz] = [position[b]! - position[a]!, position[b + 2]! - position[a + 2]!, position[c]! - position[a]!, position[c + 2]! - position[a + 2]!];
    area += Math.max(0, abz * acx - abx * acz) / 2;
  }
  return area;
}

function expectSound(mesh: ClayMesh) {
  const corners = mesh.position.length / 3;
  expect(corners).toBeGreaterThan(20);
  expect(mesh.index.length % 3).toBe(0);
  expect(mesh.index.every((i) => i < corners)).toBe(true);
  expect(mesh.position.every(Number.isFinite)).toBe(true);
  expect(mesh.normal.every(Number.isFinite)).toBe(true);
}

describe('kiln', () => {
  test('every ship is modelled in every state, on the size its collider expects', () => {
    for (const kind of Object.keys(HULL) as Array<keyof typeof HULL>) {
      for (const stage of [0, 1, 2, 3] as DamageStage[]) {
        const mesh = shipModel(kind, stage, 2.6).bake(kiln, 1);
        expectSound(mesh);
        const [bow, side] = [reach(mesh, 0), reach(mesh, 2)];
        // The galleon is the one ship that is larger than the player's.
        const most = kind === 'galleon' ? 230 : 150;
        expect(bow[1] - bow[0]).toBeGreaterThan(80);
        expect(bow[1] - bow[0]).toBeLessThan(most);
        expect(side[1] - side[0]).toBeLessThan(most * 0.62); // yards and guns stand out over the water
      }
    }
  });

  test('a wreck has lost its foremast and its flag', () => {
    const whole = shipModel('player', 0, 2.6).bake(kiln, 1);
    const wreck = shipModel('player', 3, 2.6).bake(kiln, 1);
    expect(wreck.index.length).toBeLessThan(whole.index.length);
  });

  test('islands, palms and small pieces come out whole', () => {
    const { islands } = planWorld(21);
    const kinds = new Set<string>();
    islands.forEach((island, i) => {
      const kind = island.kind ?? 'plain';
      if (kind === 'plain' && kinds.has(island.look)) return; // one of each is enough
      kinds.add(kind === 'plain' ? island.look : kind);
      const mesh = islandModel(island, i, 2.6).bake(kiln, i);
      expectSound(mesh);
      // The shallows reach past the collider, never far enough to look like land.
      const [left, right] = reach(mesh, 0);
      expect(right - left).toBeGreaterThan(island.width);
      expect(right - left).toBeLessThan(island.width + 70);
    });
    expectSound(palmModel(0, 2).bake(kiln, 1, 0));
    for (const name of Object.keys(SMALL) as SmallName[]) expectSound(SMALL[name](1.6).bake(kiln, 1, -1000));
  });

  test('coarser clay has fewer triangles', () => {
    const fine = shipModel('player', 0, 1.5).bake(kiln, 1).index.length;
    const coarse = shipModel('player', 0, 2.6).bake(kiln, 1).index.length;
    expect(coarse).toBeLessThan(fine * 0.8);
  });

  test('thin pieces have no holes, however coarse the mesh', () => {
    // Seen from above, a roof or a sheet of shallows must cover its whole outline.
    for (const grain of [1, 2, 2.6]) {
      const mesh = new Model(grain).part(1.6).box([30, 1.7, 20], 1.5, 0xffffff).bake(kiln, 1, -1000);
      expect(topArea(mesh)).toBeGreaterThan(60 * 40 * 0.9);
      const shallows = islandModel({ id: 'a', x: 0, y: 0, width: 236, height: 208, cornerRadius: 56, look: 'sand' }, 0, grain).bake(kiln, 1, -2.5);
      const [left, right] = reach(shallows, 0);
      expect(right - left).toBeGreaterThan(236 + 18);
    }
  });

  test('the middle of a skin repeats, so nine-slice edges join', () => {
    const [width, height, period] = [200, 24, 80];
    const pixels = kiln.relief(
      { width, height, data: new Uint8Array(width * height).fill(255) },
      { color: 0x2b4a86, edge: 1, skin: 3, tile: period, lump: 2, spacing: 20, period: [period, period], seed: 3 },
    );
    for (let y = 2; y < height - 2; y++) {
      for (let x = 10; x < 100; x++) {
        const at = (y * width + x) * 4;
        expect(Math.abs(pixels[at]! - pixels[at + period * 4]!)).toBeLessThanOrEqual(1);
      }
    }
  });
});
