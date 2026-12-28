import { beforeAll, describe, expect, test } from 'bun:test';
import { Kiln, type ClayMesh } from '../../../../clay/kiln';
import { ANKLE, BUILDS, type PuppetKind } from '../builds';
import { FOLK_HEADS } from '../folk';
import { bends, FIGURES, hasCoarse, waits, type FigureName } from '../pirates';

let kiln: Kiln;
beforeAll(async () => {
  kiln = await Kiln.open(await Bun.file(`${import.meta.dir}/../../../../clay/kiln.wasm`).arrayBuffer());
});

const KINDS = Object.keys(BUILDS) as PuppetKind[];
/** Who lives on the islands and in the harbour: no pirates. */
const FOLK = KINDS.filter((kind) => kind in FOLK_HEADS);
const NAMES = Object.keys(FIGURES) as FigureName[];
/** What a puppet is made of, as against what it handles. */
const ofPuppet = (name: string) => /^(head|torso|hat|arm|armL|leg|legR|rag)_/.test(name) || ['hand', 'handL', 'fist', 'fistL', 'eye', 'lid', 'brow', 'jaw', 'ember', 'coatTail', 'scarf', 'beardLong', 'pigtail', 'parrot'].includes(name);
/** The two copies a puppet is baked as on the best machine: near the lens, and the lighter one. */
const GRAINS = { near: 1, coarse: 2.6 };

/** The corners of a mesh by their place: along the edge of a painted stripe one place has a corner in each colour. */
function welded({ position, index }: ClayMesh) {
  const places = new Map<string, number>();
  return Array.from(index, (v) => {
    const key = `${position[v * 3]},${position[v * 3 + 1]},${position[v * 3 + 2]}`;
    if (!places.has(key)) places.set(key, v);
    return places.get(key)!;
  });
}

/** The lumps of a figure, each baked alone: nothing of one is hidden in another. */
function lumps(name: FigureName, grain: number): ClayMesh[] {
  const { parts, ops } = FIGURES[name](grain).recipe();
  return Array.from({ length: parts.length / 3 }, (_, i) => {
    const own: number[] = [];
    for (let o = 0; o < ops.length; o += 20) {
      if (ops[o + 3] !== i) continue;
      const op = Array.from(ops.slice(o, o + 20));
      op[3] = 0;
      own.push(...op);
    }
    return kiln.model(parts.slice(i * 3, i * 3 + 3), own, -1000, 140);
  });
}

/** Edges that an odd number of triangles run along: the rim of a hole. (Where two lobes of a lump touch, four may share an edge.) */
function openEdges(mesh: ClayMesh) {
  const index = welded(mesh);
  const edges = new Map<number, number>();
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [[index[i]!, index[i + 1]!], [index[i + 1]!, index[i + 2]!], [index[i + 2]!, index[i]!]] as Array<[number, number]>) {
      const key = Math.min(a, b) * 1e7 + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n % 2 === 1).length;
}

/** The meshes as lumps that hang together by their corners, each with the corners it has. */
function crumbs(meshes: ClayMesh[]) {
  const out: number[][][] = [];
  for (const mesh of meshes) {
    const { position } = mesh;
    const index = welded(mesh);
    const parent = Array.from({ length: position.length / 3 }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    for (let i = 0; i < index.length; i += 3) {
      parent[find(index[i]!)] = find(index[i + 1]!);
      parent[find(index[i + 1]!)] = find(index[i + 2]!);
    }
    const groups = new Map<number, number[][]>();
    for (let i = 0; i < index.length; i++) {
      const v = index[i]!;
      const root = find(v);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root)!.push([position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!]);
    }
    // A bubble smaller than a pore of the clay (a twentieth of a unit: a puppet is twelve tall) is not a piece.
    for (const corners of groups.values()) {
      const wide = [0, 1, 2].map((axis) => Math.max(...corners.map((c) => c[axis]!)) - Math.min(...corners.map((c) => c[axis]!)));
      if (Math.max(...wide) > 0.05) out.push(corners);
    }
  }
  return out;
}

/** How many groups the crumbs fall into when those nearer than `gap` to each other count as touching. */
function clumps(pieces: number[][][], gap: number) {
  const cells = new Map<string, Set<number>>();
  pieces.forEach((corners, piece) => {
    for (const [x, y, z] of corners) {
      const key = `${Math.floor(x! / gap)},${Math.floor(y! / gap)},${Math.floor(z! / gap)}`;
      if (!cells.has(key)) cells.set(key, new Set());
      cells.get(key)!.add(piece);
    }
  });
  const parent = pieces.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (const [key, here] of cells) {
    const [x, y, z] = key.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const there = cells.get(`${x! + dx},${y! + dy},${z! + dz}`);
      if (!there) continue;
      for (const a of here) for (const b of there) parent[find(a)] = find(b);
    }
  }
  return new Set(parent.map((_, i) => find(i))).size;
}

describe('the cast', () => {
  test('every lump of every puppet is a closed skin: no hole, no torn brim', { timeout: 120_000 }, () => {
    for (const name of NAMES.filter(ofPuppet)) {
      for (const [copy, grain] of Object.entries(GRAINS)) {
        if (copy === 'coarse' && !hasCoarse(name)) continue;
        lumps(name, grain).forEach((mesh, i) => {
          expect(mesh.index.length, `${name} ${copy}, lump ${i}`).toBeGreaterThan(0);
          expect(mesh.position.every(Number.isFinite)).toBe(true);
          expect(openEdges(mesh), `${name} ${copy}, lump ${i}`).toBe(0);
        });
      }
    }
  });

  test('nothing floats: every piece of a puppet hangs together', { timeout: 120_000 }, () => {
    for (const name of NAMES.filter(ofPuppet)) {
      for (const [copy, grain] of Object.entries(GRAINS)) {
        if (copy === 'coarse' && !hasCoarse(name)) continue;
        // A crumb within a fifth of a unit of the rest is pressed onto it; further off it would hang in the air.
        expect(clumps(crumbs(lumps(name, grain)), 0.2), `${name} ${copy}`).toBe(1);
      }
    }
  });

  test('limbs are rolled to the length of the armature, and hang from their joint', () => {
    for (const kind of KINDS) {
      const b = BUILDS[kind];
      for (const [name, long] of [[`arm_${kind}`, b.upper + b.fore], [`leg_${kind}`, b.thigh + b.shin + (b.bones ? ANKLE * b.boot : ANKLE * b.boot)]] as const) {
        expect(bends(name)).toBe(true);
        const { position } = FIGURES[name as FigureName](1).bake(kiln, 1, -1000);
        let [low, high, wide] = [Infinity, -Infinity, 0];
        for (let i = 0; i < position.length; i += 3) {
          low = Math.min(low, position[i + 1]!);
          high = Math.max(high, position[i + 1]!);
          if (position[i + 1]! > -long * 0.4) wide = Math.max(wide, Math.hypot(position[i]!, position[i + 2]!));
        }
        // From a little over the joint (the ball that turns in the shoulder or the hip) down to the wrist or the sole.
        expect(high, name).toBeGreaterThan(0.3);
        expect(high, name).toBeLessThan(2.2 * Math.max(b.armThick, b.legThick));
        expect(low, name).toBeLessThan(-long + 0.25);
        // An arm ends in a round stump the hand is pressed onto: no longer than it is thick.
        expect(low, name).toBeGreaterThan(-long - (name.startsWith('arm') ? 1.15 * b.armThick + 0.1 : 0.25));
        expect(wide, name).toBeLessThan(2.4 * Math.max(b.armThick, b.legThick));
      }
      // The sole is flat on the ground the armature stands the ankle over.
      const { position } = FIGURES[`leg_${kind}`](1).bake(kiln, 1, -1000);
      let low = Infinity;
      for (let i = 1; i < position.length; i += 3) low = Math.min(low, position[i]!);
      expect(Math.abs(low + b.thigh + b.shin + ANKLE * b.boot), `sole of ${kind}`).toBeLessThan(0.12);
    }
  });

  test('a puppet stays within what the table can carry', () => {
    const triangles = (name: FigureName, grain: number) => FIGURES[name](grain).bake(kiln, 140, -1000).index.length / 3;
    for (const kind of KINDS) {
      const own = NAMES.filter((name) => new RegExp(`^(head_${kind}0|(torso|hat|arm|leg)_${kind})$`).test(name));
      const pairs = (grain: number) => own.reduce((sum, name) => sum + triangles(name, grain) * (/^(arm|leg)_/.test(name) ? 2 : 1), 0);
      const small = (grain: number) => 2 * triangles('hand', grain) + 2 * triangles('eye', grain) + 2 * triangles('lid', grain) + 2 * triangles('brow', grain);
      expect(pairs(GRAINS.near) + small(GRAINS.near), `${kind} near the lens`).toBeLessThan(48_000);
      expect(pairs(GRAINS.coarse) + small(GRAINS.coarse), `${kind}, the lighter copy`).toBeLessThan(12_500);
    }
    // What waits is a pirate's face with the mouth open, and the fine copy of whoever lives ashore: only those.
    const pirates = KINDS.filter((kind) => !FOLK.includes(kind));
    expect(NAMES.filter((name) => waits(name) && pirates.some((kind) => name.includes(`_${kind}`))).length).toBe(pirates.length * 3);
    for (const kind of pirates) expect(waits(`head_${kind}0`)).toBe(false);
    for (const name of NAMES.filter((n) => FOLK.some((kind) => n.includes(`_${kind}`)))) {
      expect(waits(name), name).toBe(true);
      // A mouth that is not baked yet stays shut.
      if (!/[1-3]$/.test(name)) expect(hasCoarse(name), `${name} has something to stand in for it`).toBe(true);
    }
  });
});
