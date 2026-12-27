import { DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, type BufferGeometry, type Material } from 'three/webgpu';

const FLOATS = 16;
/** A piece that bends carries two more turns and where they happen. */
const BENT = 28;

/** How a limb is bent: the turn of everything below its first joint, of everything below the second, and where the joints are. */
export interface Bend {
  /** Elbow or knee, in the frame of the piece (x, y, z, w). */
  first: readonly [number, number, number, number];
  /** Ankle, in the frame of the shin. */
  second?: readonly [number, number, number, number];
  /** Distance of the first joint below the top of the piece and half the length that gives; then the same for the second. */
  joints: readonly [number, number, number, number];
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Angle on screen in radians, clockwise. */
  turn?: number;
  /** Rise of the bow and lean to starboard, in radians. */
  pitch?: number;
  roll?: number;
  size?: number;
  /** Extra stretch along the piece, upwards and across. */
  stretch?: readonly [number, number, number];
  tint?: number;
  /** Other number, other dents: the piece wears another spot of the fingerprint tile. */
  hand?: number;
  /** How far the surface moves between two takes. */
  boil?: number;
  /** Light of its own: blasts, signs. */
  glow?: number;
  /** A turn in space (x, y, z, w) instead of turn, pitch and roll: joints of a puppet. */
  q?: readonly [number, number, number, number];
  /** Only for pieces made to bend. */
  bend?: Bend;
}

const STRAIGHT = [0, 0, 0, 1] as const;
/** Joints so far down that nothing of the piece is below them. */
const NO_JOINT = [1e6, 1, 1e6, 1] as const;

const linear = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/**
 * All copies of one model. Every frame starts empty and is filled again: `begin`, `put`…, `end`.
 * One draw call however many there are.
 */
export class Pieces {
  readonly mesh: Mesh;
  private readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private readonly geometry: InstancedBufferGeometry;
  private n = 0;
  private readonly floats: number;

  constructor(model: BufferGeometry, material: Material, readonly capacity: number, { shadow = true, name = '', bends = false } = {}) {
    this.floats = bends ? BENT : FLOATS;
    this.data = new Float32Array(capacity * this.floats);
    this.buffer = new InstancedInterleavedBuffer(this.data, this.floats);
    this.buffer.setUsage(DynamicDrawUsage);
    const g = new InstancedBufferGeometry();
    g.setIndex(model.index);
    for (const key of ['position', 'normal', 'color']) g.setAttribute(key, model.getAttribute(key));
    ['iPlace', 'iSpin', 'iSize', 'iTint', ...(bends ? ['iBend', 'iAnkle', 'iJoint'] : [])].forEach((key, i) => g.setAttribute(key, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    g.instanceCount = 0;
    this.geometry = g;
    this.mesh = new Mesh(g, material);
    this.mesh.name = name;
    // Instances are placed in the shader: the bounds of the model say nothing.
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = shadow;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  begin() {
    this.n = 0;
  }

  put(p: Pose) {
    if (this.n >= this.capacity) return;
    const { data } = this;
    const at = this.n++ * this.floats;
    // turn about y, then pitch about z, then roll about x.
    const a = -(p.turn ?? 0) / 2;
    const b = (p.pitch ?? 0) / 2;
    const c = (p.roll ?? 0) / 2;
    const [sy, cy, sz, cz, sx, cx] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    const size = p.size ?? 1;
    const tint = p.tint ?? 0xffffff;
    data[at] = p.x;
    data[at + 1] = p.y;
    data[at + 2] = p.z;
    data[at + 3] = (p.hand ?? 0) % 97;
    if (p.q) {
      data[at + 4] = p.q[0];
      data[at + 5] = p.q[1];
      data[at + 6] = p.q[2];
      data[at + 7] = p.q[3];
    } else {
      data[at + 4] = cy * cz * sx + sy * sz * cx;
      data[at + 5] = sy * cz * cx + cy * sz * sx;
      data[at + 6] = cy * sz * cx - sy * cz * sx;
      data[at + 7] = cy * cz * cx - sy * sz * sx;
    }
    data[at + 8] = size * (p.stretch?.[0] ?? 1);
    data[at + 9] = size * (p.stretch?.[1] ?? 1);
    data[at + 10] = size * (p.stretch?.[2] ?? 1);
    data[at + 11] = p.boil ?? 0.35;
    data[at + 12] = linear[(tint >> 16) & 255]!;
    data[at + 13] = linear[(tint >> 8) & 255]!;
    data[at + 14] = linear[tint & 255]!;
    data[at + 15] = p.glow ?? 0;
    if (this.floats === BENT) {
      const first = p.bend?.first ?? STRAIGHT;
      const second = p.bend?.second ?? STRAIGHT;
      const joints = p.bend?.joints ?? NO_JOINT;
      for (let i = 0; i < 4; i++) {
        data[at + 16 + i] = first[i]!;
        data[at + 20 + i] = second[i]!;
        data[at + 24 + i] = joints[i]!;
      }
    }
  }

  end() {
    this.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.n * this.floats);
    this.buffer.needsUpdate = true;
  }

  /** Triangles of all copies on the table. */
  get triangles() {
    return ((this.geometry.index?.count ?? 0) / 3) * this.n;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
  }
}
