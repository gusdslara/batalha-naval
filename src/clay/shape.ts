import { toLinear, type ClayMesh, type Cut, type Kiln } from './kiln';

export type Vec3 = readonly [number, number, number];
type Quat = readonly [number, number, number, number];

export interface Place {
  at?: Vec3;
  /** Degrees: roll about x, then tilt about z, then turn about y. */
  turn?: Vec3;
  /** Instead of `turn`: where the piece's own x points, and roughly where its y does (up when left out). */
  along?: Vec3;
  up?: Vec3;
  /** Width of the soft join with what is already there; strength for stains. */
  k?: number;
}

/** Same numbers as in kiln/src/shape.rs. */
const KIND = { ball: 0, box: 1, coil: 2, slab: 3, loop: 4, star: 5, hull: 6, gunwale: 7, glyph: 8, sheet: 9, bow: 10, taper: 11 } as const;
const MODE = { add: 0, carve: 1, stain: 2, cut: 3, paint: 4 } as const;

const axis = (x: number, y: number, z: number, degrees: number): Quat => {
  const half = (degrees * Math.PI) / 360;
  return [x * Math.sin(half), y * Math.sin(half), z * Math.sin(half), Math.cos(half)];
};
const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const rotate = (q: Quat, v: Vec3): Vec3 => {
  const [x, y, z] = times(times(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]);
  return [x, y, z];
};
const quat = ([x, y, z]: Vec3): Quat => times(axis(0, 1, 0, y), times(axis(0, 0, 1, z), axis(1, 0, 0, x)));

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** The turn that lays x along `along` and y as near to `up` as that allows. */
function facing(along: Vec3, up: Vec3 = [0, 1, 0]): Quat {
  const x = unit(along);
  let z = cross(x, up);
  if (Math.hypot(z[0], z[1], z[2]) < 1e-4) z = cross(x, [1, 0, 0]);
  z = unit(z);
  const y = cross(z, x);
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

/** Half the thickness of a piece, from its parameters. */
function thickness(kind: number, p: readonly number[]): number {
  if (kind === KIND.coil || kind === KIND.bow) return Math.min(p[1]!, p[2]!);
  if (kind === KIND.taper) return Math.min(p[0]! * Math.min(1, p[4]!), p[1]!, p[2]! * Math.min(1, p[5]!));
  if (kind === KIND.star) return p[3]!;
  if (kind === KIND.loop || kind === KIND.gunwale || kind === KIND.glyph || kind === KIND.sheet) return p[1]!;
  return Math.min(p[0]!, p[1]!, p[2]!);
}

/**
 * A model is a pile of parts, and a part is some clay of one lump: pieces that melt into each other,
 * cuts and stains. Seams between parts stay crisp. x points to the bow, y up, z to starboard.
 */
export class Model {
  private readonly parts: number[] = [];
  private readonly ops: number[] = [];
  private origin: Vec3 = [0, 0, 0];
  private spin: Quat = [0, 0, 0, 1];
  private finish: ((m: this) => void) | null = null;

  /** @param grain Multiplies every cell: above 1 gives coarser, lighter meshes. */
  constructor(readonly grain = 1) {}

  /**
   * Starts a new lump of clay. `cell` is the size of the mesh, `lump` how uneven the hand left it.
   * Pieces thinner than `floor` do not hold the mesh fine on a coarser copy: they may come out ragged there.
   */
  part(cell: number, lump = 0, spacing = 18, floor = 0) {
    this.close();
    this.parts.push(cell, lump, spacing);
    this.thinnest = Infinity;
    this.floor = floor;
    return this;
  }
  private floor = 0;

  /** Cuts and stains that go through every part from now on. */
  damage(cut: ((m: this) => void) | null) {
    this.close();
    this.finish = cut;
    return this;
  }

  /** Half the thickness of the thinnest piece of the part being made. */
  private thinnest = Infinity;

  private close() {
    if (!this.parts.length) return;
    // Cells wider than a piece is thick would tear holes in it: thin pieces stay finer on every machine.
    const cell = this.parts.length - 3;
    const fine = this.parts[cell]!;
    this.parts[cell] = Math.min(fine * this.grain, Math.max(fine, Math.max(this.thinnest, this.floor) * 1.1));
    if (!this.finish) return;
    const { origin, spin } = this;
    this.origin = [0, 0, 0];
    this.spin = [0, 0, 0, 1];
    this.finish(this);
    this.origin = origin;
    this.spin = spin;
  }

  group(at: Vec3, turn: Vec3, build: () => void) {
    const { origin, spin } = this;
    const moved = rotate(spin, at);
    this.origin = [origin[0] + moved[0], origin[1] + moved[1], origin[2] + moved[2]];
    this.spin = times(spin, quat(turn));
    build();
    this.origin = origin;
    this.spin = spin;
    return this;
  }

  private mode: number = MODE.add;
  /** The pieces made inside are cut out instead of added. */
  carve(build: () => void) {
    return this.as(MODE.carve, build);
  }
  /** The pieces made inside only leave their colour. */
  stain(build: () => void) {
    return this.as(MODE.stain, build);
  }
  /** A cut whose colour shows only inside it: a mouth, a nostril, the line a knife drew. */
  cut(build: () => void) {
    return this.as(MODE.cut, build);
  }
  /** A stain with the crisp edge of a brush: stripes, freckles, a tattoo. */
  paint(build: () => void) {
    return this.as(MODE.paint, build);
  }
  private as(mode: number, build: () => void) {
    const before = this.mode;
    this.mode = mode;
    build();
    this.mode = before;
    return this;
  }

  private op(kind: number, p: readonly number[], color: number, { at = [0, 0, 0], turn = [0, 0, 0], k = 0, along, up }: Place) {
    const moved = rotate(this.spin, at);
    const q = times(this.spin, along ? facing(along, up) : quat(turn));
    const { origin } = this;
    if (this.mode === MODE.add) this.thinnest = Math.min(this.thinnest, thickness(kind, p));
    this.ops.push(
      kind, this.mode, k, this.parts.length / 3 - 1,
      origin[0] + moved[0], origin[1] + moved[1], origin[2] + moved[2],
      ...q,
      ...Array.from({ length: 6 }, (_, i) => p[i] ?? 0),
      ...toLinear(color),
    );
    return this;
  }

  ball(radii: Vec3 | number, color: number, place: Place = {}) {
    return this.op(KIND.ball, typeof radii === 'number' ? [radii, radii, radii] : radii, color, place);
  }
  /** Rounded block of half sizes; `sag` lets the sides (z) and the ends (x) hang down. */
  box(half: Vec3, round: number, color: number, place: Place & { sag?: readonly [number, number] } = {}) {
    return this.op(KIND.box, [...half, round, ...(place.sag ?? [0, 0])], color, place);
  }
  /** Rolled coil along x, `from` thick at the back and `to` thick at the front. */
  coil(half: number, from: number, to: number, color: number, place: Place = {}) {
    return this.op(KIND.coil, [half, from, to], color, place);
  }
  /** A coil rolled from one point to another, `from` thick at the first. */
  rod(a: Vec3, b: Vec3, from: number, to: number, color: number, k = 0) {
    const way: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    return this.op(KIND.coil, [Math.hypot(way[0], way[1], way[2]) / 2, from, to], color, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], along: way, k });
  }
  /** A coil bent into an arc in its own x-y plane: `half` is half its length, `bend` the degrees it turns through; the ends curl up (+y). */
  bow(half: number, from: number, to: number, bend: number, color: number, place: Place = {}) {
    return this.op(KIND.bow, [half, from, to, (bend * Math.PI) / 180], color, place);
  }
  /** Rounded block whose top (+y) is `top` times as wide (x) and deep (z) as its bottom: shoulders, jaws, crowns of hats. */
  taper(half: Vec3, round: number, top: readonly [number, number], color: number, place: Place = {}) {
    return this.op(KIND.taper, [...half, round, ...top], color, place);
  }
  /** Flat sheet with rounded corners. */
  slab(half: Vec3, corner: number, edge: number, color: number, place: Place = {}) {
    return this.op(KIND.slab, [...half, corner, edge], color, place);
  }
  /** Coil laid along a rounded rectangle. */
  loop(halfX: number, halfZ: number, corner: number, thick: number, color: number, place: Place = {}) {
    return this.op(KIND.loop, [halfX, thick, halfZ, corner], color, place);
  }
  star(points: number, outer: number, inner: number, half: number, edge: number, color: number, place: Place = {}) {
    return this.op(KIND.star, [points, outer, inner, half, edge], color, place);
  }
  /** Boat: half length, half height, half beam. */
  hull(half: Vec3, edge: number, color: number, place: Place = {}) {
    return this.op(KIND.hull, [...half, 0, edge], color, place);
  }
  /** Coil laid along the outline of a boat. */
  gunwale(halfLength: number, halfBeam: number, thick: number, color: number, place: Place = {}) {
    return this.op(KIND.gunwale, [halfLength, thick, halfBeam], color, place);
  }
  /** The outline given to `kiln.stencil`, `density` pixels per unit. */
  glyph(half: Vec3, edge: number, density: number, color: number, place: Place = {}) {
    return this.op(KIND.glyph, [half[0], half[1], half[2], density, edge], color, place);
  }

  /** One of the outlines of the `Cut`, spread over a rectangle of these half sizes and `grow` wider than it was drawn. */
  sheet(index: number, half: Vec3, edge: number, grow: number, color: number, place: Place = {}) {
    return this.op(KIND.sheet, [...half, edge, index, grow], color, place);
  }

  /** The finished recipe, ready for a kiln here or in a worker. */
  recipe() {
    this.close();
    this.finish = null;
    return { parts: this.parts as readonly number[], ops: this.ops as readonly number[] };
  }

  bake(kiln: Kiln, seed: number, floor = -6, cut?: Cut): ClayMesh {
    const { parts, ops } = this.recipe();
    return kiln.model(parts, ops, floor, seed, cut);
  }
}
