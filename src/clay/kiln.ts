/**
 * The kiln (Rust, see /kiln) models every piece of clay: meshes for the scene, the fingerprint tile
 * and the lit pieces of the interface. This file is its only caller.
 */
interface KilnExports {
  memory: WebAssembly.Memory;
  input: (floats: number) => number;
  stencil: (w: number, h: number) => void;
  sheet: (slot: number, w: number, h: number) => void;
  clip: (x0: number, z0: number, x1: number, z1: number) => void;
  model: (parts: number, ops: number, floor: number, seed: number) => void;
  skin: (size: number, seed: number, prints: number) => void;
  relief: (w: number, h: number, seed: number) => void;
  result: (slot: number) => number;
  size: (slot: number) => number;
}

export interface ClayMesh {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  /** Linear rgb, then how open the place is (contact shade). */
  color: Float32Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

export interface Mask {
  width: number;
  height: number;
  /** Coverage, one byte per pixel. */
  data: Uint8Array;
}

/** Outline of a sheet of clay: signed distances in units on an even grid, row by row, negative inside. */
export interface Field {
  cols: number;
  rows: number;
  d: Float32Array;
}

/** What a model of an island needs besides its pieces. */
export interface Cut {
  /** The outlines that its sheets name by number. */
  sheets: readonly Field[];
  /** Only this rectangle (x0, z0, x1, z1) is modelled. Models that share an edge join without a seam. */
  clip?: readonly [number, number, number, number];
}

export interface ReliefOptions {
  /** sRGB, 0xrrggbb. */
  color: number;
  /** Radius of the rounded edge in pixels. */
  edge: number;
  /** Depth of prints and presses in pixels, and size of their tile. */
  skin: number;
  tile: number;
  shift?: readonly [number, number];
  lump: number;
  spacing: number;
  /** The surface repeats after this many pixels. */
  period: readonly [number, number];
  /** 1 swells towards the lamp, negative is pressed in. */
  swell?: number;
  seed: number;
}

/** Floats per record in the buffers of kiln/src/shape.rs. */
export const OP_STRIDE = 20;
export const PART_STRIDE = 3;

const SLOT = { position: 0, normal: 1, color: 2, index: 3, skin: 4, pixels: 5 } as const;

export const toLinear = (hex: number): [number, number, number] =>
  [16, 8, 0].map((shift) => {
    const c = ((hex >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

export class Kiln {
  /** The tile that reliefs are pressed with; baked on first use. */
  private skinned = false;

  constructor(private readonly wasm: KilnExports) {}

  static async open(source: BufferSource | Response): Promise<Kiln> {
    const bytes = source instanceof Response ? await source.arrayBuffer() : source;
    const { instance } = await WebAssembly.instantiate(bytes as ArrayBuffer);
    return new Kiln(instance.exports as unknown as KilnExports);
  }

  private floats(slot: number) {
    const length = this.wasm.size(slot);
    return new Float32Array(this.wasm.memory.buffer, this.wasm.result(slot), length).slice();
  }

  private bytes(slot: number) {
    return new Uint8Array(this.wasm.memory.buffer, this.wasm.result(slot), this.wasm.size(slot)).slice();
  }

  /** Outline used by glyph pieces until the next call. */
  stencil({ width, height, data }: Mask) {
    const at = this.wasm.input(Math.ceil((width * height) / 4));
    new Uint8Array(this.wasm.memory.buffer, at, data.length).set(data);
    this.wasm.stencil(width, height);
  }

  /** Nothing is modelled below `floor`: the sea hides it. */
  model(parts: readonly number[], ops: readonly number[], floor: number, seed: number, cut?: Cut): ClayMesh {
    cut?.sheets.forEach(({ cols, rows, d }, slot) => {
      const to = this.wasm.input(d.length);
      new Float32Array(this.wasm.memory.buffer, to, d.length).set(d);
      this.wasm.sheet(slot, cols, rows);
    });
    if (cut?.clip) this.wasm.clip(...cut.clip);
    const at = this.wasm.input(parts.length + ops.length);
    const input = new Float32Array(this.wasm.memory.buffer, at, parts.length + ops.length);
    input.set(parts);
    input.set(ops, parts.length);
    this.wasm.model(parts.length / PART_STRIDE, ops.length / OP_STRIDE, floor, seed);
    const index = new Uint32Array(this.wasm.memory.buffer, this.wasm.result(SLOT.index), this.wasm.size(SLOT.index)).slice();
    return { position: this.floats(SLOT.position), normal: this.floats(SLOT.normal), color: this.floats(SLOT.color), index };
  }

  /** Seamless tile: slope in red and green, height in blue, roughness in alpha. */
  skin(size: number, seed: number, prints: number) {
    this.wasm.skin(size, seed, prints);
    this.skinned = false;
    return this.bytes(SLOT.skin);
  }

  /** Lit piece with straight alpha, for the 2D canvas. */
  relief({ width, height, data }: Mask, o: ReliefOptions): Uint8ClampedArray<ArrayBuffer> {
    if (!this.skinned) {
      this.wasm.skin(512, 11, 3);
      this.skinned = true;
    }
    const head = 14;
    const at = this.wasm.input(head + Math.ceil((width * height) / 4));
    const [sx, sy] = o.shift ?? [0, 0];
    new Float32Array(this.wasm.memory.buffer, at, head).set([...toLinear(o.color), o.edge, o.skin, o.tile, sx, sy, o.lump, o.spacing, ...o.period, o.swell ?? 1]);
    new Uint8Array(this.wasm.memory.buffer, at + head * 4, data.length).set(data);
    this.wasm.relief(width, height, o.seed);
    return new Uint8ClampedArray(this.bytes(SLOT.pixels).buffer);
  }
}
